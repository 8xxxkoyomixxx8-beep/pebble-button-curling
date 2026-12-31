// Pebble & Button Curling: boot, the frame loop, and the staged scenes the
// screenshots are taken from (?shot=start|play|end, the maker's own camera).
// A staged scene is the real game state, set up and rendered by the same
// code a player plays — never a picture pasted in.

import { SHEET } from './config.js';
import { PHASE, createMatch, startMatch, updateMatch } from './game.js';
import { makeStone } from './physics.js';
import { makeRng } from './random.js';
import { render } from './render.js';
import { createInput } from './input.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 20261228) >>> 0;

const holder = { match: createMatch(makeRng(seed)) };
const input = createInput(canvas, holder, {
  start: () => startMatch(holder.match),
  restart: () => {
    holder.match = createMatch(makeRng((seed ^ (Date.now() & 0xffff)) >>> 0));
    holder.match.phase = PHASE.AIM;
    holder.match.turn = 0;
    holder.match.hammer = 0;
  },
});

function restingStone(team, x, y) {
  const stone = makeStone(team, x, y);
  stone.touched = true;
  return stone;
}

function stageStart(match) {
  match.stones = [
    restingStone(0, SHEET.teeX - 0.4, 0.35),
    restingStone(1, SHEET.teeX + 0.5, -0.6),
    restingStone(0, SHEET.teeX - 1.9, -1.4),
  ];
  match.phase = PHASE.TITLE;
}

function stagePlay(match) {
  match.endIndex = 1;
  match.scores = [[2, 0]];
  match.hammer = 1;
  match.thrown = [5, 4];
  match.turn = 0;
  match.stones = [
    restingStone(0, SHEET.teeX - 0.3, 0.3),
    restingStone(0, SHEET.teeX + 0.75, -0.55),
    restingStone(1, SHEET.teeX + 0.1, 0.95),
    restingStone(1, SHEET.teeX - 1.15, -0.2),
    restingStone(1, SHEET.teeX - 3.1, 1.7),
    restingStone(0, SHEET.teeX - 4.6, -1.9),
  ];
  const runner = makeStone(0, 25.1, 0.55);
  runner.vx = 2.9;
  runner.vy = -0.12;
  runner.spin = 1;
  runner.moving = true;
  runner.swept = true;
  match.stones.push(runner);
  match.current = runner;
  match.phase = PHASE.SLIDING;
  for (let i = 0; i < 30; i++) {
    match.trail.push({
      x: runner.x - 0.4 - i * 0.38,
      y: runner.y + Math.sin(i * 1.7) * 0.3 + (i % 3) * 0.09,
      life: 0.85 + (i % 5) * 0.14,
      team: 0,
    });
  }
  match.message = 'Your stone is running and the brushes are on it — sweeping bends the line and holds the weight.';
}

function stageEnd(match) {
  match.endIndex = 4;
  match.scores = [[2, 0], [0, 1], [1, 2], [2, 1]];
  match.winner = 0;
  match.hammer = 1;
  match.stones = [
    restingStone(0, SHEET.teeX - 0.2, 0.15),
    restingStone(1, SHEET.teeX + 0.6, -0.5),
    restingStone(0, SHEET.teeX - 1.3, 0.9),
    restingStone(1, SHEET.teeX + 1.5, 1.1),
  ];
  match.phase = PHASE.MATCH_OVER;
  match.message = 'Full time at the Pebble & Button rink.';
}

const shot = params.get('shot');
const staged = shot === 'start' || shot === 'play' || shot === 'end';
if (shot === 'start') stageStart(holder.match);
if (shot === 'play') stagePlay(holder.match);
if (shot === 'end') stageEnd(holder.match);

const status = document.getElementById('status');
let lastStatus = '';
function announce() {
  const match = holder.match;
  const text = `${match.phase}, end ${match.endIndex + 1}, ${match.message}`;
  if (text !== lastStatus) {
    lastStatus = text;
    status.textContent = text;
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!staged) updateMatch(holder.match, dt, input);
  render(ctx, holder.match, now / 1000);
  announce();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A handle for the maker's own play-testing: the live match, nothing more.
window.__curling = holder;
