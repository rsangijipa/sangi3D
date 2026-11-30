import * as THREE from 'three';

/**
 * TrafficSystem — Occasional vehicles cruising along the wet street
 * with warm headlights and red taillights.
 */
export class TrafficSystem {
  constructor(scene) {
    this.scene = scene;
    this.cars = [];

    const specs = [
      { x: -1.65, dir: 1, z: -22, color: 0x26323d, speed: 6.2 },
      { x: 1.65, dir: -1, z: 18, color: 0x6b2824, speed: 5.4 },
    ];

    for (const s of specs) {
      const car = this._buildCar(s.color);
      car.position.set(s.x, 0, s.z);
      car.rotation.y = s.dir > 0 ? 0 : Math.PI;
      this.scene.add(car);
      this.cars.push({ mesh: car, dir: s.dir, speed: s.speed });
    }
  }

  _buildCar(bodyColor) {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.26, metalness: 0.65 });
    const cabinMat = new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.15, metalness: 0.4 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.85 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.58, 4.1), bodyMat);
    chassis.position.y = 0.52;
    chassis.castShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.52, 2.1), cabinMat);
    cabin.position.set(0, 1.04, -0.15);
    cabin.castShadow = true;
    g.add(chassis, cabin);

    const wheelGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.22, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [[-0.86, 1.25], [0.86, 1.25], [-0.86, -1.25], [0.86, -1.25]]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, 0.3, wz);
      g.add(w);
    }

    const headMat = new THREE.MeshStandardMaterial({ color: 0xfff5d6, emissive: 0xffe4a8, emissiveIntensity: 2.0 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff1e1e, emissiveIntensity: 1.8 });
    for (const sx of [-0.6, 0.6]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.08), headMat);
      hl.position.set(sx, 0.56, 2.06);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.08), tailMat);
      tl.position.set(sx, 0.6, -2.06);
      g.add(hl, tl);
    }

    const beam = new THREE.SpotLight(0xfff0cc, 16, 18, Math.PI / 5, 0.5, 1.5);
    const target = new THREE.Object3D();
    beam.position.set(0, 0.65, 2.1);
    target.position.set(0, 0.1, 11);
    beam.target = target;
    g.add(beam, target);

    return g;
  }

  update(dt) {
    for (const c of this.cars) {
      c.mesh.position.z += c.dir * c.speed * dt;
      if (c.mesh.position.z > 28) c.mesh.position.z = -28;
      if (c.mesh.position.z < -28) c.mesh.position.z = 28;
    }
  }
}
