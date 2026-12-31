// The opposing skip: reads the house, calls the shot, and lives with a human
// amount of error. It plans in the open (draw, guard, takeout) and uses the
// same physics the game does to pick its weight.

import { ICE, SHEET, weightForDistance } from './config.js';
import { distanceToTee, inHouse, predictStop } from './physics.js';

function housePicture(stones, aiTeam) {
  const live = stones
    .filter((s) => !s.out && inHouse(s))
    .sort((a, b) => distanceToTee(a) - distanceToTee(b));
  const mine = live.filter((s) => s.team === aiTeam);
  const theirs = live.filter((s) => s.team !== aiTeam);
  const guards = stones.filter(
    (s) => !s.out && !inHouse(s) && s.x > SHEET.hogFarX && s.x < SHEET.teeX - SHEET.houseR - 0.1,
  );
  return { live, mine, theirs, guards };
}

// The pace a stone needs at release to arrive at (x, y) still carrying
// `arriveSpeed` when it gets there.
function releaseSpeed(fromX, toX, arriveSpeed) {
  const travel = Math.max(0, toX - fromX);
  return Math.sqrt(arriveSpeed * arriveSpeed + 2 * ICE.friction * travel);
}

export function planAiShot(stones, aiTeam, rng, stonesLeftAfter) {
  const { mine, theirs, guards } = housePicture(stones, aiTeam);
  const shotStone = [...mine, ...theirs].sort((a, b) => distanceToTee(a) - distanceToTee(b))[0];
  const plan = { kind: 'draw', targetX: SHEET.teeX, targetY: 0, speed: 0, spin: 0 };

  const guardOn = (stone) =>
    guards.some((g) => Math.abs(g.y - stone.y) < 0.75 && g.x < stone.x && stone.x - g.x < 3.4);

  if (theirs.length > 0 && (!shotStone || shotStone.team !== aiTeam)) {
    const victim = theirs[0];
    if (!guardOn(victim) && stonesLeftAfter <= 6) {
      // Takeout: through the victim, hard enough to spill both stones.
      plan.kind = 'takeout';
      plan.targetX = victim.x;
      plan.targetY = victim.y;
      plan.speed = releaseSpeed(SHEET.releaseX, victim.x, 3.1);
      plan.spin = 0;
    } else {
      // Draw round the guard, or freeze onto the shot stone.
      plan.kind = guardOn(victim) ? 'draw-round' : 'freeze';
      const side = victim.y <= 0 ? 1 : -1;
      plan.targetX = victim.x - 0.1;
      plan.targetY = victim.y + (plan.kind === 'draw-round' ? side * 0.35 : 0);
      plan.speed = weightForDistance(plan.targetX - SHEET.releaseX) * 1.01;
      plan.spin = plan.kind === 'draw-round' ? (side > 0 ? -1 : 1) : 0;
    }
  } else if (shotStone && shotStone.team === aiTeam && theirs.length > 0) {
    // Sitting shot with stones behind: guard it, on the centre line.
    plan.kind = 'guard';
    plan.targetX = SHEET.teeX - SHEET.houseR - 1.15;
    plan.targetY = shotStone.y * 0.55;
    plan.speed = weightForDistance(plan.targetX - SHEET.releaseX);
    plan.spin = 0;
  } else if (mine.length > 0 && theirs.length === 0 && stonesLeftAfter <= 3) {
    // Nothing against us late in the end: bury a second counter.
    plan.kind = 'draw';
    plan.targetX = SHEET.teeX - 0.55;
    plan.targetY = mine[0].y > 0 ? -0.5 : 0.5;
    plan.speed = weightForDistance(plan.targetX - SHEET.releaseX);
    plan.spin = plan.targetY > 0 ? 1 : -1;
  } else {
    // Open house: draw to the button, a little short rather than through.
    plan.kind = 'draw';
    plan.targetX = SHEET.teeX - 0.25;
    plan.targetY = rng.range(-0.3, 0.3);
    plan.speed = weightForDistance(plan.targetX - SHEET.releaseX) * 0.995;
    plan.spin = rng.pick([-1, 0, 1]);
  }

  // The skip is good, not perfect: noise on the call and on the line.
  plan.targetY += rng.gauss(0.13);
  plan.speed *= 1 + rng.gauss(0.045);
  plan.speed = Math.min(plan.speed, 6.4);
  return plan;
}

// While its stone runs, the AI sweeps when the stone is going to die short
// of the house on a draw, and leaves a takeout alone.
export function aiWantsSweep(stone, plan) {
  if (!stone.moving || plan.kind === 'takeout') return false;
  if (stone.x < SHEET.hogFarX - 4) return false;
  const stop = predictStop(stone, false, 12);
  return stop.x < plan.targetX - 0.55 && stop.x > SHEET.hogFarX - 2;
}
