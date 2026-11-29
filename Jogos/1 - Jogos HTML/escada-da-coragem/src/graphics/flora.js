import * as THREE from 'three';
import { fbm2D } from '../core/prng.js';
import { TextureFactory } from './textures.js';
import { createDisplacedStoneGeometry } from './staircase.js';

/**
 * Computes deterministic terrain height at (x, z) so flora, steps,
 * and first-person navigation stay grounded on the sloped garden.
 */
export function getTerrainHeight(x, z) {
  let y = 0;
  if (z < 2.2) {
    const t = Math.max(0, Math.min(1, (2.2 - z) / 8.8));
    y = t * 2.75;
  }
  const sideSlope = Math.max(0, Math.abs(x) - 2.3) * 0.22;
  const hillNoise = (fbm2D(x * 0.16 + 5, z * 0.16 + 5, 3) - 0.5) * 0.9;
  return y + sideSlope + hillNoise * 0.45 - 0.18;
}

export class FloraBuilder {
  constructor(scene, materials, rand) {
    this.scene = scene;
    this.materials = materials;
    this.rand = rand;
    this.swayingFlora = [];
    this.windUniforms = { uTime: { value: 0 }, uWindAmp: { value: 1.0 } };

    this.buildTerrainAndCobblestones();
    this.buildTreesAndCanopy();
    this.buildTerracottaHydrangeas();
    this.buildUndergrowthAndBoulders();
    this.buildWindGrass();
  }

  buildTerrainAndCobblestones() {
    const groundGeo = new THREE.PlaneGeometry(64, 64, 64, 64);
    groundGeo.rotateX(-Math.PI / 2);
    const pos = groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, getTerrainHeight(x, z));
    }
    groundGeo.computeVertexNormals();

    const groundMat = new THREE.MeshStandardMaterial({
      map: TextureFactory.createTerrainMap(512),
      roughness: 0.96,
      metalness: 0.0
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Foreground cobblestones (InstancedMesh)
    const cobbleGeo = createDisplacedStoneGeometry(0.56, 0.14, 0.42, 4, 0.045, this.rand);
    const cobbleCount = 85;
    const cobbleMesh = new THREE.InstancedMesh(cobbleGeo, this.materials.stoneMat, cobbleCount);
    cobbleMesh.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let idx = 0;
    for (let row = 0; row < 9 && idx < cobbleCount; row++) {
      const z = 2.45 + row * 0.54;
      const cols = 8 + Math.floor(this.rand() * 3);
      for (let col = 0; col < cols && idx < cobbleCount; col++) {
        const spread = 4.6;
        const x = -spread / 2 + (col / (cols - 1)) * spread + (this.rand() - 0.5) * 0.24;
        dummy.position.set(x, -0.06 + (this.rand() - 0.5) * 0.03, z + (this.rand() - 0.5) * 0.15);
        dummy.rotation.set((this.rand() - 0.5) * 0.08, this.rand() * Math.PI, (this.rand() - 0.5) * 0.08);
        dummy.scale.set(0.75 + this.rand() * 0.55, 0.8 + this.rand() * 0.4, 0.75 + this.rand() * 0.55);
        dummy.updateMatrix();
        cobbleMesh.setMatrixAt(idx, dummy.matrix);

        const shade = 0.78 + this.rand() * 0.28;
        color.setRGB(shade, shade * 0.97, shade * 0.92);
        cobbleMesh.setColorAt(idx, color);
        idx++;
      }
    }
    cobbleMesh.count = idx;
    cobbleMesh.instanceMatrix.needsUpdate = true;
    if (cobbleMesh.instanceColor) cobbleMesh.instanceColor.needsUpdate = true;
    this.scene.add(cobbleMesh);
  }

  buildTreesAndCanopy() {
    const barkMat = this.materials.woodMat.clone();
    barkMat.color.setHex(0x6e543e);

    const buildTree = (x, y, z, leanX, leanZ, height, scale) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x, y, z),
        new THREE.Vector3(x + leanX * 0.35, y + height * 0.35, z + leanZ * 0.3),
        new THREE.Vector3(x + leanX * 0.8, y + height * 0.72, z + leanZ * 0.65),
        new THREE.Vector3(x + leanX * 1.35, y + height, z + leanZ)
      ]);
      const trunkGeo = new THREE.TubeGeometry(curve, 14, 0.28 * scale, 8, false);
      const trunk = new THREE.Mesh(trunkGeo, barkMat);
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      this.scene.add(trunk);

      const branchCurve = new THREE.CatmullRomCurve3([
        curve.getPoint(0.62),
        new THREE.Vector3(x + leanX * 1.45, y + height * 0.88, z + leanZ * 0.4 + 0.8),
        new THREE.Vector3(x + leanX * 2.2, y + height * 0.82, z + leanZ * 0.2 + 1.4)
      ]);
      const branch = new THREE.Mesh(new THREE.TubeGeometry(branchCurve, 10, 0.13 * scale, 7, false), barkMat);
      branch.castShadow = true;
      this.scene.add(branch);

      return [curve.getPoint(0.88), curve.getPoint(1.0), branchCurve.getPoint(0.65), branchCurve.getPoint(1.0)];
    };

    const canopyCenters = [
      ...buildTree(-4.9, 0.2, 0.2, 2.5, -0.4, 5.8, 1.15),
      ...buildTree(-6.2, 1.4, -4.5, 2.0, 0.5, 6.4, 1.0),
      ...buildTree(5.4, 0.8, -1.8, -1.8, 0.3, 6.0, 1.05),
      ...buildTree(-3.4, 2.3, -9.2, 1.1, 0.2, 6.6, 1.1),
      ...buildTree(3.8, 2.4, -9.8, -1.2, 0.2, 6.5, 1.05)
    ];

    const leafGeo = new THREE.PlaneGeometry(0.68, 0.68);
    const leafMat = new THREE.MeshStandardMaterial({
      map: this.materials.leafTexture,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.75,
      metalness: 0.0
    });

    const totalLeaves = 400;
    const leafInstances = new THREE.InstancedMesh(leafGeo, leafMat, totalLeaves);
    leafInstances.castShadow = true;
    leafInstances.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    let idx = 0;

    canopyCenters.forEach((center) => {
      const perCluster = Math.floor(totalLeaves / canopyCenters.length);
      for (let j = 0; j < perCluster && idx < totalLeaves; j++) {
        const r = 0.6 + this.rand() * 2.1;
        const theta = this.rand() * Math.PI * 2;
        const phi = this.rand() * Math.PI;
        dummy.position.set(
          center.x + r * Math.sin(phi) * Math.cos(theta) * 1.25,
          center.y + r * Math.cos(phi) * 0.72,
          center.z + r * Math.sin(phi) * Math.sin(theta)
        );
        dummy.rotation.set(this.rand() * Math.PI, this.rand() * Math.PI, this.rand() * Math.PI);
        dummy.scale.setScalar(0.75 + this.rand() * 0.95);
        dummy.updateMatrix();
        leafInstances.setMatrixAt(idx, dummy.matrix);

        const sunlit = Math.max(0, Math.min(1, (-dummy.position.x + 3) * 0.14 + (dummy.position.y - 3) * 0.12));
        col.setRGB(0.38 + sunlit * 0.42 + this.rand() * 0.1, 0.56 + sunlit * 0.28 + this.rand() * 0.1, 0.22 + sunlit * 0.08);
        leafInstances.setColorAt(idx, col);
        idx++;
      }
    });

    leafInstances.count = idx;
    leafInstances.instanceMatrix.needsUpdate = true;
    if (leafInstances.instanceColor) leafInstances.instanceColor.needsUpdate = true;
    this.scene.add(leafInstances);
  }

  buildTerracottaHydrangeas() {
    const potProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.24, 0.0),
      new THREE.Vector2(0.31, 0.42),
      new THREE.Vector2(0.36, 0.46),
      new THREE.Vector2(0.36, 0.54),
      new THREE.Vector2(0.30, 0.54),
      new THREE.Vector2(0.27, 0.44)
    ];
    const potGeo = new THREE.LatheGeometry(potProfile, 22);

    const pots = [
      { x: -2.45, y: 0.70, z: 0.72, scale: 1.05, colors: [0x6e98df, 0x8eaef0, 0xa89ce8] },
      { x: -2.25, y: 1.80, z: -2.35, scale: 0.82, colors: [0xd97bb5, 0xc37ed9, 0x9b89e6] }
    ];

    const floretGeo = new THREE.DodecahedronGeometry(0.052, 0);
    const floretMat = new THREE.MeshStandardMaterial({ roughness: 0.65 });
    const leafGeo = new THREE.SphereGeometry(0.14, 7, 5);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b6830, roughness: 0.78 });
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    pots.forEach((cfg) => {
      const group = new THREE.Group();
      group.position.set(cfg.x, cfg.y, cfg.z);
      group.scale.setScalar(cfg.scale);

      const pot = new THREE.Mesh(potGeo, this.materials.terracottaMat);
      pot.castShadow = true;
      pot.receiveShadow = true;
      group.add(pot);

      const leafInst = new THREE.InstancedMesh(leafGeo, leafMat, 10);
      for (let l = 0; l < 10; l++) {
        const ang = (l / 10) * Math.PI * 2 + this.rand() * 0.4;
        dummy.position.set(Math.cos(ang) * 0.28, 0.54 + this.rand() * 0.14, Math.sin(ang) * 0.28);
        dummy.rotation.set(0.35, ang, 0.2);
        dummy.scale.set(1.3, 0.28, 0.85);
        dummy.updateMatrix();
        leafInst.setMatrixAt(l, dummy.matrix);
      }
      leafInst.instanceMatrix.needsUpdate = true;
      group.add(leafInst);

      const clusterOffsets = [
        [0, 0.82, 0],
        [-0.22, 0.74, 0.14],
        [0.21, 0.72, 0.12],
        [-0.12, 0.76, -0.18],
        [0.16, 0.78, -0.15]
      ];
      const floraInst = new THREE.InstancedMesh(floretGeo, floretMat, clusterOffsets.length * 16);
      let fIdx = 0;

      clusterOffsets.forEach(([cx, cy, cz]) => {
        for (let f = 0; f < 16; f++) {
          const theta = this.rand() * Math.PI * 2;
          const phi = Math.acos(2 * this.rand() - 1);
          const r = 0.09 + this.rand() * 0.08;
          dummy.position.set(
            cx + r * Math.sin(phi) * Math.cos(theta),
            cy + r * Math.cos(phi),
            cz + r * Math.sin(phi) * Math.sin(theta)
          );
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          floraInst.setMatrixAt(fIdx, dummy.matrix);
          col.setHex(cfg.colors[Math.floor(this.rand() * cfg.colors.length)]);
          floraInst.setColorAt(fIdx, col);
          fIdx++;
        }
      });
      floraInst.instanceMatrix.needsUpdate = true;
      if (floraInst.instanceColor) floraInst.instanceColor.needsUpdate = true;
      group.add(floraInst);
      this.swayingFlora.push({ mesh: floraInst, baseRotZ: 0, phase: this.rand() * 6, amp: 0.025 });
      this.scene.add(group);
    });
  }

  buildUndergrowthAndBoulders() {
    const boulderCoords = [
      [-3.15, 0.55, 1.45, 1.1],
      [-3.65, 1.35, -0.8, 1.35],
      [-2.95, 1.75, -2.1, 0.95],
      [3.05, 0.85, 0.65, 1.15],
      [2.85, 1.45, -1.2, 0.9],
      [3.25, 2.35, -3.9, 1.2]
    ];
    boulderCoords.forEach(([x, y, z, s]) => {
      const geo = new THREE.IcosahedronGeometry(0.75 * s, 2);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const vx = p.getX(i);
        const vy = p.getY(i);
        const vz = p.getZ(i);
        const n = fbm2D(vx * 1.8 + x, vz * 1.8 + z, 3);
        p.setXYZ(i, vx * (0.85 + n * 0.38), vy * (0.65 + n * 0.35), vz * (0.85 + n * 0.38));
      }
      geo.computeVertexNormals();
      const rock = new THREE.Mesh(geo, this.materials.stoneMat);
      rock.position.set(x, y, z);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.scene.add(rock);
    });

    const fernMat = new THREE.MeshStandardMaterial({
      color: 0x4b7d34,
      roughness: 0.8,
      side: THREE.DoubleSide
    });
    const fernClusters = [
      [-2.95, 0.22, 2.45, 1.15],
      [-2.65, 1.18, -0.35, 0.95],
      [2.75, 0.28, 2.25, 1.05],
      [2.55, 1.52, -1.65, 0.9]
    ];

    const fernGeo = new THREE.PlaneGeometry(0.24, 0.18);
    const fernBladeCount = fernClusters.length * 9 * 6;
    const fernInst = new THREE.InstancedMesh(fernGeo, fernMat, fernBladeCount);
    const dummy = new THREE.Object3D();
    const frondDummy = new THREE.Object3D();
    let fernIdx = 0;

    fernClusters.forEach(([fx, fy, fz, scale]) => {
      for (let f = 0; f < 9; f++) {
        const ang = (f / 9) * Math.PI * 2 + this.rand() * 0.4;
        const len = (0.75 + this.rand() * 0.45) * scale;
        const segs = 6;
        for (let s = 0; s < segs; s++) {
          const t = s / segs;
          const localZ = t * len;
          const localY = Math.sin(t * Math.PI * 0.65) * 0.42 * scale;
          frondDummy.position.set(
            fx + Math.sin(ang) * localZ,
            fy + localY,
            fz + Math.cos(ang) * localZ
          );
          frondDummy.rotation.set(-0.7 + t * 1.1, ang, 0, 'YXZ');
          frondDummy.scale.set(1 - t * 0.65, 1, 1);
          frondDummy.updateMatrix();
          fernInst.setMatrixAt(fernIdx++, frondDummy.matrix);
        }
      }
    });
    fernInst.instanceMatrix.needsUpdate = true;
    this.scene.add(fernInst);

    const daisyGeo = new THREE.CircleGeometry(0.085, 8);
    const daisyMat = new THREE.MeshStandardMaterial({ color: 0xfefcf5, roughness: 0.6, side: THREE.DoubleSide });
    const yellowCenterMat = new THREE.MeshStandardMaterial({ color: 0xf5be41, roughness: 0.6 });
    const pinkFlowerMat = new THREE.MeshStandardMaterial({ color: 0xd96ea3, roughness: 0.65 });

    const daisyPetalsInst = new THREE.InstancedMesh(daisyGeo, daisyMat, 18);
    const daisyCenterInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.028, 6, 6), yellowCenterMat, 18);
    for (let d = 0; d < 18; d++) {
      const dx = 2.3 + this.rand() * 1.1;
      const dy = 0.45 + this.rand() * 0.65;
      const dz = 0.35 + this.rand() * 1.65;
      dummy.position.set(dx, dy, dz);
      dummy.rotation.set(-Math.PI * 0.35 + (this.rand() - 0.5) * 0.5, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      daisyPetalsInst.setMatrixAt(d, dummy.matrix);

      dummy.position.set(dx, dy + 0.01, dz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      daisyCenterInst.setMatrixAt(d, dummy.matrix);
    }
    daisyPetalsInst.instanceMatrix.needsUpdate = true;
    daisyCenterInst.instanceMatrix.needsUpdate = true;
    this.scene.add(daisyPetalsInst, daisyCenterInst);

    const pinkSpots = [
      [2.75, 1.95, -2.55],
      [3.15, 2.25, -3.2],
      [-2.75, 2.25, -3.5]
    ];
    const pinkInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.075, 0), pinkFlowerMat, pinkSpots.length * 22);
    let pIdx = 0;
    pinkSpots.forEach(([px, py, pz]) => {
      for (let k = 0; k < 22; k++) {
        dummy.position.set(
          px + (this.rand() - 0.5) * 0.95,
          py + this.rand() * 0.55,
          pz + (this.rand() - 0.5) * 0.85
        );
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        pinkInst.setMatrixAt(pIdx++, dummy.matrix);
      }
    });
    pinkInst.instanceMatrix.needsUpdate = true;
    this.scene.add(pinkInst);
  }

  // GPU-animated instanced wind-responsive grass blades
  buildWindGrass() {
    const bladeGeo = new THREE.PlaneGeometry(0.07, 0.42, 1, 3);
    bladeGeo.translate(0, 0.21, 0);

    const grassMat = new THREE.MeshStandardMaterial({
      color: 0x5c8c42,
      roughness: 0.82,
      side: THREE.DoubleSide
    });

    grassMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.windUniforms.uTime;
      shader.uniforms.uWindAmp = this.windUniforms.uWindAmp;
      shader.vertexShader =
        `uniform float uTime;\nuniform float uWindAmp;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          float hFactor = clamp(position.y / 0.42, 0.0, 1.0);
          vec4 instWorld = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float gust = sin(uTime * 1.9 + instWorld.x * 0.7 + instWorld.z * 0.5) * 0.14;
          transformed.x += gust * hFactor * hFactor * uWindAmp;
          transformed.z += cos(uTime * 1.4 + instWorld.z * 0.8) * 0.06 * hFactor * uWindAmp;
          `
        );
    };

    const count = 650;
    this.grassMesh = new THREE.InstancedMesh(bladeGeo, grassMat, count);
    this.grassMesh.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    let placed = 0;

    for (let i = 0; i < count * 2 && placed < count; i++) {
      const x = (this.rand() - 0.5) * 16.0;
      const z = -9.5 + this.rand() * 14.5;
      // Avoid placing grass inside the stone staircase corridor
      if (Math.abs(x) < 2.45 && z > -6.5 && z < 4.5) continue;

      const y = getTerrainHeight(x, z);
      dummy.position.set(x, y - 0.02, z);
      dummy.rotation.set((this.rand() - 0.5) * 0.2, this.rand() * Math.PI, (this.rand() - 0.5) * 0.2);
      dummy.scale.set(0.8 + this.rand() * 0.6, 0.7 + this.rand() * 0.9, 1);
      dummy.updateMatrix();
      this.grassMesh.setMatrixAt(placed, dummy.matrix);

      col.setRGB(0.28 + this.rand() * 0.15, 0.48 + this.rand() * 0.22, 0.18 + this.rand() * 0.1);
      this.grassMesh.setColorAt(placed, col);
      placed++;
    }

    this.grassMesh.count = placed;
    this.grassMesh.instanceMatrix.needsUpdate = true;
    if (this.grassMesh.instanceColor) this.grassMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.grassMesh);
  }

  setGrassVisible(visible) {
    if (this.grassMesh) this.grassMesh.visible = visible;
  }

  update(t, reducedMotion) {
    this.windUniforms.uTime.value = t;
    this.windUniforms.uWindAmp.value = reducedMotion ? 0.0 : 1.0;

    if (!reducedMotion) {
      this.swayingFlora.forEach((item) => {
        item.mesh.rotation.z = item.baseRotZ + Math.sin(t * 1.35 + item.phase) * item.amp;
      });
    }
  }
}
