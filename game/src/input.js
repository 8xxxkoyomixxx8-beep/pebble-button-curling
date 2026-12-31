// Mouse and keyboard: the mouse places the broom, A and D turn the handle,
// and the space bar (or a held pointer) is both the weight and the brushes.

import { SHEET } from './config.js';
import { PHASE, deliverPlayerStone } from './game.js';
import { toSheet } from './render.js';
import { unlockAudio } from './sound.js';

export function createInput(canvas, holder, hooks) {
  const input = {
    sweepHeld: false,
    stepBoost: false,
    pointerHeld: false,
    spaceHeld: false,
    mouse: { x: 0, y: 0 },
  };

  const aimFromEvent = (event) => {
    const rect = canvas.getBoundingClientRect();
    const px = (event.clientX - rect.left) * (canvas.width / rect.width);
    const py = (event.clientY - rect.top) * (canvas.height / rect.height);
    input.mouse = { x: px, y: py };
    const [mx, my] = toSheet(px, py);
    const match = holder.match;
    match.aim.x = Math.max(SHEET.hogFarX - 2.5, Math.min(SHEET.backX + 0.4, mx));
    match.aim.y = Math.max(-3.35, Math.min(3.35, my));
  };

  canvas.addEventListener('pointermove', aimFromEvent);

  canvas.addEventListener('pointerdown', (event) => {
    unlockAudio();
    aimFromEvent(event);
    input.pointerHeld = true;
    const match = holder.match;
    if (match.phase === PHASE.TITLE) hooks.start();
    else if (match.phase === PHASE.AIM && match.turn === 0) {
      match.phase = PHASE.CHARGING;
      match.charge = 0;
    }
    refreshSweep();
  });

  window.addEventListener('pointerup', () => {
    input.pointerHeld = false;
    const match = holder.match;
    if (match.phase === PHASE.CHARGING) deliverPlayerStone(match);
    refreshSweep();
  });

  const refreshSweep = () => {
    input.sweepHeld = input.spaceHeld || input.pointerHeld;
  };

  window.addEventListener('keydown', (event) => {
    const match = holder.match;
    if (event.repeat) return;
    unlockAudio();
    switch (event.code) {
      case 'Space':
        event.preventDefault();
        input.spaceHeld = true;
        if (match.phase === PHASE.TITLE) hooks.start();
        else if (match.phase === PHASE.AIM && match.turn === 0) {
          match.phase = PHASE.CHARGING;
          match.charge = 0;
        }
        refreshSweep();
        break;
      case 'KeyA':
      case 'ArrowLeft':
        match.spin = Math.max(-2, match.spin - 1);
        break;
      case 'KeyD':
      case 'ArrowRight':
        match.spin = Math.min(2, match.spin + 1);
        break;
      case 'KeyF':
        match.fastForward = !match.fastForward;
        break;
      case 'Enter':
        if (match.phase === PHASE.TITLE) hooks.start();
        break;
      case 'KeyR':
        if (match.phase === PHASE.MATCH_OVER) hooks.restart();
        break;
      default:
        break;
    }
  });

  window.addEventListener('keyup', (event) => {
    if (event.code === 'Space') {
      input.spaceHeld = false;
      const match = holder.match;
      if (match.phase === PHASE.CHARGING) deliverPlayerStone(match);
      refreshSweep();
    }
  });

  return input;
}
