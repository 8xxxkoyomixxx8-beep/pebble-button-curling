// Pebble & Button Curling: every measurement that shapes the game lives here.
// Distances are metres on a stylised sheet: a touch wider and shorter than the
// real thing so a whole end fits on one screen, with the proportions kept honest.

export const SHEET = {
  halfWidth: 3.7, // sheet edge, centre line to side board
  hackX: 0, // the hack the stones are delivered from
  releaseX: 2.4, // where a delivered stone leaves the hand
  nearHogX: 8.6, // near hog line, painted and used for the weight zones
  teeX: 31.5, // the tee: centre of the house
  houseR: 2.2, // the twelve-foot ring, outer edge
  ringMidR: 1.47, // the eight-foot ring
  ringInR: 0.73, // the four-foot ring
  buttonR: 0.28, // the button itself
  stoneR: 0.29, // a stone, deliberately chunky so it reads from above
};

SHEET.hogFarX = SHEET.teeX - 5.6; // a stone must cross this line whole to stay in play
SHEET.backX = SHEET.teeX + SHEET.houseR; // a stone touching the back line is out

export const ICE = {
  friction: 0.19, // m/s^2 the ice takes off a sliding stone
  sweepFriction: 0.58, // fraction of that friction left while the brushes work
  sweepCurl: 0.45, // fraction of the curl left while sweeping
  curlRate: 0.085, // lateral m/s^2 at full rotation
  stopSpeed: 0.03, // below this a stone is at rest
  restitution: 0.96, // what a stone keeps of its pace through a hit
};

export const THROW = {
  minSpeed: 1.7, // m/s at an empty weight meter
  maxSpeed: 6.6, // m/s at a full one: a peel, with something to spare
  chargeSeconds: 1.7, // hold time from empty to full
};

export const MATCH = {
  ends: 4,
  stonesPerTeam: 8,
};

export const TEAMS = [
  { id: 'you', name: 'YOU', stone: '#c62f3b', stoneDark: '#7e1620', trim: '#ffd9dc' },
  { id: 'cpu', name: 'CPU', stone: '#e8a90c', stoneDark: '#8a5f02', trim: '#fff0bd' },
];

// The weight that stops a stone a given distance past the release point.
export function weightForDistance(distance) {
  return Math.sqrt(2 * ICE.friction * Math.max(0, distance));
}

// The named bands of the weight meter, as fractions of the meter.
export function weightZones() {
  const span = THROW.maxSpeed - THROW.minSpeed;
  const frac = (speed) => (speed - THROW.minSpeed) / span;
  return [
    { label: 'HOG', at: frac(weightForDistance(SHEET.hogFarX - SHEET.releaseX)) },
    { label: 'GUARD', at: frac(weightForDistance(SHEET.teeX - 3.4 - SHEET.releaseX)) },
    { label: 'DRAW', at: frac(weightForDistance(SHEET.teeX - SHEET.releaseX)) },
    { label: 'HIT', at: frac(4.7) },
  ];
}
