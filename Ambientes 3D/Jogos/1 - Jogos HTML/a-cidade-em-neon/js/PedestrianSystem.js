import * as THREE from 'three';

/**
 * PedestrianSystem — Autonomous sidewalk pedestrians with walking cycle
 * and umbrellas that appear when raining.
 */
export class PedestrianSystem {
  constructor(scene) {
    this.scene = scene;
    this.walkers = [];
    this.umbrellas = [];
    this.time = 0;

    const coatColors = [0x2c3645, 0x4c353a, 0x2e453b, 0x3b3842, 0x55493a];
    const umbColors = [0x1c2530, 0x6b202b, 0x264844, 0x3a324d];

    const lanes = [
      { x: -4.6, dir: 1, z: -18 },
      { x: -4.2, dir: -1, z: 12 },
      { x: -5.0, dir: 1, z: 2 },
      { x: 4.5, dir: -1, z: 18 },
      { x: 4.2, dir: 1, z: -10 },
      { x: 5.0, dir: -1, z: -2 },
    ];

    lanes.forEach((lane, i) => {
      const g = new THREE.Group();
      const coatMat = new THREE.MeshStandardMaterial({ color: coatColors[i % coatColors.length], roughness: 0.8 });
      const skinMat = new THREE.MeshStandardMaterial({ color: 0xc99c7c, roughness: 0.7 });
      const legMat = new THREE.MeshStandardMaterial({ color: 0x1a1c22, roughness: 0.85 });

      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.65, 0.24), coatMat);
      torso.position.y = 1.15;
      torso.castShadow = true;

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), skinMat);
      head.position.y = 1.64;

      const legL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.75, 0.14), legMat);
      legL.position.set(-0.1, 0.42, 0);
      const legR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.75, 0.14), legMat);
      legR.position.set(0.1, 0.42, 0);

      const umb = new THREE.Mesh(
        new THREE.ConeGeometry(0.58, 0.24, 10),
        new THREE.MeshStandardMaterial({ color: umbColors[i % umbColors.length], roughness: 0.6 })
      );
      umb.position.set(0.12, 1.98, 0.06);
      umb.castShadow = true;
      this.umbrellas.push(umb);

      g.add(torso, head, legL, legR, umb);
      g.position.set(lane.x, 0.16, lane.z);
      g.rotation.y = lane.dir > 0 ? 0 : Math.PI;
      this.scene.add(g);

      this.walkers.push({
        group: g,
        legL,
        legR,
        dir: lane.dir,
        speed: 1.1 + (i % 3) * 0.25,
        phase: i * 1.2,
      });
    });
  }

  setRaining(isRaining) {
    for (const u of this.umbrellas) u.visible = Boolean(isRaining);
  }

  update(dt) {
    this.time += dt;
    for (const w of this.walkers) {
      w.group.position.z += w.dir * w.speed * dt;
      if (w.group.position.z > 24) w.group.position.z = -24;
      if (w.group.position.z < -24) w.group.position.z = 24;

      const swing = Math.sin(this.time * 5.2 + w.phase) * 0.42;
      w.legL.rotation.x = swing;
      w.legR.rotation.x = -swing;
    }
  }
}
