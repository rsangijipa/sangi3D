import * as THREE from 'three';
import { fbm2D } from '../core/prng.js';
import { TextureFactory } from './textures.js';

/**
 * Builds the irregular weathered stone staircase (7 interactive steps),
 * connected path stations (lanterns, stone markers, top pergola & bench),
 * and reflection ripples.
 */
export function createDisplacedStoneGeometry(width, height, depth, segs, roughnessAmt, rand) {
  const geo = new THREE.BoxGeometry(
    width,
    height,
    depth,
    segs,
    Math.max(3, Math.floor(segs / 3)),
    Math.max(4, Math.floor(segs / 2))
  );
  const pos = geo.attributes.position;
  const seedOffset = rand() * 50;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const nx = x / (width * 0.5);
    const ny = y / (height * 0.5);
    const nz = z / (depth * 0.5);
    const cornerFactor = Math.max(0, (Math.abs(nx) + Math.abs(ny) + Math.abs(nz) - 2.12) * 0.15);
    x *= 1 - cornerFactor;
    y *= 1 - cornerFactor * 0.65;
    z *= 1 - cornerFactor;

    const n = fbm2D((x + seedOffset) * 2.3, (z + y * 1.5 + seedOffset) * 2.3, 3) - 0.5;
    pos.setXYZ(i, x + n * roughnessAmt * 0.65, y + n * roughnessAmt * 0.95, z + n * roughnessAmt * 0.75);
  }
  geo.computeVertexNormals();
  return geo;
}

export class StaircaseBuilder {
  constructor(scene, materials, rand) {
    this.scene = scene;
    this.materials = materials;
    this.rand = rand;
    this.stepGroups = [];
    this.stepHitMeshes = [];
    this.lanternFlames = [];
    this.lanternLights = [];
    this.ripples = [];

    this.buildSevenStoneSteps();
    this.buildPergolaAndBench();
    this.buildLanterns();
  }

  buildSevenStoneSteps() {
    const stepRise = 0.38;
    const stepRun = 1.02;
    const startZ = 2.0;

    const mossMat = new THREE.MeshStandardMaterial({ color: 0x486b35, roughness: 0.95 });
    const stationStoneMat = this.materials.stoneMat.clone();
    stationStoneMat.color.setHex(0xc8c0ae);

    for (let i = 0; i < 7; i++) {
      const group = new THREE.Group();
      const stepY = i * stepRise;
      const stepZ = startZ - i * stepRun;
      const stepWidth = 4.35 - i * 0.11;

      group.position.set(0, stepY, stepZ);
      group.userData = { stepIndex: i };

      const stepStoneMat = this.materials.stoneMat.clone();
      const tint = 0.93 + (i % 2) * 0.06;
      stepStoneMat.color.setRGB(tint, tint * 0.98, tint * 0.95);

      // Irregular multi-slab stone tread
      const leftW = stepWidth * (0.31 + (this.rand() - 0.5) * 0.03);
      const midW = stepWidth * 0.38;
      const rightW = stepWidth * (0.31 + (this.rand() - 0.5) * 0.03);

      const leftBlock = new THREE.Mesh(
        createDisplacedStoneGeometry(leftW, stepRise + 0.07, stepRun + 0.18, 10, 0.062, this.rand),
        stepStoneMat
      );
      leftBlock.position.set(-stepWidth * 0.34, stepRise * 0.5, (this.rand() - 0.5) * 0.03);
      leftBlock.rotation.y = (this.rand() - 0.5) * 0.03;
      leftBlock.castShadow = true;
      leftBlock.receiveShadow = true;
      leftBlock.userData.stepIndex = i;

      const midBlock = new THREE.Mesh(
        createDisplacedStoneGeometry(midW, stepRise + 0.08, stepRun + 0.2, 12, 0.055, this.rand),
        stepStoneMat
      );
      midBlock.position.set(0.02, stepRise * 0.5 + 0.006, 0.01);
      midBlock.castShadow = true;
      midBlock.receiveShadow = true;
      midBlock.userData.stepIndex = i;

      const rightBlock = new THREE.Mesh(
        createDisplacedStoneGeometry(rightW, stepRise + 0.07, stepRun + 0.16, 10, 0.062, this.rand),
        stepStoneMat
      );
      rightBlock.position.set(stepWidth * 0.345, stepRise * 0.5 - 0.005, -0.01);
      rightBlock.rotation.y = (this.rand() - 0.5) * 0.03;
      rightBlock.castShadow = true;
      rightBlock.receiveShadow = true;
      rightBlock.userData.stepIndex = i;

      group.add(leftBlock, midBlock, rightBlock);
      this.stepHitMeshes.push(leftBlock, midBlock, rightBlock);

      // Retaining stone curbs
      const curbGeoL = createDisplacedStoneGeometry(0.6, stepRise + 0.26, stepRun + 0.12, 8, 0.075, this.rand);
      const curbGeoR = createDisplacedStoneGeometry(0.6, stepRise + 0.25, stepRun + 0.12, 8, 0.075, this.rand);
      const leftCurb = new THREE.Mesh(curbGeoL, this.materials.stoneMat);
      leftCurb.position.set(-stepWidth * 0.5 - 0.24, stepRise * 0.58, 0.02);
      leftCurb.castShadow = true;
      leftCurb.receiveShadow = true;

      const rightCurb = new THREE.Mesh(curbGeoR, this.materials.stoneMat);
      rightCurb.position.set(stepWidth * 0.5 + 0.24, stepRise * 0.56, -0.02);
      rightCurb.castShadow = true;
      rightCurb.receiveShadow = true;
      group.add(leftCurb, rightCurb);

      // Moss tufts along stone joints
      for (let m = 0; m < 4; m++) {
        const moss = new THREE.Mesh(new THREE.SphereGeometry(0.08 + this.rand() * 0.07, 7, 5), mossMat);
        moss.scale.set(1.6, 0.35, 1.1);
        moss.position.set((this.rand() - 0.5) * (stepWidth * 0.85), stepRise + 0.015, stepRun * 0.43);
        group.add(moss);
      }

      // Connected interactive station marker (carved stone cairn/pillar beside each step)
      const sideSign = i % 2 === 0 ? 1 : -1;
      const stationBase = new THREE.Mesh(
        createDisplacedStoneGeometry(0.32, 0.34, 0.32, 6, 0.03, this.rand),
        stationStoneMat
      );
      stationBase.position.set(sideSign * (stepWidth * 0.5 + 0.38), stepRise + 0.34, 0.05);
      stationBase.castShadow = true;
      stationBase.receiveShadow = true;
      stationBase.userData.stepIndex = i;

      const stationCrystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.09, 0),
        new THREE.MeshStandardMaterial({
          color: 0x7ef5e2,
          emissive: 0x2dd4bf,
          emissiveIntensity: 0.25,
          roughness: 0.25,
          metalness: 0.15
        })
      );
      stationCrystal.position.set(sideSign * (stepWidth * 0.5 + 0.38), stepRise + 0.62, 0.05);
      stationCrystal.userData.stepIndex = i;
      group.add(stationBase, stationCrystal);
      this.stepHitMeshes.push(stationBase, stationCrystal);

      // Turquoise selection rim
      const glowGeo = new THREE.BoxGeometry(stepWidth * 0.98, 0.09, stepRun * 0.94);
      const glowMat = new THREE.MeshStandardMaterial({
        color: 0x5eead4,
        emissive: 0x2dd4bf,
        emissiveIntensity: 0.0,
        transparent: true,
        opacity: 0.0,
        roughness: 0.25,
        depthWrite: false
      });
      const glowRim = new THREE.Mesh(glowGeo, glowMat);
      glowRim.position.set(0, stepRise + 0.015, 0.03);
      group.add(glowRim);

      const stepLight = new THREE.PointLight(0x5eead4, 0, 4.4, 1.8);
      stepLight.position.set(0, stepRise + 0.28, 0.45);
      group.add(stepLight);

      // Bronze medallion 1–7
      const medGroup = new THREE.Group();
      medGroup.position.set(0, stepRise * 0.52, stepRun * 0.5 + 0.085);

      const medDiscGeo = new THREE.CylinderGeometry(0.165, 0.175, 0.045, 28);
      medDiscGeo.rotateX(Math.PI / 2);
      const medFaceMat = new THREE.MeshStandardMaterial({
        map: TextureFactory.createMedallionTexture(i + 1),
        roughness: 0.34,
        metalness: 0.68,
        emissive: new THREE.Color(0xf6c968),
        emissiveIntensity: 0.08
      });
      const medDisc = new THREE.Mesh(medDiscGeo, [this.materials.bronzeMat, medFaceMat, this.materials.bronzeMat]);
      medDisc.userData.stepIndex = i;
      medGroup.add(medDisc);
      this.stepHitMeshes.push(medDisc);

      const memRingGeo = new THREE.TorusGeometry(0.178, 0.014, 10, 32);
      const memRingMat = new THREE.MeshStandardMaterial({
        color: 0xf6d38b,
        emissive: 0xf6d38b,
        emissiveIntensity: 0.0,
        transparent: true,
        opacity: 0.0
      });
      const memRing = new THREE.Mesh(memRingGeo, memRingMat);
      memRing.position.z = 0.015;
      medGroup.add(memRing);

      group.add(medGroup);
      this.scene.add(group);

      this.stepGroups.push({
        index: i,
        group,
        stoneMat: stepStoneMat,
        glowMat,
        stepLight,
        medFaceMat,
        memRingMat,
        stationCrystal,
        worldCenter: new THREE.Vector3(0, stepY + stepRise, stepZ)
      });
    }
  }

  buildPergolaAndBench() {
    const topY = 7 * 0.38;
    const topZ = 2.0 - 7 * 1.02 - 1.5;

    const pergolaGroup = new THREE.Group();
    pergolaGroup.position.set(0.15, topY, topZ);

    const patio = new THREE.Mesh(
      createDisplacedStoneGeometry(5.2, 0.3, 4.2, 10, 0.045, this.rand),
      this.materials.stoneMat
    );
    patio.position.set(0, -0.1, 0);
    patio.receiveShadow = true;
    pergolaGroup.add(patio);

    const postGeo = new THREE.CylinderGeometry(0.12, 0.145, 3.15, 10);
    [
      [-1.75, 1.55, 1.15],
      [1.75, 1.55, 1.15],
      [-1.75, 1.55, -1.15],
      [1.75, 1.55, -1.15]
    ].forEach(([x, y, z]) => {
      const post = new THREE.Mesh(postGeo, this.materials.woodMat);
      post.position.set(x, y, z);
      post.castShadow = true;
      post.receiveShadow = true;
      pergolaGroup.add(post);
    });

    const beamGeo = new THREE.BoxGeometry(4.3, 0.18, 0.18);
    [-1.15, 1.15].forEach((z) => {
      const beam = new THREE.Mesh(beamGeo, this.materials.woodMat);
      beam.position.set(0, 3.12, z);
      beam.castShadow = true;
      pergolaGroup.add(beam);
    });

    const rafterGeo = new THREE.BoxGeometry(0.12, 0.14, 3.05);
    for (let x = -1.9; x <= 1.9; x += 0.54) {
      const rafter = new THREE.Mesh(rafterGeo, this.materials.woodMat);
      rafter.position.set(x, 3.26, 0);
      rafter.castShadow = true;
      pergolaGroup.add(rafter);
    }

    // Climbing vines & blossoms (InstancedMesh for low draw calls)
    const vineColors = [0x9d6be0, 0xb97be8, 0xd87eb0, 0x3b6931];
    const blossomGeo = new THREE.DodecahedronGeometry(0.11, 0);
    const blossomMat = new THREE.MeshStandardMaterial({ roughness: 0.74 });
    const count = 96;
    const vineInst = new THREE.InstancedMesh(blossomGeo, blossomMat, count);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const side = i < 45 ? -1 : 1;
      let x, y, z;
      if (i % 3 === 0) {
        x = side * 1.75 + (this.rand() - 0.5) * 0.45;
        y = 1.0 + this.rand() * 2.3;
        z = (this.rand() > 0.5 ? 1.15 : -1.15) + (this.rand() - 0.5) * 0.4;
      } else {
        x = (this.rand() - 0.5) * 4.1;
        y = 2.75 + this.rand() * 0.72;
        z = (this.rand() - 0.5) * 2.6;
      }
      dummy.position.set(x, y, z);
      const s = 0.7 + this.rand() * 1.15;
      dummy.scale.set(s, s * 0.85, s);
      dummy.updateMatrix();
      vineInst.setMatrixAt(i, dummy.matrix);
      col.setHex(this.rand() > 0.35 ? vineColors[Math.floor(this.rand() * 3)] : vineColors[3]);
      vineInst.setColorAt(i, col);
    }
    vineInst.instanceMatrix.needsUpdate = true;
    if (vineInst.instanceColor) vineInst.instanceColor.needsUpdate = true;
    pergolaGroup.add(vineInst);

    // Wooden resting bench
    const bench = new THREE.Group();
    bench.position.set(0.15, 0.02, -0.2);
    for (let s = 0; s < 3; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.055, 0.14), this.materials.woodMat);
      slat.position.set(0, 0.48, -0.15 + s * 0.16);
      slat.castShadow = true;
      slat.receiveShadow = true;
      bench.add(slat);
    }
    for (let b = 0; b < 3; b++) {
      const backSlat = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.11, 0.045), this.materials.woodMat);
      backSlat.position.set(0, 0.68 + b * 0.15, -0.27 - b * 0.02);
      backSlat.rotation.x = -0.14;
      backSlat.castShadow = true;
      bench.add(backSlat);
    }
    [-0.76, 0.76].forEach((x) => {
      const legF = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.68, 0.08), this.materials.woodMat);
      legF.position.set(x, 0.34, 0.18);
      const legB = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 0.08), this.materials.woodMat);
      legB.position.set(x, 0.52, -0.24);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.055, 0.52), this.materials.woodMat);
      arm.position.set(x, 0.68, -0.02);
      bench.add(legF, legB, arm);
    });

    pergolaGroup.add(bench);
    this.scene.add(pergolaGroup);
  }

  buildLanterns() {
    const placements = [
      { x: -2.65, y: 0.72, z: 1.55, scale: 1.05 },
      { x: -2.42, y: 1.88, z: -1.75, scale: 0.92 },
      { x: 2.38, y: 1.38, z: -0.35, scale: 0.98 },
      { x: 2.15, y: 2.65, z: -4.15, scale: 0.85 }
    ];

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xfff3d6,
      emissive: 0xffaa44,
      emissiveIntensity: 0.42,
      transparent: true,
      opacity: 0.62,
      roughness: 0.25,
      transmission: 0.35
    });
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffe49e });
    const candleMat = new THREE.MeshStandardMaterial({ color: 0xfaf0dc, roughness: 0.7 });

    placements.forEach((p, idx) => {
      const lantern = new THREE.Group();
      lantern.position.set(p.x, p.y, p.z);
      lantern.scale.setScalar(p.scale);

      const base = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 0.38), this.materials.bronzeMat);
      base.position.y = 0.035;
      base.castShadow = true;

      const topCap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.22, 4), this.materials.bronzeMat);
      topCap.rotation.y = Math.PI / 4;
      topCap.position.y = 0.68;
      topCap.castShadow = true;

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 8, 16), this.materials.bronzeMat);
      ring.position.y = 0.82;

      const strutGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.54, 6);
      [
        [-0.16, -0.16],
        [0.16, -0.16],
        [-0.16, 0.16],
        [0.16, 0.16]
      ].forEach(([sx, sz]) => {
        const strut = new THREE.Mesh(strutGeo, this.materials.bronzeMat);
        strut.position.set(sx, 0.32, sz);
        lantern.add(strut);
      });

      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.48, 0.30), glassMat);
      glass.position.y = 0.32;

      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.22, 10), candleMat);
      candle.position.y = 0.17;

      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.11, 8), flameMat);
      flame.position.y = 0.33;
      this.lanternFlames.push({ mesh: flame, phase: idx * 1.9 });

      const light = new THREE.PointLight(0xffae4a, 1.55, 5.5, 1.7);
      light.position.set(0, 0.36, 0);
      this.lanternLights.push({ light, baseIntensity: 1.55, phase: idx * 1.9 });

      lantern.add(base, topCap, ring, glass, candle, flame, light);
      this.scene.add(lantern);
    });
  }

  triggerReflectionRipple(stepIdx, reducedMotion) {
    const stepObj = this.stepGroups[stepIdx];
    if (!stepObj) return;
    const ringGeo = new THREE.RingGeometry(0.18, 0.34, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x7ef5e2,
      transparent: true,
      opacity: reducedMotion ? 0.35 : 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.copy(stepObj.worldCenter);
    ring.position.y += 0.04;
    this.scene.add(ring);
    this.ripples.push({ mesh: ring, age: 0, maxAge: reducedMotion ? 0.65 : 1.25 });
  }

  syncStepsVisualState(activeStep, hoveredStep, stepsData, reducedMotion) {
    const glowScale = reducedMotion ? 0.65 : 1.0;
    this.stepGroups.forEach((s) => {
      const isSelected = s.index === activeStep;
      const isHovered = s.index === hoveredStep;
      const stepData = stepsData[s.index];
      const hasMemory =
        Boolean(stepData.reflection && stepData.reflection.trim().length > 0) ||
        Boolean(stepData.outcomeNote && stepData.outcomeNote.trim().length > 0) ||
        stepData.status !== 'plan';

      s.targetGlowOpacity = isSelected ? 0.56 * glowScale : isHovered ? 0.22 : 0.0;
      s.targetGlowEmissive = isSelected ? 1.55 * glowScale : isHovered ? 0.65 : 0.0;
      s.targetLightIntensity = isSelected ? 2.15 * glowScale : isHovered ? 0.65 : 0.0;

      s.medFaceMat.emissiveIntensity = isSelected ? 0.48 : isHovered ? 0.32 : 0.08;
      s.memRingMat.opacity = hasMemory ? 0.85 : 0.0;
      s.memRingMat.emissiveIntensity = hasMemory ? 0.75 : 0.0;

      if (s.stationCrystal) {
        s.stationCrystal.material.emissiveIntensity = isSelected ? 1.15 : hasMemory ? 0.55 : 0.2;
      }
    });
  }

  update(dt, t, activeStep, reducedMotion, lanternBoost = 1.0) {
    this.stepGroups.forEach((s) => {
      const pulse = !reducedMotion && s.index === activeStep ? 1 + Math.sin(t * 2.1) * 0.12 : 1;
      s.glowMat.opacity += ((s.targetGlowOpacity || 0) - s.glowMat.opacity) * Math.min(1, dt * 6);
      s.glowMat.emissiveIntensity +=
        ((s.targetGlowEmissive || 0) * pulse - s.glowMat.emissiveIntensity) * Math.min(1, dt * 6);
      s.stepLight.intensity += ((s.targetLightIntensity || 0) * pulse - s.stepLight.intensity) * Math.min(1, dt * 6);
      if (s.stationCrystal && !reducedMotion) {
        s.stationCrystal.rotation.y = t * 0.45 + s.index;
      }
    });

    this.lanternFlames.forEach((f, idx) => {
      const flicker = reducedMotion
        ? 1
        : 0.9 + Math.sin(t * 7.5 + f.phase) * 0.08 + Math.cos(t * 13.2 + f.phase) * 0.05;
      f.mesh.scale.set(1, flicker, 1);
      const lObj = this.lanternLights[idx];
      if (lObj && lObj.light.visible) {
        lObj.light.intensity = lObj.baseIntensity * lanternBoost * (0.94 + (flicker - 0.9) * 0.55);
      }
    });

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.age += dt;
      const k = r.age / r.maxAge;
      if (k >= 1) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        this.ripples.splice(i, 1);
      } else {
        r.mesh.scale.setScalar(1 + k * 5.2);
        r.mesh.material.opacity = (1 - k) * 0.58;
      }
    }
  }
}
