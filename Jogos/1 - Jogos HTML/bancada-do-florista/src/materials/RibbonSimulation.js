import * as THREE from 'three';
import { RIBBONS } from '../data/catalog.js';
import { BOUQUET_ANCHOR } from '../world/FloristWorld.js';

// Simulação de fitas e cordões com tensão, comprimento das pontas e 4 estilos de amarração documentados:
// 'classic_bow' (laço clássico), 'double_bow' (laço duplo), 'simple_knot' (nó simples), 'spiral_wrap' (amarração em espiral).
export class RibbonSimulation {
  constructor(scene, materials) {
    this.scene = scene;
    this.materials = materials;
    this.group = new THREE.Group();
    this.group.name = 'RibbonWrap';
    this.scene.add(this.group);

    this.ribbonId = null;
    this.tension = 0.65; // 0..1 influencia o aperto do ponto de amarração
    this.knotStyle = 'classic_bow';
    this.tailLength = 0.16;
  }

  setRibbon(ribbonId, opts = {}) {
    this.ribbonId = ribbonId;
    if (typeof opts.tension === 'number') this.tension = Math.max(0.1, Math.min(1, opts.tension));
    if (opts.knotStyle) this.knotStyle = opts.knotStyle;
    if (typeof opts.tailLength === 'number') this.tailLength = Math.max(0.05, Math.min(0.28, opts.tailLength));
    this.rebuild();
  }

  getTieRadius() {
    // Tensão maior comprime as hastes no ponto de amarração
    return 0.095 - this.tension * 0.048;
  }

  rebuild() {
    while (this.group.children.length) {
      const ch = this.group.children[0];
      ch.geometry?.dispose();
      this.group.remove(ch);
    }
    if (!this.ribbonId) return;

    const def = RIBBONS.find((r) => r.id === this.ribbonId) || RIBBONS[0];
    const mat = this.materials.getRibbonMaterial(def);
    const radius = this.getTieRadius() + 0.008;
    const y = BOUQUET_ANCHOR.y - 0.01;
    const bandH = def.width;

    // Volta(s) ao redor das hastes
    const turns = this.knotStyle === 'spiral_wrap' ? 3 : 1;
    for (let t = 0; t < turns; t++) {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius * 0.98, bandH, 24, 1, true),
        mat
      );
      band.position.set(BOUQUET_ANCHOR.x, y - t * (bandH * 1.15), BOUQUET_ANCHOR.z);
      band.castShadow = true;
      this.group.add(band);
    }

    // Nó central
    const knot = new THREE.Mesh(new THREE.SphereGeometry(bandH * 0.55, 10, 8), mat);
    knot.position.set(BOUQUET_ANCHOR.x, y, BOUQUET_ANCHOR.z + radius + 0.004);
    this.group.add(knot);

    // Alças do laço (para laço clássico ou duplo)
    if (this.knotStyle === 'classic_bow' || this.knotStyle === 'double_bow') {
      const loops = this.knotStyle === 'double_bow' ? 4 : 2;
      for (let i = 0; i < loops; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const tier = Math.floor(i / 2);
        const loop = new THREE.Mesh(new THREE.TorusGeometry(0.032 - tier * 0.007, bandH * 0.25, 8, 18), mat);
        loop.position.set(
          BOUQUET_ANCHOR.x + side * (0.032 - tier * 0.006),
          y + tier * 0.014,
          BOUQUET_ANCHOR.z + radius + 0.008
        );
        loop.rotation.y = side * 0.35;
        loop.scale.set(1.25, 0.72, 0.5);
        loop.castShadow = true;
        this.group.add(loop);
      }
    }

    // Pontas pendentes da fita
    for (const side of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(BOUQUET_ANCHOR.x + side * 0.008, y, BOUQUET_ANCHOR.z + radius + 0.005),
        new THREE.Vector3(BOUQUET_ANCHOR.x + side * 0.032, y - this.tailLength * 0.5, BOUQUET_ANCHOR.z + radius + 0.018),
        new THREE.Vector3(BOUQUET_ANCHOR.x + side * 0.048, y - this.tailLength, BOUQUET_ANCHOR.z + radius + 0.01),
      ]);
      const tailGeo = new THREE.TubeGeometry(curve, 10, bandH * 0.24, 6, false);
      const tail = new THREE.Mesh(tailGeo, mat);
      tail.scale.set(1, 1, 0.35);
      tail.castShadow = true;
      this.group.add(tail);
    }
  }

  dispose() {
    this.setRibbon(null);
  }
}
