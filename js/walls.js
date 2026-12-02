import * as THREE from 'three';
import { paletteHSL, zoneWeights, ZONES } from './zones.js';

// Two wall languages taken from the references:
//   ROD WALLS  – serpentine screens of thin vertical rods forming a labyrinth of
//                pockets and passages (reference 1).
//   SLAT PODS  – cocoons of stacked, wavy horizontal slats with a bench inside, one
//                at each scent core (reference 2).
// Every element is coloured from the continuous scent palette, so the walls shade
// through the rainbow between spaces. Every element can be pushed by the hands: it
// gives way, springs back with a slight wobble, and releases scent mist where touched.

const col = (hsl, dl = 0, ds = 0) => new THREE.Color().setHSL(hsl[0] / 360, Math.min(1, Math.max(0, hsl[1] + ds)), Math.min(0.92, Math.max(0.05, hsl[2] + dl)));
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

const ROD_SPACING = 0.16, ROD_R = 0.022;
const PODS = [
  { x: 2.3 * Math.sin(45 * 0.17), z: 45, r: 3.2, open: 'z' },   // Lavender core (on the corridor axis)
  { x: 0, z: 0, r: 3.5, open: 'z' },                            // Mint core (focus)
  { x: 2.3 * Math.sin(-45 * 0.17), z: -45, r: 3.2, open: 'z' }, // Sage core
  { x: 6.6, z: 22, r: 1.9, open: -Math.PI / 2 },   // small pods in the transitions
  { x: -6.6, z: -22, r: 1.9, open: Math.PI / 2 }
];

export class Walls {
  constructor(scene) {
    const R = rng(11);
    this.el = []; // element records
    const rods = [], slats = [];

    // ---------- rod walls -------------------------------------------------------
    const nearPod = (x, z, pad) => PODS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + pad);
    const heightAt = (x, z, s, extra = 0) => {
      const w = zoneWeights(z);
      return 2.35 + extra
        + 0.35 * Math.sin(s * 0.33)                                   // swooping top like the reference
        + w.lavender * 0.6 * (0.5 + 0.5 * Math.sin(z * 0.55 + x * 0.3)) // wave crests
        + w.sage * 0.45 * (0.5 + 0.5 * Math.sin(z * 0.21));
    };
    const addPolyline = (pts, { extra = 0, gaps = null } = {}) => {
      let s = 0, acc = 0;
      for (let i = 1; i < pts.length; i++) {
        const [x0, z0] = pts[i - 1], [x1, z1] = pts[i];
        const L = Math.hypot(x1 - x0, z1 - z0);
        if (L < 1e-6) continue;
        const tx = (x1 - x0) / L, tz = (z1 - z0) / L;
        for (let d = ROD_SPACING - acc; d <= L; d += ROD_SPACING) {
          const x = x0 + tx * d, z = z0 + tz * d, sd = s + d;
          if (nearPod(x, z, 0.9) || (gaps && gaps(x, z, sd))) continue;
          rods.push({ x, z, h: heightAt(x, z, sd, extra), nx: -tz, nz: tx });
        }
        acc = (acc + L) % ROD_SPACING; s += L;
      }
    };
    const line = (fx, z0, z1, step = 0.2) => { const p = []; for (let z = z0; z >= z1; z -= step) p.push([fx(z), z]); return p; };

    // Serpentine corridor (snakes left and right; openings lead into side pockets)
    addPolyline(line((z) => -4.1 + 2.3 * Math.sin(z * 0.17), 64, -74), { gaps: (x, z) => ((z + 400) % 13) < 2.2 });
    addPolyline(line((z) => 4.1 + 2.3 * Math.sin(z * 0.17), 64, -74), { gaps: (x, z) => ((z + 406.5) % 13) < 2.2 });
    // Outer enclosure, taller
    addPolyline(line((z) => -9.4 + 0.7 * Math.sin(z * 0.09), 66, -76), { extra: 0.7 });
    addPolyline(line((z) => 9.4 + 0.7 * Math.sin(z * 0.09 + 1), 66, -76), { extra: 0.7 });
    // Curved end walls
    for (const zc of [66, -76]) { const p = []; for (let x = -9.4; x <= 9.4; x += 0.2) p.push([x, zc + Math.sign(zc) * 1.2 * Math.cos(x / 9.4 * Math.PI / 2)]); addPolyline(p, { extra: 0.7 }); }
    // Free-standing curved screens in the pockets (arcs)
    for (let z = 58; z > -72; z -= 8.5) {
      const side = Math.round((z + 100) / 8.5) % 2 ? 1 : -1, cx = side * (6.9 + R() * 0.6), cz = z + (R() - 0.5) * 2;
      if (PODS.some((p) => Math.hypot(cx - p.x, cz - p.z) < p.r + 2.4)) continue;
      const r = 1.4 + R() * 0.8, a0 = (side > 0 ? Math.PI : 0) + (R() - 0.5) * 0.8, span = 2.2 + R() * 0.9, p = [];
      for (let a = a0 - span / 2; a <= a0 + span / 2; a += 0.05) p.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
      addPolyline(p, { extra: -0.2 });
    }

    // ---------- slat pods -------------------------------------------------------
    for (const P of PODS) {
      const big = P.r > 3, rings = big ? 26 : 19, top = big ? 3.4 : 2.6;
      for (let j = 0; j < rings; j++) {
        const y = 0.3 + j * (top - 0.3) / (rings - 1), u = y / top;
        // cocoon profile: bulges in the middle, closes into a canopy at the top
        let r = P.r * (0.86 + 0.2 * Math.sin(Math.PI * Math.min(1, u * 1.15)));
        if (u > 0.82) r *= 1 - (u - 0.82) * 2.6;
        const n = Math.max(10, Math.round((2 * Math.PI * r) / 0.36));
        for (let k = 0; k < n; k++) {
          const a = (k / n) * Math.PI * 2;
          const wob = 0.14 * Math.sin(a * 3 + j * 0.45) + 0.06 * Math.sin(a * 7 - j * 0.3); // organic, wavy edges
          const rr = r + wob;
          // doorways below 2.25 m
          if (y < 2.25) {
            if (P.open === 'z' && Math.abs(Math.cos(a)) > 0.9) continue;
            if (typeof P.open === 'number' && Math.cos(a - P.open) > 0.86) continue;
          }
          slats.push({ x: P.x + Math.sin(a) * rr, z: P.z + Math.cos(a) * rr, y, ry: a, nx: Math.sin(a), nz: Math.cos(a), len: (2 * Math.PI * rr) / n * 1.02 });
        }
      }
    }

    // ---------- meshes ------------------------------------------------------------
    const rodGeo = new THREE.CylinderGeometry(ROD_R, ROD_R, 1, 6); rodGeo.translate(0, 0.5, 0);
    const slatGeo = new THREE.BoxGeometry(1, 0.045, 0.3);
    this.rodMesh = new THREE.InstancedMesh(rodGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), rods.length);
    this.slatMesh = new THREE.InstancedMesh(slatGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), slats.length);
    for (const m of [this.rodMesh, this.slatMesh]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }

    rods.forEach((r, i) => {
      this.el.push({ kind: 0, mesh: this.rodMesh, idx: i, bx: r.x, by: 0, bz: r.z, h: r.h, ry: 0, len: 0, nx: r.nx, nz: r.nz, dx: 0, dz: 0, vx: 0, vz: 0, active: false });
      const c = col(paletteHSL(r.z).primary, -0.04, 0.05);
      this.rodMesh.setColorAt(i, c);
    });
    slats.forEach((s, i) => {
      this.el.push({ kind: 1, mesh: this.slatMesh, idx: i, bx: s.x, by: s.y, bz: s.z, h: 0.045, ry: s.ry, len: s.len, nx: s.nx, nz: s.nz, dx: 0, dz: 0, vx: 0, vz: 0, active: false });
      const p = paletteHSL(s.z);
      const c = col(p.primary, -0.12 + (R() - 0.5) * 0.06, -0.12).lerp(col(p.secondary, -0.1), 0.25);
      this.slatMesh.setColorAt(i, c);
    });
    this.el.forEach((e) => this._write(e));
    this.rodMesh.instanceColor.needsUpdate = true; this.slatMesh.instanceColor.needsUpdate = true;
    this.rodMesh.computeBoundingSphere(); this.slatMesh.computeBoundingSphere();

    // spatial grid (1 m cells) on rest positions
    this.grid = new Map();
    this.el.forEach((e, i) => {
      const k = this._key(Math.floor(e.bx), Math.floor(e.bz));
      let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(i);
    });
    this.activeList = [];
    this.touched = 0;
    this.near = []; this._nearT = 0;
    this.counts = { rods: rods.length, slats: slats.length };

    // benches inside the pods
    const benchMat = new THREE.MeshLambertMaterial({ color: 0xf1ece4 });
    const benchGeo = new THREE.BoxGeometry(1.1, 0.42, 0.55); benchGeo.translate(0, 0.21, 0);
    for (const P of PODS) {
      const n = P.r > 3 ? 6 : 3;
      for (let k = 0; k < n; k++) {
        const a = (k + 0.5) / n * Math.PI * 2 + (P.open === 'z' ? 0 : P.open + Math.PI);
        if (P.open === 'z' && Math.abs(Math.cos(a)) > 0.8) continue;
        const b = new THREE.Mesh(benchGeo, benchMat);
        b.position.set(P.x + Math.sin(a) * P.r * 0.68, 0, P.z + Math.cos(a) * P.r * 0.68);
        b.rotation.y = a + Math.PI / 2;
        scene.add(b);
      }
    }
  }

  _key(cx, cz) { return (cx + 1000) * 4000 + (cz + 1000); }

  _write(e) {
    const m4 = Walls._m4, q = Walls._q, v = Walls._v, s = Walls._s, ax = Walls._ax;
    const d = Math.hypot(e.dx, e.dz);
    if (e.kind === 0) {
      // rods tilt from their base: the top travels by (dx, dz)
      if (d > 1e-5) q.setFromAxisAngle(ax.set(e.dz / d, 0, -e.dx / d), Math.atan2(d, e.h)); else q.identity();
      m4.compose(v.set(e.bx, 0, e.bz), q, s.set(1, e.h, 1));
    } else {
      q.setFromAxisAngle(ax.set(0, 1, 0), e.ry + (e.dx * e.nz - e.dz * e.nx) * 0.6);
      m4.compose(v.set(e.bx + e.dx, e.by, e.bz + e.dz), q, s.set(e.len, 1, 1));
    }
    e.mesh.setMatrixAt(e.idx, m4);
  }

  // Elements within ~16 m of the head (refreshed twice a second), used for ambient mist.
  randomNear(head) {
    if (!this.near.length) return null;
    // pick the closer of two random elements: more mist near the visitor
    const a = this.el[this.near[(Math.random() * this.near.length) | 0]], b = this.el[this.near[(Math.random() * this.near.length) | 0]];
    return Math.hypot(a.bx - head.x, a.bz - head.z) < Math.hypot(b.bx - head.x, b.bz - head.z) ? a : b;
  }

  _refreshNear(head) {
    this.near.length = 0;
    const cx = Math.floor(head.x), cz = Math.floor(head.z);
    for (let a = -13; a <= 13; a++) for (let b = -13; b <= 13; b++) {
      const arr = this.grid.get(this._key(cx + a, cz + b));
      if (arr) for (const i of arr) this.near.push(i);
    }
  }

  // points: hand points [[x,y,z], …] grouped per hand → contacts for mist + sound
  update(dt, head, handsPoints) {
    this._nearT -= dt;
    if (this._nearT <= 0) { this._nearT = 0.5; this._refreshNear(head); }
    const contacts = [];
    const RH = 0.13; // hand blob radius around each joint
    for (const pts of handsPoints) {
      let best = null;
      for (const P of pts) {
        const cx = Math.floor(P[0]), cz = Math.floor(P[2]);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
          const arr = this.grid.get(this._key(cx + a, cz + b));
          if (!arr) continue;
          for (const i of arr) {
            const e = this.el[i];
            let ex, ez, frac = 1;
            if (e.kind === 0) {
              if (P[1] < 0.05 || P[1] > e.h + 0.05) continue;
              frac = Math.max(0.15, P[1] / e.h);
              ex = e.bx + e.dx * frac; ez = e.bz + e.dz * frac;
            } else {
              if (Math.abs(P[1] - e.by) > 0.1) continue;
              ex = e.bx + e.dx; ez = e.bz + e.dz;
            }
            const vx = ex - P[0], vz = ez - P[2], dist = Math.hypot(vx, vz);
            const reach = RH + (e.kind === 0 ? ROD_R : 0.16);
            if (dist >= reach) continue;
            // kinematic push: move the element just out of the hand
            const ux = dist > 1e-4 ? vx / dist : e.nx, uz = dist > 1e-4 ? vz / dist : e.nz;
            const need = (reach - dist) / frac;
            const ndx = e.dx + ux * need, ndz = e.dz + uz * need, nm = Math.hypot(ndx, ndz), lim = e.kind === 0 ? 0.7 : 0.35;
            const k = nm > lim ? lim / nm : 1;
            e.vx = (ndx * k - e.dx) / Math.max(dt, 1e-3); e.vz = (ndz * k - e.dz) / Math.max(dt, 1e-3);
            e.dx = ndx * k; e.dz = ndz * k;
            this._activate(e);
            if (!best || need > best.strength) best = { x: P[0], y: P[1], z: P[2], ux, uz, strength: need, kind: e.kind };
          }
        }
      }
      if (best) contacts.push(best);
    }
    // springs: elements return to rest with a gentle wobble
    const K = 38, C = 2 * Math.sqrt(K) * 0.32;
    const list = this.activeList;
    for (let n = list.length - 1; n >= 0; n--) {
      const e = list[n];
      e.vx += (-K * e.dx - C * e.vx) * dt; e.vz += (-K * e.dz - C * e.vz) * dt;
      e.dx += e.vx * dt; e.dz += e.vz * dt;
      this._write(e);
      if (Math.abs(e.dx) + Math.abs(e.dz) < 1e-4 && Math.abs(e.vx) + Math.abs(e.vz) < 1e-3) {
        e.dx = e.dz = e.vx = e.vz = 0; this._write(e); e.active = false; list[n] = list[list.length - 1]; list.pop();
      }
    }
    if (list.length || contacts.length) { this.rodMesh.instanceMatrix.needsUpdate = true; this.slatMesh.instanceMatrix.needsUpdate = true; }
    this.touched += contacts.length ? dt : 0;
    return contacts;
  }

  _activate(e) { if (!e.active) { e.active = true; this.activeList.push(e); } }

  // Desktop click / impulse: push elements around a point away from `dir`.
  impulse(point, dirX, dirZ, strength = 1.6) {
    const cx = Math.floor(point.x), cz = Math.floor(point.z);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const arr = this.grid.get(this._key(cx + a, cz + b));
      if (!arr) continue;
      for (const i of arr) {
        const e = this.el[i];
        const ey = e.kind === 0 ? Math.min(point.y, e.h) : e.by;
        const d = Math.hypot(e.bx - point.x, ey - point.y, e.bz - point.z);
        if (d > 0.7) continue;
        const f = strength * (1 - d / 0.7) * (e.kind === 0 ? 1 : 0.5);
        e.vx += dirX * f; e.vz += dirZ * f;
        this._activate(e);
      }
    }
  }

  // Keep the head out of the walls: returns a horizontal correction.
  collide(head, radius = 0.32) {
    let cx = 0, cz = 0;
    const gx = Math.floor(head.x), gz = Math.floor(head.z);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const arr = this.grid.get(this._key(gx + a, gz + b));
      if (!arr) continue;
      for (const i of arr) {
        const e = this.el[i];
        if (e.kind === 1 && (e.by > head.y + 0.2 || e.by < 0.25)) continue;
        const vx = head.x + cx - e.bx, vz = head.z + cz - e.bz, d = Math.hypot(vx, vz);
        const rr = radius + (e.kind === 0 ? ROD_R : 0.12);
        if (d < rr && d > 1e-4) { cx += vx / d * (rr - d); cz += vz / d * (rr - d); }
      }
    }
    return [cx, cz];
  }

  get meshes() { return [this.rodMesh, this.slatMesh]; }
  elementOf(mesh, instanceId) { return this.el[(mesh === this.rodMesh ? 0 : this.counts.rods) + instanceId]; }
}
Walls._m4 = new THREE.Matrix4(); Walls._q = new THREE.Quaternion(); Walls._v = new THREE.Vector3(); Walls._s = new THREE.Vector3(); Walls._ax = new THREE.Vector3();
export { PODS };
