// Settings. Some can be overridden from the URL, e.g. ?walk=1.0&turn=30&start=lavender

const params = new URLSearchParams(window.location.search);
function num(name, fallback, min, max) {
  const raw = params.get(name);
  const v = raw === null ? NaN : Number(raw);
  return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}
const STARTS = { mint: 4, lavender: 49, sage: -41 };

export const CONFIG = {
  eyeHeight: 1.6,                         // desktop eye height (VR uses your real height)
  walkSpeed: num('walk', 1.4, 0.2, 5),    // m/s
  turnSpeedDeg: num('turn', 45, 5, 180),  // °/s
  startPosition: { x: 0, z: STARTS[params.get('start')] ?? STARTS.mint },
  startYawDeg: 0,                         // facing -z: towards Sage, Lavender behind you
  bounds: { x: 9.4, zMin: -75, zMax: 65 }, // walkable area (sea begins after zMax)

  // Same thresholds as the Quest walkthrough project.
  modelScale: 1,
  gestures: {
    xr: { press: 0.20, release: 0.30 },
    webcam: { press: 0.28, release: 0.40 },
    ambiguityMargin: 0.07,
    confirmMs: 40,
    lostTimeoutMs: 300
  },

  // Scent mist breathed out by the walls (lower this on slow devices: ?mist=700)
  mist: { count: num('mist', 1600, 200, 3000), ambientPerSecond: 85 },

  sound: { master: num('vol', 0.8, 0, 1) },

  mediapipe: {
    bundle: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs',
    wasm: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm',
    model: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
  }
};
