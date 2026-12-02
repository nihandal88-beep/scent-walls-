import * as THREE from 'three';
import { CONFIG } from './config.js';
import { buildWorld, glowTexture } from './world.js';
import { Walls } from './walls.js';
import { Mist } from './mist.js';
import { XRHandInput, HandState, HandsView, webcamToWorld } from './hands.js';
import { combineActions, ACTIONS } from './gestures.js';
import { Locomotion } from './locomotion.js';
import { WebcamHands } from './webcamHands.js';
import { setupVRButton } from './xrSession.js';
import { DesktopControls } from './desktopControls.js';
import { StatusUI, VRStatusPanel } from './ui.js';
import { Soundscape } from './audio.js';
import { ZONES, zoneMix, dominantZone, soundLevels, zoneWeights } from './zones.js';

const $ = (id) => document.getElementById(id);
const messageEl = $('message');
function message(text, isError = false) { messageEl.textContent = text; messageEl.classList.toggle('error', isError); }

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.xr.enabled = true;
renderer.xr.setFoveation(1);
$('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const DESKTOP_FOV = 70;
const camera = new THREE.PerspectiveCamera(DESKTOP_FOV, innerWidth / innerHeight, 0.03, 900);
const rig = new THREE.Group();
rig.add(camera);
scene.add(rig);
camera.position.set(0, CONFIG.eyeHeight, 0);

const world = buildWorld(scene);
const walls = new Walls(scene);
const mist = new Mist(scene, renderer, CONFIG.mist.count);
const handsView = new HandsView(scene, glowTexture());
const xrInput = new XRHandInput(renderer, rig);
const webcam = new WebcamHands($('video'), $('overlay'));
const locomotion = new Locomotion(rig, camera, CONFIG);
locomotion.reset();
const audio = new Soundscape(CONFIG.sound.master);
const vrPanel = new VRStatusPanel(camera);
const status = new StatusUI($('status'));
const desktop = new DesktopControls(renderer.domElement, camera, locomotion, { onReset: resetPosition });

// Browsers only allow sound after a user action.
const wake = (e) => { if (e.target === soundBtn) return; audio.start(); updateSoundBtn(); };

// ---------------------------------------------------------------- hands state
const states = new Map();
const stateFor = (id, source) => {
  const key = source + ':' + id;
  if (!states.has(key)) {
    const g = CONFIG.gestures;
    states.set(key, new HandState({ ...g[source], ambiguityMargin: g.ambiguityMargin, confirmMs: g.confirmMs }));
  }
  return states.get(key);
};
const slotOf = (id) => (/right/i.test(id) ? 1 : 0);
let lastGesture = 'STOP';

// ---------------------------------------------------------------- UI
const btnStart = $('btn-start'), btnStop = $('btn-stop'), camBox = $('cam');
btnStart.addEventListener('click', async () => {
  btnStart.disabled = true;
  try { await webcam.start(message); camBox.hidden = false; btnStop.disabled = false; }
  catch (e) { message(e.message || String(e), true); btnStart.disabled = false; }
});
btnStop.addEventListener('click', stopCamera);
function stopCamera() { webcam.stop(); states.clear(); camBox.hidden = true; btnStop.disabled = true; btnStart.disabled = false; }
$('btn-reset').addEventListener('click', resetPosition);
function resetPosition() { locomotion.reset(); if (!renderer.xr.isPresenting) desktop.resetPitch(); message('Back at the start (Mint).'); }
for (const b of document.querySelectorAll('[data-go]')) {
  b.addEventListener('click', () => {
    const Z = ZONES.find((q) => q.id === b.dataset.go);
    locomotion.start = { x: 0, z: Z.z + 4 }; locomotion.reset(); locomotion.start = CONFIG.startPosition;
    message(`Moved to ${Z.name}.`);
  });
}
const soundBtn = $('btn-sound');
function updateSoundBtn() { soundBtn.textContent = !audio.ctx ? 'Sound: tap to start' : audio.muted ? 'Sound: off' : 'Sound: on'; }
soundBtn.addEventListener('click', () => { if (!audio.ctx) audio.start(); else audio.toggleMute(); updateSoundBtn(); });
const vol = $('vol'); vol.value = CONFIG.sound.master;
vol.addEventListener('input', () => audio.setMaster(Number(vol.value)));
const walkInput = $('walk'); walkInput.value = CONFIG.walkSpeed;
walkInput.addEventListener('input', () => { locomotion.walkSpeed = Number(walkInput.value); $('walk-val').textContent = `${Number(walkInput.value).toFixed(1)} m/s`; });
$('walk-val').textContent = `${CONFIG.walkSpeed.toFixed(1)} m/s`;
addEventListener('pointerdown', wake);
addEventListener('keydown', wake);
updateSoundBtn();

const bars = Object.fromEntries(ZONES.map((Z) => [Z.id, { bar: $(`bar-${Z.id}`), val: $(`val-${Z.id}`) }]));

// ---------------------------------------------------------------- VR
let vr = { startedAt: 0, frames: 0, placed: false, hasFloor: true };
$('btn-vr').addEventListener('click', () => audio.start()); // same click unlocks sound in the headset
setupVRButton($('btn-vr'), renderer, {
  onMessage: message,
  onStart({ hasFloor, handTrackingGranted }) {
    if (webcam.running) stopCamera();
    states.clear();
    desktop.enabled = false; desktop.keys.clear();
    vr = { startedAt: performance.now(), frames: 0, placed: false, hasFloor };
    locomotion.verticalOffset = hasFloor ? 0 : CONFIG.eyeHeight;
    vrPanel.visible = true;
    updateSoundBtn();
    message(handTrackingGranted ? 'In VR. Put the controllers down and use your hands.' : 'In VR, but hand tracking was not granted: Quest Settings → Movement tracking → Hand tracking.');
  },
  onEnd() {
    const head = new THREE.Vector3(); camera.getWorldPosition(head);
    const yaw = locomotion.headYaw();
    states.clear(); vrPanel.visible = false; locomotion.verticalOffset = 0;
    rig.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    rig.position.set(head.x, 0, head.z);
    camera.position.set(0, CONFIG.eyeHeight, 0); camera.quaternion.identity(); camera.scale.set(1, 1, 1); camera.fov = DESKTOP_FOV;
    desktop.resetPitch(); desktop.enabled = true; onResize();
    message('Left VR. Desktop controls are active again.');
  }
});

function onResize() {
  if (renderer.xr.isPresenting) return;
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', onResize);
message('Ready. You start in Mint. Walk with a thumb + index pinch, W/S keys, or press Enter VR on Quest 3.');

// ---------------------------------------------------------------- scent release
const prevPalm = [null, null];
let ambientAcc = 0, touches = 0;
function releaseScent(c, strength, yaw) {
  touches++;
  mist.burst(c, strength);
  const w = zoneWeights(c.z), tone = (w.mint * 1 + w.sage * 0.55) / Math.max(1e-3, w.mint + w.sage + w.lavender);
  const dx = c.x - head.x, dz = c.z - head.z, L = Math.hypot(dx, dz) || 1;
  audio.puff(strength, tone, (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / L); // left/right relative to the view
}

// Desktop: click a wall to push it (drag still looks around).
const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
let downAt = null;
renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6 || renderer.xr.isPresenting) return;
  ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hit = raycaster.intersectObjects(walls.meshes, false)[0];
  if (!hit || hit.distance > 6) { if (hit) message('Walk closer to touch the wall.'); return; }
  const d = raycaster.ray.direction, L = Math.hypot(d.x, d.z) || 1;
  walls.impulse(hit.point, d.x / L, d.z / L, 1.8);
  releaseScent({ x: hit.point.x, y: hit.point.y, z: hit.point.z, ux: -d.x / L, uz: -d.z / L }, 0.25, locomotion.headYaw());
});

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
const head = new THREE.Vector3();
let fps = 0, fpsN = 0, fpsT = performance.now(), elapsed = 0;
const B = CONFIG.bounds;

renderer.setAnimationLoop(() => {
  const now = performance.now(), dt = Math.min(clock.getDelta(), 0.1);
  elapsed += dt;
  const presenting = renderer.xr.isPresenting;
  if (presenting && !vr.placed && ++vr.frames > 30) { vr.placed = true; locomotion.reset(); }

  // 1. hands from Quest joints or the webcam
  const source = presenting ? 'xr' : 'webcam';
  let raw = [];
  if (presenting) raw = xrInput.read();
  else if (webcam.running) raw = webcam.process(now).map((s) => ({ id: s.id, gesture: s.gesture, world: webcamToWorld(s.image, camera) }));

  // 2. gestures per hand (two stable slots: left, right)
  const slots = [{ present: false, world: null }, { present: false, world: null }];
  const seen = new Set(), actions = [];
  for (const r of raw) {
    const st = stateFor(r.id, source); seen.add(source + ':' + r.id);
    const action = st.update(r.gesture, now, dt);
    actions.push(action);
    const k = slotOf(r.id), W = r.world;
    if (!W) continue;
    const palm = [W[0][0] + (W[9][0] - W[0][0]) * 0.6, W[0][1] + (W[9][1] - W[0][1]) * 0.6, W[0][2] + (W[9][2] - W[0][2]) * 0.6];
    const prev = prevPalm[k], vel = prev && dt > 0 ? [(palm[0] - prev[0]) / dt, (palm[1] - prev[1]) / dt, (palm[2] - prev[2]) / dt] : [0, 0, 0];
    slots[k] = { present: true, world: W, action, fist: st.fist, pinching: action !== ACTIONS.NONE, palm, vel };
  }
  for (let k = 0; k < 2; k++) prevPalm[k] = slots[k].present ? slots[k].palm : null;
  for (const [key, st] of states) if (!seen.has(key)) st.update(null, now, dt);

  // 3. walk / turn, then keep the head out of the walls
  const hand = combineActions(actions);
  const kb = desktop.command();
  locomotion.update(dt, { forward: hand.forward || kb.forward, turn: hand.turn || kb.turn, speedMultiplier: hand.forward || hand.turn ? 1 : kb.speedMultiplier });
  camera.getWorldPosition(head);
  const [wx, wz] = walls.collide(head);
  const cx = Math.max(-B.x, Math.min(B.x, head.x + wx)) - head.x, cz = Math.max(B.zMin, Math.min(B.zMax, head.z + wz)) - head.z;
  if (cx || cz) { rig.position.x += cx; rig.position.z += cz; head.x += cx; head.z += cz; }

  // 4. push the walls with the hands → scent mist + a deep breath of sound
  const contacts = walls.update(dt, head, slots.filter((s) => s.present).map((s) => s.world));
  const yaw = locomotion.headYaw();
  for (const c of contacts) releaseScent(c, c.strength, yaw);
  // walls breathe scent all the time
  ambientAcc += dt * CONFIG.mist.ambientPerSecond;
  while (ambientAcc >= 1) {
    ambientAcc -= 1;
    const e = walls.randomNear(head);
    if (!e) break;
    const y = e.kind === 0 ? 0.3 + Math.random() * (e.h - 0.4) : e.by, sgn = Math.random() < 0.5 ? -1 : 1, sp = 0.1 + Math.random() * 0.22;
    mist.emit(e.bx, y, e.bz, e.nx * sp * sgn, 0.02 + Math.random() * 0.05, e.nz * sp * sgn, { size: 1.0, alpha: 0.34, life: 10 });
  }
  lastGesture = contacts.length ? 'TOUCHING THE WALL · scent released' : slots.some((s) => s.fist) ? 'FIST' : hand.label;

  world.update(dt, head, elapsed);
  mist.update(dt, elapsed, slots.filter((s) => s.present));
  handsView.update(slots);
  if (!presenting) webcam.draw(Object.fromEntries(raw.map((r, i) => [r.id, actions[i]])));
  $('cam-gesture').textContent = lastGesture;
  const levels = soundLevels(head.z);
  audio.setLevels(levels);

  // 5. status
  fpsN++; if (now - fpsT >= 1000) { fps = Math.round(fpsN * 1000 / (now - fpsT)); fpsN = 0; fpsT = now; }
  const mix = zoneMix(head.z), dom = dominantZone(head.z);
  for (const Z of ZONES) { const p = Math.round(mix[Z.id] * 100); bars[Z.id].bar.style.width = p + '%'; bars[Z.id].val.textContent = p + '%'; }
  $('zone-name').textContent = dom.name;
  $('zone-name').dataset.zone = dom.id;
  const nHands = slots.filter((s) => s.present).length;
  if (presenting) {
    let line2 = `Lav ${Math.round(mix.lavender * 100)}% · Mint ${Math.round(mix.mint * 100)}% · Sage ${Math.round(mix.sage * 100)}%`;
    if (!nHands && now - vr.startedAt > 4000) line2 = xrInput.controllerCount ? 'Put the controllers down to use hands' : 'No hands: enable Hand tracking in Quest settings';
    vrPanel.update(now, `${dom.name.toUpperCase()} · ${lastGesture}`, line2);
  }
  status.update(now, [
    ['Mode', presenting ? 'VR (Quest hand joints)' : webcam.running ? 'Desktop (webcam hands)' : 'Desktop (keyboard / mouse)'],
    ['Gesture', lastGesture],
    ['Hands', nHands],
    ['Walls', `${walls.counts.rods} rods · ${walls.counts.slats} slats · moving ${walls.activeList.length}`],
    ['Touches', touches],
    ['Sound', !audio.ctx ? 'not started (click anywhere)' : audio.muted ? 'muted' : levels.sea > 0.02 || levels.forest > 0.02 ? `sea ${Math.round(levels.sea * 100)}% · trees ${Math.round(levels.forest * 100)}%` : 'silence'],
    ['Position', `z ${head.z.toFixed(1)} m`],
    ['FPS', fps]
  ]);

  renderer.render(scene, camera);
});

addEventListener('pagehide', () => { webcam.stop(); audio.dispose(); renderer.setAnimationLoop(null); mist.dispose(); world.dispose(); renderer.dispose(); });

// test hook
window.__scent = { locomotion, walls, mist, audio, releaseScent: (c) => releaseScent(c, 0.1, 0), get head() { return head.clone(); }, setZ(z) { locomotion.start = { x: 0, z }; locomotion.reset(); locomotion.start = CONFIG.startPosition; } };
