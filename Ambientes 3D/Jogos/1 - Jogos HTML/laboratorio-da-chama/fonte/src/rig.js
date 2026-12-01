// Câmera própria com inércia, deslocamento do alvo e enquadramentos em várias escalas.
import * as THREE from 'three';
export const VIEWS = {
  pavio:   { nome: 'Pavio',   target: [0.05, 8.1, 0],  dist: 10,  az: 0.18, el: 0.1,  ap: 0.55 },
  macro:   { nome: 'Macro',   target: [0, 9.55, 0],    dist: 19,  az: 0.12, el: 0.1,  ap: 0.45 },
  bancada: { nome: 'Bancada', target: [-0.5, 6, -1],   dist: 55,  az: 0.2,  el: 0.36, ap: 0.18 },
  espelho: { nome: 'Reflexo', target: [-6, 8.6, 0.5],  dist: 34,  az: 0.98, el: 0.17, ap: 0.16 },
  topo:    { nome: 'Sombras', target: [0, 1, -2],      dist: 72,  az: 0.02, el: 1.3,  ap: 0.0 },
};
export class Rig {
  constructor(camera) { this.camera = camera; this.cur = { t: new THREE.Vector3(), dist: 30, az: .4, el: .3 }; this.goal = { t: new THREE.Vector3(), dist: 30, az: .2, el: .3 }; this.reduced = false; this.fit = 1; }
  view(id, snap) { const v = VIEWS[id]; this.goal.t.fromArray(v.target); this.goal.dist = v.dist; this.goal.az = v.az; this.goal.el = v.el; if (snap) { this.cur.t.copy(this.goal.t); Object.assign(this.cur, { dist: v.dist, az: v.az, el: v.el }); } return v; }
  orbit(dx, dy) { this.goal.az -= dx; this.goal.el = Math.min(1.45, Math.max(-0.12, this.goal.el + dy)); }
  zoom(f) { this.goal.dist = Math.min(100, Math.max(5, this.goal.dist * f)); }
  pan(dx, dy) { const k = this.goal.dist * 0.0013, right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1); this.goal.t.addScaledVector(right, -dx * k).addScaledVector(up, dy * k); this.goal.t.x = THREE.MathUtils.clamp(this.goal.t.x, -22, 22); this.goal.t.z = THREE.MathUtils.clamp(this.goal.t.z, -22, 22); this.goal.t.y = THREE.MathUtils.clamp(this.goal.t.y, 0, 22); }
  update(dt) {
    const k = this.reduced ? 1 : 1 - Math.exp(-dt * 6.5), c = this.cur, g = this.goal;
    c.t.lerp(g.t, k); c.dist += (g.dist - c.dist) * k; c.az += (g.az - c.az) * k; c.el += (g.el - c.el) * k;
    const d = c.dist * this.fit, el = Math.max(c.el, Math.asin(Math.max(-1, Math.min(1, (0.8 - c.t.y) / d))));
    this.camera.position.set(c.t.x + Math.sin(c.az) * Math.cos(el) * d, c.t.y + Math.sin(el) * d, c.t.z + Math.cos(c.az) * Math.cos(el) * d);
    this.camera.lookAt(c.t); this.camera.updateMatrixWorld();
  }
}
