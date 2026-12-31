// Stone physics: sliding friction, curl from rotation, sweeping, and the
// stone-on-stone hits that make curling curling. Stones are plain objects
// {x, y, vx, vy, spin, angle, team, moving, touched, out, swept}.

import { ICE, SHEET } from './config.js';

export function makeStone(team, x, y) {
  return {
    team, x, y,
    vx: 0, vy: 0,
    spin: 0, // -2..2, the handle's turn: sign gives the curl's direction
    angle: 0, // where the handle points, for the drawing
    moving: false,
    touched: false, // has met another stone: saves it from the hog-line rule
    out: false, // ruled out of play
    swept: false, // are the brushes on it this step
  };
}

export function speedOf(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

// One fixed step of one stone: friction, curl, then the move itself.
export function stepStone(stone, dt) {
  if (!stone.moving || stone.out) return;
  const speed = speedOf(stone);
  if (speed <= ICE.stopSpeed) {
    stone.vx = 0;
    stone.vy = 0;
    stone.moving = false;
    return;
  }
  const friction = ICE.friction * (stone.swept ? ICE.sweepFriction : 1);
  const curl = ICE.curlRate * stone.spin * Math.min(1, speed / 1.6) * (stone.swept ? ICE.sweepCurl : 1);
  // Curl bends the run sideways, against the velocity's left for a positive
  // (clockwise, from above) handle turn.
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;
  stone.vx += -uy * curl * dt;
  stone.vy += ux * curl * dt;
  const bent = speedOf(stone);
  const slowed = Math.max(0, speed - friction * dt);
  if (bent > 0) {
    stone.vx *= slowed / bent;
    stone.vy *= slowed / bent;
  }
  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;
  stone.angle += stone.spin * dt * 1.4;
  if (slowed <= ICE.stopSpeed) {
    stone.vx = 0;
    stone.vy = 0;
    stone.moving = false;
  }
}

// Stone on stone: equal masses, so the pace along the line of centres is
// swapped, less what the restitution keeps. Returns the hit's strength, or 0.
export function collideStones(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = SHEET.stoneR * 2;
  if (dist === 0 || dist >= minDist) return 0;
  const nx = dx / dist;
  const ny = dy / dist;
  const push = (minDist - dist) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel >= 0) { a.touched = true; b.touched = true; return 0; }
  const impulse = -(1 + ICE.restitution) * rel / 2;
  a.vx -= impulse * nx;
  a.vy -= impulse * ny;
  b.vx += impulse * nx;
  b.vy += impulse * ny;
  a.touched = true;
  b.touched = true;
  if (speedOf(a) > ICE.stopSpeed) a.moving = true;
  if (speedOf(b) > ICE.stopSpeed) b.moving = true;
  return Math.abs(rel);
}

// Step the whole sheet: substeps fine enough that fast takeouts cannot tunnel.
export function stepWorld(stones, dt, onHit) {
  const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / steps;
  for (let s = 0; s < steps; s++) {
    for (const stone of stones) stepStone(stone, h);
    for (let i = 0; i < stones.length; i++) {
      for (let j = i + 1; j < stones.length; j++) {
        const a = stones[i];
        const b = stones[j];
        if (a.out || b.out) continue;
        const strength = collideStones(a, b);
        if (strength > 0 && onHit) onHit(strength, (a.x + b.x) / 2, (a.y + b.y) / 2);
      }
    }
    for (const stone of stones) {
      if (stone.out) continue;
      if (stone.x > SHEET.backX + SHEET.stoneR || Math.abs(stone.y) > SHEET.halfWidth + SHEET.stoneR) {
        stone.out = true;
        stone.moving = false;
        stone.vx = 0;
        stone.vy = 0;
      }
    }
  }
}

export function anyMoving(stones) {
  return stones.some((s) => s.moving && !s.out);
}

// Where would this stone stop, left alone? A cheap forward run of the stone
// by itself, used by the AI's sweeping and by the aiming arc.
export function predictStop(stone, swept, seconds = 30) {
  const ghost = { ...stone, swept, moving: true };
  const path = [{ x: ghost.x, y: ghost.y }];
  const dt = 1 / 60;
  let t = 0;
  while (ghost.moving && t < seconds) {
    stepStone(ghost, dt);
    t += dt;
    if (Math.round(t * 60) % 6 === 0) path.push({ x: ghost.x, y: ghost.y });
  }
  path.push({ x: ghost.x, y: ghost.y });
  return { x: ghost.x, y: ghost.y, path };
}

// The hog-line and boundary rules, applied once everything has settled.
export function settleStones(stones) {
  for (const stone of stones) {
    if (stone.out) continue;
    const shortOfHog = stone.x + SHEET.stoneR < SHEET.hogFarX;
    if (shortOfHog && !stone.touched) stone.out = true;
  }
}

export function distanceToTee(stone) {
  return Math.hypot(stone.x - SHEET.teeX, stone.y);
}

export function inHouse(stone) {
  return !stone.out && distanceToTee(stone) <= SHEET.houseR + SHEET.stoneR;
}

// Score the house: the stones of one team, nearest first, up to the other
// team's nearest. Returns {team, points} or null for a blank end.
export function scoreHouse(stones) {
  const live = stones.filter((s) => inHouse(s)).sort((a, b) => distanceToTee(a) - distanceToTee(b));
  if (live.length === 0) return null;
  const winner = live[0].team;
  const bestOther = live.find((s) => s.team !== winner);
  const limit = bestOther ? distanceToTee(bestOther) : Infinity;
  const points = live.filter((s) => s.team === winner && distanceToTee(s) < limit).length;
  return { team: winner, points };
}
