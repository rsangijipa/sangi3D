import * as THREE from 'three';
import { CONTAINERS } from '../data/catalog.js';
import { WORKBENCH_Y } from './FloristWorld.js';

// Catálogo tridimensional de 12 recipientes e suportes com paredes com espessura real,
// interior, fundo, espuma floral/kenzan e colisor para física de hastes.
export class ContainerSystem {
  constructor(scene, materials) {
    this.scene = scene;
    this.materials = materials;
    this.group = new THREE.Group();
    this.group.name = 'ActiveContainer';
    this.scene.add(this.group);

    this.containerId = 'suporte_bancada';
    this.customColor = null;
    this.scale = 1.0;
    this.center = new THREE.Vector3(0, WORKBENCH_Y, 0.22);
  }

  get activeDef() {
    return CONTAINERS.find((c) => c.id === this.containerId) || CONTAINERS[0];
  }

  setContainer(id, { color = null, scale = 1.0 } = {}) {
    this.containerId = CONTAINERS.some((c) => c.id === id) ? id : 'suporte_bancada';
    this.customColor = color;
    this.scale = Math.max(0.7, Math.min(1.4, scale));
    this.rebuild();
  }

  rebuild() {
    while (this.group.children.length) {
      const ch = this.group.children[0];
      ch.geometry?.dispose();
      this.group.remove(ch);
    }

    const def = this.activeDef;
    if (def.id === 'suporte_bancada') return; // Usa o suporte fixo da bancada

    const mat = this.materials.getContainerMaterial(def, this.customColor);
    const r = def.radius * this.scale;
    const h = def.height * this.scale;
    const wall = Math.min(0.014, r * 0.12);

    if (def.tipo === 'box') {
      const s = r * 1.9;
      const base = new THREE.Mesh(new THREE.BoxGeometry(s, wall, s), mat);
      base.position.set(this.center.x, WORKBENCH_Y + wall / 2, this.center.z);
      base.castShadow = true;
      base.receiveShadow = true;
      this.group.add(base);

      const wallSpecs = [
        [s, h, wall, 0, h / 2, s / 2 - wall / 2],
        [s, h, wall, 0, h / 2, -s / 2 + wall / 2],
        [wall, h, s - wall * 2, s / 2 - wall / 2, h / 2, 0],
        [wall, h, s - wall * 2, -s / 2 + wall / 2, h / 2, 0],
      ];
      for (const [w, hh, d, x, y, z] of wallSpecs) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), mat);
        m.position.set(this.center.x + x, WORKBENCH_Y + y, this.center.z + z);
        m.castShadow = true;
        m.receiveShadow = true;
        this.group.add(m);
      }
    } else {
      // Perfil em LatheGeometry com parede externa, borda arredondada e parede interna real
      const neckR = def.tipo === 'bottle' ? r * 0.45 : def.tipo === 'ikebana' ? r * 0.98 : r * 0.85;
      const bellyR = def.tipo === 'bottle' ? r * 1.15 : r;
      const pts = [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(r * 0.82, 0),
        new THREE.Vector2(bellyR, h * 0.45),
        new THREE.Vector2(neckR, h * 0.92),
        new THREE.Vector2(neckR + wall * 0.4, h),
        new THREE.Vector2(neckR - wall, h),
        new THREE.Vector2(neckR - wall * 1.1, h * 0.9),
        new THREE.Vector2(bellyR - wall, h * 0.45),
        new THREE.Vector2(r * 0.82 - wall, wall),
        new THREE.Vector2(0, wall),
      ];
      const geo = new THREE.LatheGeometry(pts, 28);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(this.center);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }

    // Espuma floral ou Kenzan (suporte de agulhas para Ikebana)
    if (def.hasFoam) {
      const foam = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.72, r * 0.7, h * 0.7, 16),
        new THREE.MeshStandardMaterial({ color: '#426a45', roughness: 0.95 })
      );
      foam.position.set(this.center.x, WORKBENCH_Y + h * 0.42, this.center.z);
      this.group.add(foam);
    } else if (def.hasKenzan) {
      const kenzan = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.058, 0.018, 16),
        new THREE.MeshStandardMaterial({ color: '#8a8d8f', metalness: 0.8, roughness: 0.35 })
      );
      kenzan.position.set(this.center.x, WORKBENCH_Y + 0.02, this.center.z);
      this.group.add(kenzan);
    }
  }

  getCollider() {
    const def = this.activeDef;
    if (def.id === 'suporte_bancada') return null;
    return {
      center: this.center,
      radius: def.radius * this.scale,
      height: def.height * this.scale,
      bottomY: WORKBENCH_Y + 0.015,
    };
  }

  dispose() {
    this.setContainer('suporte_bancada');
  }
}
