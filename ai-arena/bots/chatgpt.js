function think(state) {
  const { me, enemies, bullets, arena, rules, time, memory } = state;
  if (!enemies.length) return { turn: 0, thrust: 0, fire: false };

  const tau = 2 * Math.PI;
  const dt = 0.05;
  const steps = 12;
  const maxSpeed = rules.maxSpeed;
  const bulletSpeed = rules.bulletSpeed;
  const shipRadius = rules.shipRadius;
  const nose = shipRadius + 2;
  const turnStep = rules.turnRate * dt;
  const radius = Math.hypot(me.x, me.y);
  const speed = Math.hypot(me.vx, me.vy);
  const last = memory.last;
  const oldTracks = memory.tracks || [];
  const tracks = [];
  let target;
  let bestTarget = Infinity;
  let maxEnemyHp = 0;

  for (const enemy of enemies) {
    let old;
    for (const track of oldTracks) {
      if (track.id === enemy.id) {
        old = track;
        break;
      }
    }
    const continuous = old && last && time - last.time > 0 && time - last.time < 0.11;
    const elapsed = continuous ? time - last.time : dt;
    const ax = continuous ? Math.max(-480, Math.min(480, (enemy.vx - old.vx) / elapsed)) : 0;
    const ay = continuous ? Math.max(-480, Math.min(480, (enemy.vy - old.vy) / elapsed)) : 0;
    const track = {
      id: enemy.id, x: enemy.x, y: enemy.y, vx: enemy.vx, vy: enemy.vy,
      ax: continuous ? old.ax * 0.72 + ax * 0.28 : 0,
      ay: continuous ? old.ay * 0.72 + ay * 0.28 : 0,
      angle: enemy.angle, hp: enemy.hp, distance: Math.hypot(enemy.x - me.x, enemy.y - me.y)
    };
    tracks.push(track);
    maxEnemyHp = Math.max(maxEnemyHp, track.hp);
    let bearing = Math.atan2(track.y - me.y, track.x - me.x) - me.angle;
    bearing -= tau * Math.round(bearing / tau);
    const score = track.distance + 38 * Math.abs(bearing) + 0.85 * track.hp
      - (track.id === memory.target ? 22 : 0) - (track.hp <= rules.damage ? 25 : 0);
    if (score < bestTarget) {
      bestTarget = score;
      target = track;
    }
  }

  // Fit acceleration and drag from observed changes in velocity.
  let fit = memory.fit;
  if (!fit) fit = [14000, 0, 0.004, 13860, 1.28];
  if (last && time - last.time > 0.025 && time - last.time < 0.085
      && speed < maxSpeed - 1 && radius < 493 && last.radius < 493
      && Math.hypot(me.vx - last.vx, me.vy - last.vy) < 60) {
    const impulse = last.thrust * (time - last.time);
    const ux = impulse * Math.cos(me.angle);
    const uy = impulse * Math.sin(me.angle);
    const expectedX = last.vx * 0.99 + ux * 320;
    const expectedY = last.vy * 0.99 + uy * 320;
    if (Math.hypot(me.vx - expectedX, me.vy - expectedY) < 42) {
      fit[0] = 0.94 * fit[0] + last.vx * last.vx + last.vy * last.vy;
      fit[1] = 0.94 * fit[1] + last.vx * ux + last.vy * uy;
      fit[2] = 0.94 * fit[2] + ux * ux + uy * uy;
      fit[3] = 0.94 * fit[3] + last.vx * me.vx + last.vy * me.vy;
      fit[4] = 0.94 * fit[4] + ux * me.vx + uy * me.vy;
    }
  }
  memory.fit = fit;
  const [aa, ab, bb, av, bv] = fit;
  const determinant = aa * bb - ab * ab;
  const drag = determinant > 0.001 ? Math.max(0.82, Math.min(1.015, (av * bb - bv * ab) / determinant)) : 0.99;
  const acceleration = determinant > 0.001 ? Math.max(70, Math.min(850, (aa * bv - ab * av) / determinant)) : 320;

  // Use fresh shots to estimate firing order and inherited velocity.
  let inheritance = memory.inheritance || 0;
  let firingOrder = memory.firingOrder || 0;
  if (last && last.fire && me.cooldown > last.cooldown + 0.12) {
    let bestError = Infinity;
    let order = 0;
    let fraction = 0;
    for (const bullet of bullets) {
      if (!bullet.mine || Math.hypot(bullet.x - me.x, bullet.y - me.y) > 65) continue;
      for (let postTurn = 0; postTurn <= 1; postTurn++) {
        const pose = postTurn ? me : last;
        const dx = bullet.vx - bulletSpeed * Math.cos(pose.angle);
        const dy = bullet.vy - bulletSpeed * Math.sin(pose.angle);
        const carrierSquared = pose.vx * pose.vx + pose.vy * pose.vy;
        const inherited = carrierSquared > 400
          ? Math.max(0, Math.min(1.2, (dx * pose.vx + dy * pose.vy) / carrierSquared)) : inheritance;
        const error = Math.hypot(dx - inherited * pose.vx, dy - inherited * pose.vy)
          + 0.1 * Math.abs(inherited - inheritance);
        if (error < bestError) {
          bestError = error;
          fraction = inherited;
          order = postTurn ? 1 : -1;
        }
      }
    }
    if (bestError < 17) {
      inheritance = 0.35 * inheritance + 0.65 * fraction;
      let turned = me.angle - last.angle;
      turned -= tau * Math.round(turned / tau);
      if (Math.abs(turned) > 0.025) firingOrder = 0.64 * firingOrder + 0.36 * order;
    }
  }
  memory.inheritance = inheritance;
  memory.firingOrder = firingOrder;

  const incoming = [];
  for (const bullet of bullets) {
    if (bullet.mine) continue;
    const dx = bullet.x - me.x;
    const dy = bullet.y - me.y;
    const dvx = bullet.vx - me.vx;
    const dvy = bullet.vy - me.vy;
    const nearest = Math.max(0, Math.min(steps * dt, -(dx * dvx + dy * dvy) / (dvx * dvx + dvy * dvy + 1)));
    const clearance = 65 + Math.min(2 * maxSpeed * nearest, 0.5 * (acceleration + 165) * nearest * nearest);
    const nearX = dx + dvx * nearest;
    const nearY = dy + dvy * nearest;
    if (nearX * nearX + nearY * nearY <= clearance * clearance) incoming.push(bullet);
  }

  const safe = [];
  const targetOffsets = [];
  for (let step = 0; step <= steps; step++) {
    const t = step * dt;
    const shrink = Math.max(0, time + t - 12) - Math.max(0, time - 12);
    const scheduled = 520 - Math.max(0, time + t - 12) * 13;
    safe.push(Math.max(arena.finalRadius, Math.min(arena.radius - shrink * 13, scheduled)));
    const curve = 0.39 * t * t / (1 + 1.9 * t);
    targetOffsets.push({
      x: target.x + target.vx * t + target.ax * curve,
      y: target.y + target.vy * t + target.ay * curve
    });
  }

  const lead = me.hp - maxEnemyHp;
  const late = Math.max(0, Math.min(1, (time - 44) / 12));
  const protect = late * Math.max(0, Math.min(1, lead / 14));
  const chase = late * Math.max(0, Math.min(1, -lead / 18));
  const crowd = enemies.length - 1;
  const preferredRange = 155 + 40 * crowd + 66 * protect - 55 * chase
    - (target.hp <= rules.damage ? 14 : 0);
  const tx = (target.x - me.x) / Math.max(1, target.distance);
  const ty = (target.y - me.y) / Math.max(1, target.distance);
  const rx = me.x / Math.max(1, radius);
  const ry = me.y / Math.max(1, radius);
  const closeness = Math.max(-170, Math.min(126, (target.distance - preferredRange) * 1.68));
  const tangentSpeed = maxSpeed * (0.83 - 0.14 * chase);
  const approachX = tx * closeness + 0.22 * target.vx;
  const approachY = ty * closeness + 0.22 * target.vy;
  const ringLimit = Math.max(-0.88 * maxSpeed, Math.min(maxSpeed, (safe[0] - shipRadius - radius) * 1.8
    - (safe[steps] < safe[0] ? 13 : 0)));
  const wallLimit = Math.max(-0.88 * maxSpeed, Math.min(ringLimit, (495 - radius) * 2.4));
  let side = memory.side || 1;
  const transverse = -ty * me.vx + tx * me.vy;
  const tangentRadial = -ty * rx + tx * ry;
  const plusOut = approachX * rx + approachY * ry + tangentRadial * tangentSpeed;
  const minusOut = approachX * rx + approachY * ry - tangentRadial * tangentSpeed;
  const plusCost = Math.max(0, plusOut - wallLimit) * 1.25 - transverse * 0.5 - (side === 1 ? 36 : 0);
  const minusCost = Math.max(0, minusOut - wallLimit) * 1.25 + transverse * 0.5 - (side === -1 ? 36 : 0);
  side = plusCost <= minusCost ? 1 : -1;
  let desiredX = approachX - side * ty * tangentSpeed;
  let desiredY = approachY + side * tx * tangentSpeed;
  const radialExcess = Math.max(0, desiredX * rx + desiredY * ry - wallLimit);
  desiredX -= radialExcess * rx;
  desiredY -= radialExcess * ry;
  const desiredSpeed = Math.hypot(desiredX, desiredY);
  if (desiredSpeed > maxSpeed) {
    desiredX *= maxSpeed / desiredSpeed;
    desiredY *= maxSpeed / desiredSpeed;
  }

  const headings = [me.angle];
  const direction = Math.atan2(desiredY - 0.64 * me.vy, desiredX - 0.64 * me.vx);
  headings.push(direction, direction + Math.PI);
  for (let i = 0; i < 16; i++) headings.push(me.angle + (i + 0.5) * tau / 16);
  for (const offset of [0, Math.min(7, Math.max(2, Math.ceil(me.cooldown / dt)))]) {
    const dx = targetOffsets[offset].x - me.x - me.vx * dt * offset;
    const dy = targetOffsets[offset].y - me.y - me.vy * dt * offset;
    const vx = target.vx - inheritance * me.vx;
    const vy = target.vy - inheritance * me.vy;
    const k = Math.max(1, bulletSpeed * bulletSpeed - vx * vx - vy * vy);
    const projection = dx * vx + dy * vy - nose * bulletSpeed;
    const flight = Math.max(0, (projection + Math.sqrt(Math.max(0,
      projection * projection + k * (dx * dx + dy * dy - nose * nose)))) / k);
    const future = offset * dt + flight;
    const curve = 0.39 * future * future / (1 + 1.9 * future);
    const oldCurve = 0.39 * (offset * dt) ** 2 / (1 + 1.9 * offset * dt);
    const bearing = Math.atan2(dy + vy * flight + target.ay * (curve - oldCurve),
      dx + vx * flight + target.ax * (curve - oldCurve));
    headings.push(bearing, bearing - 0.08, bearing + 0.08);
  }

  const closeTracks = [];
  for (const track of tracks) {
    if (track.distance >= 330) continue;
    track.gunX = Math.cos(track.angle);
    track.gunY = Math.sin(track.angle);
    closeTracks.push(track);
  }
  const closestBullet = new Float64Array(incoming.length);
  const bulletStep = new Float64Array(incoming.length);
  const fireStep = Math.max(1, Math.ceil((me.cooldown - 0.001) / dt));
  let best = Infinity;
  let turn = 0;
  let thrust = 0;
  let shotPose = me;
  const powers = [-0.5, 0, 0.52, 1];

  // Simulate each heading and throttle for 0.6 seconds.
  for (const heading of headings) {
    for (const power of powers) {
      let x = me.x;
      let y = me.y;
      let vx = me.vx;
      let vy = me.vy;
      let angle = me.angle;
      let firstPose;
      let firstTurn = 0;
      let score = 0;
      let ramCost = 0;
      let shotValue = 0;
      closestBullet.fill(Infinity);

      for (let step = 1; step <= steps; step++) {
        const t = step * dt;
        let delta = heading - angle;
        delta -= tau * Math.round(delta / tau);
        const advance = Math.max(-turnStep, Math.min(turnStep, delta));
        angle += advance;
        const headingX = Math.cos(angle);
        const headingY = Math.sin(angle);
        vx = drag * vx + headingX * acceleration * dt * power;
        vy = drag * vy + headingY * acceleration * dt * power;
        const speedSquared = vx * vx + vy * vy;
        if (speedSquared > maxSpeed * maxSpeed) {
          const scale = maxSpeed / Math.sqrt(speedSquared);
          vx *= scale;
          vy *= scale;
        }
        const moveX = vx * dt;
        const moveY = vy * dt;
        x += moveX;
        y += moveY;

        if (step === 1) {
          firstTurn = advance / turnStep;
          firstPose = { x, y, angle, vx, vy };
        }

        const r = Math.sqrt(x * x + y * y);
        const spill = r - safe[step];
        if (spill > -12) score += dt * (0.34 * (spill + 12) + (spill > 0 ? 13 : 0));
        if (r > 490) score += dt * (r - 490) * 0.84;
        if (step === 5 || step === steps) {
          const dvx = vx - desiredX;
          const dvy = vy - desiredY;
          score += (step === steps ? 4.8 : 2.0) * (dvx * dvx + dvy * dvy) / (maxSpeed * maxSpeed);
          const outward = (x * vx + y * vy) / Math.max(1, r);
          if (step === steps) score += 0.115 * Math.max(0, spill + 11 + 0.19 * Math.max(0, outward));
        }

        for (let i = 0; i < incoming.length; i++) {
          const bullet = incoming[i];
          const dx = x - bullet.x - bullet.vx * t;
          const dy = y - bullet.y - bullet.vy * t;
          const sx = moveX - bullet.vx * dt;
          const sy = moveY - bullet.vy * dt;
          const back = Math.max(0, Math.min(1, (dx * sx + dy * sy) / (sx * sx + sy * sy + 0.001)));
          const px = dx - sx * back;
          const py = dy - sy * back;
          const separation = px * px + py * py;
          if (separation < closestBullet[i]) {
            closestBullet[i] = separation;
            bulletStep[i] = step - back;
          }
        }

        if (step % 2 === 0) {
          for (const enemy of closeTracks) {
            const dx = x - enemy.x - enemy.vx * t;
            const dy = y - enemy.y - enemy.vy * t;
            const distanceSquared = dx * dx + dy * dy;
            if (distanceSquared < 61 * 61) {
              const cost = enemy.hp <= 4 && me.hp > 14 ? 3 : 12;
              ramCost = Math.max(ramCost, cost * Math.max(0, 1 - (Math.sqrt(distanceSquared) - 25) / 36));
            }
            if (step === 2 || step === 6 || step === 10) {
              if (distanceSquared < 240 * 240 && distanceSquared > 32 * 32) {
                const { gunX, gunY } = enemy;
                const ahead = dx * gunX + dy * gunY;
                const across = Math.abs((dx + vx * ahead / bulletSpeed) * gunY
                  - (dy + vy * ahead / bulletSpeed) * gunX);
                if (ahead > 0 && across < 58) score += (1 + 0.5 * protect) * (1 - across / 58) / 3;
              }
            }
          }
        }

        if (step >= fireStep && (step === fireStep || step % 2 === 0)) {
          const dx = targetOffsets[step].x - x;
          const dy = targetOffsets[step].y - y;
          const flightVx = target.vx - inheritance * vx;
          const flightVy = target.vy - inheritance * vy;
          const k = Math.max(1, bulletSpeed * bulletSpeed - flightVx * flightVx - flightVy * flightVy);
          const projection = dx * flightVx + dy * flightVy - bulletSpeed * nose;
          const flight = Math.max(0, (projection + Math.sqrt(Math.max(0,
            projection * projection + k * (dx * dx + dy * dy - nose * nose)))) / k);
          if (flight < rules.bulletLife) {
            const future = t + flight;
            const curve = 0.39 * (future * future / (1 + 1.9 * future) - t * t / (1 + 1.9 * t));
            const aimX = dx + flightVx * flight + target.ax * curve;
            const aimY = dy + flightVy * flight + target.ay * curve;
            if (aimX * headingX + aimY * headingY > 0) {
              const miss = Math.abs(aimX * headingY - aimY * headingX);
              const window = shipRadius * 2.55 + (nose + flight * bulletSpeed) * 0.085;
              const quality = Math.max(0, 1 - miss / window);
              const value = (10.4 + (target.hp <= rules.damage ? 3.0 : 0.0) + 3.2 * chase - 2.7 * protect)
                * quality * quality / (1 + 1.6 * flight + 2.35 * (t - dt));
              shotValue = Math.max(shotValue, value);
            }
          }
        }
      }

      for (let i = 0; i < incoming.length; i++) {
        if (closestBullet[i] >= 60 * 60) continue;
        const distance = Math.sqrt(closestBullet[i]);
        const clear = Math.max(0, distance - 0.72 * shipRadius);
        score += (26 + 6 * protect) / ((1 + clear * clear / 160) * (1 + 0.058 * bulletStep[i]));
      }
      score += ramCost - shotValue + 0.13 * Math.abs(firstTurn - (last ? last.turn : 0));
      if (score < best) {
        best = score;
        turn = firstTurn;
        thrust = power;
        shotPose = firstPose;
      }
    }
  }

  let fire = false;
  if (me.cooldown <= 0.001) {
    for (const enemy of tracks) {
      let preError = Infinity;
      let postError = Infinity;
      for (let post = 0; post <= 1; post++) {
        const pose = post ? shotPose : me;
        const t = post * dt;
        const curve = 0.39 * t * t / (1 + 1.9 * t);
        const dx = enemy.x + enemy.vx * t + enemy.ax * curve - pose.x;
        const dy = enemy.y + enemy.vy * t + enemy.ay * curve - pose.y;
        const vx = enemy.vx - inheritance * pose.vx;
        const vy = enemy.vy - inheritance * pose.vy;
        const k = Math.max(1, bulletSpeed * bulletSpeed - vx * vx - vy * vy);
        const projection = dx * vx + dy * vy - nose * bulletSpeed;
        let flight = Math.max(0, (projection + Math.sqrt(Math.max(0,
          projection * projection + k * (dx * dx + dy * dy - nose * nose)))) / k);
        let aimX = dx;
        let aimY = dy;
        for (let round = 0; round < 3; round++) {
          const future = t + flight;
          const correction = 0.39 * future * future / (1 + 1.9 * future) - curve;
          aimX = dx + vx * flight + enemy.ax * correction;
          aimY = dy + vy * flight + enemy.ay * correction;
          flight = Math.max(0, (Math.hypot(aimX, aimY) - nose) / bulletSpeed);
        }
        const ux = Math.cos(pose.angle);
        const uy = Math.sin(pose.angle);
        if (flight >= rules.bulletLife - 0.015 || aimX * ux + aimY * uy < 0) continue;
        const error = Math.abs(aimX * uy - aimY * ux);
        if (post) postError = error;
        else preError = error;
      }
      const tolerance = shipRadius * (enemy.distance < 90 ? 0.99 : 0.9);
      if ((firingOrder > 0.22 && postError < tolerance)
        || (firingOrder < -0.22 && preError < tolerance)
        || (Math.abs(firingOrder) <= 0.22 && (postError < tolerance || preError < tolerance * 0.66))) {
        fire = true;
        break;
      }
    }
  }

  memory.last = { x: me.x, y: me.y, angle: me.angle, vx: me.vx, vy: me.vy,
    cooldown: me.cooldown, radius, time, turn, thrust, fire };
  memory.tracks = tracks;
  memory.target = target.id;
  memory.side = side;
  return { turn, thrust, fire };
}