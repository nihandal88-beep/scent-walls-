import * as THREE from 'three';
import { zoneWeights, paletteHSL } from './zones.js';

// Atmosphere around the walls: a soft gradient dome, a pale gallery floor tinted by
// the scent palette, coloured haze (fog), the Mint focus ring, the Sage sun glow and
// its drifting sun particles, and the zone signs.

const col = (hsl, dl = 0, ds = 0) => new THREE.Color().setHSL(hsl[0] / 360, Math.min(1, Math.max(0, hsl[1] + ds)), Math.min(0.95, Math.max(0.03, hsl[2] + dl)));
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function buildWorld(scene) {
  const R = rng(5);
  const disposables = [];
  const keep = (x) => { disposables.push(x); return x; };
  const time = { value: 0 };

  // sky dome (desaturated, like a hazy hall), sun only in Sage
  const skyU = {
    top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, bottom: { value: new THREE.Color() },
    sunDir: { value: new THREE.Vector3(0, 0.3, -1).normalize() }, sunColor: { value: new THREE.Color(1.0, 0.58, 0.22) }, sunAmt: { value: 0 }
  };
  const sky = new THREE.Mesh(keep(new THREE.SphereGeometry(400, 32, 16)), keep(new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top, horizon, bottom, sunColor; uniform vec3 sunDir; uniform float sunAmt; varying vec3 vDir;
      void main(){ vec3 d = normalize(vDir); float h = d.y;
        vec3 c = h > 0.0 ? mix(horizon, top, pow(h, 0.7)) : mix(horizon, bottom, pow(-h, 0.3));
        float s = max(dot(d, sunDir), 0.0);
        c += sunColor * (pow(s, 700.0) * 3.0 + pow(s, 40.0) * 0.5 + pow(s, 5.0) * 0.25) * sunAmt;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`
  })));
  sky.frustumCulled = false;
  scene.add(sky);

  scene.fog = new THREE.Fog(0xffffff, 5, 46); // coloured haze: each space reads as its own scent cloud
  const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1.7);
  const sun = new THREE.DirectionalLight(0xffffff, 1.3);
  sun.position.set(-5, 12, 6);
  scene.add(hemi, sun);

  // pale gallery floor, tinted continuously
  const gGeo = keep(new THREE.PlaneGeometry(26, 156, 26, 312));
  gGeo.rotateX(-Math.PI / 2); gGeo.translate(0, 0, -5);
  const gp = gGeo.attributes.position, gc = new Float32Array(gp.count * 3);
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i), z = gp.getZ(i);
    const c = col(paletteHSL(z).primary, 0, -0.35);
    c.setHSL(c.getHSL({}).h, 0.32, 0.8 - Math.min(0.08, Math.abs(x) * 0.006));
    gc.set([c.r, c.g, c.b], i * 3);
  }
  gGeo.setAttribute('color', new THREE.BufferAttribute(gc, 3));
  scene.add(new THREE.Mesh(gGeo, keep(new THREE.MeshLambertMaterial({ vertexColors: true }))));

  // Mint: a single focus ring at eye height inside the pod, breathing 6× per minute
  const focus = new THREE.Mesh(keep(new THREE.TorusGeometry(0.4, 0.011, 8, 96)), keep(new THREE.MeshBasicMaterial({ color: 0xffc81e })));
  focus.position.set(0, 1.6, -1.4);
  scene.add(focus);

  // Sage: sun particles drifting in from the low warm light
  const SUN_N = 600, src = new THREE.Vector3(0, 30, -120);
  const sp = new Float32Array(SUN_N * 3), sc = new Float32Array(SUN_N * 3), sv = new Float32Array(SUN_N * 3);
  const spawn = (i, first) => {
    const a = R() * Math.PI * 2, r = R() * 10;
    sp[i * 3] = src.x + Math.cos(a) * r; sp[i * 3 + 1] = src.y + Math.sin(a) * r * 0.5; sp[i * 3 + 2] = src.z + (first ? R() * 110 : 0);
    sv[i * 3] = (R() - 0.5) * 1.4; sv[i * 3 + 1] = -0.2 - R() * 0.2; sv[i * 3 + 2] = 3 + R() * 4;
  };
  for (let i = 0; i < SUN_N; i++) spawn(i, true);
  const sunGeo = keep(new THREE.BufferGeometry());
  sunGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3).setUsage(THREE.DynamicDrawUsage));
  sunGeo.setAttribute('color', new THREE.BufferAttribute(sc, 3).setUsage(THREE.DynamicDrawUsage));
  const sunPts = new THREE.Points(sunGeo, keep(new THREE.PointsMaterial({ size: 0.4, map: keep(glowTexture()), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));
  sunPts.frustumCulled = false;
  scene.add(sunPts);

  // zone signs
  const label = (title, sub, color) => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 200;
    const x = c.getContext('2d');
    x.fillStyle = 'rgba(255,255,255,0.75)'; x.beginPath(); x.roundRect(0, 0, 512, 200, 26); x.fill();
    x.fillStyle = color; x.font = '700 84px Arial, sans-serif'; x.fillText(title, 32, 100);
    x.font = '44px Arial, sans-serif'; x.globalAlpha = 0.8; x.fillText(sub, 34, 165);
    const tex = keep(new THREE.CanvasTexture(c)); tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: tex, fog: false })));
    s.scale.set(1.5, 0.58, 1);
    return s;
  };
  [['MINT', 'focus · silence', 2.9, 2.9, 4.6, '#7a5b00'],
    ['LAVENDER', 'deep sea', 2.3 * Math.sin(45 * 0.17), 2.9, 49.5, '#3b2a78'],
    ['SAGE', 'sun · distant forest', 2.3 * Math.sin(-45 * 0.17), 2.9, -40.5, '#2f4a1f']
  ].forEach(([t, s, x, y, z, c]) => { const l = label(t, s, c); l.position.set(x, y, z); scene.add(l); });

  function update(dt, head, elapsed) {
    time.value = elapsed;
    const pal = paletteHSL(head.z), w = zoneWeights(head.z);
    skyU.top.value.copy(col(pal.secondary, 0.02, -0.25));
    skyU.horizon.value.copy(col(pal.secondary, 0.2, -0.22)).lerp(col(pal.primary, 0.22, -0.2), 0.4);
    skyU.bottom.value.copy(col(pal.primary, 0.1, -0.3));
    skyU.sunAmt.value = w.sage;
    sky.position.copy(head);
    scene.fog.color.copy(skyU.horizon.value);
    hemi.color.copy(col(pal.secondary, 0.2, -0.2)); hemi.groundColor.copy(col(pal.primary, 0, -0.2));
    sun.color.setRGB(1, 1, 1).lerp(new THREE.Color(1, 0.72, 0.45), w.sage);
    focus.scale.setScalar(1 + 0.08 * Math.sin(elapsed * Math.PI * 2 / 10));

    for (let i = 0; i < SUN_N; i++) {
      sp[i * 3] += sv[i * 3] * dt; sp[i * 3 + 1] += sv[i * 3 + 1] * dt; sp[i * 3 + 2] += sv[i * 3 + 2] * dt;
      if (sp[i * 3 + 2] > -8 || sp[i * 3 + 1] < 0.3) spawn(i, false);
      const f = Math.min(1, (sp[i * 3 + 2] - src.z) / 25) * (0.2 + 0.8 * zoneWeights(sp[i * 3 + 2]).sage);
      sc[i * 3] = f; sc[i * 3 + 1] = 0.62 * f; sc[i * 3 + 2] = 0.25 * f;
    }
    sunGeo.attributes.position.needsUpdate = true; sunGeo.attributes.color.needsUpdate = true;
  }

  return { update, dispose() { for (const d of disposables) d.dispose?.(); } };
}

export function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,0.6)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
