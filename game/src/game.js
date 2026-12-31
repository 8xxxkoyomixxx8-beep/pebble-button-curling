// The match itself: ends, turns, hammer, scoring, and the clock that steps
// the physics. Rendering and input live elsewhere; this file is the rules
// of the contest and nothing else.

import { MATCH, SHEET, THROW } from './config.js';
import { anyMoving, makeStone, scoreHouse, settleStones, stepWorld } from './physics.js';
import { aiWantsSweep, planAiShot } from './ai.js';
import { playEndChime, playHit, playRelease, setRumble } from './sound.js';

export const PHASE = {
  TITLE: 'title',
  AIM: 'aim',
  CHARGING: 'charging',
  SLIDING: 'sliding',
  AI_WAIT: 'aiWait',
  END_SPLASH: 'endSplash',
  MATCH_OVER: 'matchOver',
};

export function createMatch(rng) {
  const match = {
    rng,
    phase: PHASE.TITLE,
    endIndex: 0,
    scores: [], // one [you, cpu] pair per finished end
    hammer: rng.pick([0, 1]), // team index that throws the last stone
    stones: [],
    thrown: [0, 0],
    turn: 0,
    current: null,
    currentPlan: null,
    aim: { x: SHEET.teeX, y: 0 },
    spin: 1,
    charge: 0,
    fastForward: false,
    trail: [],
    message: '',
    lastEnd: null, // {team, points} or {blank: true}
    winner: null,
    timer: 0,
    stonesDelivered: 0,
  };
  match.turn = 1 - match.hammer;
  match.message = match.hammer === 0
    ? 'You hold the hammer in end 1. The CPU throws first.'
    : 'The CPU holds the hammer in end 1. Your stone first.';
  return match;
}

export function stonesLeft(match, team) {
  return MATCH.stonesPerTeam - match.thrown[team];
}

export function totalScore(match, team) {
  return match.scores.reduce((sum, end) => sum + (end ? end[team] : 0), 0);
}

function deliver(match, team, targetX, targetY, speed, spin) {
  const stone = makeStone(team, SHEET.releaseX, 0);
  const dx = targetX - SHEET.releaseX;
  const dy = targetY;
  const len = Math.hypot(dx, dy) || 1;
  stone.vx = (dx / len) * speed;
  stone.vy = (dy / len) * speed;
  stone.spin = spin;
  stone.moving = true;
  match.stones.push(stone);
  match.thrown[team] += 1;
  match.stonesDelivered += 1;
  match.current = stone;
  match.phase = PHASE.SLIDING;
  playRelease();
  return stone;
}

export function deliverPlayerStone(match) {
  const speed = THROW.minSpeed + match.charge * (THROW.maxSpeed - THROW.minSpeed);
  match.currentPlan = null;
  deliver(match, 0, match.aim.x, match.aim.y, speed, match.spin);
  match.charge = 0;
}

function deliverAiStone(match) {
  const left = stonesLeft(match, 1) - 1;
  const plan = planAiShot(match.stones, 1, match.rng, left);
  match.currentPlan = plan;
  deliver(match, 1, plan.targetX, plan.targetY, plan.speed, plan.spin);
  match.message = `CPU calls the ${plan.kind}.`;
}

function finishSlide(match) {
  settleStones(match.stones);
  match.stones = match.stones.filter((s) => !s.out);
  match.current = null;
  match.currentPlan = null;
  setRumble(0);
  if (match.thrown[0] >= MATCH.stonesPerTeam && match.thrown[1] >= MATCH.stonesPerTeam) {
    finishEnd(match);
    return;
  }
  match.turn = 1 - match.turn;
  if (match.turn === 0) {
    match.phase = PHASE.AIM;
    match.message = 'Your stone. Aim with the mouse, hold SPACE to charge, release to throw.';
  } else {
    match.phase = PHASE.AI_WAIT;
    match.timer = 0.9;
  }
}

function finishEnd(match) {
  const result = scoreHouse(match.stones);
  if (result) {
    const pair = [0, 0];
    pair[result.team] = result.points;
    match.scores[match.endIndex] = pair;
    match.lastEnd = { team: result.team, points: result.points };
    match.hammer = 1 - result.team; // the team that was scored on takes the hammer
    match.message = result.points === 1
      ? `${result.team === 0 ? 'You score' : 'CPU scores'} 1 in end ${match.endIndex + 1}.`
      : `${result.team === 0 ? 'You score' : 'CPU scores'} ${result.points} in end ${match.endIndex + 1}!`;
  } else {
    match.scores[match.endIndex] = [0, 0];
    match.lastEnd = { blank: true };
    match.message = `End ${match.endIndex + 1} is blank. The hammer stays put.`;
  }
  match.endIndex += 1;
  const you = totalScore(match, 0);
  const cpu = totalScore(match, 1);
  if (match.endIndex >= MATCH.ends && you !== cpu) {
    match.winner = you > cpu ? 0 : 1;
    match.phase = PHASE.MATCH_OVER;
    playEndChime(match.winner === 0);
  } else {
    if (match.endIndex >= MATCH.ends) match.message += ' Tied — an extra end decides it.';
    match.phase = PHASE.END_SPLASH;
    match.timer = 3.0;
  }
}

function startNextEnd(match) {
  match.stones = [];
  match.thrown = [0, 0];
  match.turn = 1 - match.hammer;
  match.lastEnd = null;
  if (match.turn === 0) {
    match.phase = PHASE.AIM;
    match.message = `End ${match.endIndex + 1}. Your stone first — ${match.hammer === 0 ? 'you hold the hammer.' : 'CPU holds the hammer.'}`;
  } else {
    match.phase = PHASE.AI_WAIT;
    match.timer = 0.9;
    match.message = `End ${match.endIndex + 1}. CPU opens — ${match.hammer === 1 ? 'it holds the hammer.' : 'you hold the hammer.'}`;
  }
}

export function startMatch(match) {
  match.phase = match.turn === 0 ? PHASE.AIM : PHASE.AI_WAIT;
  match.timer = 0.9;
}

// dt is real seconds; the sheet runs a little faster than life so an end
// does not take all afternoon, and faster still for the CPU's stones.
export function updateMatch(match, dt, input) {
  for (const p of match.trail) p.life -= dt;
  match.trail = match.trail.filter((p) => p.life > 0);

  if (match.phase === PHASE.CHARGING) {
    match.charge = Math.min(1, match.charge + dt / THROW.chargeSeconds);
    return;
  }
  if (match.phase === PHASE.AI_WAIT) {
    match.timer -= dt;
    if (match.timer <= 0) deliverAiStone(match);
    return;
  }
  if (match.phase === PHASE.END_SPLASH) {
    match.timer -= dt;
    if (match.timer <= 0) startNextEnd(match);
    return;
  }
  if (match.phase !== PHASE.SLIDING || !match.current) return;

  const stone = match.current;
  const base = stone.team === 0 ? 1.5 : 2.6;
  const scale = base * (match.fastForward ? 3 : 1) * (input.stepBoost ? 2 : 1);
  stone.swept = stone.team === 0 ? input.sweepHeld : aiWantsSweep(stone, match.currentPlan ?? { kind: 'draw', targetX: SHEET.teeX });
  if (stone.swept && stone.moving) {
    for (let i = 0; i < 3; i++) {
      match.trail.push({
        x: stone.x + 0.35 + Math.random() * 0.25,
        y: stone.y + (Math.random() - 0.5) * 0.75,
        life: 1.15 + Math.random() * 0.6,
        team: stone.team,
      });
    }
  }
  stepWorld(match.stones, dt * scale, (strength) => playHit(strength));
  setRumble(stone.moving ? Math.hypot(stone.vx, stone.vy) : 0);
  if (!anyMoving(match.stones)) finishSlide(match);
}
