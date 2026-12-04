// AI ARENA engine: runs fighters written by different AIs in a sandbox and records a match log.
// Usage: node engine.mjs out.json bots/claude.js bots/chatgpt.js bots/grok.js bots/gemini.js [--seed N]
import vm from 'node:vm';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const seedIdx = args.indexOf('--seed'); const SEED = seedIdx >= 0 ? +args[seedIdx + 1] : 1;
const files = args.filter((a, i) => i > 0 && a.endsWith('.js'));
const OUT = args[0];

export const RULES = {
  dt: 1 / 60, thinkEvery: 3, maxTime: 60,
  arenaR0: 520, ringStart: 12, ringEnd: 42, arenaR1: 130, ringDps: 18,
  shipR: 16, maxSpeed: 230, accel: 300, reverse: 0.5, drag: 0.9, turnRate: 3.4,
  bulletSpeed: 560, bulletLife: 1.5, bulletR: 4, damage: 9, cooldown: 0.4, ramDamage: 4, hp: 100,
};
const R = RULES;
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ringR = t => t < R.ringStart ? R.arenaR0 : t > R.ringEnd ? R.arenaR1 : R.arenaR0 + (R.arenaR1 - R.arenaR0) * ((t - R.ringStart) / (R.ringEnd - R.ringStart));

function loadBot(file, idx) {
  const name = path.basename(file, '.js');
  const src = readFileSync(file, 'utf8');
  const rnd = mulberry32(SEED * 1000 + idx);
  const sandboxMath = Object.create(Math); sandboxMath.random = rnd;
  const clock = { now: 0 }; const VDate = class extends Date { static now() { return clock.now; } };
  const ctx = vm.createContext({ Math: sandboxMath, console: { log() {} }, Date: VDate, performance: { now: () => clock.now } });
  let think = null, error = null;
  try { new vm.Script(src + '\n;globalThis.__think = typeof think === "function" ? think : null;', { filename: name }).runInContext(ctx, { timeout: 200 }); think = ctx.__think; if (!think) error = 'no think() function'; }
  catch (e) { error = 'compile: ' + e.message; }
  return { name, think, ctx, error, errors: 0, clock, maxMs: 0 };
}

function run() {
  const bots = files.map(loadBot);
  const n = bots.length, rnd = mulberry32(SEED);
  const ships = bots.map((b, i) => { const a = (i / n) * Math.PI * 2 + Math.PI / 4 + (rnd() - .5) * 0.3, d = 330;
    return { id: i, name: b.name, x: Math.cos(a) * d, y: Math.sin(a) * d, angle: a + Math.PI, vx: 0, vy: 0, hp: R.hp, cooldown: 0.5, alive: true,
      ctl: { turn: 0, thrust: 0, fire: false }, memory: {}, kills: 0, shots: 0, hits: 0, dmgDealt: 0, diedAt: null, killedBy: null, crash: b.error }; });
  let bullets = [], bid = 0, t = 0, tick = 0;
  const frames = [], events = [];
  const snap = () => ({ t: +t.toFixed(4), r: +ringR(t).toFixed(1),
    s: ships.map(s => [+s.x.toFixed(1), +s.y.toFixed(1), +s.angle.toFixed(3), +s.hp.toFixed(1), s.alive ? 1 : 0, +s.ctl.thrust.toFixed(2)]),
    b: bullets.map(b => [b.id, +b.x.toFixed(1), +b.y.toFixed(1), b.owner]) });
  const view = (s) => ({
    me: { x: s.x, y: s.y, angle: s.angle, vx: s.vx, vy: s.vy, hp: s.hp, cooldown: s.cooldown },
    enemies: ships.filter(o => o !== s && o.alive).map(o => ({ id: o.id, x: o.x, y: o.y, angle: o.angle, vx: o.vx, vy: o.vy, hp: o.hp })),
    bullets: bullets.map(b => ({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, mine: b.owner === s.id })),
    arena: { radius: ringR(t), shrinking: t >= R.ringStart && t < R.ringEnd, finalRadius: R.arenaR1 },
    time: t, memory: s.memory,
    rules: { maxSpeed: R.maxSpeed, bulletSpeed: R.bulletSpeed, bulletLife: R.bulletLife, cooldown: R.cooldown, damage: R.damage, shipRadius: R.shipR, turnRate: R.turnRate },
  });
  frames.push(snap());
  while (t < R.maxTime) {
    const alive = ships.filter(s => s.alive);
    if (alive.length <= 1) break;
    if (tick % R.thinkEvery === 0) for (const s of alive) {
      const b = bots[s.id]; if (!b.think) { s.ctl = { turn: 0, thrust: 0, fire: false }; continue; }
      try {
        b.ctx.__state = JSON.parse(JSON.stringify(view(s))); b.ctx.__state.memory = s.memory; b.clock.now = Math.round(t * 1000);
        const t0 = performance.now(); const out = new vm.Script('__think(__state)').runInContext(b.ctx, { timeout: 25 }) || {}; b.maxMs = Math.max(b.maxMs, performance.now() - t0);
        s.ctl = { turn: clamp(+out.turn || 0, -1, 1), thrust: clamp(+out.thrust || 0, -R.reverse, 1), fire: !!out.fire };
        s.memory = b.ctx.__state.memory;
      } catch (e) { b.errors++; s.ctl = { turn: 0, thrust: 0, fire: false }; if (b.errors === 1) events.push({ t, type: 'error', who: s.id, msg: String(e.message).slice(0, 80) }); }
    }
    for (const s of alive) {
      s.angle += s.ctl.turn * R.turnRate * R.dt;
      s.vx += Math.cos(s.angle) * s.ctl.thrust * R.accel * R.dt; s.vy += Math.sin(s.angle) * s.ctl.thrust * R.accel * R.dt;
      const sp = Math.hypot(s.vx, s.vy); if (sp > R.maxSpeed) { s.vx *= R.maxSpeed / sp; s.vy *= R.maxSpeed / sp; }
      s.vx *= Math.pow(R.drag, R.dt); s.vy *= Math.pow(R.drag, R.dt);
      s.x += s.vx * R.dt; s.y += s.vy * R.dt;
      s.cooldown = Math.max(0, s.cooldown - R.dt);
      if (s.ctl.fire && s.cooldown === 0) { s.cooldown = R.cooldown; s.shots++;
        bullets.push({ id: bid++, owner: s.id, x: s.x + Math.cos(s.angle) * (R.shipR + 6), y: s.y + Math.sin(s.angle) * (R.shipR + 6),
          vx: Math.cos(s.angle) * R.bulletSpeed + s.vx * 0.3, vy: Math.sin(s.angle) * R.bulletSpeed + s.vy * 0.3, life: R.bulletLife });
        events.push({ t, type: 'shot', who: s.id }); }
      const d = Math.hypot(s.x, s.y), rr = ringR(t);
      if (d > rr - R.shipR) s.hp -= R.ringDps * R.dt;
      if (d > R.arenaR0 - R.shipR) { const k = (R.arenaR0 - R.shipR) / d; s.x *= k; s.y *= k; s.vx *= -0.4; s.vy *= -0.4; }
    }
    // ship vs ship
    for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) {
      const a = alive[i], b = alive[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d < R.shipR * 2 && d > 0) { const ux = dx / d, uy = dy / d, rv = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
        if (rv < 0) { a.vx += rv * ux; a.vy += rv * uy; b.vx -= rv * ux; b.vy -= rv * uy; a.hp -= R.ramDamage; b.hp -= R.ramDamage; events.push({ t, type: 'ram', who: a.id, other: b.id }); }
        const push = (R.shipR * 2 - d) / 2; a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push; }
    }
    // bullets
    for (const b of bullets) { b.x += b.vx * R.dt; b.y += b.vy * R.dt; b.life -= R.dt;
      for (const s of alive) { if (s.id === b.owner || !s.alive || b.life <= 0) continue;
        if (Math.hypot(s.x - b.x, s.y - b.y) < R.shipR + R.bulletR) { s.hp -= R.damage; b.life = 0; const o = ships[b.owner]; o.hits++; o.dmgDealt += R.damage; s.lastHitBy = b.owner;
          events.push({ t, type: 'hit', who: b.owner, target: s.id, x: b.x, y: b.y }); } } }
    bullets = bullets.filter(b => b.life > 0);
    for (const s of alive) if (s.hp <= 0 && s.alive) { s.alive = false; s.hp = 0; s.diedAt = t;
      const killer = s.lastHitBy != null && ships[s.lastHitBy].alive ? s.lastHitBy : null; if (killer != null) ships[killer].kills++; s.killedBy = killer;
      events.push({ t, type: 'death', who: s.id, by: killer, x: s.x, y: s.y, cause: Math.hypot(s.x, s.y) > ringR(t) - R.shipR ? 'ring' : 'shot' }); }
    t += R.dt; tick++;
    if (tick % 2 === 0) frames.push(snap());
  }
  frames.push(snap());
  const alive = ships.filter(s => s.alive);
  const winner = alive.length === 1 ? alive[0].id : alive.sort((a, b) => b.hp - a.hp)[0]?.id ?? null;
  const result = { seed: SEED, rules: R, duration: +t.toFixed(3), winner, timeout: t >= R.maxTime,
    bots: ships.map(s => ({ id: s.id, name: s.name, kills: s.kills, shots: s.shots, hits: s.hits, accuracy: s.shots ? +(s.hits / s.shots).toFixed(3) : 0,
      dmgDealt: s.dmgDealt, diedAt: s.diedAt, killedBy: s.killedBy, hpLeft: +s.hp.toFixed(1), errors: bots[s.id].errors, crash: s.crash, maxMs: +bots[s.id].maxMs.toFixed(1) })),
    events, frames };
  return result;
}
const res = run();
writeFileSync(OUT, JSON.stringify(res));
console.log(`seed ${res.seed} · ${res.duration}s · winner: ${res.winner != null ? res.bots[res.winner].name : 'none'}${res.timeout ? ' (timeout)' : ''}`);
for (const b of res.bots) console.log(`  ${b.name.padEnd(10)} kills ${b.kills} acc ${(b.accuracy * 100).toFixed(0)}% dmg ${b.dmgDealt} died ${b.diedAt?.toFixed(1) ?? '-'} by ${b.killedBy ?? '-'} err ${b.errors} max ${b.maxMs}ms${b.crash ? ' CRASH ' + b.crash : ''}`);
