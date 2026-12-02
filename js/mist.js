import * as THREE from 'three';
import { paletteHSL } from './zones.js';

// Scent mist: soft, coloured clouds that the walls breathe out all the time,
// and that burst out where a hand pushes a wall. The colour is the scent
// palette at the point of release (mixing primary and secondary colours), so
// Lavender breathes blue/purple, Mint yellow and Sage green/orange — with rainbow
// mists in the transitions. Hands moving through the mist stir it.

const LUT_MIN = -100, LUT_MAX = 100, STEP = 0.5;

export class Mist {
  constructor(scene, renderer, count = 1600) {
    this.n = count; this.renderer = renderer;
    const N = count, f = () => new Float32Array(N);
    Object.assign(this, { px: f(), py: f(), pz: f(), vx: f(), vy: f(), vz: f(), age: f(), life: f(), s0: f(), a0: f() });
    this.life.fill(1); this.age.fill(2); // all dead
    this.next = 0;

    // two colour LUTs along z
    const L = Math.round((LUT_MAX - LUT_MIN) / STEP) + 1, c = new THREE.Color();
    this.lutP = new Float32Array(L * 3); this.lutS = new Float32Array(L * 3);
    for (let i = 0; i < L; i++) {
      const p = paletteHSL(LUT_MIN + i * STEP);
      // saturated and a little deeper than the pale haze, so the scent clouds read clearly
      c.setHSL(p.primary[0] / 360, Math.min(1, p.primary[1] + 0.25), Math.min(0.6, p.primary[2] - 0.02)); this.lutP.set([c.r, c.g, c.b], i * 3);
      c.setHSL(p.secondary[0] / 360, Math.min(1, p.secondary[1] + 0.15), Math.min(0.6, p.secondary[2] - 0.06)); this.lutS.set([c.r, c.g, c.b], i * 3);
    }

    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(N * 3); this.col = new Float32Array(N * 3);
    this.alpha = new Float32Array(N); this.size = new Float32Array(N);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.uScale = { value: 400 };
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: this.uScale },
      transparent: true, depthWrite: false, fog: false,
      vertexShader: `attribute vec3 color; attribute float alpha; attribute float size; uniform float uScale;
        varying vec3 vC; varying float vA;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = min(size * uScale / max(-mv.z, 0.1), 420.0);
          vA = alpha * smoothstep(0.15, 0.9, -mv.z);          // fade when very close to the eye
          vC = color; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC; varying float vA;
        void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d);
          gl_FragColor = vec4(vC, a * a * vA);
          #include <colorspace_fragment>
        }`
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.geo = g;
    scene.add(this.points);
    this._v = new THREE.Vector2();
  }

  _lut(z, mixS) {
    const i = Math.min(this.lutP.length / 3 - 1, Math.max(0, Math.round((z - LUT_MIN) / STEP))) * 3;
    return [this.lutP[i] + (this.lutS[i] - this.lutP[i]) * mixS, this.lutP[i + 1] + (this.lutS[i + 1] - this.lutP[i + 1]) * mixS, this.lutP[i + 2] + (this.lutS[i + 2] - this.lutP[i + 2]) * mixS];
  }

  emit(x, y, z, vx, vy, vz, { size = 0.6, alpha = 0.22, life = 7 } = {}) {
    const i = this.next; this.next = (this.next + 1) % this.n;
    this.px[i] = x; this.py[i] = y; this.pz[i] = z;
    this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.age[i] = 0; this.life[i] = life * (0.75 + Math.random() * 0.5);
    this.s0[i] = size * (0.7 + Math.random() * 0.6); this.a0[i] = alpha;
    const c = this._lut(z, Math.random());
    this.col.set(c, i * 3);
  }

  // A burst of scent where a wall was pushed.
  burst(c, strength = 1) {
    const n = Math.min(28, 8 + Math.round(strength * 40));
    for (let k = 0; k < n; k++) {
      const side = Math.random() < 0.6 ? 1 : -1, sp = 0.25 + Math.random() * 0.6;
      this.emit(c.x + (Math.random() - 0.5) * 0.15, c.y + (Math.random() - 0.5) * 0.2, c.z + (Math.random() - 0.5) * 0.15,
        c.ux * sp * side + (Math.random() - 0.5) * 0.35, 0.05 + Math.random() * 0.2, c.uz * sp * side + (Math.random() - 0.5) * 0.35,
        { size: 0.4 + Math.random() * 0.4, alpha: 0.55, life: 5.5 });
    }
  }

  // hands: [{ palm:[x,y,z], vel:[x,y,z] }]
  update(dt, t, hands) {
    this.uScale.value = this.renderer.getDrawingBufferSize(this._v).y * 0.5;
    const { px, py, pz, vx, vy, vz, age, life, s0, a0, pos, alpha, size } = this;
    const damp = Math.exp(-0.55 * dt);
    for (let i = 0; i < this.n; i++) {
      if (age[i] >= life[i]) { alpha[i] = 0; continue; }
      age[i] += dt;
      const u = age[i] / life[i];
      vx[i] = vx[i] * damp + Math.sin(t * 0.4 + i * 1.7) * 0.05 * dt;
      vz[i] = vz[i] * damp + Math.cos(t * 0.33 + i * 2.3) * 0.05 * dt;
      vy[i] = vy[i] * damp + 0.018 * dt;
      for (const h of hands) {
        const dx = px[i] - h.palm[0], dy = py[i] - h.palm[1], dz = pz[i] - h.palm[2], q = dx * dx + dy * dy + dz * dz;
        if (q < 0.25) { const w = (1 - Math.sqrt(q) / 0.5) * 3 * dt; vx[i] += h.vel[0] * w; vy[i] += h.vel[1] * w; vz[i] += h.vel[2] * w; }
      }
      px[i] += vx[i] * dt; py[i] += vy[i] * dt; pz[i] += vz[i] * dt;
      if (py[i] < 0.05) { py[i] = 0.05; vy[i] = Math.abs(vy[i]) * 0.3; }
      pos[i * 3] = px[i]; pos[i * 3 + 1] = py[i]; pos[i * 3 + 2] = pz[i];
      size[i] = s0[i] * (0.6 + 1.6 * u);
      alpha[i] = a0[i] * Math.min(1, u / 0.12) * Math.pow(1 - u, 1.4);
    }
    const A = this.geo.attributes;
    A.position.needsUpdate = A.alpha.needsUpdate = A.size.needsUpdate = A.color.needsUpdate = true;
  }

  dispose() { this.geo.dispose(); this.mat.dispose(); this.points.parent?.remove(this.points); }
}
