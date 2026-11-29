/**
 * SecondaryEcosystem.js — Butterflies, dragonflies, ladybugs, ants, beetles,
 * spiders, and distant soaring birds inhabiting the living meadow.
 */
import * as THREE from 'three';

export class SecondaryEcosystem {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.actors = new Map();
  }

  _buildActor(s) {
    const g = new THREE.Group();
    if (s.kind === 'butterfly') {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 6), new THREE.MeshStandardMaterial({ color: 0x2a1d15 }));
      body.rotation.x = Math.PI / 2;
      const wMat = new THREE.MeshStandardMaterial({ color: 0xf28f3b, side: THREE.DoubleSide, roughness: 0.5 });
      const wL = new THREE.Mesh(new THREE.CircleGeometry(0.045, 7), wMat);
      wL.rotation.x = -Math.PI / 2; wL.position.x = -0.04;
      const wR = new THREE.Mesh(new THREE.CircleGeometry(0.045, 7), wMat);
      wR.rotation.x = -Math.PI / 2; wR.position.x = 0.04;
      g.add(body, wL, wR);
      g.userData = { wL, wR };
    } else if (s.kind === 'dragonfly') {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.004, 0.11, 6), new THREE.MeshStandardMaterial({ color: 0x3894a3, metalness: 0.4, roughness: 0.3 }));
      body.rotation.x = Math.PI / 2;
      const wMat = new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.65, side: THREE.DoubleSide });
      const wL = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.02), wMat);
      wL.rotation.x = -Math.PI / 2; wL.position.x = -0.045;
      const wR = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.02), wMat);
      wR.rotation.x = -Math.PI / 2; wR.position.x = 0.045;
      g.add(body, wL, wR);
      g.userData = { wL, wR };
    } else if (s.kind === 'ladybug') {
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshPhysicalMaterial({ color: 0xc92b24, clearcoat: 0.8 }));
      shell.scale.set(1, 0.65, 1.15);
      g.add(shell);
    } else if (s.kind === 'ant' || s.kind === 'beetle') {
      const col = s.kind === 'ant' ? 0x2b1910 : 0x294a2b;
      const body = new THREE.Mesh(new THREE.SphereGeometry(s.kind === 'ant' ? 0.012 : 0.022, 7, 5), new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 }));
      body.scale.set(1, 0.7, 1.5);
      g.add(body);
    } else if (s.kind === 'bird') {
      const mat = new THREE.MeshStandardMaterial({ color: 0x453b32, roughness: 0.8 });
      const wL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.10), mat);
      wL.position.x = -0.14;
      const wR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.10), mat);
      wR.position.x = 0.14;
      g.add(wL, wR);
      g.userData = { wL, wR };
    } else {
      // Spider
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 5), new THREE.MeshStandardMaterial({ color: 0x332c25 }));
      g.add(body);
    }
    this.group.add(g);
    return g;
  }

  sync(state, time) {
    if (!state.secondary) return;
    for (const s of state.secondary) {
      let m = this.actors.get(s.id);
      if (!m) {
        m = this._buildActor(s);
        this.actors.set(s.id, m);
      }
      m.position.set(s.pos[0], s.pos[1], s.pos[2]);
      if (m.userData.wL && m.userData.wR) {
        const freq = s.kind === 'dragonfly' ? 34 : s.kind === 'bird' ? 6 : 11;
        const amp = s.kind === 'bird' ? 0.4 : 0.65;
        const fl = Math.sin(time * freq + s.phase) * amp;
        m.userData.wL.rotation.z = fl;
        m.userData.wR.rotation.z = -fl;
      }
    }
  }
}
