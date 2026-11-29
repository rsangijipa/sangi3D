import * as THREE from 'three';
import { createRng, fbm2D } from './noise';
import type { BambooTextureLibrary } from './pbr';
import { createRockGeometry } from './model';

export interface BridgeSpec {
  id: string;
  centerX: number;
  centerZ: number;
  angle: number; // orientation along span axis
  length: number;
  width: number;
  archHeight: number;
  deckBaseY: number;
}

export interface RippleEvent {
  x: number;
  z: number;
  time: number;
  strength: number;
}

export const WORLD_RADIUS = 54;
export const PLAYABLE_RADIUS = 30;
export const WATER_LEVEL = -0.34;

/**
 * Winding creek centerline X coordinate as a function of Z.
 */
export function streamCenterX(z: number): number {
  return Math.sin(z * 0.085) * 5.2 + Math.cos(z * 0.042 + 0.6) * 2.4 - 1.2;
}

/**
 * Creek half-width as a function of Z.
 */
export function streamHalfWidth(z: number): number {
  return 1.85 + Math.sin(z * 0.14 + 1.2) * 0.38;
}

/**
 * Main winding stone footpath centerline X coordinate as a function of Z.
 */
export function pathCenterX(z: number): number {
  // Crosses the stream gracefully near z = 1.5 and again near z = -15.5
  return Math.sin(z * 0.11 + 1.45) * 7.8 + Math.cos(z * 0.055) * 1.4;
}

/**
 * Signed distance to the creek bank (< 0 inside water).
 */
export function distanceToStreamEdge(x: number, z: number): number {
  const cx = streamCenterX(z);
  const hw = streamHalfWidth(z);
  return Math.abs(x - cx) - hw;
}

/**
 * Distance to the main stone footpath centerline.
 */
export function distanceToPath(x: number, z: number): number {
  return Math.abs(x - pathCenterX(z));
}

/**
 * Two handcrafted arched bridges spanning the creek where the path crosses.
 */
export const BRIDGES: BridgeSpec[] = [
  {
    id: 'bridge_main',
    centerX: streamCenterX(1.6),
    centerZ: 1.6,
    angle: Math.atan2(
      pathCenterX(3.6) - pathCenterX(-0.4),
      4.0
    ) + Math.PI * 0.5,
    length: 5.8,
    width: 2.05,
    archHeight: 0.62,
    deckBaseY: 0.08,
  },
  {
    id: 'bridge_north',
    centerX: streamCenterX(-15.2),
    centerZ: -15.2,
    angle: Math.atan2(
      pathCenterX(-13.2) - pathCenterX(-17.2),
      4.0
    ) + Math.PI * 0.5,
    length: 5.5,
    width: 1.9,
    archHeight: 0.54,
    deckBaseY: 0.14,
  },
];

// Normalize bridge angles so the span runs cleanly perpendicular to the creek
BRIDGES[0].angle = -0.18;
BRIDGES[1].angle = 0.24;

/**
 * Continuous terrain heightfield with carved creek bed, gentle forest mounds,
 * level footpath clearing, and natural rising valley hills around the outer perimeter.
 */
export function groundHeightAt(x: number, z: number): number {
  const r = Math.sqrt(x * x + z * z);

  // Base undulating woodland relief
  let h =
    fbm2D(x * 0.032, z * 0.032, 3, 77) * 0.95 +
    fbm2D(x * 0.095, z * 0.095, 2, 193) * 0.22;

  // Natural valley bowl rising smoothly beyond playable zone (never boxed walls)
  const rimT = Math.max(0, (r - 24) / 28);
  h += rimT * rimT * 6.8;

  // Flatten softly along the stepping stone footpath
  const pDist = distanceToPath(x, z);
  const pathFlatten = Math.exp(-Math.pow(pDist / 2.2, 2));
  h = h * (1 - pathFlatten * 0.62) + 0.12 * pathFlatten * 0.62;

  // Flatten around central clearing near main bridge
  const clearingDist = Math.hypot(x - (streamCenterX(1.6) + 4.8), z - 3.0);
  const clearFlat = Math.exp(-Math.pow(clearingDist / 5.5, 2));
  h = h * (1 - clearFlat * 0.65) + 0.18 * clearFlat * 0.65;

  // Carve winding creek channel
  const sx = streamCenterX(z);
  const hw = streamHalfWidth(z);
  const dx = Math.abs(x - sx);
  const bankRatio = dx / (hw + 1.55);
  if (bankRatio < 1.0) {
    const t = 1 - bankRatio;
    const smooth = t * t * (3 - 2 * t);
    const bedDepth = -0.82 - fbm2D(x * 0.2, z * 0.2, 2, 311) * 0.12;
    h = h * (1 - smooth) + bedDepth * smooth;
  }

  return h;
}

/**
 * Evaluate bridge deck height if (x, z) lies on one of the arched bridges.
 */
export function bridgeHeightAt(x: number, z: number, extraWalkways: BridgeSpec[] = []): number | null {
  const all = extraWalkways.length > 0 ? [...BRIDGES, ...extraWalkways] : BRIDGES;
  for (const b of all) {
    const dx = x - b.centerX;
    const dz = z - b.centerZ;
    const cos = Math.cos(-b.angle);
    const sin = Math.sin(-b.angle);
    // localX runs across the bridge length; localZ across width
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    const halfL = b.length * 0.5;
    const halfW = b.width * 0.5;

    if (Math.abs(lx) <= halfL + 0.25 && Math.abs(lz) <= halfW + 0.1) {
      const u = Math.max(-1, Math.min(1, lx / halfL));
      const arch = Math.cos(u * Math.PI * 0.5) * b.archHeight;
      return b.deckBaseY + arch + 0.08;
    }
  }
  return null;
}

export function walkableHeightAt(x: number, z: number, extraWalkways: BridgeSpec[] = []): number {
  const bh = bridgeHeightAt(x, z, extraWalkways);
  const gh = groundHeightAt(x, z);
  return bh !== null ? Math.max(bh, gh) : gh;
}

export function isPointOnBridge(x: number, z: number, extraWalkways: BridgeSpec[] = []): boolean {
  return bridgeHeightAt(x, z, extraWalkways) !== null;
}

export function isWalkableAt(x: number, z: number, extraWalkways: BridgeSpec[] = []): boolean {
  const r = Math.hypot(x, z);
  if (r > PLAYABLE_RADIUS) return false;
  if (isPointOnBridge(x, z, extraWalkways)) return true;
  const gh = groundHeightAt(x, z);
  // Prevent walking into deep creek bed
  if (gh < WATER_LEVEL - 0.08) return false;
  return true;
}

export interface TerrainSystem {
  group: THREE.Group;
  terrainMesh: THREE.Mesh;
  waterMesh: THREE.Mesh;
  waterMaterial: THREE.MeshPhysicalMaterial;
  stoneMat: THREE.MeshStandardMaterial;
  groundMat: THREE.MeshStandardMaterial;
  addWaterRipple: (x: number, z: number, strength?: number) => void;
  update: (elapsed: number, dt: number, wetness: number, windStrength: number) => void;
  dispose: () => void;
}

export function createTerrainSystem(textures: BambooTextureLibrary): TerrainSystem {
  const group = new THREE.Group();
  group.name = 'TerrainSystem';

  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Extended forest terrain geometry (116m x 116m, 128x128 grid)
  const terrainSize = WORLD_RADIUS * 2.15;
  const segments = 124;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segments, segments);
  terrainGeo.rotateX(-Math.PI / 2);

  const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
  const uv = terrainGeo.attributes.uv as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = groundHeightAt(x, z);
    pos.setY(i, y);

    // Metric UV tiling (~1 tile per 4.5 meters)
    uv.setXY(i, x / 4.5, z / 4.5);

    // Vertex color modulation: darker damp earth near creek, warmer sandy soil along path, lush moss on mounds
    const streamEdge = distanceToStreamEdge(x, z);
    const damp = Math.max(0, Math.min(1, 1 - (streamEdge + 0.5) / 2.2));
    const pathFactor = Math.exp(-Math.pow(distanceToPath(x, z) / 1.55, 2));
    const mossTint = Math.max(0, Math.min(1, (y - 0.15) * 0.45));

    let cr = 0.88 - damp * 0.42 + pathFactor * 0.12 - mossTint * 0.12;
    let cg = 0.94 - damp * 0.36 + pathFactor * 0.06 + mossTint * 0.08;
    let cb = 0.84 - damp * 0.34 + pathFactor * 0.02 - mossTint * 0.14;

    // Creek bed dark pebbles
    if (y < WATER_LEVEL) {
      cr *= 0.62;
      cg *= 0.68;
      cb *= 0.66;
    }

    colors[i * 3] = Math.max(0.18, Math.min(1.1, cr));
    colors[i * 3 + 1] = Math.max(0.22, Math.min(1.1, cg));
    colors[i * 3 + 2] = Math.max(0.16, Math.min(1.0, cb));
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();
  disposables.push(terrainGeo);

  const groundMat = new THREE.MeshStandardMaterial({
    map: textures.ground.map,
    normalMap: textures.ground.normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: textures.ground.roughnessMap,
    roughness: 0.92,
    metalness: 0.0,
    vertexColors: true,
  });
  disposables.push(groundMat);

  const terrainMesh = new THREE.Mesh(terrainGeo, groundMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = false;
  terrainMesh.name = 'ForestGround';
  group.add(terrainMesh);

  // 2. Winding stone stepping path (InstancedMesh of flattened irregular stepping stones)
  const rng = createRng(2026);
  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.stone.map,
    normalMap: textures.stone.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: textures.stone.roughnessMap,
    roughness: 0.78,
    metalness: 0.02,
  });
  disposables.push(stoneMat);

  const slabGeo = createRockGeometry(0.55, 14, 1);
  slabGeo.scale(1.2, 0.24, 0.95);
  slabGeo.computeVertexNormals();
  disposables.push(slabGeo);

  const stoneTransforms: Array<{
    pos: THREE.Vector3;
    rotY: number;
    scale: THREE.Vector3;
    color: THREE.Color;
  }> = [];

  for (let z = -26; z <= 26; z += 0.96) {
    const cx = pathCenterX(z) + (rng() - 0.5) * 0.42;
    const cz = z + (rng() - 0.5) * 0.24;

    // Skip stones directly in creek or under bridges
    if (isPointOnBridge(cx, cz) || groundHeightAt(cx, cz) < WATER_LEVEL + 0.02) {
      continue;
    }

    const y = groundHeightAt(cx, cz);
    stoneTransforms.push({
      pos: new THREE.Vector3(cx, y + 0.015, cz),
      rotY: rng() * Math.PI * 2,
      scale: new THREE.Vector3(
        0.75 + rng() * 0.55,
        0.7 + rng() * 0.45,
        0.72 + rng() * 0.48
      ),
      color: new THREE.Color().setHSL(0.24 + (rng() - 0.5) * 0.06, 0.08 + rng() * 0.07, 0.62 + rng() * 0.24),
    });

    // Secondary companion stepping stone for organic natural path width
    if (rng() > 0.42) {
      const ox = cx + (rng() > 0.5 ? 1 : -1) * (0.45 + rng() * 0.35);
      const oz = cz + (rng() - 0.5) * 0.38;
      if (!isPointOnBridge(ox, oz) && groundHeightAt(ox, oz) > WATER_LEVEL + 0.05) {
        stoneTransforms.push({
          pos: new THREE.Vector3(ox, groundHeightAt(ox, oz) + 0.01, oz),
          rotY: rng() * Math.PI * 2,
          scale: new THREE.Vector3(0.42 + rng() * 0.32, 0.65 + rng() * 0.3, 0.45 + rng() * 0.3),
          color: new THREE.Color().setHSL(0.25, 0.07, 0.55 + rng() * 0.25),
        });
      }
    }
  }

  // Also add small gravel path apron near central clearing
  const clearCenterX = streamCenterX(1.6) + 4.4;
  const clearCenterZ = 2.4;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rng() * 0.3;
    const rad = 1.0 + rng() * 2.1;
    const sx = clearCenterX + Math.cos(a) * rad;
    const sz = clearCenterZ + Math.sin(a) * rad;
    if (groundHeightAt(sx, sz) > WATER_LEVEL + 0.08 && !isPointOnBridge(sx, sz)) {
      stoneTransforms.push({
        pos: new THREE.Vector3(sx, groundHeightAt(sx, sz) + 0.01, sz),
        rotY: rng() * Math.PI * 2,
        scale: new THREE.Vector3(0.55 + rng() * 0.45, 0.6, 0.5 + rng() * 0.4),
        color: new THREE.Color().setHSL(0.24, 0.06, 0.6 + rng() * 0.2),
      });
    }
  }

  const steppingInst = new THREE.InstancedMesh(slabGeo, stoneMat, stoneTransforms.length);
  steppingInst.receiveShadow = true;
  steppingInst.castShadow = true;
  const dummy = new THREE.Object3D();
  stoneTransforms.forEach((st, i) => {
    dummy.position.copy(st.pos);
    dummy.rotation.set((rng() - 0.5) * 0.08, st.rotY, (rng() - 0.5) * 0.08);
    dummy.scale.copy(st.scale);
    dummy.updateMatrix();
    steppingInst.setMatrixAt(i, dummy.matrix);
    steppingInst.setColorAt(i, st.color);
  });
  steppingInst.instanceMatrix.needsUpdate = true;
  if (steppingInst.instanceColor) steppingInst.instanceColor.needsUpdate = true;
  steppingInst.computeBoundingSphere();
  group.add(steppingInst);

  // 3. Mossy river boulders lining the creek banks & outer valley outcrops
  const boulderGeo = createRockGeometry(0.85, 22, 2);
  disposables.push(boulderGeo);

  const boulderTransforms: Array<{
    pos: THREE.Vector3;
    rot: THREE.Euler;
    scale: THREE.Vector3;
    color: THREE.Color;
  }> = [];

  for (let z = -34; z <= 34; z += 1.35) {
    const cx = streamCenterX(z);
    const hw = streamHalfWidth(z);
    for (const side of [-1, 1]) {
      if (rng() < 0.3) continue;
      const bx = cx + side * (hw + 0.15 + rng() * 1.15);
      const bz = z + (rng() - 0.5) * 0.8;
      if (isPointOnBridge(bx, bz) || distanceToPath(bx, bz) < 1.35) continue;
      const by = groundHeightAt(bx, bz);
      const s = 0.45 + rng() * 0.95;
      boulderTransforms.push({
        pos: new THREE.Vector3(bx, by - s * 0.18, bz),
        rot: new THREE.Euler(rng() * 0.6, rng() * Math.PI * 2, rng() * 0.6),
        scale: new THREE.Vector3(s * (0.85 + rng() * 0.45), s * (0.52 + rng() * 0.35), s * (0.85 + rng() * 0.4)),
        color: new THREE.Color().setHSL(0.27 + rng() * 0.05, 0.12 + rng() * 0.14, 0.42 + rng() * 0.25),
      });
    }
  }

  // Perimeter natural rock outcrops
  for (let i = 0; i < 36; i++) {
    const angle = (i / 36) * Math.PI * 2 + rng() * 0.18;
    const rad = 31 + rng() * 11;
    const bx = Math.cos(angle) * rad;
    const bz = Math.sin(angle) * rad;
    const by = groundHeightAt(bx, bz);
    const s = 1.6 + rng() * 2.4;
    boulderTransforms.push({
      pos: new THREE.Vector3(bx, by - s * 0.22, bz),
      rot: new THREE.Euler(rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4),
      scale: new THREE.Vector3(s * 1.2, s * 0.72, s),
      color: new THREE.Color().setHSL(0.28, 0.14, 0.36 + rng() * 0.16),
    });
  }

  const boulderInst = new THREE.InstancedMesh(boulderGeo, stoneMat, boulderTransforms.length);
  boulderInst.castShadow = true;
  boulderInst.receiveShadow = true;
  boulderTransforms.forEach((b, i) => {
    dummy.position.copy(b.pos);
    dummy.rotation.copy(b.rot);
    dummy.scale.copy(b.scale);
    dummy.updateMatrix();
    boulderInst.setMatrixAt(i, dummy.matrix);
    boulderInst.setColorAt(i, b.color);
  });
  boulderInst.instanceMatrix.needsUpdate = true;
  if (boulderInst.instanceColor) boulderInst.instanceColor.needsUpdate = true;
  boulderInst.computeBoundingSphere();
  group.add(boulderInst);

  // 4. Creek Water Mesh (ribbon following the creek spline with animated ripple shader + gesture ripples, NO transmission)
  const waterLen = 104;
  const waterSegZ = 140;
  const waterSegX = 12;
  const waterGeo = new THREE.PlaneGeometry(1, waterLen, waterSegX, waterSegZ);
  waterGeo.rotateX(-Math.PI / 2);

  const wPos = waterGeo.attributes.position as THREE.BufferAttribute;
  const wUv = waterGeo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < wPos.count; i++) {
    const ux = wPos.getX(i); // [-0.5, 0.5]
    const z = wPos.getZ(i);
    const cx = streamCenterX(z);
    const hw = streamHalfWidth(z) + 0.85;
    wPos.setX(i, cx + ux * hw * 2);
    wPos.setY(i, WATER_LEVEL);
    wUv.setXY(i, (ux + 0.5) * 2.2, z * 0.28);
  }
  waterGeo.computeVertexNormals();
  disposables.push(waterGeo);

  const ripples: RippleEvent[] = [];
  const rippleUniforms = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -100, 0));

  const waterUniforms = {
    uTime: { value: 0 },
    uWind: { value: 0.4 },
    uRipples: { value: rippleUniforms },
  };

  const waterMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#274841'),
    roughness: 0.14,
    metalness: 0.08,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
    normalMap: textures.waterNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    envMapIntensity: 1.35,
  });

  waterMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime;
    shader.uniforms.uWind = waterUniforms.uWind;
    shader.uniforms.uRipples = waterUniforms.uRipples;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uWind;
        uniform vec4 uRipples[6];
        varying vec3 vWorldPos;
        varying float vRippleGlow;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        float flow = sin(wp.z * 2.2 - uTime * 2.6 + wp.x * 1.4) * 0.012
                   + cos(wp.x * 3.8 + wp.z * 1.6 - uTime * 1.9) * 0.008;
        float rippleSum = 0.0;
        for (int i = 0; i < 6; i++) {
          vec4 rp = uRipples[i];
          float age = uTime - rp.z;
          if (age > 0.0 && age < 3.2) {
            float d = length(wp.xz - rp.xy);
            float ring = sin((d - age * 2.2) * 11.0) * exp(-d * 0.75) * exp(-age * 1.35) * rp.w;
            rippleSum += ring;
          }
        }
        transformed.y += flow * (0.7 + uWind * 0.7) + rippleSum * 0.045;
        vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vRippleGlow = abs(rippleSum);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        varying vec3 vWorldPos;
        varying float vRippleGlow;`
      )
      .replace(
        '#include <dithering_fragment>',
        `float foam = smoothstep(0.08, 0.35, vRippleGlow) * 0.38
                   + pow(max(0.0, sin(vWorldPos.z * 3.1 - uTime * 2.4 + sin(vWorldPos.x * 2.2))), 6.0) * 0.09;
        gl_FragColor.rgb += vec3(0.78, 0.86, 0.82) * foam;
        #include <dithering_fragment>`
      );
  };
  disposables.push(waterMaterial);

  const waterMesh = new THREE.Mesh(waterGeo, waterMaterial);
  waterMesh.receiveShadow = true;
  waterMesh.castShadow = false;
  waterMesh.renderOrder = 2;
  waterMesh.userData.noAO = true;
  waterMesh.name = 'CreekWater';
  group.add(waterMesh);

  let currentTime = 0;

  function addWaterRipple(x: number, z: number, strength = 1.0) {
    ripples.unshift({ x, z, time: currentTime, strength });
    if (ripples.length > 6) ripples.length = 6;
    for (let i = 0; i < 6; i++) {
      const r = ripples[i];
      if (r) {
        rippleUniforms[i].set(r.x, r.z, r.time, r.strength);
      } else {
        rippleUniforms[i].set(0, 0, -100, 0);
      }
    }
  }

  function update(elapsed: number, dt: number, wetness: number, windStrength: number) {
    currentTime = elapsed;
    waterUniforms.uTime.value = elapsed;
    waterUniforms.uWind.value = windStrength;

    // Scroll water normal map along stream current
    textures.waterNormal.offset.y = (textures.waterNormal.offset.y - dt * (0.28 + windStrength * 0.14)) % 1;
    textures.waterNormal.offset.x = Math.sin(elapsed * 0.25) * 0.06;

    // Wetness smoothly lowers roughness and subtly darkens stones & forest floor during rain
    groundMat.roughness = THREE.MathUtils.lerp(0.92, 0.56, wetness);
    stoneMat.roughness = THREE.MathUtils.lerp(0.78, 0.38, wetness);
  }

  return {
    group,
    terrainMesh,
    waterMesh,
    waterMaterial,
    stoneMat,
    groundMat,
    addWaterRipple,
    update,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
