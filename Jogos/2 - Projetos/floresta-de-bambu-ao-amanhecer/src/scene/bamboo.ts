import * as THREE from 'three';
import { createRng } from './noise';
import type { BambooTextureLibrary } from './pbr';
import {
  createFernGeometry,
  createLeafClusterGeometry,
  createNodalBambooGeometry,
} from './model';
import {
  BRIDGES,
  distanceToPath,
  distanceToStreamEdge,
  groundHeightAt,
  isPointOnBridge,
  WATER_LEVEL,
} from './terrain';
import { BambooPhysics } from './physics';
import type { QualityLevel } from '../types';

export interface BambooForestSystem {
  group: THREE.Group;
  physics: BambooPhysics;
  nearCulms: THREE.InstancedMesh;
  farCulms: THREE.InstancedMesh;
  nearLeaves: THREE.InstancedMesh;
  farLeaves: THREE.InstancedMesh;
  ferns: THREE.InstancedMesh;
  applyQuality: (q: QualityLevel) => void;
  update: (
    elapsed: number,
    dt: number,
    playerX: number,
    playerZ: number,
    playerSpeed: number,
    wetness: number,
    sunDir: THREE.Vector3
  ) => {
    collisions: ReturnType<BambooPhysics['step']>;
    windEnergy: number;
  };
  dispose: () => void;
}

interface LeafBinding {
  stalkIndex: number; // -1 for far stalks
  heightFrac: number;
  offsetAngle: number;
  baseX: number;
  baseY: number;
  baseZ: number;
  stalkHeight: number;
}

export function createBambooForestSystem(
  textures: BambooTextureLibrary
): BambooForestSystem {
  const group = new THREE.Group();
  group.name = 'BambooForestSystem';
  const physics = new BambooPhysics();
  const rng = createRng(90210);
  const disposables: Array<{ dispose: () => void }> = [];

  // Shared shader uniforms for synchronized wind bending + sunlit translucency
  const sharedUniforms = {
    uTime: { value: 0 },
    uWindDir: { value: new THREE.Vector2(0.84, 0.54) },
    uWindStrength: { value: 0.38 },
    uSunDir: { value: new THREE.Vector3(0.6, 0.3, -0.7).normalize() },
    uWetness: { value: 0.1 },
  };

  // 1. Place Near Interactive Bamboo Stalks (sculpted nodal LatheGeometry, physics-driven)
  const nearPositions: Array<{
    x: number;
    y: number;
    z: number;
    height: number;
    radiusScale: number;
    rotY: number;
    leanX: number;
    leanZ: number;
    color: THREE.Color;
  }> = [];

  const farPositions: Array<{
    x: number;
    y: number;
    z: number;
    height: number;
    radiusScale: number;
    rotY: number;
    color: THREE.Color;
  }> = [];

  const clearCenterX = BRIDGES[0].centerX + 4.4;
  const clearCenterZ = 2.4;

  // Generate organic bamboo clusters (rhizome groves of 3–7 tight stalks so stalk collisions happen naturally!)
  const tryValidGround = (x: number, z: number, minPathDist: number): boolean => {
    if (distanceToPath(x, z) < minPathDist) return false;
    if (distanceToStreamEdge(x, z) < 0.72) return false;
    if (isPointOnBridge(x, z)) return false;
    // Keep central viewing clearing open for crafting
    if (Math.hypot(x - clearCenterX, z - clearCenterZ) < 3.6) return false;
    // Keep bridge approaches clear
    for (const b of BRIDGES) {
      if (Math.hypot(x - b.centerX, z - b.centerZ) < b.length * 0.62) return false;
    }
    const y = groundHeightAt(x, z);
    if (y < WATER_LEVEL + 0.12) return false;
    return true;
  };

  // Near rhizome clusters (radius 2.2m to 22m)
  const clusterCount = 42;
  for (let c = 0; c < clusterCount && nearPositions.length < 210; c++) {
    const angle = rng() * Math.PI * 2;
    const dist = 3.2 + Math.pow(rng(), 0.78) * 19.0;
    const cx = Math.cos(angle) * dist;
    const cz = Math.sin(angle) * dist;
    if (!tryValidGround(cx, cz, 1.95)) continue;

    const stalksInCluster = 4 + Math.floor(rng() * 4);
    for (let s = 0; s < stalksInCluster && nearPositions.length < 210; s++) {
      const ca = rng() * Math.PI * 2;
      const cr = 0.28 + rng() * 0.92;
      const x = cx + Math.cos(ca) * cr;
      const z = cz + Math.sin(ca) * cr;
      if (!tryValidGround(x, z, 1.65)) continue;

      // Avoid direct trunk overlap at base
      let tooClose = false;
      for (let k = 0; k < nearPositions.length; k++) {
        const dx = nearPositions[k].x - x;
        const dz = nearPositions[k].z - z;
        if (dx * dx + dz * dz < 0.24 * 0.24) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const y = groundHeightAt(x, z) - 0.08;
      const height = 10.5 + rng() * 7.8;
      const radiusScale = 0.82 + rng() * 0.56;
      const leanX = (rng() - 0.5) * 0.62;
      const leanZ = (rng() - 0.5) * 0.62;

      // Subtle authentic phyllostachys color variety (emerald jade, olive gold, misty celadon)
      const hue = 0.21 + rng() * 0.075;
      const sat = 0.28 + rng() * 0.22;
      const light = 0.44 + rng() * 0.22;
      const color = new THREE.Color().setHSL(hue, sat, light);

      physics.addStalk(x, y, z, height, 0.058 * radiusScale, leanX, leanZ, rng() * Math.PI * 2);

      nearPositions.push({
        x,
        y,
        z,
        height,
        radiusScale,
        rotY: rng() * Math.PI * 2,
        leanX,
        leanZ,
        color,
      });
    }
  }
  physics.rebuildSpatialHash();

  // Far LOD dense surrounding forest (radius 18m to 48m)
  for (let i = 0; i < 620 && farPositions.length < 520; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = 17.5 + Math.pow(rng(), 0.75) * 31.0;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    if (!tryValidGround(x, z, 2.2)) continue;

    const y = groundHeightAt(x, z) - 0.14;
    const height = 11.5 + rng() * 9.5;
    const radiusScale = 0.9 + rng() * 0.65;
    const color = new THREE.Color().setHSL(
      0.22 + rng() * 0.07,
      0.26 + rng() * 0.18,
      0.38 + rng() * 0.2
    );

    farPositions.push({
      x,
      y,
      z,
      height,
      radiusScale,
      rotY: rng() * Math.PI * 2,
      color,
    });
  }

  // 2. Near LOD Culms InstancedMesh with per-instance physics bend attribute (aBend)
  const nearCulmGeo = createNodalBambooGeometry(true);
  const nearBendArray = new Float32Array(nearPositions.length * 4);
  const nearBendAttr = new THREE.InstancedBufferAttribute(nearBendArray, 4);
  nearBendAttr.setUsage(THREE.DynamicDrawUsage);
  nearCulmGeo.setAttribute('aBend', nearBendAttr);
  disposables.push(nearCulmGeo);

  const injectNearCulmBend = (shader: THREE.WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uWetness = sharedUniforms.uWetness;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 aBend;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float hFrac = clamp(position.y, 0.0, 1.0);
        float bendCurve = hFrac * hFrac;
        // Parabolic cantilever bend in world-scaled local space
        transformed.x += aBend.x * bendCurve / max(0.05, aBend.z);
        transformed.z += aBend.y * bendCurve / max(0.05, aBend.z);
        // Subtle arc-length foreshortening
        float bLenSq = aBend.x * aBend.x + aBend.y * aBend.y;
        transformed.y -= min(0.06, bLenSq * 0.008 * bendCurve);`
      );
  };

  const nearCulmMat = new THREE.MeshStandardMaterial({
    map: textures.culm.map,
    normalMap: textures.culm.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: textures.culm.roughnessMap,
    roughness: 0.44,
    metalness: 0.0,
  });
  nearCulmMat.onBeforeCompile = injectNearCulmBend;
  disposables.push(nearCulmMat);

  // Synchronized customDepthMaterial so bamboo shadows sway smoothly with physics!
  const nearCulmDepthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
  });
  nearCulmDepthMat.onBeforeCompile = injectNearCulmBend;
  disposables.push(nearCulmDepthMat);

  const nearCulms = new THREE.InstancedMesh(nearCulmGeo, nearCulmMat, nearPositions.length);
  nearCulms.customDepthMaterial = nearCulmDepthMat;
  nearCulms.castShadow = true;
  nearCulms.receiveShadow = true;
  nearCulms.frustumCulled = false;
  nearCulms.name = 'NearBambooCulms';

  const dummy = new THREE.Object3D();
  nearPositions.forEach((p, i) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.set(p.radiusScale, p.height, p.radiusScale);
    dummy.updateMatrix();
    nearCulms.setMatrixAt(i, dummy.matrix);
    nearCulms.setColorAt(i, p.color);

    // Pre-fill initial rest bend rotated into local culm space
    const cos = Math.cos(-p.rotY);
    const sin = Math.sin(-p.rotY);
    nearBendArray[i * 4] = p.leanX * cos - p.leanZ * sin;
    nearBendArray[i * 4 + 1] = p.leanX * sin + p.leanZ * cos;
    nearBendArray[i * 4 + 2] = p.radiusScale;
    nearBendArray[i * 4 + 3] = p.height;
  });
  nearCulms.instanceMatrix.needsUpdate = true;
  if (nearCulms.instanceColor) nearCulms.instanceColor.needsUpdate = true;
  nearBendAttr.needsUpdate = true;
  group.add(nearCulms);

  // 3. Far LOD Culms InstancedMesh (GPU wave sway, low poly, high density)
  const farCulmGeo = createNodalBambooGeometry(false);
  disposables.push(farCulmGeo);

  const injectFarCulmSway = (shader: THREE.WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uWindDir = sharedUniforms.uWindDir;
    shader.uniforms.uWindStrength = sharedUniforms.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform vec2 uWindDir;
        uniform float uWindStrength;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float hFrac = clamp(position.y, 0.0, 1.0);
        vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        float wPhase = dot(instOrigin.xz, uWindDir) * 0.16 - uTime * (1.2 + uWindStrength * 1.4);
        float sway = (0.35 + 0.65 * sin(wPhase)) * uWindStrength * 0.95 * hFrac * hFrac;
        transformed.x += uWindDir.x * sway;
        transformed.z += uWindDir.y * sway;`
      );
  };

  const farCulmMat = new THREE.MeshStandardMaterial({
    map: textures.culm.map,
    roughness: 0.54,
    metalness: 0.0,
  });
  farCulmMat.onBeforeCompile = injectFarCulmSway;
  disposables.push(farCulmMat);

  const farCulms = new THREE.InstancedMesh(farCulmGeo, farCulmMat, farPositions.length);
  farCulms.castShadow = false;
  farCulms.receiveShadow = true;
  farCulms.frustumCulled = false;
  farCulms.name = 'FarBambooCulms';

  farPositions.forEach((p, i) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.set(p.radiusScale, p.height, p.radiusScale);
    dummy.updateMatrix();
    farCulms.setMatrixAt(i, dummy.matrix);
    farCulms.setColorAt(i, p.color);
  });
  farCulms.instanceMatrix.needsUpdate = true;
  if (farCulms.instanceColor) farCulms.instanceColor.needsUpdate = true;
  group.add(farCulms);

  // 4. Instanced Canopy Leaf Clusters (Near + Far) with backlit dawn translucency & synchronized wind sway
  const leafGeo = createLeafClusterGeometry();
  const nearLeafBindings: LeafBinding[] = [];

  for (let i = 0; i < nearPositions.length; i++) {
    const p = nearPositions[i];
    const clusterPerStalk = 3;
    for (let k = 0; k < clusterPerStalk; k++) {
      const hFrac = 0.56 + k * 0.17 + (rng() - 0.5) * 0.06;
      nearLeafBindings.push({
        stalkIndex: i,
        heightFrac: hFrac,
        offsetAngle: rng() * Math.PI * 2,
        baseX: p.x,
        baseY: p.y + p.height * hFrac,
        baseZ: p.z,
        stalkHeight: p.height,
      });
    }
  }

  const nearLeafGeo = leafGeo.clone();
  const leafBendArray = new Float32Array(nearLeafBindings.length * 4);
  const leafBendAttr = new THREE.InstancedBufferAttribute(leafBendArray, 4);
  leafBendAttr.setUsage(THREE.DynamicDrawUsage);
  nearLeafGeo.setAttribute('aLeafBend', leafBendAttr);
  disposables.push(nearLeafGeo, leafGeo);

  const injectLeafShader = (isNear: boolean) => (shader: THREE.WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uWindDir = sharedUniforms.uWindDir;
    shader.uniforms.uWindStrength = sharedUniforms.uWindStrength;
    shader.uniforms.uSunDir = sharedUniforms.uSunDir;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform vec2 uWindDir;
        uniform float uWindStrength;
        ${isNear ? 'attribute vec4 aLeafBend;' : ''}
        varying vec3 vLeafWorldPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        float flutterPhase = uTime * (2.6 + uWindStrength * 2.4) + instOrigin.x * 0.8 + instOrigin.z * 0.7 + position.x * 2.1;
        float flutter = sin(flutterPhase) * (0.045 + uWindStrength * 0.14) * uv.y;
        transformed.x += flutter;
        transformed.y += cos(flutterPhase * 1.3) * 0.03 * uv.y;
        ${
          isNear
            ? `
        // Offset by parent stalk displacement in world space (added post-rotation via approximate local shift)
        transformed.x += aLeafBend.x;
        transformed.z += aLeafBend.y;
        `
            : `
        float wPhase = dot(instOrigin.xz, uWindDir) * 0.16 - uTime * (1.2 + uWindStrength * 1.4);
        float sway = (0.35 + 0.65 * sin(wPhase)) * uWindStrength * 0.7;
        transformed.x += uWindDir.x * sway;
        transformed.z += uWindDir.y * sway;
        `
        }
        vLeafWorldPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSunDir;
        varying vec3 vLeafWorldPos;`
      )
      .replace(
        '#include <dithering_fragment>',
        `// Warm dawn backlit subsurface leaf translucency
        vec3 viewDirW = normalize(cameraPosition - vLeafWorldPos);
        float backlit = pow(max(0.0, dot(viewDirW, -uSunDir)), 2.8);
        float canopyHeight = smoothstep(3.5, 14.0, vLeafWorldPos.y);
        gl_FragColor.rgb += vec3(0.42, 0.56, 0.18) * backlit * (0.28 + 0.34 * canopyHeight);
        #include <dithering_fragment>`
      );
  };

  const nearLeafMat = new THREE.MeshStandardMaterial({
    map: textures.leafMap,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.58,
    metalness: 0.0,
  });
  nearLeafMat.onBeforeCompile = injectLeafShader(true);
  disposables.push(nearLeafMat);

  const nearLeafDepthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    alphaTest: 0.42,
    map: textures.leafMap,
  });
  nearLeafDepthMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uWindStrength = sharedUniforms.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uWindStrength;
        attribute vec4 aLeafBend;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        transformed.x += aLeafBend.x + sin(uTime * 2.8 + position.x) * 0.04 * uWindStrength;
        transformed.z += aLeafBend.y;`
      );
  };
  disposables.push(nearLeafDepthMat);

  const nearLeaves = new THREE.InstancedMesh(nearLeafGeo, nearLeafMat, nearLeafBindings.length);
  nearLeaves.customDepthMaterial = nearLeafDepthMat;
  nearLeaves.castShadow = true;
  nearLeaves.receiveShadow = true;
  nearLeaves.frustumCulled = false;

  nearLeafBindings.forEach((lb, i) => {
    dummy.position.set(lb.baseX, lb.baseY, lb.baseZ);
    dummy.rotation.set(0, lb.offsetAngle, 0);
    const sc = 1.35 + rng() * 0.95;
    dummy.scale.set(sc, sc * (0.9 + rng() * 0.25), sc);
    dummy.updateMatrix();
    nearLeaves.setMatrixAt(i, dummy.matrix);
    nearLeaves.setColorAt(
      i,
      new THREE.Color().setHSL(0.24 + rng() * 0.06, 0.34 + rng() * 0.16, 0.5 + rng() * 0.22)
    );
  });
  nearLeaves.instanceMatrix.needsUpdate = true;
  if (nearLeaves.instanceColor) nearLeaves.instanceColor.needsUpdate = true;
  group.add(nearLeaves);

  // Far Canopy Leaf Clusters (broader cards for rich sunlit dome)
  const farLeafMat = new THREE.MeshStandardMaterial({
    map: textures.leafMap,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.64,
    metalness: 0.0,
  });
  farLeafMat.onBeforeCompile = injectLeafShader(false);
  disposables.push(farLeafMat);

  const farLeafCount = Math.min(540, farPositions.length);
  const farLeaves = new THREE.InstancedMesh(leafGeo, farLeafMat, farLeafCount);
  farLeaves.castShadow = false;
  farLeaves.receiveShadow = true;
  farLeaves.frustumCulled = false;

  for (let i = 0; i < farLeafCount; i++) {
    const p = farPositions[i];
    dummy.position.set(p.x, p.y + p.height * (0.68 + rng() * 0.2), p.z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    const sc = 2.0 + rng() * 1.4;
    dummy.scale.set(sc, sc * 0.95, sc);
    dummy.updateMatrix();
    farLeaves.setMatrixAt(i, dummy.matrix);
    farLeaves.setColorAt(
      i,
      new THREE.Color().setHSL(0.25 + rng() * 0.05, 0.3 + rng() * 0.14, 0.44 + rng() * 0.2)
    );
  }
  farLeaves.instanceMatrix.needsUpdate = true;
  if (farLeaves.instanceColor) farLeaves.instanceColor.needsUpdate = true;
  group.add(farLeaves);

  // 5. Lush Ground Ferns along creek banks and grove clearings
  const fernGeo = createFernGeometry();
  disposables.push(fernGeo);
  const fernMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#4d7a36'),
    roughness: 0.68,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  fernMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uWindStrength = sharedUniforms.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uWindStrength;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 fo = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        float sway = sin(uTime * 2.1 + fo.x * 0.7 + fo.z * 0.5) * 0.06 * (0.4 + uWindStrength);
        transformed.x += sway * uv.y;
        transformed.z += sway * 0.6 * uv.y;`
      );
  };
  disposables.push(fernMat);

  const fernTransforms: Array<{
    x: number;
    y: number;
    z: number;
    rotY: number;
    scale: number;
    color: THREE.Color;
  }> = [];

  for (let i = 0; i < 260 && fernTransforms.length < 190; i++) {
    const angle = rng() * Math.PI * 2;
    const rad = 2.4 + rng() * 24;
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;
    if (distanceToPath(x, z) < 1.25 || isPointOnBridge(x, z)) continue;
    const y = groundHeightAt(x, z);
    if (y < WATER_LEVEL + 0.04) continue;
    fernTransforms.push({
      x,
      y: y - 0.03,
      z,
      rotY: rng() * Math.PI * 2,
      scale: 0.72 + rng() * 0.85,
      color: new THREE.Color().setHSL(0.26 + rng() * 0.06, 0.38 + rng() * 0.16, 0.32 + rng() * 0.2),
    });
  }

  const ferns = new THREE.InstancedMesh(fernGeo, fernMat, fernTransforms.length);
  ferns.receiveShadow = true;
  ferns.castShadow = false;
  fernTransforms.forEach((f, i) => {
    dummy.position.set(f.x, f.y, f.z);
    dummy.rotation.set(0, f.rotY, 0);
    dummy.scale.setScalar(f.scale);
    dummy.updateMatrix();
    ferns.setMatrixAt(i, dummy.matrix);
    ferns.setColorAt(i, f.color);
  });
  ferns.instanceMatrix.needsUpdate = true;
  if (ferns.instanceColor) ferns.instanceColor.needsUpdate = true;
  ferns.computeBoundingSphere();
  group.add(ferns);

  function applyQuality(q: QualityLevel) {
    if (q === 'cinema') {
      farCulms.count = farPositions.length;
      farLeaves.count = farLeafCount;
      nearLeaves.castShadow = true;
      ferns.count = fernTransforms.length;
    } else if (q === 'equilibrada') {
      farCulms.count = Math.floor(farPositions.length * 0.8);
      farLeaves.count = Math.floor(farLeafCount * 0.78);
      nearLeaves.castShadow = true;
      ferns.count = Math.floor(fernTransforms.length * 0.8);
    } else {
      farCulms.count = Math.floor(farPositions.length * 0.55);
      farLeaves.count = Math.floor(farLeafCount * 0.52);
      nearLeaves.castShadow = false;
      ferns.count = Math.floor(fernTransforms.length * 0.55);
    }
  }

  function update(
    elapsed: number,
    dt: number,
    playerX: number,
    playerZ: number,
    playerSpeed: number,
    wetness: number,
    sunDir: THREE.Vector3
  ) {
    const collisions = physics.step(dt, playerX, playerZ, playerSpeed);

    sharedUniforms.uTime.value = elapsed;
    sharedUniforms.uWindDir.value.set(physics.windDirX, physics.windDirZ);
    sharedUniforms.uWindStrength.value = physics.windStrength;
    sharedUniforms.uSunDir.value.copy(sunDir).normalize();
    sharedUniforms.uWetness.value = wetness;

    // Wetness lowers bamboo culm roughness so morning dew / rain gleams softly
    nearCulmMat.roughness = THREE.MathUtils.lerp(0.44, 0.22, wetness);
    farCulmMat.roughness = THREE.MathUtils.lerp(0.54, 0.28, wetness);

    // Sync physics tip displacements into GPU InstancedBufferAttributes (zero allocations)
    const stalks = physics.stalks;
    for (let i = 0; i < stalks.length; i++) {
      const s = stalks[i];
      const p = nearPositions[i];
      const cos = Math.cos(-p.rotY);
      const sin = Math.sin(-p.rotY);
      nearBendArray[i * 4] = s.bendX * cos - s.bendZ * sin;
      nearBendArray[i * 4 + 1] = s.bendX * sin + s.bendZ * cos;
    }
    nearBendAttr.needsUpdate = true;

    for (let i = 0; i < nearLeafBindings.length; i++) {
      const lb = nearLeafBindings[i];
      const s = stalks[lb.stalkIndex];
      const f2 = lb.heightFrac * lb.heightFrac;
      const cos = Math.cos(-lb.offsetAngle);
      const sin = Math.sin(-lb.offsetAngle);
      // Leaf displacement rotated into local leaf cluster space
      const wx = s.bendX * f2 * 0.65;
      const wz = s.bendZ * f2 * 0.65;
      leafBendArray[i * 4] = wx * cos - wz * sin;
      leafBendArray[i * 4 + 1] = wx * sin + wz * cos;
    }
    leafBendAttr.needsUpdate = true;

    return { collisions, windEnergy: physics.currentWindEnergy };
  }

  return {
    group,
    physics,
    nearCulms,
    farCulms,
    nearLeaves,
    farLeaves,
    ferns,
    applyQuality,
    update,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
