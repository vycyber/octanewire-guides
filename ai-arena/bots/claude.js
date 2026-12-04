function think(state) {
  var T0 = Date.now();
  var M = state.memory || {};
  var me = state.me;
  var enemies = state.enemies || [];
  try {
    var P = { RP: 360, VW: 0.2, WA: 6, WM: 1.5, ORB: 150, SEP: 300, HW: 0.15, ENG: 0, ONME: 0, HPW: 1.3 };
    var R = state.rules || {};
    var t = +state.time || 0;
    var MAXV = R.maxSpeed || 230, BS = R.bulletSpeed || 560, BL = R.bulletLife || 1.5;
    var CD = R.cooldown || 0.4, SR = R.shipRadius || 16, TR = R.turnRate || 3.4;
    var arena = state.arena || {};
    var WALL = 520;
    var FR = typeof arena.finalRadius === 'number' ? arena.finalRadius : 130;
    var arR = (typeof arena.radius === 'number' && arena.radius > 0) ? arena.radius : WALL;
    var bullets = state.bullets || [];
    var PI = Math.PI, TAU = 2 * PI;
    var i, j, k, e, b, r, dx, dy, dd;
    var ad = function (a) { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; };
    var cl = function (x, a, c) { return x < a ? a : (x > c ? c : x); };
    var len = function (x, y) { return Math.sqrt(x * x + y * y); };
    var safeAbs = function (tt) {
      if (tt < 12) return WALL;
      if (tt >= 42) return FR;
      return WALL - (WALL - FR) * (tt - 12) / 30;
    };
    var safeAt = function (d) { return Math.min(safeAbs(t + d), arR); };

    if (!M.ini) {
      M.ini = 1; M.S11 = 0; M.S12 = 0; M.S22 = 0; M.b1 = 0; M.b2 = 0; M.n = 0;
      M.A = 400; M.D = 0.5; M.kIn = 0; M.kNo = 0; M.en = {}; M.pb = []; M.lf = {};
      M.orb = Math.random() < 0.5 ? 1 : -1; M.orbT = 0; M.tgt = null; M.ph = null; M.pthr = 0;
    }
    var dt = (M.lt != null) ? t - M.lt : 0.05;
    if (!(dt > 0.005 && dt < 0.3)) dt = 0.05;

    // ---------- learn own physics: dv/dt = A*thrust*heading - D*v ----------
    var pv = M.pv;
    if (pv && dt < 0.2) {
      var sp = len(me.vx, me.vy);
      var nearE = false;
      for (i = 0; i < enemies.length; i++) {
        if (len(enemies[i].x - me.x, enemies[i].y - me.y) < 2 * SR + 10) nearE = true;
      }
      if (sp < MAXV * 0.96 && len(pv.vx, pv.vy) < MAXV * 0.96 && len(me.x, me.y) < WALL - SR - 10 && !nearE && me.hp >= pv.hp) {
        var am = pv.a + ad(me.angle - pv.a) * 0.5;
        var hx = Math.cos(am) * pv.thr, hy = Math.sin(am) * pv.thr;
        var ox = (me.vx - pv.vx) / dt, oy = (me.vy - pv.vy) / dt;
        var fx = -pv.vx, fy = -pv.vy;
        M.S11 += hx * hx + hy * hy; M.S12 += hx * fx + hy * fy; M.S22 += fx * fx + fy * fy;
        M.b1 += hx * ox + hy * oy; M.b2 += fx * ox + fy * oy; M.n++;
        var det = M.S11 * M.S22 - M.S12 * M.S12;
        if (M.n > 6 && M.S11 > 2 && det > 1e-4 * (M.S11 * M.S22 + 1)) {
          var Aq = (M.b1 * M.S22 - M.b2 * M.S12) / det, Dq = (M.S11 * M.b2 - M.S12 * M.b1) / det;
          if (Aq > 40 && Aq < 6000 && Dq > -1 && Dq < 20) { M.A = Aq; M.D = Math.max(0, Dq); }
        } else if (M.n > 4 && M.S11 > 2 && M.S22 < 1) {
          var Aq2 = M.b1 / M.S11;
          if (Aq2 > 40 && Aq2 < 6000) M.A = Aq2;
        }
      }
    }

    // ---------- bullet tracking (age, new shots, velocity inheritance) ----------
    var EN = M.en;
    var inhCheck = function (sb, a, vx, vy) {
      var qx = Math.cos(a) * BS + vx, qy = Math.sin(a) * BS + vy;
      var e1 = len(qx, qy);
      if (Math.abs(e1 - BS) > 12) {
        if (Math.abs(sb - e1) < Math.abs(sb - BS)) M.kIn++; else M.kNo++;
      }
    };
    var pb = M.pb || [], nb = [], used = {};
    for (i = 0; i < bullets.length; i++) {
      b = bullets[i];
      var mine = !!b.mine, age = -1;
      for (j = 0; j < pb.length; j++) {
        if (used[j]) continue;
        var q = pb[j];
        if (q.m !== mine) continue;
        dx = q.x + q.vx * dt - b.x; dy = q.y + q.vy * dt - b.y;
        if (dx * dx + dy * dy < 150) { age = q.age + dt; used[j] = 1; break; }
      }
      var isNew = age < 0;
      if (isNew) age = dt * 0.5;
      nb.push({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, m: mine, age: age });
      if (isNew && M.pb0) {
        var sb = len(b.vx, b.vy);
        if (mine) {
          if (pv) inhCheck(sb, pv.a, pv.vx, pv.vy);
        } else {
          var bi = -1, bd = 110 * 110;
          for (k = 0; k < enemies.length; k++) {
            dx = enemies[k].x - b.x; dy = enemies[k].y - b.y; dd = dx * dx + dy * dy;
            if (dd < bd) { bd = dd; bi = k; }
          }
          if (bi >= 0) {
            e = enemies[bi];
            M.lf[e.id] = t - dt * 0.5;
            r = EN[e.id];
            if (r && r.vx != null) inhCheck(sb, r.a, r.vx, r.vy);
          }
        }
      }
    }
    M.pb = nb; M.pb0 = 1;
    var kI = (M.kIn + M.kNo >= 3 && M.kIn > M.kNo * 1.5) ? 1 : 0;

    // ---------- enemy tracking (acceleration) ----------
    for (i = 0; i < enemies.length; i++) {
      e = enemies[i];
      r = EN[e.id];
      if (!r) { r = EN[e.id] = { ax: 0, ay: 0 }; }
      else if (r.t != null && t - r.t > 0.005 && t - r.t < 0.3) {
        var edt = t - r.t;
        var axx = (e.vx - r.vx) / edt, ayy = (e.vy - r.vy) / edt;
        var amg = len(axx, ayy);
        if (amg > 1200) { axx *= 1200 / amg; ayy *= 1200 / amg; }
        r.ax = r.ax * 0.5 + axx * 0.5; r.ay = r.ay * 0.5 + ayy * 0.5;
      }
      r.vx = e.vx; r.vy = e.vy; r.a = e.angle; r.t = t;
    }

    // ---------- lead solver ----------
    var lead = function (en, sx, sy, svx, svy, useAcc) {
      var rr = EN[en.id] || { ax: 0, ay: 0 };
      var kx = kI * svx, ky = kI * svy;
      var tt = len(en.x - sx, en.y - sy) / BS, lx = 0, ly = 0;
      for (var it = 0; it < 5; it++) {
        var ta = Math.min(tt, 0.7);
        var ex = en.x + en.vx * tt, ey = en.y + en.vy * tt;
        if (useAcc) { ex += 0.25 * rr.ax * ta * ta; ey += 0.25 * rr.ay * ta * ta; }
        lx = ex - sx - kx * tt; ly = ey - sy - ky * tt;
        tt = len(lx, ly) / BS;
      }
      return { ang: Math.atan2(ly, lx), t: tt, d: len(lx, ly) };
    };

    var myR = len(me.x, me.y);
    var maxEhp = 0;
    for (i = 0; i < enemies.length; i++) if (enemies[i].hp > maxEhp) maxEhp = enemies[i].hp;

    // ---------- who is likely shooting at me ----------
    var onMe = [], nOnMe = 0;
    for (i = 0; i < enemies.length; i++) {
      e = enemies[i];
      var dMe = len(me.x - e.x, me.y - e.y), nearestOther = 1e9;
      for (j = 0; j < enemies.length; j++) {
        if (j !== i) { var dO = len(enemies[j].x - e.x, enemies[j].y - e.y); if (dO < nearestOther) nearestOther = dO; }
      }
      var facing = Math.abs(ad(Math.atan2(me.y - e.y, me.x - e.x) - e.angle)) < 0.45;
      onMe[i] = (dMe < nearestOther || facing) ? 1 : 0;
      nOnMe += onMe[i];
    }

    // ---------- target selection ----------
    var tgt = null, best = 1e9;
    var safeNow = safeAt(0);
    for (i = 0; i < enemies.length; i++) {
      e = enemies[i];
      dx = e.x - me.x; dy = e.y - me.y;
      var dist = len(dx, dy);
      var tc = Math.abs(ad(Math.atan2(dy, dx) - me.angle));
      var s = dist + e.hp * P.HPW + tc * 45;
      if (!onMe[i]) s -= P.ENG;
      if (M.tgt === e.id) s -= 70;
      if (len(e.x, e.y) > safeNow + 15) s += 60;
      if (s < best) { best = s; tgt = e; }
    }
    M.tgt = tgt ? tgt.id : null;

    var noseX = me.x + Math.cos(me.angle) * SR, noseY = me.y + Math.sin(me.angle) * SR;
    var aimInfo = tgt ? lead(tgt, noseX, noseY, me.vx, me.vy, true) : null;
    var aimAng = aimInfo ? aimInfo.ang : Math.atan2(-me.y, -me.x);

    // ---------- desired velocity (positioning) ----------
    var Vdx = 0, Vdy = 0;
    if (tgt) {
      dx = tgt.x - me.x; dy = tgt.y - me.y;
      var d = len(dx, dy) || 1, ux = dx / d, uy = dy / d;
      var Rp = P.RP + cl((tgt.hp - me.hp) * 1.2, -70, 60) + P.ONME * Math.max(0, nOnMe - 1);
      if (t > 45) Rp += (me.hp > maxEhp) ? 40 : -40;
      Rp = Math.min(Rp, Math.max(110, safeNow * 1.25));
      var vr = cl((d - Rp) * 1.6, -210, 210);
      if (t > M.orbT) { M.orb = Math.random() < 0.5 ? -1 : 1; M.orbT = t + 0.6 + Math.random() * 1.4; }
      var px = -uy * M.orb, py = ux * M.orb;
      if (myR > safeAt(1) - 90 && (px * me.x + py * me.y) > 0) { M.orb = -M.orb; px = -px; py = -py; }
      Vdx = ux * vr + px * P.ORB; Vdy = uy * vr + py * P.ORB;
    }
    for (i = 0; i < enemies.length; i++) {
      e = enemies[i];
      if (e === tgt) continue;
      dx = me.x - e.x; dy = me.y - e.y; dd = len(dx, dy) || 1;
      var sepD = P.SEP + (onMe[i] ? P.ONME : 0);
      if (dd < sepD) { var pu = Math.min(200, (sepD - dd) * 1.3); Vdx += dx / dd * pu; Vdy += dy / dd * pu; }
    }
    var lim = safeAt(1.3) - 45;
    if (myR > lim && myR > 1) {
      var kz = Math.min(300, (myR - lim) * 4 + 40);
      Vdx -= me.x / myR * kz; Vdy -= me.y / myR * kz;
    }
    var vm = len(Vdx, Vdy);
    if (vm > MAXV) { Vdx *= MAXV / vm; Vdy *= MAXV / vm; }

    // ---------- threats: real enemy bullets + virtual shots ----------
    var HZ = 0.9, TS = 0.05, NS = 18;
    var TH = [];
    for (i = 0; i < nb.length; i++) {
      b = nb[i];
      if (b.m) continue;
      var life = BL - b.age;
      if (life <= 0.02) continue;
      var rx = b.x - me.x, ry = b.y - me.y, vv = b.vx * b.vx + b.vy * b.vy || 1;
      var tcl = cl(-(rx * b.vx + ry * b.vy) / vv, 0, Math.min(HZ, life));
      var cx = rx + b.vx * tcl, cy = ry + b.vy * tcl;
      var lim2 = MAXV * tcl + 60;
      if (cx * cx + cy * cy > lim2 * lim2) continue;
      TH.push({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, t0: 0, t1: life, w: 1, pr: cx * cx + cy * cy });
    }
    if (TH.length > 12) { TH.sort(function (p, q) { return p.pr - q.pr; }); TH.length = 12; }
    var meT = { id: '__me', x: me.x, y: me.y, vx: me.vx, vy: me.vy };
    for (i = 0; i < enemies.length; i++) {
      e = enemies[i];
      dx = me.x - e.x; dy = me.y - e.y; dd = len(dx, dy);
      if (dd > 650) continue;
      var lfv = M.lf[e.id];
      var ready = (lfv != null) ? Math.max(0, lfv + CD - t) : 0;
      var ea = e.angle, ca, sa;
      // they lead me assuming constant velocity
      var L = lead(meT, e.x + Math.cos(ea) * SR, e.y + Math.sin(ea) * SR, e.vx, e.vy, false);
      var tau = Math.max(ready, Math.abs(ad(L.ang - ea)) / TR);
      if (tau < 0.5) {
        ca = Math.cos(L.ang); sa = Math.sin(L.ang);
        var bvx = BS * ca + kI * e.vx, bvy = BS * sa + kI * e.vy;
        var sx0 = e.x + e.vx * tau + ca * SR, sy0 = e.y + e.vy * tau + sa * SR;
        TH.push({ x: sx0 - bvx * tau, y: sy0 - bvy * tau, vx: bvx, vy: bvy, t0: tau, t1: tau + BL, w: P.VW * (1 - tau / 0.6) });
      }
      // they fire straight along current heading
      if (ready < 0.08 && Math.abs(ad(Math.atan2(dy, dx) - ea)) < 0.35) {
        ca = Math.cos(ea); sa = Math.sin(ea);
        var bvx2 = BS * ca + kI * e.vx, bvy2 = BS * sa + kI * e.vy;
        TH.push({ x: e.x + ca * SR - bvx2 * ready, y: e.y + sa * SR - bvy2 * ready, vx: bvx2, vy: bvy2, t0: ready, t1: ready + BL, w: P.HW });
      }
    }

    // ---------- plan search ----------
    var A = M.A, D = M.D;
    var tcool = Math.max(me.cooldown || 0, TS);
    var pHit = aimInfo ? cl(1.0 - aimInfo.d / 700, 0.15, 0.85) : 0;
    var Wa = aimInfo ? P.WA * pHit * (aimInfo.t > BL ? 0.4 : 1) : 0;
    var Wm = P.WM;
    var bulW = (t > 45 && me.hp > maxEhp) ? 1.25 : 1;
    var nTH = TH.length, nE = enemies.length;
    var HB = new Array(nTH), HT = new Array(nTH);

    var sim = function (th, thr, d1) {
      var x = me.x, y = me.y, vx = me.vx, vy = me.vy, a = me.angle;
      var cost = 0, aim1 = false, aim2 = false, rammed = false, kk, q2;
      for (kk = 0; kk < nTH; kk++) { HB[kk] = 1e9; HT[kk] = 0; }
      for (var st = 1; st <= NS; st++) {
        var tt = st * TS, tp = tt - TS;
        var tgtA = (tp < d1) ? th : aimAng;
        var tr = cl(ad(tgtA - a) / (TR * TS), -1, 1);
        a += tr * TR * TS;
        var ca2 = Math.cos(a), sa2 = Math.sin(a);
        vx += (A * thr * ca2 - D * vx) * TS; vy += (A * thr * sa2 - D * vy) * TS;
        var spd = Math.sqrt(vx * vx + vy * vy);
        if (spd > MAXV) { vx *= MAXV / spd; vy *= MAXV / spd; }
        var nx = x + vx * TS, ny = y + vy * TS;
        for (kk = 0; kk < nTH; kk++) {
          q2 = TH[kk];
          if (tp > q2.t1 || tt < q2.t0) continue;
          var r0x = q2.x + q2.vx * tp - x, r0y = q2.y + q2.vy * tp - y;
          var r1x = q2.x + q2.vx * tt - nx, r1y = q2.y + q2.vy * tt - ny;
          var sgx = r1x - r0x, sgy = r1y - r0y, ss = sgx * sgx + sgy * sgy;
          var u = ss > 0 ? cl(-(r0x * sgx + r0y * sgy) / ss, 0, 1) : 0;
          var mx = r0x + sgx * u, my = r0y + sgy * u;
          var dm = mx * mx + my * my;
          if (dm < HB[kk]) { HB[kk] = dm; HT[kk] = tp + u * TS; }
        }
        x = nx; y = ny;
        var rr2 = Math.sqrt(x * x + y * y), sf = safeAt(tt);
        if (rr2 > sf - 18) cost += 18 * TS * cl((rr2 - (sf - 18)) / 18, 0, 1.5);
        if (rr2 > WALL - SR - 6) cost += 8 * TS;
        if (!rammed) {
          for (kk = 0; kk < nE; kk++) {
            var en2 = enemies[kk];
            var ddx = en2.x + en2.vx * tt - x, ddy = en2.y + en2.vy * tt - y;
            if (ddx * ddx + ddy * ddy < (2 * SR + 8) * (2 * SR + 8)) { rammed = true; cost += 3; break; }
          }
        }
        if (!aim1 && tt >= tcool - 1e-6) {
          aim1 = true;
          cost += Wa * Math.min(1, Math.abs(ad(aimAng - a)) / 0.45);
        } else if (aim1 && !aim2 && tt >= tcool + CD - 1e-6) {
          aim2 = true;
          cost += 0.5 * Wa * Math.min(1, Math.abs(ad(aimAng - a)) / 0.45);
        }
      }
      for (kk = 0; kk < nTH; kk++) {
        var dmin = Math.sqrt(HB[kk]);
        if (dmin < 36) {
          var sev = cl((36 - dmin) / 14, 0, 1);
          var ht = HT[kk];
          var wt = ht < 0.45 ? 1 : Math.max(0.45, 1 - (ht - 0.45) * 1.1);
          cost += 9 * bulW * TH[kk].w * sev * wt;
        }
      }
      if (!aim1) {
        var er = Math.abs(ad(aimAng - a));
        cost += 0.5 * Wa * Math.min(1, Math.max(0, er - TR * (tcool - HZ)) / 0.45);
      }
      cost += Wm * len(vx - Vdx, vy - Vdy) / MAXV;
      return cost;
    };

    var mvAng = Math.atan2(Vdy - me.vy, Vdx - me.vx);
    var heads = [aimAng, mvAng];
    if (M.ph != null) heads.push(M.ph);
    var topI = -1, topV = 1e18;
    for (i = 0; i < nTH; i++) if (TH[i].w === 1 && TH[i].pr < topV) { topV = TH[i].pr; topI = i; }
    if (topI >= 0) {
      var ba = Math.atan2(TH[topI].vy, TH[topI].vx);
      heads.push(ba + PI / 2, ba - PI / 2);
    }
    heads.push(mvAng + PI, me.angle, me.angle + 0.6, me.angle - 0.6,
      me.angle + 1.3, me.angle - 1.3, me.angle + 2.1, me.angle - 2.1, me.angle + PI);
    var thrs = [1, 0.5, 0, -0.5];
    var d1s = [0.15, 0.4, HZ + 0.1];
    var bestC = 1e18, bTh = aimAng, bThr = 0;
    for (i = 0; i < heads.length; i++) {
      if (i > 1 && Date.now() - T0 > 9) break;
      for (j = 0; j < thrs.length; j++) {
        for (k = 0; k < d1s.length; k++) {
          var c = sim(heads[i], thrs[j], d1s[k]);
          if (M.ph != null && Math.abs(ad(heads[i] - M.ph)) < 0.25 && thrs[j] === M.pthr) c -= 0.25;
          if (c < bestC) { bestC = c; bTh = heads[i]; bThr = thrs[j]; }
        }
      }
    }

    var turn = cl(ad(bTh - me.angle) / (TR * 0.05), -1, 1);
    var thrust = bThr;
    var postA = me.angle + turn * TR * 0.05;

    // ---------- fire decision (any enemy) ----------
    var fire = false;
    for (i = 0; i < enemies.length && !fire; i++) {
      e = enemies[i];
      var Lf = lead(e, noseX, noseY, me.vx, me.vy, true);
      if (Lf.t > BL - 0.06) continue;
      var e1 = Math.abs(ad(Lf.ang - me.angle)), e2 = Math.abs(ad(Lf.ang - postA));
      if (e1 > 1.2 && e2 > 1.2) continue;
      var m1 = Lf.d * Math.sin(Math.min(e1, 1.5)), m2 = Lf.d * Math.sin(Math.min(e2, 1.5));
      var tol = 13 + (Lf.d < 170 ? 5 : 0);
      if (m1 + m2 < 2 * tol && Math.max(m1, m2) < 1.6 * tol) fire = true;
    }

    M.ph = bTh; M.pthr = bThr;
    M.pv = { vx: me.vx, vy: me.vy, a: me.angle, thr: thrust, hp: me.hp };
    M.lt = t;
    return { turn: turn, thrust: thrust, fire: fire };
  } catch (err) {
    // fallback: face nearest enemy, keep moving, shoot
    var n = null, nd = 1e9;
    for (var z = 0; z < enemies.length; z++) {
      var ddz = Math.hypot(enemies[z].x - me.x, enemies[z].y - me.y);
      if (ddz < nd) { nd = ddz; n = enemies[z]; }
    }
    if (!n) return { turn: 0, thrust: 0, fire: false };
    var ang = Math.atan2(n.y - me.y, n.x - me.x);
    var df = Math.atan2(Math.sin(ang - me.angle), Math.cos(ang - me.angle));
    M.lt = state.time;
    return { turn: Math.max(-1, Math.min(1, df * 4)), thrust: nd > 250 ? 0.8 : -0.3, fire: Math.abs(df) < 0.12 };
  }
}
