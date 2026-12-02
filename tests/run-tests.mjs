// Run with:  node tests/run-tests.mjs
// Tests the shared gesture logic and the 1:70 scale maths (no browser needed).
import assert from 'node:assert/strict';
import { HandGestureTracker, combineActions, pinchRatios, sampleFromMediaPipe, ACTIONS } from '../js/gestures.js';
import { FistDetector, curlRatio } from '../js/gestures.js';
import { ZONES, zoneWeights, zoneMix, paletteHSL, soundLevels, dominantZone } from '../js/zones.js';

let passed = 0;
const test = (name, fn) => {
  try { fn(); passed++; console.log(`  ok  ${name}`); }
  catch (e) { console.error(`  FAIL ${name}\n       ${e.message}`); process.exitCode = 1; }
};

// Palm length = 0.09 m (wrist at origin, knuckle 9 cm up). Fingertips 10 cm from the thumb when open.
const PALM = 0.09;
function hand({ index = 0.1, ring = 0.1, pinky = 0.1 } = {}) {
  const thumb = [0.05, 0.08, 0];
  const at = (d, dir) => [thumb[0] + d * dir[0], thumb[1] + d * dir[1], thumb[2] + d * dir[2]];
  return {
    wrist: [0, 0, 0], middleKnuckle: [0, PALM, 0], thumbTip: thumb,
    indexTip: at(index, [0, 1, 0]), ringTip: at(ring, [1, 0, 0]), pinkyTip: at(pinky, [0, 0, 1])
  };
}
const make = () => new HandGestureTracker({ press: 0.2, release: 0.3, ambiguityMargin: 0.07, confirmMs: 40 });
// Feed a sample for a while (ms) at 10 ms steps and return the last action.
function hold(t, sample, startMs, durMs = 60) {
  let a; for (let ms = startMs; ms <= startMs + durMs; ms += 10) a = t.update(sample, ms); return a;
}

console.log('Gesture tests');
test('open hand -> NONE', () => assert.equal(hold(make(), hand(), 0), ACTIONS.NONE));
test('thumb+index pinch -> WALK', () => assert.equal(hold(make(), hand({ index: 0.01 }), 0), ACTIONS.WALK));
test('thumb+pinky pinch -> TURN_RIGHT', () => assert.equal(hold(make(), hand({ pinky: 0.01 }), 0), ACTIONS.TURN_RIGHT));
test('thumb+ring pinch -> TURN_LEFT', () => assert.equal(hold(make(), hand({ ring: 0.01 }), 0), ACTIONS.TURN_LEFT));
test('new pinch waits confirmMs before acting', () => {
  const t = make();
  assert.equal(t.update(hand({ index: 0.01 }), 0), ACTIONS.NONE);
  assert.equal(t.update(hand({ index: 0.01 }), 20), ACTIONS.NONE);
  assert.equal(t.update(hand({ index: 0.01 }), 45), ACTIONS.WALK);
});
test('hysteresis: stays active between press and release thresholds', () => {
  const t = make(); hold(t, hand({ index: 0.01 }), 0);
  assert.equal(t.update(hand({ index: 0.25 * PALM }), 100), ACTIONS.WALK); // ratio 0.25 (between 0.2 and 0.3)
});
test('release above threshold stops immediately', () => {
  const t = make(); hold(t, hand({ index: 0.01 }), 0);
  assert.equal(t.update(hand({ index: 0.35 * PALM }), 100), ACTIONS.NONE);
});
test('does not start between thresholds (no flicker on)', () => {
  assert.equal(hold(make(), hand({ index: 0.25 * PALM }), 0), ACTIONS.NONE);
});
test('normalised to hand size (same gesture on a 2x larger hand)', () => {
  const big = hand({ index: 0.01 });
  for (const k of Object.keys(big)) big[k] = big[k].map((v) => v * 2);
  assert.equal(hold(make(), big, 0), ACTIONS.WALK);
});
test('ring + pinky touching together -> ambiguous, NONE', () => {
  const t = make();
  assert.equal(hold(t, hand({ ring: 0.012, pinky: 0.014 }), 0), ACTIONS.NONE);
  assert.equal(t.state, 'ambiguous');
});
test('two pressed fingers, one clearly closer -> closer wins', () => {
  assert.equal(hold(make(), hand({ ring: 0.001, pinky: 0.016 }), 0), ACTIONS.TURN_LEFT);
});
test('sticky: active walk ignores accidental ring contact', () => {
  const t = make(); hold(t, hand({ index: 0.01 }), 0);
  assert.equal(t.update(hand({ index: 0.012, ring: 0.005 }), 100), ACTIONS.WALK);
});
test('tracking lost -> NONE and state reset', () => {
  const t = make(); hold(t, hand({ index: 0.01 }), 0);
  assert.equal(t.update(null, 100), ACTIONS.NONE);
  assert.equal(t.state, 'lost');
  assert.equal(t.update(hand({ index: 0.01 }), 110), ACTIONS.NONE); // must re-confirm
});
test('degenerate palm (zero length) counts as lost', () => {
  const s = hand(); s.middleKnuckle = [0, 0, 0];
  assert.equal(pinchRatios(s), null);
});
test('invalid thresholds rejected', () => {
  assert.throws(() => new HandGestureTracker({ press: 0.3, release: 0.2 }));
});

console.log('Combination tests');
test('both hands idle -> STOP', () => assert.deepEqual(combineActions([ACTIONS.NONE, ACTIONS.NONE]), { forward: 0, turn: 0, label: 'STOP' }));
test('walk + turn right on two hands -> curve', () => {
  const c = combineActions([ACTIONS.WALK, ACTIONS.TURN_RIGHT]);
  assert.equal(c.forward, 1); assert.equal(c.turn, -1);
});
test('opposite turns cancel', () => {
  const c = combineActions([ACTIONS.TURN_LEFT, ACTIONS.TURN_RIGHT]);
  assert.equal(c.turn, 0); assert.match(c.label, /CONFLICT/);
});
test('turn left is +1 (counter-clockwise around +Y)', () => assert.equal(combineActions([ACTIONS.TURN_LEFT]).turn, 1));

console.log('Adapter tests');
test('MediaPipe adapter maps landmark indices', () => {
  const lm = Array.from({ length: 21 }, (_, i) => ({ x: i, y: 0, z: 0 }));
  const s = sampleFromMediaPipe(lm);
  assert.deepEqual([s.wrist[0], s.thumbTip[0], s.indexTip[0], s.middleKnuckle[0], s.ringTip[0], s.pinkyTip[0]], [0, 4, 8, 9, 16, 20]);
  assert.equal(sampleFromMediaPipe(lm.slice(0, 10)), null);
});

console.log('Fist / open hand tests');
// 21-joint hand: wrist at origin, knuckles 9 cm up, fingertips extended or curled.
function hand21(curl) {
  const J = Array.from({ length: 21 }, () => [0, 0, 0]);
  J[9] = [0, 0.09, 0];
  const tipY = curl ? 0.07 : 0.18;
  for (const [t, x] of [[8, -0.03], [12, 0], [16, 0.02], [20, 0.04]]) J[t] = [x, tipY, curl ? 0.03 : 0];
  J[4] = [-0.05, 0.06, 0.02];
  return J;
}
test('open hand curl ≈ 2, fist curl < 1.08', () => {
  assert.ok(curlRatio(hand21(false)) > 1.55);
  assert.ok(curlRatio(hand21(true)) < 1.08);
});
test('fist needs several frames (debounce) and blocks pinches', () => {
  const f = new FistDetector({ frames: 3 });
  assert.equal(f.update(hand21(true)), false);
  f.update(hand21(true)); f.update(hand21(true));
  assert.equal(f.fist, true);
  assert.equal(f.pinchAllowed, false);
});
test('open hand is open and allows pinches', () => {
  const f = new FistDetector(); f.update(hand21(false));
  assert.equal(f.open, true); assert.equal(f.pinchAllowed, true);
});
test('lost hand resets fist', () => {
  const f = new FistDetector({ frames: 1 }); f.update(hand21(true)); f.update(hand21(true));
  f.update(null); assert.equal(f.fist, false);
});

console.log('Scent zone tests');
test('each core is 100% its own scent', () => {
  for (const Z of ZONES) { const m = zoneMix(Z.z); assert.ok(m[Z.id] > 0.999, Z.id); }
});
test('dominant zone at the cores', () => {
  assert.equal(dominantZone(45).id, 'lavender'); assert.equal(dominantZone(0).id, 'mint'); assert.equal(dominantZone(-45).id, 'sage');
});
test('no hard border: weights and colours change smoothly every 10 cm', () => {
  let prevW = zoneWeights(70), prevP = paletteHSL(70);
  for (let z = 70; z >= -80; z -= 0.1) {
    const w = zoneWeights(z), p = paletteHSL(z);
    for (const k of Object.keys(w)) assert.ok(Math.abs(w[k] - prevW[k]) < 0.02, `weight jump at ${z.toFixed(1)}`);
    assert.ok(Math.abs(p.primary[0] - prevP.primary[0]) < 2.5, `hue jump at ${z.toFixed(1)}`);
    prevW = w; prevP = p;
  }
});
test('Lavender → Mint passes through rainbow hues (blue, cyan, green, yellow)', () => {
  const hues = []; for (let z = 45; z >= 0; z -= 1) hues.push(paletteHSL(z).primary[0]);
  for (let i = 1; i < hues.length; i++) assert.ok(hues[i] <= hues[i - 1] + 1e-9, 'hue must descend monotonically');
  assert.ok(hues.some((h) => h > 170 && h < 200), 'cyan'); assert.ok(hues.some((h) => h > 100 && h < 140), 'green');
});
test('Mint → Sage: yellow to green (ground) and yellow to orange (sky)', () => {
  const a = paletteHSL(0), b = paletteHSL(-45);
  assert.ok(a.primary[0] < b.primary[0]); assert.ok(a.secondary[0] > b.secondary[0]);
});
test('sounds: silent in Mint, full sea in Lavender, full trees in Sage', () => {
  const m = soundLevels(0), l = soundLevels(45), s = soundLevels(-45);
  assert.equal(m.sea, 0); assert.equal(m.forest, 0);
  assert.ok(l.sea > 0.99 && l.forest === 0); assert.ok(s.forest > 0.99 && s.sea === 0);
});
test('sounds are clear across the whole colour core (±10 m)', () => {
  for (const d of [-10, -5, 0, 5, 10]) { assert.ok(soundLevels(45 + d).sea > 0.99); assert.ok(soundLevels(-45 + d).forest > 0.99); }
});
test('sounds fade in gradually through the transition', () => {
  const v = [30, 25, 20, 15].map((z) => soundLevels(z).sea);
  for (let i = 1; i < v.length; i++) assert.ok(v[i] < v[i - 1]);
  assert.ok(v[0] > 0.3 && v[3] < 0.2);
});

console.log(`\n${passed} passed${process.exitCode ? ', some FAILED' : ', all good'}`);
