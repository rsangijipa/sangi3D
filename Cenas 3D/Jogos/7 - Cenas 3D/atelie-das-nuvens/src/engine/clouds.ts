import * as THREE from 'three';
import { CloudShapeId, SelectedCloudSummary } from './types';

interface Lobe {
  x: number;
  y: number;
  z: number;
  r: number;
}

interface WeldedSphereData {
  unitDirs: Float32Array;
  indices: Uint16Array;
  vertCount: number;
  vertTriangles: number[][];
}

let cachedSphere: WeldedSphereData | null = null;

/**
 * Builds a welded, indexed high-resolution icosphere (detail = 9 -> 1002 vertices, 2000 faces)
 * with precomputed vertex-to-triangle adjacency for < 2ms local normal updates during sculpting.
 */
function getWeldedSphereData(): WeldedSphereData {
  if (cachedSphere) return cachedSphere;

  const raw = new THREE.IcosahedronGeometry(1, 9);
  const rawPos = raw.attributes.position;
  const map = new Map<string, number>();
  const uniqueDirs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < rawPos.count; i++) {
    const x = rawPos.getX(i);
    const y = rawPos.getY(i);
    const z = rawPos.getZ(i);
    const len = Math.hypot(x, y, z) || 1;
    const nx = x / len;
    const ny = y / len;
    const nz = z / len;

    const key = `${Math.round(nx * 10000)},${Math.round(ny * 10000)},${Math.round(nz * 10000)}`;
    let idx = map.get(key);
    if (idx === undefined) {
      idx = uniqueDirs.length / 3;
      map.set(key, idx);
      uniqueDirs.push(nx, ny, nz);
    }
    indices.push(idx);
  }

  raw.dispose();

  const vertCount = uniqueDirs.length / 3;
  const vertTriangles: number[][] = Array.from({ length: vertCount }, () => []);
  const triCount = indices.length / 3;
  for (let t = 0; t < triCount; t++) {
    const a = indices[t * 3];
    const b = indices[t * 3 + 1];
    const c = indices[t * 3 + 2];
    vertTriangles[a].push(t);
    vertTriangles[b].push(t);
    vertTriangles[c].push(t);
  }

  cachedSphere = {
    unitDirs: new Float32Array(uniqueDirs),
    indices: new Uint16Array(indices),
    vertCount,
    vertTriangles,
  };
  return cachedSphere;
}

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0.0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function evalLobesSDF(px: number, py: number, pz: number, lobes: Lobe[], blendK: number): number {
  let d = 1e9;
  for (let i = 0; i < lobes.length; i++) {
    const l = lobes[i];
    const dist = Math.hypot(px - l.x, py - l.y, pz - l.z) - l.r;
    d = i === 0 ? dist : smin(d, dist, blendK);
  }
  return d;
}

function getShapeLobes(shape: CloudShapeId, seed: number): { lobes: Lobe[]; blendK: number } {
  const jitter = (n: number) => Math.sin(seed * 13.7 + n * 4.1) * 0.06;

  switch (shape) {
    case 'coracao':
      return {
        blendK: 0.32,
        lobes: [
          { x: -0.44, y: 0.26, z: 0, r: 0.56 },
          { x: 0.44, y: 0.26, z: 0, r: 0.56 },
          { x: -0.26, y: -0.14, z: 0, r: 0.44 },
          { x: 0.26, y: -0.14, z: 0, r: 0.44 },
          { x: 0, y: -0.46, z: 0, r: 0.34 },
          { x: 0, y: 0.04, z: 0, r: 0.52 },
        ],
      };

    case 'baleia':
      return {
        blendK: 0.28,
        lobes: [
          // Plump rounded head & body
          { x: -0.48, y: 0.05, z: 0, r: 0.64 },
          { x: 0.05, y: 0.08, z: 0, r: 0.58 },
          { x: 0.55, y: -0.02, z: 0, r: 0.42 },
          { x: 0.92, y: 0.06, z: 0, r: 0.26 },
          // Tail fluke curving up
          { x: 1.15, y: 0.32, z: -0.24, r: 0.24 },
          { x: 1.15, y: 0.32, z: 0.24, r: 0.24 },
          // Gentle side flippers
          { x: -0.12, y: -0.26, z: 0.52, r: 0.24 },
          { x: -0.12, y: -0.26, z: -0.52, r: 0.24 },
        ],
      };

    case 'castelo':
      return {
        blendK: 0.22,
        lobes: [
          // Cloud base wall
          { x: -0.65, y: -0.25, z: 0, r: 0.46 },
          { x: 0, y: -0.22, z: 0, r: 0.54 },
          { x: 0.65, y: -0.25, z: 0, r: 0.46 },
          // Left tower
          { x: -0.68, y: 0.24, z: 0, r: 0.34 },
          { x: -0.68, y: 0.62, z: 0, r: 0.23 },
          // Center tall turret
          { x: 0, y: 0.35, z: 0, r: 0.42 },
          { x: 0, y: 0.84, z: 0, r: 0.28 },
          { x: 0, y: 1.12, z: 0, r: 0.16 },
          // Right tower
          { x: 0.68, y: 0.24, z: 0, r: 0.34 },
          { x: 0.68, y: 0.62, z: 0, r: 0.23 },
        ],
      };

    case 'estrela': {
      const lobes: Lobe[] = [{ x: 0, y: 0, z: 0, r: 0.58 }];
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2 + Math.PI / 2;
        lobes.push({
          x: Math.cos(ang) * 0.72,
          y: Math.sin(ang) * 0.72,
          z: 0,
          r: 0.34,
        });
        lobes.push({
          x: Math.cos(ang) * 1.02,
          y: Math.sin(ang) * 1.02,
          z: 0,
          r: 0.2,
        });
      }
      return { blendK: 0.26, lobes };
    }

    case 'coelho':
      return {
        blendK: 0.26,
        lobes: [
          // Plump sitting bunny body
          { x: 0.16, y: -0.22, z: 0, r: 0.62 },
          // Fluffy tail puff
          { x: 0.78, y: -0.24, z: 0, r: 0.28 },
          // Head
          { x: -0.34, y: 0.24, z: 0, r: 0.48 },
          // Two cute upright ears
          { x: -0.42, y: 0.78, z: 0.18, r: 0.22 },
          { x: -0.44, y: 1.08, z: 0.2, r: 0.17 },
          { x: -0.3, y: 0.78, z: -0.18, r: 0.22 },
          { x: -0.28, y: 1.06, z: -0.2, r: 0.17 },
        ],
      };

    case 'arco':
      return {
        blendK: 0.3,
        lobes: [
          { x: -0.95, y: -0.28, z: 0, r: 0.48 },
          { x: -0.68, y: 0.24, z: 0, r: 0.42 },
          { x: -0.26, y: 0.56, z: 0, r: 0.42 },
          { x: 0.26, y: 0.56, z: 0, r: 0.42 },
          { x: 0.68, y: 0.24, z: 0, r: 0.42 },
          { x: 0.95, y: -0.28, z: 0, r: 0.48 },
        ],
      };

    case 'cumulus':
    default:
      return {
        blendK: 0.34,
        lobes: [
          { x: 0, y: 0.12 + jitter(1), z: 0, r: 0.74 },
          { x: -0.64 + jitter(2), y: -0.08, z: 0.12, r: 0.56 },
          { x: 0.64 + jitter(3), y: -0.1, z: -0.1, r: 0.54 },
          { x: -0.24, y: 0.44 + jitter(4), z: -0.14, r: 0.52 },
          { x: 0.32, y: 0.36 + jitter(5), z: 0.16, r: 0.48 },
          { x: 0.04, y: -0.18, z: 0.44, r: 0.48 },
          { x: -0.1, y: -0.18, z: -0.42, r: 0.46 },
        ],
      };
  }
}

/**
 * Evaluates a smooth-min metaball field onto the unit sphere vertices via binary search ray projection.
 * Produces seamless, puffy, marshmallow-soft 3D cloud sculptures.
 */
function buildShapePositions(shape: CloudShapeId, seed: number): Float32Array {
  const sphere = getWeldedSphereData();
  const { lobes, blendK } = getShapeLobes(shape, seed);
  const out = new Float32Array(sphere.vertCount * 3);

  // Compute centroid of lobes so the ray origin sits nicely inside the shape
  let cx = 0, cy = 0, cz = 0;
  for (const l of lobes) {
    cx += l.x;
    cy += l.y;
    cz += l.z;
  }
  cx /= lobes.length;
  cy /= lobes.length;
  cz /= lobes.length;

  for (let i = 0; i < sphere.vertCount; i++) {
    const dx = sphere.unitDirs[i * 3];
    const dy = sphere.unitDirs[i * 3 + 1];
    const dz = sphere.unitDirs[i * 3 + 2];

    // Walk outward to find surface crossing (robust even for concave shapes like heart/star/arch)
    let hitT = 0.4;
    let prevD = evalLobesSDF(cx, cy, cz, lobes, blendK);
    const maxR = 2.05;
    const steps = 26;
    for (let s = 1; s <= steps; s++) {
      const t = (s / steps) * maxR;
      const d = evalLobesSDF(cx + dx * t, cy + dy * t, cz + dz * t, lobes, blendK);
      if (prevD <= 0 && d > 0) {
        // Refine root with 5 bisection steps
        let lo = ((s - 1) / steps) * maxR;
        let hi = t;
        for (let b = 0; b < 5; b++) {
          const mid = (lo + hi) * 0.5;
          if (evalLobesSDF(cx + dx * mid, cy + dy * mid, cz + dz * mid, lobes, blendK) <= 0) {
            lo = mid;
          } else {
            hi = mid;
          }
        }
        hitT = (lo + hi) * 0.5;
      }
      prevD = d;
    }

    // Subtle organic cumulus micro-puffiness
    const fluff =
      1 +
      0.032 * Math.sin(dx * 5.2 + seed) * Math.cos(dy * 4.8 + dz * 4.3) +
      0.02 * Math.cos(dz * 7.1 - seed * 1.4);

    out[i * 3] = (cx + dx * hitT) * fluff;
    out[i * 3 + 1] = (cy + dy * hitT) * fluff;
    out[i * 3 + 2] = (cz + dz * hitT) * fluff;
  }

  return out;
}

export interface CloudSnapshotItem {
  id: string;
  position: [number, number, number];
  rotationY: number;
  scale: number;
  shapeId: CloudShapeId;
  tintHex: string;
  seed: number;
  targetPositions: Float32Array;
}

export interface CloudBody {
  id: string;
  group: THREE.Group;
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  haloPoints: THREE.Points;
  haloGeo: THREE.BufferGeometry;
  haloMat: THREE.PointsMaterial;
  shadowPlane: THREE.Mesh;
  shadowMat: THREE.MeshBasicMaterial;
  shapeId: CloudShapeId;
  tintHex: string;
  seed: number;
  baseScale: number;
  currentScale: number;
  targetPositions: Float32Array;
  currentPositions: Float32Array;
  velocities: Float32Array;
  targetPosition: THREE.Vector3;
  bobPhase: number;
  dirtyNormals: boolean;
  shaderUniforms: {
    uTime: { value: number };
    uMotion: { value: number };
    uHighlight: { value: number };
    uShadowTint: { value: THREE.Color };
    uRimColor: { value: THREE.Color };
  };
}

let nextCloudUid = 1;

export class CloudManager {
  public readonly clouds: CloudBody[] = [];
  public readonly container = new THREE.Group();
  public selectedId: string | null = null;
  public hoveredId: string | null = null;
  public mergeCandidateId: string | null = null;

  private readonly contactShadowTex: THREE.Texture;
  private readonly vaporTex: THREE.Texture;
  private readonly undoStack: CloudSnapshotItem[][] = [];
  private readonly maxUndo = 25;

  // Scratch vectors to avoid per-frame GC
  private readonly _vA = new THREE.Vector3();
  private readonly _vB = new THREE.Vector3();
  private readonly _vC = new THREE.Vector3();
  private readonly _e1 = new THREE.Vector3();
  private readonly _e2 = new THREE.Vector3();
  private readonly _fn = new THREE.Vector3();
  private readonly _localHit = new THREE.Vector3();
  private readonly _localNormal = new THREE.Vector3();

  // Visual merge halo ring between two close clouds
  private readonly mergeRing: THREE.Mesh;
  private readonly mergeRingMat: THREE.MeshBasicMaterial;

  // Visual slice ribbon when using Split tool
  private readonly sliceLine: THREE.Line;
  private readonly slicePositions: Float32Array;

  constructor(
    scene: THREE.Scene,
    contactShadowTex: THREE.Texture,
    vaporTex: THREE.Texture
  ) {
    this.contactShadowTex = contactShadowTex;
    this.vaporTex = vaporTex;
    scene.add(this.container);

    const ringGeo = new THREE.RingGeometry(0.45, 0.58, 36);
    ringGeo.rotateX(-Math.PI / 2);
    this.mergeRingMat = new THREE.MeshBasicMaterial({
      color: '#fff6d6',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.mergeRing = new THREE.Mesh(ringGeo, this.mergeRingMat);
    this.mergeRing.visible = false;
    this.mergeRing.userData.noAO = true;
    scene.add(this.mergeRing);

    this.slicePositions = new Float32Array(6);
    const sliceGeo = new THREE.BufferGeometry();
    sliceGeo.setAttribute('position', new THREE.BufferAttribute(this.slicePositions, 3));
    const sliceMat = new THREE.LineBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.9,
      depthTest: false,
    });
    this.sliceLine = new THREE.Line(sliceGeo, sliceMat);
    this.sliceLine.visible = false;
    this.sliceLine.renderOrder = 20;
    this.sliceLine.userData.noAO = true;
    scene.add(this.sliceLine);
  }

  public getInteractableMeshes(): THREE.Object3D[] {
    return this.clouds.map((c) => c.mesh);
  }

  public getCloudById(id: string | null): CloudBody | null {
    if (!id) return null;
    return this.clouds.find((c) => c.id === id) ?? null;
  }

  public getCloudByMesh(obj: THREE.Object3D): CloudBody | null {
    return this.clouds.find((c) => c.mesh === obj) ?? null;
  }

  public getSelectedSummary(): SelectedCloudSummary | null {
    const c = this.getCloudById(this.selectedId);
    if (!c) return null;
    return {
      id: c.id,
      shapeId: c.shapeId,
      tintHex: c.tintHex,
      scale: c.baseScale,
    };
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public pushSnapshot(): void {
    const snap: CloudSnapshotItem[] = this.clouds.map((c) => ({
      id: c.id,
      position: [c.targetPosition.x, c.targetPosition.y, c.targetPosition.z],
      rotationY: c.group.rotation.y,
      scale: c.baseScale,
      shapeId: c.shapeId,
      tintHex: c.tintHex,
      seed: c.seed,
      targetPositions: new Float32Array(c.targetPositions),
    }));
    this.undoStack.push(snap);
    if (this.undoStack.length > this.maxUndo) {
      this.undoStack.shift();
    }
  }

  public undo(): boolean {
    const snap = this.undoStack.pop();
    if (!snap) return false;
    this.restoreSnapshot(snap);
    return true;
  }

  private restoreSnapshot(snap: CloudSnapshotItem[]): void {
    // Dispose existing clouds
    while (this.clouds.length > 0) {
      const c = this.clouds.pop()!;
      this.disposeCloudBody(c);
    }

    for (const item of snap) {
      const body = this.createCloudInternal({
        id: item.id,
        position: new THREE.Vector3(item.position[0], item.position[1], item.position[2]),
        rotationY: item.rotationY,
        scale: item.scale,
        shapeId: item.shapeId,
        tintHex: item.tintHex,
        seed: item.seed,
        customTargetPositions: item.targetPositions,
        startPopScale: item.scale * 0.85,
      });
      this.clouds.push(body);
    }

    if (this.selectedId && !this.getCloudById(this.selectedId)) {
      this.selectedId = this.clouds[0]?.id ?? null;
    }
  }

  public spawnInitialClouds(): void {
    this.undoStack.length = 0;
    while (this.clouds.length > 0) {
      this.disposeCloudBody(this.clouds.pop()!);
    }
    this.selectedId = null;

    // 4 charming manipulable clouds arranged invitingly over the soft platforms
    const initialSpecs: {
      pos: [number, number, number];
      scale: number;
      shape: CloudShapeId;
      tint: string;
    }[] = [
      { pos: [0, 1.85, 0.15], scale: 1.45, shape: 'cumulus', tint: '#ffffff' },
      { pos: [-2.35, 1.55, 1.25], scale: 1.05, shape: 'coracao', tint: '#ffe3ec' },
      { pos: [2.45, 1.75, 0.95], scale: 1.15, shape: 'baleia', tint: '#dff2ff' },
      { pos: [-0.25, 2.55, -2.1], scale: 1.12, shape: 'estrela', tint: '#fff0d1' },
    ];

    for (const s of initialSpecs) {
      const body = this.createCloudInternal({
        position: new THREE.Vector3(...s.pos),
        scale: s.scale,
        shapeId: s.shape,
        tintHex: s.tint,
        startPopScale: 0.25,
      });
      this.clouds.push(body);
    }

    this.selectedId = this.clouds[0].id;
  }

  public spawnCloud(
    position: THREE.Vector3,
    shapeId: CloudShapeId = 'cumulus',
    tintHex = '#ffffff',
    scale = 1.15
  ): CloudBody {
    this.pushSnapshot();
    const body = this.createCloudInternal({
      position,
      scale,
      shapeId,
      tintHex,
      startPopScale: 0.15,
    });
    this.clouds.push(body);
    this.selectedId = body.id;
    return body;
  }

  private createCloudInternal(opts: {
    id?: string;
    position: THREE.Vector3;
    rotationY?: number;
    scale: number;
    shapeId: CloudShapeId;
    tintHex: string;
    seed?: number;
    customTargetPositions?: Float32Array;
    startPopScale?: number;
  }): CloudBody {
    const sphere = getWeldedSphereData();
    const seed = opts.seed ?? Math.random() * 100;
    const targetPositions = opts.customTargetPositions
      ? new Float32Array(opts.customTargetPositions)
      : buildShapePositions(opts.shapeId, seed);
    const currentPositions = new Float32Array(targetPositions);
    const velocities = new Float32Array(targetPositions.length);

    const geometry = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(currentPositions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', posAttr);
    geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(sphere.indices), 1));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();

    const shaderUniforms = {
      uTime: { value: 0 },
      uMotion: { value: 1 },
      uHighlight: { value: 0 },
      uShadowTint: { value: new THREE.Color('#c2d3f0') },
      uRimColor: { value: new THREE.Color('#fff9ed') },
    };

    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color(opts.tintHex),
      roughness: 0.94,
      metalness: 0.0,
      transparent: true,
      opacity: 0.95,
    });

    // Extend PBR MeshStandardMaterial with soft subsurface wrap-lighting, Fresnel silver-lining, and subtle breath
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = shaderUniforms.uTime;
      shader.uniforms.uMotion = shaderUniforms.uMotion;
      shader.uniforms.uHighlight = shaderUniforms.uHighlight;
      shader.uniforms.uShadowTint = shaderUniforms.uShadowTint;
      shader.uniforms.uRimColor = shaderUniforms.uRimColor;

      shader.vertexShader =
        `
        uniform float uTime;
        uniform float uMotion;
        varying vec3 vCloudNormalW;
        varying vec3 vCloudWorldPos;
        ` + shader.vertexShader;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float breath = sin(uTime * 1.1 + position.x * 2.1 + position.z * 1.8) * 0.022 * uMotion;
        transformed += normal * breath;
        `
      );

      shader.vertexShader = shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `
        #include <worldpos_vertex>
        vCloudNormalW = normalize(mat3(modelMatrix) * objectNormal);
        vCloudWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        `
      );

      shader.fragmentShader =
        `
        uniform float uHighlight;
        uniform vec3 uShadowTint;
        uniform vec3 uRimColor;
        varying vec3 vCloudNormalW;
        varying vec3 vCloudWorldPos;
        ` + shader.fragmentShader;

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
        #include <emissivemap_fragment>
        vec3 cView = normalize(cameraPosition - vCloudWorldPos);
        vec3 cNorm = normalize(vCloudNormalW);
        float cFresnel = pow(1.0 - max(dot(cView, cNorm), 0.0), 2.4);
        float topWrap = smoothstep(-0.6, 0.85, cNorm.y);

        // Volumetric marshmallow subsurface scatter approximation
        vec3 softFill = mix(uShadowTint * 0.28, uRimColor * 0.34, topWrap);
        vec3 silverLining = uRimColor * cFresnel * 0.42;
        vec3 selectGlow = vec3(1.0, 0.96, 0.86) * (0.14 + cFresnel * 0.34) * uHighlight;
        totalEmissiveRadiance += softFill + silverLining + selectGlow;
        `
      );
    };

    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.layers.enable(1); // Dedicated raycasting layer

    // Subtle translucent outer vapor wisps floating softly around each cloud
    const wispCount = 12;
    const haloPos = new Float32Array(wispCount * 3);
    for (let i = 0; i < wispCount; i++) {
      const vi = Math.floor(((i + 0.5) / wispCount) * sphere.vertCount);
      haloPos[i * 3] = targetPositions[vi * 3] * 0.95;
      haloPos[i * 3 + 1] = targetPositions[vi * 3 + 1] * 0.95;
      haloPos[i * 3 + 2] = targetPositions[vi * 3 + 2] * 0.95;
    }
    const haloGeo = new THREE.BufferGeometry();
    haloGeo.setAttribute('position', new THREE.BufferAttribute(haloPos, 3));
    const haloMat = new THREE.PointsMaterial({
      map: this.vaporTex,
      color: new THREE.Color(opts.tintHex),
      size: 1.55,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const haloPoints = new THREE.Points(haloGeo, haloMat);
    haloPoints.userData.noAO = true;
    haloPoints.renderOrder = 2;

    // Grounded contact shadow decal
    const shadowGeo = new THREE.PlaneGeometry(3.2, 3.2);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.userData.noAO = true;
    this.container.add(shadowPlane);

    const group = new THREE.Group();
    group.position.copy(opts.position);
    group.rotation.y = opts.rotationY ?? 0;
    const startScale = opts.startPopScale ?? opts.scale;
    group.scale.setScalar(startScale);
    group.add(mesh);
    group.add(haloPoints);
    this.container.add(group);

    return {
      id: opts.id ?? `cloud_${nextCloudUid++}`,
      group,
      mesh,
      geometry,
      material,
      haloPoints,
      haloGeo,
      haloMat,
      shadowPlane,
      shadowMat,
      shapeId: opts.shapeId,
      tintHex: opts.tintHex,
      seed,
      baseScale: opts.scale,
      currentScale: startScale,
      targetPositions,
      currentPositions,
      velocities,
      targetPosition: opts.position.clone(),
      bobPhase: Math.random() * Math.PI * 2,
      dirtyNormals: false,
      shaderUniforms,
    };
  }

  public morphCloud(cloud: CloudBody, shapeId: CloudShapeId): void {
    this.pushSnapshot();
    cloud.shapeId = shapeId;
    const nextPos = buildShapePositions(shapeId, cloud.seed);
    cloud.targetPositions.set(nextPos);
    this.syncHaloToTarget(cloud);
  }

  public setCloudTint(cloud: CloudBody, tintHex: string): void {
    this.pushSnapshot();
    cloud.tintHex = tintHex;
    cloud.material.color.set(tintHex);
    cloud.haloMat.color.set(tintHex);
  }

  public scaleCloud(cloud: CloudBody, factor: number): void {
    this.pushSnapshot();
    cloud.baseScale = THREE.MathUtils.clamp(cloud.baseScale * factor, 0.55, 2.35);
  }

  public removeCloud(cloud: CloudBody): void {
    if (this.clouds.length <= 1) return; // Always keep at least one cloud to play with
    this.pushSnapshot();
    const idx = this.clouds.indexOf(cloud);
    if (idx !== -1) {
      this.clouds.splice(idx, 1);
      this.disposeCloudBody(cloud);
      if (this.selectedId === cloud.id) {
        this.selectedId = this.clouds[0]?.id ?? null;
      }
    }
  }

  /**
   * Local tactile brush sculpting (Modelar):
   * Puffs soft organic domes outward along the hit normal, recomputing ONLY touched vertex normals.
   */
  public sculptAtWorldPoint(
    cloud: CloudBody,
    worldPoint: THREE.Vector3,
    worldNormal: THREE.Vector3,
    strength: number,
    brushRadius = 0.68
  ): void {
    cloud.group.updateMatrixWorld(true);
    const invMat = new THREE.Matrix4().copy(cloud.group.matrixWorld).invert();
    this._localHit.copy(worldPoint).applyMatrix4(invMat);

    const normalMat = new THREE.Matrix3().getNormalMatrix(invMat);
    this._localNormal.copy(worldNormal).applyMatrix3(normalMat).normalize();

    const sphere = getWeldedSphereData();
    const r2 = brushRadius * brushRadius;
    const touched: number[] = [];

    for (let i = 0; i < sphere.vertCount; i++) {
      const ix = i * 3;
      const vx = cloud.targetPositions[ix];
      const vy = cloud.targetPositions[ix + 1];
      const vz = cloud.targetPositions[ix + 2];

      const dx = vx - this._localHit.x;
      const dy = vy - this._localHit.y;
      const dz = vz - this._localHit.z;
      const d2 = dx * dx + dy * dy + dz * dz;

      if (d2 < r2) {
        const w = Math.exp(-d2 / (r2 * 0.34));
        const nx = vx + this._localNormal.x * strength * w;
        const ny = vy + this._localNormal.y * strength * w;
        const nz = vz + this._localNormal.z * strength * w;

        // Keep cloud softly bounded so geometry stays plump and never self-explodes
        const distFromCenter = Math.hypot(nx, ny, nz);
        const maxExtent = 2.35;
        if (distFromCenter < maxExtent && distFromCenter > 0.28) {
          cloud.targetPositions[ix] = nx;
          cloud.targetPositions[ix + 1] = ny;
          cloud.targetPositions[ix + 2] = nz;
          // Immediate tactile response + subtle spring follow-through
          cloud.currentPositions[ix] = THREE.MathUtils.lerp(cloud.currentPositions[ix], nx, 0.55);
          cloud.currentPositions[ix + 1] = THREE.MathUtils.lerp(cloud.currentPositions[ix + 1], ny, 0.55);
          cloud.currentPositions[ix + 2] = THREE.MathUtils.lerp(cloud.currentPositions[ix + 2], nz, 0.55);
          touched.push(i);
        }
      }
    }

    if (touched.length > 0) {
      cloud.geometry.attributes.position.needsUpdate = true;
      this.recomputeLocalNormals(cloud, touched);
      cloud.geometry.computeBoundingSphere();
      this.syncHaloToTarget(cloud);
    }
  }

  /**
   * Elastic directional stretch (Esticar):
   * Pulls vertices smoothly in the drag direction from a local grab anchor.
   */
  public stretchFromAnchor(
    cloud: CloudBody,
    localAnchor: THREE.Vector3,
    localDelta: THREE.Vector3,
    radius = 1.05
  ): void {
    const sphere = getWeldedSphereData();
    const r2 = radius * radius;
    const touched: number[] = [];

    for (let i = 0; i < sphere.vertCount; i++) {
      const ix = i * 3;
      const vx = cloud.targetPositions[ix];
      const vy = cloud.targetPositions[ix + 1];
      const vz = cloud.targetPositions[ix + 2];

      const dx = vx - localAnchor.x;
      const dy = vy - localAnchor.y;
      const dz = vz - localAnchor.z;
      const d2 = dx * dx + dy * dy + dz * dz;

      if (d2 < r2) {
        const w = Math.exp(-d2 / (r2 * 0.42));
        const nx = vx + localDelta.x * w;
        const ny = vy + localDelta.y * w;
        const nz = vz + localDelta.z * w;

        const len = Math.hypot(nx, ny, nz);
        if (len < 2.65 && len > 0.25) {
          cloud.targetPositions[ix] = nx;
          cloud.targetPositions[ix + 1] = ny;
          cloud.targetPositions[ix + 2] = nz;
          cloud.currentPositions[ix] = THREE.MathUtils.lerp(cloud.currentPositions[ix], nx, 0.65);
          cloud.currentPositions[ix + 1] = THREE.MathUtils.lerp(cloud.currentPositions[ix + 1], ny, 0.65);
          cloud.currentPositions[ix + 2] = THREE.MathUtils.lerp(cloud.currentPositions[ix + 2], nz, 0.65);
          touched.push(i);
        }
      }
    }

    if (touched.length > 0) {
      cloud.geometry.attributes.position.needsUpdate = true;
      this.recomputeLocalNormals(cloud, touched);
      cloud.geometry.computeBoundingSphere();
      this.syncHaloToTarget(cloud);
    }
  }

  /**
   * Finds the closest mergeable cloud within magnetic proximity of `movingCloud`.
   */
  public findMergeCandidate(movingCloud: CloudBody): CloudBody | null {
    let best: CloudBody | null = null;
    let bestDist = Infinity;
    for (const other of this.clouds) {
      if (other.id === movingCloud.id) continue;
      const dist = movingCloud.targetPosition.distanceTo(other.targetPosition);
      const mergeRange = (movingCloud.baseScale + other.baseScale) * 1.05;
      if (dist < mergeRange && dist < bestDist) {
        bestDist = dist;
        best = other;
      }
    }
    return best;
  }

  /**
   * Seamlessly fuses two clouds into one unified, larger sculpted cloud formation!
   */
  public mergeClouds(cloudA: CloudBody, cloudB: CloudBody): CloudBody {
    this.pushSnapshot();

    const sphere = getWeldedSphereData();
    const wA = cloudA.baseScale * cloudA.baseScale;
    const wB = cloudB.baseScale * cloudB.baseScale;
    const totalW = wA + wB;

    const mergedPos = new THREE.Vector3()
      .copy(cloudA.targetPosition)
      .multiplyScalar(wA / totalW)
      .addScaledVector(cloudB.targetPosition, wB / totalW);

    // Combine relative offset direction so merged cloud remembers the joined twin-lobe silhouette
    const relDir = new THREE.Vector3()
      .subVectors(cloudB.targetPosition, cloudA.targetPosition)
      .normalize();

    const newScale = Math.min(2.3, Math.cbrt(Math.pow(cloudA.baseScale, 3) + Math.pow(cloudB.baseScale, 3)) * 0.96);

    // Blend tint colors softly
    const colA = new THREE.Color(cloudA.tintHex);
    const colB = new THREE.Color(cloudB.tintHex);
    colA.lerp(colB, wB / totalW);
    const mergedHex = `#${colA.getHexString()}`;

    // Build unified organic vertex shell combining both clouds' directional silhouettes
    const mergedTargets = new Float32Array(sphere.vertCount * 3);
    for (let i = 0; i < sphere.vertCount; i++) {
      const ix = i * 3;
      const dx = sphere.unitDirs[ix];
      const dy = sphere.unitDirs[ix + 1];
      const dz = sphere.unitDirs[ix + 2];

      const align = dx * relDir.x + dy * relDir.y + dz * relDir.z;
      const blend = THREE.MathUtils.smoothstep(align, -0.55, 0.55);

      const ax = cloudA.targetPositions[ix] * (cloudA.baseScale / newScale) - relDir.x * 0.34;
      const ay = cloudA.targetPositions[ix + 1] * (cloudA.baseScale / newScale) - relDir.y * 0.2;
      const az = cloudA.targetPositions[ix + 2] * (cloudA.baseScale / newScale) - relDir.z * 0.34;

      const bx = cloudB.targetPositions[ix] * (cloudB.baseScale / newScale) + relDir.x * 0.34;
      const by = cloudB.targetPositions[ix + 1] * (cloudB.baseScale / newScale) + relDir.y * 0.2;
      const bz = cloudB.targetPositions[ix + 2] * (cloudB.baseScale / newScale) + relDir.z * 0.34;

      const px = THREE.MathUtils.lerp(ax, bx, blend);
      const py = THREE.MathUtils.lerp(ay, by, blend);
      const pz = THREE.MathUtils.lerp(az, bz, blend);

      // Gentle plump billow along the fused waist
      const waist = Math.exp(-align * align * 4.5) * 0.14;
      mergedTargets[ix] = px + dx * waist;
      mergedTargets[ix + 1] = py + dy * waist;
      mergedTargets[ix + 2] = pz + dz * waist;
    }

    // Remove A and B
    const idxA = this.clouds.indexOf(cloudA);
    if (idxA !== -1) this.clouds.splice(idxA, 1);
    const idxB = this.clouds.indexOf(cloudB);
    if (idxB !== -1) this.clouds.splice(idxB, 1);
    this.disposeCloudBody(cloudA);
    this.disposeCloudBody(cloudB);

    const merged = this.createCloudInternal({
      position: mergedPos,
      scale: newScale,
      shapeId: 'cumulus',
      tintHex: mergedHex,
      customTargetPositions: mergedTargets,
      startPopScale: newScale * 0.78,
    });
    this.clouds.push(merged);
    this.selectedId = merged.id;
    this.mergeCandidateId = null;
    return merged;
  }

  /**
   * Splits a cloud cleanly along a world-space normal axis into two plush, independent clouds!
   */
  public splitCloud(cloud: CloudBody, splitAxisWorld: THREE.Vector3): [CloudBody, CloudBody] | null {
    if (this.clouds.length >= 12) return null; // Cozy performance & clutter cap
    this.pushSnapshot();

    const sphere = getWeldedSphereData();
    const axis = splitAxisWorld.clone().normalize();
    if (axis.lengthSq() < 0.01) axis.set(1, 0, 0);

    const childScale = Math.max(0.68, cloud.baseScale * 0.76);
    const sepDist = childScale * 1.15;

    const posLeft = cloud.targetPosition.clone().addScaledVector(axis, -sepDist);
    const posRight = cloud.targetPosition.clone().addScaledVector(axis, sepDist);

    // Keep within comfortable sanctuary altitude
    posLeft.y = Math.max(1.15, Math.min(5.2, posLeft.y));
    posRight.y = Math.max(1.15, Math.min(5.2, posRight.y));

    const makeHalfTargets = (sideSign: number): Float32Array => {
      const out = new Float32Array(sphere.vertCount * 3);
      for (let i = 0; i < sphere.vertCount; i++) {
        const ix = i * 3;
        const vx = cloud.targetPositions[ix];
        const vy = cloud.targetPositions[ix + 1];
        const vz = cloud.targetPositions[ix + 2];

        const proj = vx * axis.x + vy * axis.y + vz * axis.z;
        // Softly round the cut seam so each half looks immediately fluffy and complete
        if (proj * sideSign < 0) {
          const squash = 0.42;
          const shift = -proj * (1 - squash);
          out[ix] = vx + axis.x * shift + sphere.unitDirs[ix] * 0.14;
          out[ix + 1] = vy + axis.y * shift + sphere.unitDirs[ix + 1] * 0.14;
          out[ix + 2] = vz + axis.z * shift + sphere.unitDirs[ix + 2] * 0.14;
        } else {
          out[ix] = vx * 0.92;
          out[ix + 1] = vy * 0.92;
          out[ix + 2] = vz * 0.92;
        }
      }
      return out;
    };

    const leftTargets = makeHalfTargets(-1);
    const rightTargets = makeHalfTargets(1);
    const originPos = cloud.targetPosition.clone();
    const tint = cloud.tintHex;

    const idx = this.clouds.indexOf(cloud);
    if (idx !== -1) this.clouds.splice(idx, 1);
    this.disposeCloudBody(cloud);

    const leftCloud = this.createCloudInternal({
      position: originPos.clone().addScaledVector(axis, -0.25),
      scale: childScale,
      shapeId: 'cumulus',
      tintHex: tint,
      customTargetPositions: leftTargets,
      startPopScale: childScale * 0.84,
    });
    leftCloud.targetPosition.copy(posLeft);

    const rightCloud = this.createCloudInternal({
      position: originPos.clone().addScaledVector(axis, 0.25),
      scale: childScale,
      shapeId: 'cumulus',
      tintHex: tint,
      customTargetPositions: rightTargets,
      startPopScale: childScale * 0.84,
    });
    rightCloud.targetPosition.copy(posRight);

    this.clouds.push(leftCloud, rightCloud);
    this.selectedId = rightCloud.id;
    return [leftCloud, rightCloud];
  }

  public showSlicePreview(start: THREE.Vector3 | null, end: THREE.Vector3 | null): void {
    if (!start || !end) {
      this.sliceLine.visible = false;
      return;
    }
    this.slicePositions[0] = start.x;
    this.slicePositions[1] = start.y;
    this.slicePositions[2] = start.z;
    this.slicePositions[3] = end.x;
    this.slicePositions[4] = end.y;
    this.slicePositions[5] = end.z;
    this.sliceLine.geometry.attributes.position.needsUpdate = true;
    this.sliceLine.visible = true;
  }

  /**
   * Recomputes vertex normals ONLY for the affected vertex neighborhood (1-ring) using precomputed adjacency.
   * Avoids full-mesh computeVertexNormals() on every pointermove!
   */
  private recomputeLocalNormals(cloud: CloudBody, touchedIndices: number[]): void {
    const sphere = getWeldedSphereData();
    const pos = cloud.currentPositions;
    const normAttr = cloud.geometry.attributes.normal;
    const normArr = normAttr.array as Float32Array;
    const indices = sphere.indices;

    // Expand to unique neighborhood vertices sharing any touched triangle
    const affectedVerts = new Set<number>();
    const affectedTris = new Set<number>();

    for (let k = 0; k < touchedIndices.length; k++) {
      const vi = touchedIndices[k];
      const tris = sphere.vertTriangles[vi];
      for (let t = 0; t < tris.length; t++) {
        const triIdx = tris[t];
        affectedTris.add(triIdx);
        affectedVerts.add(indices[triIdx * 3]);
        affectedVerts.add(indices[triIdx * 3 + 1]);
        affectedVerts.add(indices[triIdx * 3 + 2]);
      }
    }

    affectedVerts.forEach((vi) => {
      normArr[vi * 3] = 0;
      normArr[vi * 3 + 1] = 0;
      normArr[vi * 3 + 2] = 0;
    });

    // Accumulate face normals of all triangles incident to affectedVerts
    const allTris = new Set<number>();
    affectedVerts.forEach((vi) => {
      const tris = sphere.vertTriangles[vi];
      for (let t = 0; t < tris.length; t++) allTris.add(tris[t]);
    });

    allTris.forEach((triIdx) => {
      const ia = indices[triIdx * 3] * 3;
      const ib = indices[triIdx * 3 + 1] * 3;
      const ic = indices[triIdx * 3 + 2] * 3;

      this._vA.set(pos[ia], pos[ia + 1], pos[ia + 2]);
      this._vB.set(pos[ib], pos[ib + 1], pos[ib + 2]);
      this._vC.set(pos[ic], pos[ic + 1], pos[ic + 2]);

      this._e1.subVectors(this._vB, this._vA);
      this._e2.subVectors(this._vC, this._vA);
      this._fn.crossVectors(this._e1, this._e2);

      const va = indices[triIdx * 3];
      const vb = indices[triIdx * 3 + 1];
      const vc = indices[triIdx * 3 + 2];

      if (affectedVerts.has(va)) {
        normArr[ia] += this._fn.x;
        normArr[ia + 1] += this._fn.y;
        normArr[ia + 2] += this._fn.z;
      }
      if (affectedVerts.has(vb)) {
        normArr[ib] += this._fn.x;
        normArr[ib + 1] += this._fn.y;
        normArr[ib + 2] += this._fn.z;
      }
      if (affectedVerts.has(vc)) {
        normArr[ic] += this._fn.x;
        normArr[ic + 1] += this._fn.y;
        normArr[ic + 2] += this._fn.z;
      }
    });

    affectedVerts.forEach((vi) => {
      const ix = vi * 3;
      const len = Math.hypot(normArr[ix], normArr[ix + 1], normArr[ix + 2]) || 1;
      normArr[ix] /= len;
      normArr[ix + 1] /= len;
      normArr[ix + 2] /= len;
    });

    normAttr.needsUpdate = true;
  }

  private syncHaloToTarget(cloud: CloudBody): void {
    const sphere = getWeldedSphereData();
    const hPos = cloud.haloGeo.attributes.position as THREE.BufferAttribute;
    const count = hPos.count;
    for (let i = 0; i < count; i++) {
      const vi = Math.floor(((i + 0.5) / count) * sphere.vertCount);
      hPos.setXYZ(
        i,
        cloud.targetPositions[vi * 3] * 0.96,
        cloud.targetPositions[vi * 3 + 1] * 0.96,
        cloud.targetPositions[vi * 3 + 2] * 0.96
      );
    }
    hPos.needsUpdate = true;
  }

  public update(
    elapsed: number,
    dt: number,
    reducedMotion: boolean,
    getSurfaceHeightAt: (x: number, z: number) => number,
    shadowTint: THREE.Color,
    rimColor: THREE.Color,
    onCloudMoved: () => void
  ): void {
    const safeDt = Math.min(Math.max(dt, 1 / 120), 0.05);
    const motion = reducedMotion ? 0.12 : 1.0;
    const springK = 52;
    const springDamp = 9.8;

    let anyShadowDirty = false;

    for (const c of this.clouds) {
      c.shaderUniforms.uTime.value = elapsed;
      c.shaderUniforms.uMotion.value = motion;
      c.shaderUniforms.uShadowTint.value.copy(shadowTint);
      c.shaderUniforms.uRimColor.value.copy(rimColor);

      const isSelected = c.id === this.selectedId;
      const isHovered = c.id === this.hoveredId;
      const isMerge = c.id === this.mergeCandidateId;
      const targetHL = isMerge ? 1.1 : isSelected ? 0.65 : isHovered ? 0.42 : 0.0;
      c.shaderUniforms.uHighlight.value = THREE.MathUtils.damp(
        c.shaderUniforms.uHighlight.value,
        targetHL,
        8,
        safeDt
      );

      // Smooth damped scale spring
      const prevScale = c.currentScale;
      c.currentScale = THREE.MathUtils.damp(c.currentScale, c.baseScale, 7.5, safeDt);
      c.group.scale.setScalar(c.currentScale);
      if (Math.abs(c.currentScale - prevScale) > 0.002) anyShadowDirty = true;

      // Smooth damped position + gentle atmospheric float bob
      const bob = Math.sin(elapsed * 0.85 + c.bobPhase) * 0.095 * motion;
      const prevX = c.group.position.x;
      const prevZ = c.group.position.z;
      c.group.position.x = THREE.MathUtils.damp(c.group.position.x, c.targetPosition.x, 9, safeDt);
      c.group.position.y = THREE.MathUtils.damp(c.group.position.y, c.targetPosition.y + bob, 9, safeDt);
      c.group.position.z = THREE.MathUtils.damp(c.group.position.z, c.targetPosition.z, 9, safeDt);
      if (Math.hypot(c.group.position.x - prevX, c.group.position.z - prevZ) > 0.004) {
        anyShadowDirty = true;
      }

      // Second-order spring morph/sculpt vertex settlement
      let maxVertexDelta = 0;
      const len = c.currentPositions.length;
      for (let i = 0; i < len; i++) {
        const diff = c.targetPositions[i] - c.currentPositions[i];
        const vel = c.velocities[i];
        if (Math.abs(diff) > 0.0008 || Math.abs(vel) > 0.001) {
          const acc = diff * springK - vel * springDamp;
          const nextVel = vel + acc * safeDt;
          c.velocities[i] = nextVel;
          c.currentPositions[i] += nextVel * safeDt;
          maxVertexDelta = Math.max(maxVertexDelta, Math.abs(diff));
        }
      }

      if (maxVertexDelta > 0.0008) {
        c.geometry.attributes.position.needsUpdate = true;
        c.dirtyNormals = true;
        anyShadowDirty = true;
      } else if (c.dirtyNormals) {
        c.geometry.computeVertexNormals();
        c.geometry.computeBoundingSphere();
        c.dirtyNormals = false;
      }

      // Grounded contact shadow decal directly beneath the cloud on platform surface
      const surfY = getSurfaceHeightAt(c.group.position.x, c.group.position.z);
      const altitude = Math.max(0.1, c.group.position.y - surfY);
      const onDeck = Math.hypot(c.group.position.x, c.group.position.z) < 9.5;
      c.shadowPlane.visible = onDeck && altitude < 5.5;
      if (c.shadowPlane.visible) {
        c.shadowPlane.position.set(c.group.position.x, surfY + 0.025, c.group.position.z);
        const sScale = c.currentScale * (1.0 + altitude * 0.14);
        c.shadowPlane.scale.setScalar(sScale);
        c.shadowMat.opacity = Math.max(0.04, 0.38 * Math.exp(-altitude * 0.34));
      }
    }

    // Merge proximity preview ring
    const selected = this.getCloudById(this.selectedId);
    const mergeCand = this.getCloudById(this.mergeCandidateId);
    if (selected && mergeCand) {
      this.mergeRing.visible = true;
      this.mergeRing.position
        .copy(selected.group.position)
        .lerp(mergeCand.group.position, 0.5);
      const s = 1.0 + Math.sin(elapsed * 4.0) * 0.08;
      this.mergeRing.scale.setScalar(s);
      this.mergeRingMat.opacity = 0.65;
    } else {
      this.mergeRing.visible = false;
      this.mergeRingMat.opacity = 0;
    }

    if (anyShadowDirty) {
      onCloudMoved();
    }
  }

  private disposeCloudBody(c: CloudBody): void {
    this.container.remove(c.group);
    this.container.remove(c.shadowPlane);
    c.geometry.dispose();
    c.material.dispose();
    c.haloGeo.dispose();
    c.haloMat.dispose();
    c.shadowPlane.geometry.dispose();
    c.shadowMat.dispose();
  }

  public dispose(): void {
    while (this.clouds.length > 0) {
      this.disposeCloudBody(this.clouds.pop()!);
    }
    this.mergeRing.geometry.dispose();
    this.mergeRingMat.dispose();
    this.sliceLine.geometry.dispose();
    (this.sliceLine.material as THREE.Material).dispose();
  }
}
