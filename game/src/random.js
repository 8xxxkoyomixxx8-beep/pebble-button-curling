// A small seeded random number generator (mulberry32) so a match, and the
// screenshots staged from it, play out the same way every time they are asked.

export function makeRng(seed) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (lo, hi) => lo + (hi - lo) * next(),
    // A bell-curve nudge centred on 0, roughly within +-spread.
    gauss: (spread) => (next() + next() + next() - 1.5) * (spread / 0.75),
    pick: (list) => list[Math.floor(next() * list.length)],
  };
}
