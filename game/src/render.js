// Everything the player sees: the sheet from above, the house, the stones,
// the brush trail, the scoreboard, and the screens before and after play.
// Canvas coordinates come from one mapping, so the game and its screenshots
// always agree about where a stone is.

import { MATCH, SHEET, TEAMS, THROW, weightForDistance, weightZones } from './config.js';
import { PHASE, stonesLeft, totalScore } from './game.js';
import { predictStop } from './physics.js';
import { makeRng } from './random.js';

export const VIEW = { w: 1248, h: 832, scale: 30, originX: 54, centreY: 279 };

export function toScreen(x, y) {
  return [VIEW.originX + (x + 1.2) * VIEW.scale, VIEW.centreY - y * VIEW.scale];
}

export function toSheet(px, py) {
  return [(px - VIEW.originX) / VIEW.scale - 1.2, (VIEW.centreY - py) / VIEW.scale];
}

// The pebble: a fixed spray of frost dots, made once from a fixed seed.
const pebble = (() => {
  const rng = makeRng(20261228);
  const dots = [];
  for (let i = 0; i < 1100; i++) {
    dots.push({ x: rng.range(-1.8, 35.6), y: rng.range(-3.65, 3.65), r: rng.range(0.5, 1.6), a: rng.range(0.04, 0.13) });
  }
  return dots;
})();

function circle(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawHouseRings(ctx, cx, cy, scale) {
  circle(ctx, cx, cy, SHEET.houseR * scale, '#2f62a8');
  circle(ctx, cx, cy, SHEET.ringMidR * scale, '#eef3f6');
  circle(ctx, cx, cy, SHEET.ringInR * scale, '#c0392b');
  circle(ctx, cx, cy, SHEET.buttonR * scale, '#eef3f6');
  circle(ctx, cx, cy, 0.09 * scale, '#2f62a8');
}

function drawSheet(ctx) {
  const [left] = toScreen(-1.8, 0);
  const [right] = toScreen(35.6, 0);
  const top = VIEW.centreY - SHEET.halfWidth * VIEW.scale - 14;
  const bottom = VIEW.centreY + SHEET.halfWidth * VIEW.scale + 14;
  // The arena floor and the sheet's wooden surround.
  ctx.fillStyle = '#0d1520';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = '#274b63';
  ctx.fillRect(left - 16, top - 16, right - left + 32, bottom - top + 32);
  const ice = ctx.createLinearGradient(0, top, 0, bottom);
  ice.addColorStop(0, '#cfe3ee');
  ice.addColorStop(0.5, '#eef7fb');
  ice.addColorStop(1, '#c8dfee');
  ctx.fillStyle = ice;
  ctx.fillRect(left, top, right - left, bottom - top);
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, right - left, bottom - top);
  ctx.clip();
  for (const d of pebble) {
    const [px, py] = toScreen(d.x, d.y);
    circle(ctx, px, py, d.r, `rgba(255,255,255,${d.a})`);
  }
  // Lines: centre, hogs, tee and back.
  ctx.strokeStyle = 'rgba(70,110,140,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(left, VIEW.centreY);
  ctx.lineTo(right, VIEW.centreY);
  ctx.stroke();
  const lineAt = (x, colour, width) => {
    const [px] = toScreen(x, 0);
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(px, top);
    ctx.lineTo(px, bottom);
    ctx.stroke();
  };
  lineAt(SHEET.nearHogX, '#c0392b', 5);
  lineAt(SHEET.hogFarX, '#c0392b', 5);
  lineAt(SHEET.teeX, 'rgba(40,70,100,0.65)', 2);
  lineAt(SHEET.backX, 'rgba(40,70,100,0.65)', 3);
  // The hacks: two short angled grips at the delivery end.
  ctx.strokeStyle = '#33566e';
  ctx.lineWidth = 4;
  for (const s of [-1, 1]) {
    const [hx, hy] = toScreen(SHEET.hackX, s * 0.35);
    ctx.beginPath();
    ctx.moveTo(hx - 8, hy - s * 5);
    ctx.lineTo(hx + 8, hy + s * 5);
    ctx.stroke();
  }
  const [teePx, teePy] = toScreen(SHEET.teeX, 0);
  drawHouseRings(ctx, teePx, teePy, VIEW.scale);
  ctx.restore();
  ctx.strokeStyle = 'rgba(10,20,30,0.6)';
  ctx.lineWidth = 2;
  ctx.strokeRect(left, top, right - left, bottom - top);
  ctx.fillStyle = 'rgba(230,242,248,0.75)';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText('HOG', ...(() => { const [x] = toScreen(SHEET.hogFarX, 0); return [x - 14, top - 22]; })());
  ctx.fillText('HOUSE', ...(() => { const [x] = toScreen(SHEET.teeX, 0); return [x - 20, top - 22]; })());
}

export function drawStone(ctx, stone, px, py, scale) {
  const team = TEAMS[stone.team];
  const r = SHEET.stoneR * scale;
  ctx.beginPath();
  ctx.ellipse(px, py + r * 0.22, r * 1.02, r * 0.9, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(20,35,50,0.28)';
  ctx.fill();
  const body = ctx.createRadialGradient(px - r * 0.35, py - r * 0.4, r * 0.15, px, py, r);
  body.addColorStop(0, '#5b6670');
  body.addColorStop(0.75, '#39424b');
  body.addColorStop(1, '#232a31');
  circle(ctx, px, py, r, body);
  ctx.lineWidth = Math.max(1.5, scale * 0.05);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.arc(px, py, r - ctx.lineWidth / 2, 0, Math.PI * 2);
  ctx.stroke();
  // The handle: a team-coloured bar across the top, turned by the stone's angle.
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(stone.angle);
  ctx.fillStyle = team.stone;
  const hw = r * 1.15;
  const hh = Math.max(2, r * 0.3);
  ctx.beginPath();
  ctx.roundRect(-hw / 2, -hh / 2, hw, hh, hh / 2);
  ctx.fill();
  ctx.fillStyle = team.stoneDark;
  ctx.fillRect(-1.5, -hh / 2, 3, hh);
  ctx.restore();
  circle(ctx, px, py, Math.max(1.6, r * 0.16), team.trim);
}

function drawTrail(ctx, match) {
  for (const p of match.trail) {
    const [px, py] = toScreen(p.x, p.y);
    ctx.strokeStyle = `rgba(255,255,255,${Math.min(0.6, 0.45 * p.life)})`;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px - 10, py);
    ctx.lineTo(px + 10, py + (p.x * 37 % 5) - 2.5);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

function drawSweepers(ctx, match, now) {
  const stone = match.current;
  if (!stone || !stone.swept || !stone.moving) return;
  const team = TEAMS[stone.team];
  for (const side of [-1, 1]) {
    const bx = stone.x + 0.95;
    const by = stone.y + side * 0.62;
    const [px, py] = toScreen(bx, by);
    const wag = Math.sin(now * 28 + side) * 6;
    // Broom head, working back and forth ahead of the stone.
    ctx.strokeStyle = '#7a5a34';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px + 12, py - side * 12);
    ctx.lineTo(px + wag, py + side * 3);
    ctx.stroke();
    ctx.fillStyle = '#d8b25c';
    ctx.fillRect(px + wag - 8, py + side * 3 - 3, 16, 6);
    // The sweeper: shoulders in team colours with a head, seen from above.
    const [hx, hy] = toScreen(bx + 0.55, by + side * 0.28);
    ctx.beginPath();
    ctx.ellipse(hx, hy, 13, 9, side * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = team.stoneDark;
    ctx.fill();
    circle(ctx, hx - 5, hy + side * 3, 5, '#e8c39a');
  }
}

function drawAim(ctx, match) {
  if (match.phase !== PHASE.AIM && match.phase !== PHASE.CHARGING) return;
  const [tx, ty] = toScreen(match.aim.x, match.aim.y);
  // The broom: the target the player is throwing at.
  ctx.strokeStyle = TEAMS[0].stone;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(tx, ty, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(tx - 18, ty);
  ctx.lineTo(tx + 18, ty);
  ctx.moveTo(tx, ty - 18);
  ctx.lineTo(tx, ty + 18);
  ctx.stroke();
  // The ghost run: where this weight and rotation would finish.
  const speed = match.phase === PHASE.CHARGING
    ? THROW.minSpeed + match.charge * (THROW.maxSpeed - THROW.minSpeed)
    : weightForDistance(Math.hypot(match.aim.x - SHEET.releaseX, match.aim.y));
  const dx = match.aim.x - SHEET.releaseX;
  const dy = match.aim.y;
  const len = Math.hypot(dx, dy) || 1;
  const ghost = {
    x: SHEET.releaseX, y: 0, vx: (dx / len) * speed, vy: (dy / len) * speed,
    spin: match.spin, moving: true, swept: false, out: false,
  };
  const { path } = predictStop(ghost, false, 40);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 7]);
  ctx.beginPath();
  path.forEach((p, i) => {
    const [px, py] = toScreen(p.x, p.y);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawHeader(ctx, match) {
  ctx.fillStyle = '#12222f';
  ctx.fillRect(0, 0, VIEW.w, 96);
  ctx.fillStyle = '#f2f7fa';
  ctx.font = '700 25px Georgia, serif';
  ctx.fillText('Pebble & Button', 28, 40);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = '#9fc3d8';
  ctx.fillText('C U R L I N G', 29, 62);

  const endsTotal = Math.max(
    MATCH.ends,
    match.scores.length,
    match.phase === PHASE.MATCH_OVER ? 0 : match.endIndex + 1,
  );
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillStyle = '#f2f7fa';
  const endLabel = match.phase === PHASE.MATCH_OVER ? 'FULL TIME' : `END ${Math.min(match.endIndex + 1, endsTotal)} OF ${MATCH.ends}${match.endIndex >= MATCH.ends ? ' · EXTRA END' : ''}`;
  ctx.fillText(endLabel, 250, 40);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = '#9fc3d8';
  ctx.fillText(match.hammer === 0 ? '🔨 hammer: YOU' : '🔨 hammer: CPU', 250, 62);

  // Per-end boxes, in the scoreboard's own style: your stones above, theirs below.
  let bx = 470;
  for (let e = 0; e < endsTotal; e++) {
    const played = match.scores[e];
    const current = e === match.endIndex && match.phase !== PHASE.MATCH_OVER;
    ctx.fillStyle = current ? '#1d4258' : '#0a141f';
    ctx.fillRect(bx, 16, 44, 62);
    ctx.strokeStyle = current ? '#e8a90c' : 'rgba(160,190,210,0.35)';
    ctx.lineWidth = current ? 2 : 1;
    ctx.strokeRect(bx, 16, 44, 62);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = '#9fc3d8';
    ctx.fillText(String(e + 1), bx + 5, 29);
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillStyle = TEAMS[0].stone;
    ctx.fillText(played ? String(played[0]) : '·', bx + 16, 50);
    ctx.fillStyle = TEAMS[1].stone;
    ctx.fillText(played ? String(played[1]) : '·', bx + 16, 71);
    bx += 52;
  }

  ctx.textAlign = 'right';
  ctx.font = '700 30px system-ui, sans-serif';
  ctx.fillStyle = TEAMS[0].stone;
  ctx.fillText(String(totalScore(match, 0)), VIEW.w - 150, 58);
  ctx.fillStyle = '#f2f7fa';
  ctx.fillText('—', VIEW.w - 118, 58);
  ctx.fillStyle = TEAMS[1].stone;
  ctx.fillText(String(totalScore(match, 1)), VIEW.w - 60, 58);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = '#9fc3d8';
  ctx.fillText('YOU', VIEW.w - 150, 78);
  ctx.fillText('CPU', VIEW.w - 60, 78);
  ctx.textAlign = 'left';
}

function drawPips(ctx, match) {
  let y = 428;
  for (const team of [0, 1]) {
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillStyle = TEAMS[team].stone;
    ctx.fillText(team === 0 ? 'YOUR STONES' : 'CPU STONES', 40, y + 4);
    for (let i = 0; i < MATCH.stonesPerTeam; i++) {
      const left = i < stonesLeft(match, team);
      const px = 150 + i * 24;
      circle(ctx, px, y, 8, left ? TEAMS[team].stone : 'rgba(120,140,155,0.3)');
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(px - 5, y - 1.5, 10, 3);
    }
    if (match.turn === team && match.phase !== PHASE.MATCH_OVER && match.phase !== PHASE.END_SPLASH) {
      ctx.fillStyle = '#f2f7fa';
      ctx.fillText('◀ throwing', 360, y + 4);
    }
    y += 26;
  }
}

function drawMeter(ctx, match) {
  const x = 40;
  const y = 560;
  const w = 620;
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillStyle = '#cfe0ea';
  ctx.fillText('WEIGHT', x, y - 12);
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#3f7fbf');
  grad.addColorStop(0.55, '#57a773');
  grad.addColorStop(0.8, '#e8a90c');
  grad.addColorStop(1, '#c62f3b');
  ctx.fillStyle = '#0a141f';
  ctx.fillRect(x, y, w, 26);
  const frac = match.phase === PHASE.CHARGING ? match.charge : 0;
  if (frac > 0) {
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w * frac, 26);
  }
  ctx.strokeStyle = 'rgba(200,220,235,0.5)';
  ctx.strokeRect(x, y, w, 26);
  ctx.font = '11px system-ui, sans-serif';
  weightZones().forEach((zone, i) => {
    const zx = x + zone.at * w;
    ctx.strokeStyle = 'rgba(240,248,252,0.8)';
    ctx.beginPath();
    ctx.moveTo(zx, y - 4);
    ctx.lineTo(zx, y + 30);
    ctx.stroke();
    ctx.fillStyle = '#9fc3d8';
    // The playing weights bunch together, so the labels take two rows.
    ctx.fillText(zone.label, zx - 13, y + (i % 2 === 0 ? 46 : 62));
  });
  // The weight the broom is asking for.
  if (match.phase === PHASE.AIM || match.phase === PHASE.CHARGING) {
    const need = weightForDistance(Math.hypot(match.aim.x - SHEET.releaseX, match.aim.y));
    const nf = (need - THROW.minSpeed) / (THROW.maxSpeed - THROW.minSpeed);
    const nx = x + Math.max(0, Math.min(1, nf)) * w;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(nx, y + 34);
    ctx.lineTo(nx - 6, y + 44);
    ctx.lineTo(nx + 6, y + 44);
    ctx.fill();
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('to the broom', nx - 32, y + 78);
  }
}

function drawControls(ctx, match) {
  const spinNames = ['⟲⟲ strong out-turn', '⟲ out-turn', '— no turn', '⟳ in-turn', '⟳⟳ strong in-turn'];
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillStyle = '#cfe0ea';
  ctx.fillText('ROTATION', 40, 690);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#f2f7fa';
  ctx.fillText(spinNames[match.spin + 2], 130, 690);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = '#9fc3d8';
  ctx.fillText('Mouse: aim the broom    A / D: rotation    Hold SPACE: charge the weight, release to throw', 40, 724);
  ctx.fillText('While your stone runs: hold SPACE to sweep    F: fast-forward    The house cam is live, bottom right.', 40, 748);
  if (match.fastForward) {
    ctx.fillStyle = '#e8a90c';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText('⏩ FAST-FORWARD', 560, 690);
  }
}

function drawHouseCam(ctx, match) {
  const box = { x: 892, y: 486, w: 316, h: 316 };
  ctx.fillStyle = '#0a141f';
  ctx.beginPath();
  ctx.roundRect(box.x, box.y, box.w, box.h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,190,210,0.4)';
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(box.x + 3, box.y + 3, box.w - 6, box.h - 6, 10);
  ctx.clip();
  const scale = 62;
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  ctx.fillStyle = '#dcebf3';
  ctx.fillRect(box.x, box.y, box.w, box.h);
  drawHouseRings(ctx, cx, cy, scale);
  const put = (sx, sy) => [cx + (sx - SHEET.teeX) * scale, cy - sy * scale];
  for (const stone of match.stones) {
    if (stone.out) continue;
    const [px, py] = put(stone.x, stone.y);
    if (px < box.x - 20 || px > box.x + box.w + 20 || py < box.y - 20 || py > box.y + box.h + 20) continue;
    drawStone(ctx, stone, px, py, scale);
  }
  ctx.restore();
  ctx.fillStyle = 'rgba(10,20,31,0.78)';
  ctx.beginPath();
  ctx.roundRect(box.x + 8, box.y + 8, 96, 22, 6);
  ctx.fill();
  ctx.fillStyle = '#f2f7fa';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('HOUSE CAM', box.x + 16, box.y + 23);
}

function panel(ctx, w, h) {
  ctx.fillStyle = 'rgba(8,17,26,0.82)';
  ctx.beginPath();
  ctx.roundRect((VIEW.w - w) / 2, (VIEW.h - h) / 2, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,215,230,0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawTitle(ctx, match) {
  panel(ctx, 640, 400);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2f7fa';
  ctx.font = '700 52px Georgia, serif';
  ctx.fillText('Pebble & Button', VIEW.w / 2, VIEW.h / 2 - 120);
  ctx.font = 'italic 20px Georgia, serif';
  ctx.fillStyle = '#9fc3d8';
  ctx.fillText('a game of stones, ice and last-rock nerve', VIEW.w / 2, VIEW.h / 2 - 84);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#e6f0f5';
  ctx.fillText('Four ends against the CPU skip. Outscore it stone by stone:', VIEW.w / 2, VIEW.h / 2 - 30);
  ctx.fillText('closest to the button counts, and only that team scores.', VIEW.w / 2, VIEW.h / 2 - 4);
  ctx.fillStyle = '#9fc3d8';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('Mouse aims the broom · A/D set the rotation', VIEW.w / 2, VIEW.h / 2 + 44);
  ctx.fillText('Hold SPACE to charge the weight — release to deliver', VIEW.w / 2, VIEW.h / 2 + 68);
  ctx.fillText('Hold SPACE while your stone runs to sweep it straighter and further', VIEW.w / 2, VIEW.h / 2 + 92);
  ctx.fillStyle = '#e8a90c';
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillText(match.hammer === 0 ? 'You hold the hammer. Click or press ENTER to play.' : 'The CPU holds the hammer. Click or press ENTER to play.', VIEW.w / 2, VIEW.h / 2 + 142);
  ctx.textAlign = 'left';
}

function drawEndSplash(ctx, match) {
  panel(ctx, 520, 210);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2f7fa';
  ctx.font = '700 30px Georgia, serif';
  ctx.fillText(`End ${match.endIndex} complete`, VIEW.w / 2, VIEW.h / 2 - 52);
  ctx.font = '18px system-ui, sans-serif';
  if (match.lastEnd && match.lastEnd.blank) {
    ctx.fillText('A blank end — nobody scored.', VIEW.w / 2, VIEW.h / 2 - 8);
  } else if (match.lastEnd) {
    const t = TEAMS[match.lastEnd.team];
    ctx.fillStyle = t.stone;
    ctx.fillText(`${t.name} scored ${match.lastEnd.points}`, VIEW.w / 2, VIEW.h / 2 - 8);
  }
  ctx.fillStyle = '#f2f7fa';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText(`YOU ${totalScore(match, 0)} — ${totalScore(match, 1)} CPU`, VIEW.w / 2, VIEW.h / 2 + 34);
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = '#9fc3d8';
  ctx.fillText(match.hammer === 0 ? 'You take the hammer into the next end.' : 'The CPU takes the hammer into the next end.', VIEW.w / 2, VIEW.h / 2 + 66);
  ctx.textAlign = 'left';
}

function drawMatchOver(ctx, match) {
  panel(ctx, 560, 330);
  ctx.textAlign = 'center';
  ctx.fillStyle = match.winner === 0 ? '#7fd08c' : '#e88a8a';
  ctx.font = '700 40px Georgia, serif';
  ctx.fillText(match.winner === 0 ? 'YOU WIN THE MATCH' : 'THE CPU TAKES IT', VIEW.w / 2, VIEW.h / 2 - 104);
  ctx.fillStyle = '#f2f7fa';
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.fillText(`YOU ${totalScore(match, 0)} — ${totalScore(match, 1)} CPU`, VIEW.w / 2, VIEW.h / 2 - 62);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = '#cfe0ea';
  let line = '';
  match.scores.forEach((end, i) => {
    line += `End ${i + 1}: ${end[0]}–${end[1]}    `;
  });
  ctx.fillText(line.trim(), VIEW.w / 2, VIEW.h / 2 - 24);
  ctx.fillStyle = '#9fc3d8';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('Every end is in the scoreboard above — the hammer, the steals, the blanks.', VIEW.w / 2, VIEW.h / 2 + 16);
  ctx.fillText('Thanks for the game. The ice is swept and ready again.', VIEW.w / 2, VIEW.h / 2 + 40);
  ctx.fillStyle = '#e8a90c';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText('Press R for a new match', VIEW.w / 2, VIEW.h / 2 + 92);
  ctx.textAlign = 'left';
}

export function render(ctx, match, now) {
  drawSheet(ctx);
  drawTrail(ctx, match);
  for (const stone of match.stones) {
    if (stone.out) continue;
    const [px, py] = toScreen(stone.x, stone.y);
    drawStone(ctx, stone, px, py, VIEW.scale);
  }
  drawSweepers(ctx, match, now);
  drawAim(ctx, match);
  drawHeader(ctx, match);
  drawPips(ctx, match);
  // The message line, on its own band under the sheet.
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillStyle = '#e6f0f5';
  ctx.fillText(match.message, 40, 512);
  drawMeter(ctx, match);
  drawControls(ctx, match);
  drawHouseCam(ctx, match);
  if (match.phase === PHASE.TITLE) drawTitle(ctx, match);
  if (match.phase === PHASE.END_SPLASH) drawEndSplash(ctx, match);
  if (match.phase === PHASE.MATCH_OVER) drawMatchOver(ctx, match);
}
