function think(state) {
  const fallback = { turn: 0, thrust: 0, fire: false };
  try {
    if (!state || !state.me) return fallback;

    const me = state.me;
    const rules = state.rules || {
      maxSpeed: 230,
      bulletSpeed: 560,
      bulletLife: 1.5,
      cooldown: 0.4,
      damage: 9,
      shipRadius: 16,
      turnRate: 3.4
    };
    const arena = state.arena || { radius: 520, shrinking: false, finalRadius: 130 };
    const enemies = Array.isArray(state.enemies) ? state.enemies : [];
    const bullets = Array.isArray(state.bullets) ? state.bullets : [];
    const mem = state.memory && typeof state.memory === "object" ? state.memory : {};

    if (typeof mem.strafeDir !== "number") {
      mem.strafeDir = Math.random() < 0.5 ? -1 : 1;
      mem.lastSwitch = state.time || 0;
    }
    if ((state.time || 0) - mem.lastSwitch > 2.2 + Math.random() * 1.5) {
      mem.strafeDir *= -1;
      mem.lastSwitch = state.time || 0;
    }

    const normAngle = (a) => {
      while (a > Math.PI) a -= Math.PI * 2;
      while (a < -Math.PI) a += Math.PI * 2;
      return a;
    };

    const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

    const distFromCenter = Math.hypot(me.x, me.y);
    const safeMargin = arena.shrinking ? 75 : 55;
    const safeRadius = Math.max(40, (arena.radius || 520) - safeMargin);
    const inDangerZone = distFromCenter > safeRadius;

    // Pick highest-priority target: balance proximity and low HP
    let target = null;
    let bestScore = Infinity;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e || e.hp <= 0) continue;
      const d = Math.hypot(e.x - me.x, e.y - me.y);
      const score = d * 0.75 + e.hp * 1.4;
      if (score < bestScore) {
        bestScore = score;
        target = e;
      }
    }

    // Bullet threat assessment
    let dodgeVecX = 0;
    let dodgeVecY = 0;
    let threatDetected = false;
    const dangerDist = rules.shipRadius * 2.6;

    for (let i = 0; i < bullets.length; i++) {
      const b = bullets[i];
      if (!b || b.mine) continue;
      const dx = me.x - b.x;
      const dy = me.y - b.y;
      const bSpeed = Math.hypot(b.vx, b.vy) || rules.bulletSpeed;
      const relVx = b.vx - me.vx;
      const relVy = b.vy - me.vy;
      const relSpeedSq = relVx * relVx + relVy * relVy;
      if (relSpeedSq < 1e-4) continue;

      // Time of closest approach
      const tClosest = clamp(-(dx * relVx + dy * relVy) / relSpeedSq, 0, rules.bulletLife);
      const cx = b.x + relVx * tClosest;
      const cy = b.y + relVy * tClosest;
      const missDist = Math.hypot(me.x - cx, me.y - cy);
      const curDist = Math.hypot(dx, dy);

      if (missDist < dangerDist && curDist < bSpeed * 0.85) {
        threatDetected = true;
        // Perpendicular push away from bullet trajectory
        const perpX = -b.vy / bSpeed;
        const perpY = b.vx / bSpeed;
        const side = (me.x - b.x) * perpX + (me.y - b.y) * perpY >= 0 ? 1 : -1;
        const urgency = 1 - clamp(tClosest / 0.8, 0, 1);
        dodgeVecX += perpX * side * (1 + urgency);
        dodgeVecY += perpY * side * (1 + urgency);
      }
    }

    let aimAngle = me.angle;
    let targetDist = 240;
    let canShoot = false;

    if (target) {
      targetDist = Math.hypot(target.x - me.x, target.y - me.y);
      let tFlight = targetDist / rules.bulletSpeed;
      let aimX = target.x + (target.vx || 0) * tFlight;
      let aimY = target.y + (target.vy || 0) * tFlight;
      tFlight = Math.hypot(aimX - me.x, aimY - me.y) / rules.bulletSpeed;
      aimX = target.x + (target.vx || 0) * tFlight;
      aimY = target.y + (target.vy || 0) * tFlight;

      aimAngle = Math.atan2(aimY - me.y, aimX - me.x);
      const aimError = Math.abs(normAngle(aimAngle - me.angle));
      const maxAimError = clamp(0.18 - targetDist * 0.00015, 0.05, 0.18);
      canShoot = (me.cooldown || 0) <= 0.02 && aimError <= maxAimError && targetDist < 720;
    }

    // Desired movement vector
    let moveX = 0;
    let moveY = 0;

    if (inDangerZone) {
      const toCenterX = -me.x / (distFromCenter || 1);
      const toCenterY = -me.y / (distFromCenter || 1);
      const urgency = clamp((distFromCenter - safeRadius) / 60 + 0.6, 0.6, 1.8);
      moveX += toCenterX * urgency;
      moveY += toCenterY * urgency;
    }

    if (threatDetected) {
      const dMag = Math.hypot(dodgeVecX, dodgeVecY) || 1;
      moveX += (dodgeVecX / dMag) * 1.35;
      moveY += (dodgeVecY / dMag) * 1.35;
    }

    if (target && !inDangerZone) {
      const dx = target.x - me.x;
      const dy = target.y - me.y;
      const d = targetDist || 1;
      const ux = dx / d;
      const uy = dy / d;
      // Tangent strafe vector
      const tx = -uy * mem.strafeDir;
      const ty = ux * mem.strafeDir;

      const idealRange = 220;
      const radialBias = clamp((d - idealRange) / 140, -0.75, 0.75);

      moveX += tx * 0.95 + ux * radialBias;
      moveY += ty * 0.95 + uy * radialBias;
    } else if (!target && !inDangerZone) {
      // Patrol gently inward/orbit
      const angleToCenter = Math.atan2(-me.y, -me.x) + 0.5 * mem.strafeDir;
      moveX += Math.cos(angleToCenter) * 0.6;
      moveY += Math.sin(angleToCenter) * 0.6;
    }

    const moveMag = Math.hypot(moveX, moveY);
    let desiredHeading = aimAngle;
    let thrust = 0.4;

    if (moveMag > 0.05) {
      const moveAngle = Math.atan2(moveY, moveX);
      const headingDiff = Math.abs(normAngle(moveAngle - aimAngle));

      // If we have a clear shot and are reasonably aligned with aim, face aim and use forward/reverse thrust
      if (target && headingDiff < 1.15 && !inDangerZone) {
        desiredHeading = aimAngle;
        const fwdDot = Math.cos(moveAngle - me.angle);
        thrust = clamp(fwdDot * moveMag, -0.5, 1);
      } else {
        desiredHeading = moveAngle;
        const turnDiff = Math.abs(normAngle(desiredHeading - me.angle));
        thrust = turnDiff < 1.2 ? clamp(moveMag, 0.2, 1) : 0.25;
      }
    }

    // Prevent overshooting into the shrinking ring wall
    const speed = Math.hypot(me.vx || 0, me.vy || 0);
    const predX = me.x + (me.vx || 0) * 0.35;
    const predY = me.y + (me.vy || 0) * 0.35;
    if (Math.hypot(predX, predY) > (arena.radius || 520) - rules.shipRadius - 12 && speed > 40) {
      const awayCenterAngle = Math.atan2(-me.y, -me.x);
      desiredHeading = awayCenterAngle;
      thrust = 1;
    }

    const angleDiff = normAngle(desiredHeading - me.angle);
    const maxStep = (rules.turnRate || 3.4) * 0.05;
    const turn = clamp(angleDiff / Math.max(maxStep, 1e-4), -1, 1);

    return {
      turn,
      thrust: clamp(thrust, -0.5, 1),
      fire: Boolean(canShoot)
    };
  } catch (e) {
    return fallback;
  }
}