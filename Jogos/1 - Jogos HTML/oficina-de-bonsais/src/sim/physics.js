// Sistema de física analítica em passo fixo (1/60s) para queda de galhos podados
import * as THREE from 'three';

const FIXED_DT = 1 / 60;
const GRAVITY = -9.81;
const AIR_DRAG = 0.992;
const BENCH_Y = 1.055;
const POT_TOP_Y = 1.37;
const POT_RADIUS = 0.48;

export class PruningPhysicsSystem {
  constructor(parentGroup) {
    this.group = parentGroup;
    this.activeBodies = [];
    this.pool = [];
    this.accumulator = 0;
  }

  spawnSubtree(meshes, wires = [], leafClusters = []) {
    if (!meshes.length) return null;

    // Calcular centro de massa aproximado pelo volume/comprimento dos segmentos
    const com = new THREE.Vector3();
    let totalWeight = 0;
    const worldMeshes = [];

    for (const m of meshes) {
      const box = new THREE.Box3().setFromObject(m);
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      box.getCenter(center);
      box.getSize(size);
      const w = Math.max(0.01, size.x * size.y * size.z * 1000);
      com.addScaledVector(center, w);
      totalWeight += w;
      worldMeshes.push(m);
    }
    if (totalWeight > 0) com.divideScalar(totalWeight);

    const container = this.pool.pop() || new THREE.Group();
    container.clear();
    container.position.copy(com);
    container.rotation.set(0, 0, 0);

    // Clonar geometrias e preservar transformações relativas ao centro de massa
    let minLocalY = 0;
    let maxRadiusXZ = 0.05;
    for (const m of worldMeshes) {
      const cloneMesh = new THREE.Mesh(m.geometry.clone(), m.material.clone());
      cloneMesh.position.copy(m.position).sub(com);
      cloneMesh.rotation.copy(m.rotation);
      cloneMesh.scale.copy(m.scale);
      cloneMesh.castShadow = true;
      container.add(cloneMesh);

      const box = new THREE.Box3().setFromObject(cloneMesh);
      minLocalY = Math.min(minLocalY, box.min.y);
      maxRadiusXZ = Math.max(maxRadiusXZ, Math.hypot(box.max.x, box.max.z), Math.hypot(box.min.x, box.min.z));
    }

    for (const w of wires) {
      const cloneWire = new THREE.Mesh(w.geometry.clone(), w.material);
      cloneWire.position.copy(w.position).sub(com);
      container.add(cloneWire);
    }

    for (const lc of leafClusters) {
      const cloneLeaf = new THREE.Mesh(lc.geometry, lc.material);
      cloneLeaf.position.copy(lc.position).sub(com);
      cloneLeaf.rotation.copy(lc.rotation);
      cloneLeaf.scale.copy(lc.scale);
      container.add(cloneLeaf);
    }

    this.group.add(container);

    const body = {
      group: container,
      pos: com.clone(),
      prevPos: com.clone(),
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.35, 0.28, (Math.random() - 0.5) * 0.35),
      rot: new THREE.Euler(0, 0, 0),
      prevRot: new THREE.Euler(0, 0, 0),
      angVel: new THREE.Vector3((Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 2.4),
      halfHeight: Math.max(0.03, Math.abs(minLocalY) * 0.55),
      radiusXZ: maxRadiusXZ,
      resting: false,
      age: 0
    };
    this.activeBodies.push(body);
    return body;
  }

  step(dt) {
    if (!this.activeBodies.length) return;
    const clampedDt = Math.min(0.05, dt);
    this.accumulator += clampedDt;

    while (this.accumulator >= FIXED_DT) {
      this._fixedStep(FIXED_DT);
      this.accumulator -= FIXED_DT;
    }

    const alpha = this.accumulator / FIXED_DT;
    for (const b of this.activeBodies) {
      b.group.position.lerpVectors(b.prevPos, b.pos, alpha);
      b.group.rotation.set(
        b.prevRot.x + (b.rot.x - b.prevRot.x) * alpha,
        b.prevRot.y + (b.rot.y - b.prevRot.y) * alpha,
        b.prevRot.z + (b.rot.z - b.prevRot.z) * alpha
      );
    }
  }

  _fixedStep(dt) {
    for (const b of this.activeBodies) {
      b.age += dt;
      b.prevPos.copy(b.pos);
      b.prevRot.copy(b.rot);
      if (b.resting) continue;

      b.vel.y += GRAVITY * dt;
      b.vel.multiplyScalar(AIR_DRAG);
      b.angVel.multiplyScalar(0.985);

      b.pos.addScaledVector(b.vel, dt);
      b.rot.x += b.angVel.x * dt;
      b.rot.y += b.angVel.y * dt;
      b.rot.z += b.angVel.z * dt;

      // Colisão aproximada com a borda/substrato do vaso e com a bancada
      const distXZ = Math.hypot(b.pos.x, b.pos.z);
      const onPot = distXZ < POT_RADIUS && b.pos.y >= POT_TOP_Y - 0.12;
      const onBench = Math.abs(b.pos.x) < 1.6 && Math.abs(b.pos.z) < 0.6;
      const floorY = (onPot ? POT_TOP_Y : onBench ? BENCH_Y : 0.02) + b.halfHeight;

      if (b.pos.y <= floorY) {
        b.pos.y = floorY;
        if (Math.abs(b.vel.y) > 0.35) {
          b.vel.y = -b.vel.y * 0.24;
          b.vel.x *= 0.65;
          b.vel.z *= 0.65;
          b.angVel.multiplyScalar(0.55);
        } else {
          b.vel.set(0, 0, 0);
          b.angVel.set(0, 0, 0);
          b.resting = true;
        }
      }
    }

    // Limite de resíduos acumulados na bancada (pool)
    while (this.activeBodies.length > 24) {
      const oldest = this.activeBodies.shift();
      this._recycle(oldest);
    }
  }

  clearAll() {
    while (this.activeBodies.length) {
      this._recycle(this.activeBodies.pop());
    }
  }

  _recycle(body) {
    this.group.remove(body.group);
    for (const child of body.group.children) {
      if (child.geometry && child.userData?.disposeGeo !== false) {
        child.geometry.dispose?.();
      }
    }
    body.group.clear();
    this.pool.push(body.group);
  }
}
