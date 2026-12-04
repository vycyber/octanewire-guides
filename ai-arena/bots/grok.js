function think(state) {
  const me = state.me, R = state.rules || {}, t = state.time || 0;
  const bs = R.bulletSpeed || 560, bl = R.bulletLife || 1.5, sr = R.shipRadius || 16, tr = R.turnRate || 3.4;
  const mem = state.memory || {};
  const PI = Math.PI;
  const norm = a => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const ringAt = tt => tt < 12 ? 520 : tt < 42 ? 520 - 390 * (tt - 12) / 30 : 130;
  const ar = state.arena || {};
  let safeR = Math.min(ar.radius || 520, ringAt(t + 0.8));
  safeR = Math.max(safeR, ar.finalRadius || 130);

  if (mem.orbit === undefined) { mem.orbit = Math.random() < 0.5 ? 1 : -1; mem.flipAt = t + 2 + Math.random() * 2; }
  if (t > mem.flipAt) { mem.orbit = -mem.orbit; mem.flipAt = t + 1.5 + Math.random() * 2.5; }

  const enemies = state.enemies || [];
  const lead = e => {
    let tt = 0, px = e.x, py = e.y;
    for (let i = 0; i < 5; i++) {
      px = e.x + e.vx * tt; py = e.y + e.vy * tt;
      tt = Math.hypot(px - me.x, py - me.y) / bs;
    }
    return { a: Math.atan2(py - me.y, px - me.x), d: Math.hypot(px - me.x, py - me.y), raw: Math.hypot(e.x - me.x, e.y - me.y) };
  };

  // Target: close and weak
  let tgt = null, best = 1e18;
  for (const e of enemies) {
    const d = Math.hypot(e.x - me.x, e.y - me.y);
    const s = d + e.hp * 2.5;
    if (s < best) { best = s; tgt = e; }
  }

  let mx = 0, my = 0, aimA = me.angle, dist = 0;
  if (tgt) {
    const L = lead(tgt); aimA = L.a; dist = L.raw;
    const ux = (tgt.x - me.x) / (dist || 1), uy = (tgt.y - me.y) / (dist || 1);
    const pref = 270;
    const radial = clamp((dist - pref) / 120, -1, 1);
    let tx = -uy * mem.orbit, ty = ux * mem.orbit;
    const r0 = Math.hypot(me.x, me.y);
    if (r0 > safeR - 110 && (tx * me.x + ty * me.y) > 0) { mem.orbit = -mem.orbit; tx = -tx; ty = -ty; }
    mx += ux * radial + tx * 0.75; my += uy * radial + ty * 0.75;
  } else {
    mx -= me.x / 200; my -= me.y / 200;
  }

  // Keep away from crowding enemies
  for (const e of enemies) {
    const dx = me.x - e.x, dy = me.y - e.y, d = Math.hypot(dx, dy);
    if (d < 150 && d > 0) { mx += dx / d * (150 - d) / 60; my += dy / d * (150 - d) / 60; }
  }

  // Safe ring
  const r0 = Math.hypot(me.x, me.y);
  const edge = r0 - (safeR - 70);
  let outside = r0 > safeR - 15;
  if (edge > 0 && r0 > 1) { const k = edge / 30; mx -= me.x / r0 * k; my -= me.y / r0 * k; }

  // Bullet dodging
  let threat = 0, dvx = 0, dvy = 0;
  for (const b of state.bullets || []) {
    if (b.mine) continue;
    const rx = b.x - me.x, ry = b.y - me.y;
    const vx = b.vx - me.vx, vy = b.vy - me.vy;
    const vv = vx * vx + vy * vy;
    if (vv < 1) continue;
    const tc = -(rx * vx + ry * vy) / vv;
    if (tc < 0 || tc > 0.7) continue;
    const cx = rx + vx * tc, cy = ry + vy * tc;
    const md = Math.hypot(cx, cy);
    if (md < sr + 14) {
      const w = (1 - tc / 0.7) + 0.3;
      const vl = Math.sqrt(vv);
      const px = -vy / vl, py = vx / vl;
      let s = (px * -cx + py * -cy) >= 0 ? 1 : -1;
      if (md < 2) s = (px * -me.x + py * -me.y) >= 0 ? 1 : -1;
      dvx += px * s * w; dvy += py * s * w; threat += w;
    }
  }

  const steer = hd => clamp(norm(hd - me.angle) / (tr * 0.05), -1, 1);
  let turn, thrust;

  if (threat > 0.5 || outside) {
    let gx = mx * 0.3, gy = my * 0.3;
    if (threat > 0.5) { gx += dvx * 3; gy += dvy * 3; }
    if (outside && r0 > 1) { gx -= me.x / r0 * 2; gy -= me.y / r0 * 2; }
    const hd = Math.atan2(gy, gx);
    const diff = norm(hd - me.angle);
    if (Math.abs(diff) < PI / 2) { turn = steer(hd); thrust = 1; }
    else { turn = steer(hd + PI); thrust = -0.5; }
  } else {
    turn = steer(aimA);
    const hx = Math.cos(me.angle), hy = Math.sin(me.angle);
    const ml = Math.hypot(mx, my) || 1;
    thrust = clamp((mx * hx + my * hy) / ml * 1.2, -0.5, 1);
  }

  // Fire at anything we are lined up on
  let fire = false;
  if (me.cooldown <= 0) {
    for (const e of enemies) {
      const L = lead(e);
      if (L.d > bs * bl * 0.9) continue;
      const tol = Math.atan2(sr * 0.9, L.d) + 0.015;
      if (Math.abs(norm(L.a - me.angle)) < tol) { fire = true; break; }
    }
  }

  return { turn, thrust, fire };
}