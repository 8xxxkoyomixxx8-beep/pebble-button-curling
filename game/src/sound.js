// Tiny WebAudio dressing: a click as the stone leaves the hand, a thud for a
// hit, a soft rumble while a stone runs, and a three-note chime at the end of
// a match. Everything is synthesised; nothing is loaded, and every call is
// safe before the first user gesture (it simply stays silent).

let ctx = null;
let rumble = null;

export function unlockAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    ctx = null;
  }
}

function blip(freq, seconds, gain, type = 'sine') {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  amp.gain.setValueAtTime(gain, ctx.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + seconds);
}

export function playRelease() {
  blip(660, 0.07, 0.05, 'triangle');
}

export function playHit(strength) {
  blip(140 + Math.min(120, strength * 30), 0.12, Math.min(0.22, 0.05 + strength * 0.05), 'square');
}

export function setRumble(speed) {
  if (!ctx) return;
  if (speed > 0.2 && !rumble) {
    const length = ctx.sampleRate * 1.2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    const amp = ctx.createGain();
    amp.gain.value = 0.0;
    source.connect(filter).connect(amp).connect(ctx.destination);
    source.start();
    rumble = { source, amp };
  }
  if (rumble) {
    rumble.amp.gain.setTargetAtTime(Math.min(0.05, speed * 0.012), ctx.currentTime, 0.1);
    if (speed <= 0.2) {
      const old = rumble;
      rumble = null;
      setTimeout(() => { try { old.source.stop(); } catch { /* already stopped */ } }, 250);
    }
  }
}

export function playEndChime(won) {
  if (!ctx) return;
  const notes = won ? [523, 659, 784] : [392, 330, 262];
  notes.forEach((freq, i) => setTimeout(() => blip(freq, 0.35, 0.06, 'triangle'), i * 160));
}
