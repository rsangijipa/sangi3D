import * as THREE from 'three';
import { TextureFactory } from './textures.js';

/**
 * Gentle butterflies and soaring birds inhabiting the therapeutic garden.
 */
export class WildlifeController {
  constructor(scene, rand) {
    this.scene = scene;
    this.rand = rand;
    this.butterflies = [];
    this.birds = [];
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.buildButterflies();
    this.buildBirds();
  }

  buildButterflies() {
    const palettes = [
      ['#f6d38b', '#5eead4'],
      ['#a89ce8', '#6e98df'],
      ['#f4a9c8', '#fde6b6'],
      ['#8ae5d5', '#34d399']
    ];
    const wingGeo = new THREE.PlaneGeometry(0.14, 0.16);
    wingGeo.translate(0.07, 0, 0);

    for (let i = 0; i < 9; i++) {
      const tex = TextureFactory.createButterflyWingTexture(palettes[i % palettes.length]);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        alphaTest: 0.15,
        side: THREE.DoubleSide
      });

      const bf = new THREE.Group();
      const leftWing = new THREE.Mesh(wingGeo, mat);
      const rightWing = new THREE.Mesh(wingGeo, mat);
      rightWing.scale.x = -1;
      bf.add(leftWing, rightWing);

      const anchor = new THREE.Vector3(
        (this.rand() - 0.5) * 6.5,
        1.1 + this.rand() * 2.2,
        -4.5 + this.rand() * 7.0
      );

      bf.position.copy(anchor);
      this.group.add(bf);
      this.butterflies.push({
        root: bf,
        leftWing,
        rightWing,
        anchor,
        radiusX: 0.7 + this.rand() * 1.1,
        radiusZ: 0.6 + this.rand() * 1.1,
        speed: 0.55 + this.rand() * 0.45,
        flapSpeed: 8.5 + this.rand() * 4.5,
        phase: this.rand() * Math.PI * 2
      });
    }
  }

  buildBirds() {
    const birdMat = new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.7, side: THREE.DoubleSide });
    const wingGeo = new THREE.PlaneGeometry(0.32, 0.11);
    wingGeo.translate(0.16, 0, 0);

    for (let i = 0; i < 4; i++) {
      const bird = new THREE.Group();
      const left = new THREE.Mesh(wingGeo, birdMat);
      const right = new THREE.Mesh(wingGeo, birdMat);
      right.scale.x = -1;
      bird.add(left, right);

      this.group.add(bird);
      this.birds.push({
        root: bird,
        left,
        right,
        center: new THREE.Vector3((this.rand() - 0.5) * 4, 8.5 + i * 1.1, -6 - i * 2),
        radius: 6.0 + this.rand() * 4.0,
        speed: 0.18 + this.rand() * 0.08,
        phase: this.rand() * Math.PI * 2
      });
    }
  }

  setVisible(visible) {
    this.group.visible = visible;
  }

  update(t, reducedMotion) {
    if (!this.group.visible || reducedMotion) return;

    this.butterflies.forEach((b) => {
      const ang = t * b.speed + b.phase;
      const nx = b.anchor.x + Math.sin(ang) * b.radiusX;
      const nz = b.anchor.z + Math.sin(ang * 2) * b.radiusZ * 0.5;
      const ny = b.anchor.y + Math.sin(ang * 1.7) * 0.28;

      const dx = Math.cos(ang) * b.radiusX * b.speed;
      const dz = Math.cos(ang * 2) * b.radiusZ * b.speed;
      b.root.position.set(nx, ny, nz);
      b.root.rotation.y = Math.atan2(dx, dz);

      const flap = Math.sin(t * b.flapSpeed + b.phase) * 0.95;
      b.leftWing.rotation.z = flap;
      b.rightWing.rotation.z = -flap;
    });

    this.birds.forEach((b) => {
      const ang = t * b.speed + b.phase;
      const nx = b.center.x + Math.cos(ang) * b.radius;
      const nz = b.center.z + Math.sin(ang) * b.radius;
      const ny = b.center.y + Math.sin(ang * 2.0) * 0.45;
      b.root.position.set(nx, ny, nz);
      b.root.rotation.y = -ang;

      const flap = Math.sin(t * 4.2 + b.phase) * 0.38;
      b.left.rotation.z = flap;
      b.right.rotation.z = -flap;
    });
  }
}
