import * as THREE from 'three';
import { groundHeightAt } from './pbr';
import { LocalGust } from './windPhysics';

export interface VegetationUniforms {
  uTime: { value: number };
  uWindDir: { value: THREE.Vector2 };
  uWindSpeed: { value: number };
  uGustiness: { value: number };
  uReduceMotion: { value: number };
  // Up to 4 active interactive gust impulses: (x, z, strength, radius)
  uGustPos: { value: THREE.Vector4[] };
  uGustDir: { value: THREE.Vector2[] };
}

/** Create a tapered 3-segment curved grass blade geometry with base at y = 0 */
function createGrassBladeGeometry(): THREE.BufferGeometry {
  const segs = 4;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const width = 0.048 * (1 - t * 0.88);
    const y = t * 0.56;
    const naturalArch = t * t * 0.11;

    positions.push(-width * 0.5, y, naturalArch);
    positions.push(width * 0.5, y, naturalArch);
    normals.push(-0.2, 0.45, 0.87);
    normals.push(0.2, 0.45, 0.87);
    uvs.push(0, t);
    uvs.push(1, t);
  }

  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = i * 2 + 1;
    const c = (i + 1) * 2;
    const d = (i + 1) * 2 + 1;
    indices.push(a, b, c, b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/** Create a cozy 3D multi-petal wildflower blossom geometry (stem + sculpted petal crown) */
function createFlowerBlossomGeometry(petals: number, cupDepth: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const stemH = 0.46;
  const pushVertex = (
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    u: number,
    v: number,
    r: number,
    g: number,
    b: number,
  ) => {
    positions.push(x, y, z);
    normals.push(nx, ny, nz);
    uvs.push(u, v);
    colors.push(r, g, b);
    return positions.length / 3 - 1;
  };

  // 1. Flexible green stem (3 vertical segments, triangular cross section)
  const stemSegs = 3;
  const stemBaseIdx: number[] = [];
  for (let s = 0; s <= stemSegs; s++) {
    const t = s / stemSegs;
    const rad = 0.015 * (1 - t * 0.35);
    const y = t * stemH;
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      const idx = pushVertex(
        Math.cos(a) * rad,
        y,
        Math.sin(a) * rad,
        Math.cos(a),
        0.15,
        Math.sin(a),
        k / 3,
        t,
        0.34,
        0.58,
        0.26,
      );
      if (k === 0) stemBaseIdx.push(idx);
    }
  }
  for (let s = 0; s < stemSegs; s++) {
    const row0 = stemBaseIdx[s];
    const row1 = stemBaseIdx[s + 1];
    for (let k = 0; k < 3; k++) {
      const kn = (k + 1) % 3;
      indices.push(row0 + k, row0 + kn, row1 + k, row0 + kn, row1 + kn, row1 + k);
    }
  }

  // 2. Sculpted flower petals (white vertex color so instanceColor tints petals vividly!)
  const petalLen = 0.145;
  const petalHalfW = 0.058;
  for (let p = 0; p < petals; p++) {
    const a = (p / petals) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const tx = -sa;
    const tz = ca;

    const i0 = pushVertex(ca * 0.02, stemH, sa * 0.02, 0, 1, 0, 0.5, 1.0, 1, 1, 1);
    const i1 = pushVertex(
      ca * (petalLen * 0.55) + tx * petalHalfW,
      stemH + cupDepth * 0.55,
      sa * (petalLen * 0.55) + tz * petalHalfW,
      tx * 0.3,
      0.92,
      tz * 0.3,
      0,
      1.0,
      1,
      1,
      1,
    );
    const i2 = pushVertex(
      ca * petalLen,
      stemH + cupDepth,
      sa * petalLen,
      ca * 0.25,
      0.94,
      sa * 0.25,
      0.5,
      1.0,
      1,
      1,
      1,
    );
    const i3 = pushVertex(
      ca * (petalLen * 0.55) - tx * petalHalfW,
      stemH + cupDepth * 0.55,
      sa * (petalLen * 0.55) - tz * petalHalfW,
      -tx * 0.3,
      0.92,
      -tz * 0.3,
      1,
      1.0,
      1,
      1,
      1,
    );
    indices.push(i0, i1, i2, i0, i2, i3);
  }

  // 3. Warm golden pollen dome center
  const centerTop = pushVertex(0, stemH + 0.048, 0, 0, 1, 0, 0.5, 1.0, 1.0, 0.85, 0.26);
  const centerRing: number[] = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    centerRing.push(
      pushVertex(
        Math.cos(a) * 0.044,
        stemH + 0.012,
        Math.sin(a) * 0.044,
        Math.cos(a) * 0.4,
        0.9,
        Math.sin(a) * 0.4,
        0.5,
        1.0,
        0.95,
        0.72,
        0.18,
      ),
    );
  }
  for (let k = 0; k < 6; k++) {
    indices.push(centerTop, centerRing[k], centerRing[(k + 1) % 6]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

const WIND_SHADER_HEADER = /* glsl */ `
  uniform float uTime;
  uniform vec2 uWindDir;
  uniform float uWindSpeed;
  uniform float uGustiness;
  uniform float uReduceMotion;
  uniform vec4 uGustPos[4];
  uniform vec2 uGustDir[4];
`;

const WIND_SHADER_DISPLACE = /* glsl */ `
  #include <begin_vertex>
  float bendFactor = clamp(position.y * 1.9, 0.0, 1.35);
  bendFactor = bendFactor * bendFactor;

  vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
  float along = dot(instPos.xz, uWindDir);
  float across = -instPos.x * uWindDir.y + instPos.z * uWindDir.x;

  float motionScale = mix(1.0, 0.35, uReduceMotion);
  float wave1 = sin(along * 0.34 - uTime * (1.8 + uWindSpeed * 0.28) + across * 0.14);
  float wave2 = cos(along * 0.18 - uTime * 1.05 - across * 0.22);
  float gustWave = (0.55 + 0.45 * (wave1 * 0.65 + wave2 * 0.35) * uGustiness);

  vec2 bendVec = uWindDir * (0.04 + uWindSpeed * 0.029) * gustWave * motionScale;

  // Interactive user "Sopro" local gusts bend grass and flowers dramatically!
  for (int gi = 0; gi < 4; gi++) {
    float gStr = uGustPos[gi].z;
    if (gStr > 0.01) {
      vec2 d = instPos.xz - uGustPos[gi].xy;
      float r = max(0.5, uGustPos[gi].w);
      float dist2 = dot(d, d);
      float falloff = max(0.0, 1.0 - dist2 / (r * r));
      bendVec += uGustDir[gi] * (gStr * 0.042 * falloff * falloff);
    }
  }

  float bendMag = length(bendVec);
  float clampedMag = min(bendMag, 0.44);
  vec2 finalBend = bendMag > 0.0001 ? bendVec * (clampedMag / bendMag) : vec2(0.0);

  // Transform world-space bend vector into instance local XZ space
  vec3 worldOff = vec3(finalBend.x * bendFactor, -clampedMag * 0.34 * bendFactor, finalBend.y * bendFactor);
  mat3 invInstRot = transpose(mat3(instanceMatrix));
  transformed += invInstRot * worldOff;
`;

function applyWindShader(
  mat: THREE.Material,
  uniforms: VegetationUniforms,
): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWindDir = uniforms.uWindDir;
    shader.uniforms.uWindSpeed = uniforms.uWindSpeed;
    shader.uniforms.uGustiness = uniforms.uGustiness;
    shader.uniforms.uReduceMotion = uniforms.uReduceMotion;
    shader.uniforms.uGustPos = uniforms.uGustPos;
    shader.uniforms.uGustDir = uniforms.uGustDir;

    shader.vertexShader = WIND_SHADER_HEADER + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      WIND_SHADER_DISPLACE,
    );
  };
}

export class MeadowVegetation {
  public readonly uniforms: VegetationUniforms;
  private readonly meshes: THREE.InstancedMesh[] = [];
  private readonly disposables: { dispose: () => void }[] = [];

  constructor(scene: THREE.Scene) {
    this.uniforms = {
      uTime: { value: 0 },
      uWindDir: { value: new THREE.Vector2(1, 0) },
      uWindSpeed: { value: 5.5 },
      uGustiness: { value: 0.45 },
      uReduceMotion: { value: 0 },
      uGustPos: {
        value: [
          new THREE.Vector4(0, 0, 0, 1),
          new THREE.Vector4(0, 0, 0, 1),
          new THREE.Vector4(0, 0, 0, 1),
          new THREE.Vector4(0, 0, 0, 1),
        ],
      },
      uGustDir: {
        value: [
          new THREE.Vector2(1, 0),
          new THREE.Vector2(1, 0),
          new THREE.Vector2(1, 0),
          new THREE.Vector2(1, 0),
        ],
      },
    };

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    // Deterministic seeded PRNG for lush natural clustering
    let seed = 4219;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const isOnSteppingPath = (x: number, z: number): boolean => {
      if (Math.hypot(x, z) < 1.35) return true; // Wind compass plinth
      if (Math.abs(z) > 12.2) return false;
      const pathX = Math.sin(z * 0.14) * 3.2;
      return Math.abs(x - pathX) < 1.05;
    };

    // 1. Flexible Meadow Grass Blades (~3,400 instances)
    const grassCount = 3400;
    const grassGeo = createGrassBladeGeometry();
    const grassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.84,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    applyWindShader(grassMat, this.uniforms);

    const grassDepthMat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
    });
    applyWindShader(grassDepthMat, this.uniforms);

    const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
    grassInst.receiveShadow = true;
    grassInst.castShadow = false;
    grassInst.customDepthMaterial = grassDepthMat;
    grassInst.frustumCulled = false;

    let placed = 0;
    let attempts = 0;
    while (placed < grassCount && attempts < grassCount * 3) {
      attempts++;
      const angle = rand() * Math.PI * 2;
      const dist = Math.sqrt(rand()) * 20.5;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (isOnSteppingPath(x, z)) continue;

      const y = groundHeightAt(x, z);
      dummy.position.set(x, y - 0.02, z);
      dummy.rotation.set((rand() - 0.5) * 0.14, rand() * Math.PI * 2, (rand() - 0.5) * 0.14);
      const s = 0.72 + rand() * 0.78;
      dummy.scale.set(s * (0.85 + rand() * 0.3), s * (0.75 + rand() * 0.55), s);
      dummy.updateMatrix();
      grassInst.setMatrixAt(placed, dummy.matrix);

      // Rich natural grass variation
      const hue = 0.24 + (rand() - 0.5) * 0.065;
      const sat = 0.36 + rand() * 0.18;
      const lig = 0.36 + rand() * 0.17;
      color.setHSL(hue, sat, lig);
      grassInst.setColorAt(placed, color);
      placed++;
    }
    grassInst.count = placed;
    grassInst.instanceMatrix.needsUpdate = true;
    if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
    grassInst.computeBoundingSphere();

    scene.add(grassInst);
    this.meshes.push(grassInst);
    this.disposables.push(grassGeo, grassMat, grassDepthMat);

    // 2. Wildflower Daisies (~420 instances, creamy white & sunlit buttercup)
    const daisyGeo = createFlowerBlossomGeometry(6, 0.028);
    const daisyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.0,
      vertexColors: true,
      side: THREE.DoubleSide,
    });
    applyWindShader(daisyMat, this.uniforms);

    const daisyCount = 420;
    const daisyInst = new THREE.InstancedMesh(daisyGeo, daisyMat, daisyCount);
    daisyInst.receiveShadow = true;
    daisyInst.frustumCulled = false;

    const daisyTints = [0xfffdf5, 0xfef5d4, 0xfbe58a, 0xfff3e6];
    let dPlaced = 0;
    attempts = 0;
    while (dPlaced < daisyCount && attempts < daisyCount * 4) {
      attempts++;
      const clusterAngle = Math.floor(rand() * 14) * 0.45 + (rand() - 0.5) * 0.45;
      const dist = 2.0 + Math.sqrt(rand()) * 16.5;
      const x = Math.cos(clusterAngle) * dist + (rand() - 0.5) * 2.2;
      const z = Math.sin(clusterAngle) * dist + (rand() - 0.5) * 2.2;
      if (isOnSteppingPath(x, z)) continue;

      const y = groundHeightAt(x, z);
      dummy.position.set(x, y - 0.02, z);
      dummy.rotation.set((rand() - 0.5) * 0.16, rand() * Math.PI * 2, (rand() - 0.5) * 0.16);
      const s = 0.78 + rand() * 0.62;
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      daisyInst.setMatrixAt(dPlaced, dummy.matrix);

      color.setHex(daisyTints[Math.floor(rand() * daisyTints.length)]);
      daisyInst.setColorAt(dPlaced, color);
      dPlaced++;
    }
    daisyInst.count = dPlaced;
    daisyInst.instanceMatrix.needsUpdate = true;
    if (daisyInst.instanceColor) daisyInst.instanceColor.needsUpdate = true;
    daisyInst.computeBoundingSphere();

    scene.add(daisyInst);
    this.meshes.push(daisyInst);
    this.disposables.push(daisyGeo, daisyMat);

    // 3. Colorful Meadow Tulips & Poppies (~420 instances, cozy coral, lavender, sky, marigold)
    const poppyGeo = createFlowerBlossomGeometry(5, 0.068);
    const poppyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.7,
      metalness: 0.0,
      vertexColors: true,
      side: THREE.DoubleSide,
    });
    applyWindShader(poppyMat, this.uniforms);

    const poppyCount = 420;
    const poppyInst = new THREE.InstancedMesh(poppyGeo, poppyMat, poppyCount);
    poppyInst.receiveShadow = true;
    poppyInst.frustumCulled = false;

    const blossomTints = [
      0xf28472, // Soft coral poppy
      0xf5ba5b, // Warm marigold
      0xb69ce0, // Soft lavender
      0xf29eb4, // Wild rose pink
      0x7cb9d4, // Forget-me-not blue
    ];
    let pPlaced = 0;
    attempts = 0;
    while (pPlaced < poppyCount && attempts < poppyCount * 4) {
      attempts++;
      const angle = rand() * Math.PI * 2;
      const dist = 2.2 + Math.sqrt(rand()) * 16.5;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (isOnSteppingPath(x, z)) continue;

      const y = groundHeightAt(x, z);
      dummy.position.set(x, y - 0.02, z);
      dummy.rotation.set((rand() - 0.5) * 0.14, rand() * Math.PI * 2, (rand() - 0.5) * 0.14);
      const s = 0.82 + rand() * 0.68;
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      poppyInst.setMatrixAt(pPlaced, dummy.matrix);

      // Cluster colors loosely by angular sector so meadow reads like painterly flower drifts
      const sector = Math.floor(((angle + Math.PI) / (Math.PI * 2)) * blossomTints.length);
      const chosen =
        rand() < 0.72
          ? blossomTints[sector % blossomTints.length]
          : blossomTints[Math.floor(rand() * blossomTints.length)];
      color.setHex(chosen);
      poppyInst.setColorAt(pPlaced, color);
      pPlaced++;
    }
    poppyInst.count = pPlaced;
    poppyInst.instanceMatrix.needsUpdate = true;
    if (poppyInst.instanceColor) poppyInst.instanceColor.needsUpdate = true;
    poppyInst.computeBoundingSphere();

    scene.add(poppyInst);
    this.meshes.push(poppyInst);
    this.disposables.push(poppyGeo, poppyMat);
  }

  public update(
    time: number,
    windDirection: number,
    windSpeed: number,
    gustiness: number,
    reduceMotion: boolean,
    gusts: LocalGust[],
  ): void {
    this.uniforms.uTime.value = time;
    this.uniforms.uWindDir.value.set(Math.cos(windDirection), Math.sin(windDirection));
    this.uniforms.uWindSpeed.value = windSpeed;
    this.uniforms.uGustiness.value = gustiness;
    this.uniforms.uReduceMotion.value = reduceMotion ? 1.0 : 0.0;

    for (let i = 0; i < 4; i++) {
      if (i < gusts.length) {
        const g = gusts[i];
        const lifeT = g.age / g.maxAge;
        const env = Math.sin(Math.min(1, lifeT) * Math.PI);
        this.uniforms.uGustPos.value[i].set(g.x, g.z, g.strength * env, g.radius);
        this.uniforms.uGustDir.value[i].set(g.dirX, g.dirZ);
      } else {
        this.uniforms.uGustPos.value[i].set(0, 0, 0, 1);
      }
    }
  }

  public dispose(scene: THREE.Scene): void {
    this.meshes.forEach((m) => scene.remove(m));
    this.disposables.forEach((d) => d.dispose());
  }
}
