// The three scent spaces and the continuous (rainbow-like) blend between them.
// Pure JavaScript (no Three.js) so it can be unit-tested in Node.
//
// Layout along the walking axis (metres, -z = forward from the start):
//   z = +45  LAVENDER  purple + blue, sea waves      (sea beyond z = +66)
//   z =   0  MINT      yellow, silence, focus        (start: the most-reacted scent)
//   z = -45  SAGE      green + orange, sun + trees
// There is no border line: weights fall off smoothly and colours travel through
// the rainbow hues in between (purple → blue → cyan → green → yellow → green/orange).

export const ZONES = [
  { id: 'lavender', name: 'Lavender', z: 45, primary: [270, 0.55, 0.56], secondary: [222, 0.78, 0.58], sound: 'sea' },
  { id: 'mint', name: 'Mint', z: 0, primary: [52, 0.95, 0.6], secondary: [50, 1.0, 0.78], sound: null },
  { id: 'sage', name: 'Sage', z: -45, primary: [112, 0.5, 0.42], secondary: [28, 0.95, 0.58], sound: 'forest' }
];

// Inside R_IN of a core the scent is at full intensity; it fades out by R_OUT.
export const R_IN = 10;
export const R_OUT = 34;

export function smoothstep(e0, e1, x) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

// Raw intensity of each scent at position z (0..1, they overlap in the transitions).
export function zoneWeights(z) {
  const w = {};
  for (const Z of ZONES) w[Z.id] = 1 - smoothstep(R_IN, R_OUT, Math.abs(z - Z.z));
  return w;
}

// Weights normalised to sum to 1 (for display as percentages).
export function zoneMix(z) {
  const w = zoneWeights(z);
  const sum = Object.values(w).reduce((a, b) => a + b, 0) || 1;
  const out = {};
  for (const k of Object.keys(w)) out[k] = w[k] / sum;
  return out;
}

export function dominantZone(z) {
  const m = zoneMix(z);
  return ZONES.reduce((best, Z) => (m[Z.id] > m[best.id] ? Z : best), ZONES[0]);
}

// Colours at z: piecewise between neighbouring cores, interpolated in HUE so the
// transition passes through rainbow colours instead of muddy RGB mixes.
// Saturation is lifted in the middle of a transition so it reads as a vivid band.
export function paletteHSL(z) {
  const cores = ZONES; // sorted by descending z
  if (z >= cores[0].z) return { primary: [...cores[0].primary], secondary: [...cores[0].secondary], t: 0, from: 0 };
  const last = cores.length - 1;
  if (z <= cores[last].z) return { primary: [...cores[last].primary], secondary: [...cores[last].secondary], t: 0, from: last };
  let i = 0;
  while (!(z <= cores[i].z && z >= cores[i + 1].z)) i++;
  const a = cores[i], b = cores[i + 1];
  // Keep each core's colour flat around it, then blend across the middle.
  const span = a.z - b.z, d = (a.z - z) / span;
  const t = smoothstep(0.18, 0.82, d);
  const mix = (p, q) => {
    const lift = 0.12 * Math.sin(Math.PI * t);
    return [p[0] + (q[0] - p[0]) * t, Math.min(1, p[1] + (q[1] - p[1]) * t + lift), p[2] + (q[2] - p[2]) * t];
  };
  return { primary: mix(a.primary, b.primary), secondary: mix(a.secondary, b.secondary), t, from: i };
}

export function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  const f = (n) => {
    const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l);
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}

// Ambient sound levels. Mint is silent; each sound is clear at its colour's peak
// and fades smoothly through the transitions.
export function soundLevels(z) {
  const w = zoneWeights(z);
  return { sea: Math.pow(w.lavender, 1.3), forest: Math.pow(w.sage, 1.1), silence: w.mint };
}
