import * as THREE from 'three';
import { ResolvedQuality, SCENE_SEED, StructureId } from '../types/botany';
import { clamp01, SeededRandom, smoothstep } from './prng';
import { SceneTextureLibrary } from './textures';
import {
  HYPOCOTYL_SEGMENTS,
  LATERAL_ROOT_COUNT,
  LATERAL_SEGMENTS,
  PlantMorphState,
  RADICLE_SEGMENTS,
  SEED_LOCAL_POS,
  SOIL_SURFACE_Y,
} from './tropismSolver';

export const RAYCAST_LAYER = 1;

export interface BeanPlantRig {
  rootGroup: THREE.Group;
  inspectableMeshes: THREE.Object3D[];
  update: (state: PlantMorphState, moisture: number) => void;
  setVisualHighlight: (
    hovered: StructureId | null,
    selected: StructureId | null,
    isolate: boolean,
  ) => void;
  setDetail: (hairCount: number) => void;
  dispose: () => void;
}

/**
 * Helper to create a curved, tapered tube BufferGeometry that can be updated in-place
 * via parallel transport (Bishop) frames with zero GC allocations per frame.
 */
class DynamicTaperedTube {
  public readonly geometry: THREE.BufferGeometry;
  private readonly segs: number;
  private readonly radSegs: number;
  private readonly ridgeAmp: number;
  private readonly ridgeFreq: number;
  private readonly positions: Float32Array;
  private readonly normals: Float32Array;
  private readonly tangent = new THREE.Vector3();
  private readonly prevTangent = new THREE.Vector3();
  private readonly normal = new THREE.Vector3();
  private readonly binormal = new THREE.Vector3();
  private readonly rotAxis = new THREE.Vector3();
  private readonly rotQuat = new THREE.Quaternion();
  private readonly vertexOffset = new THREE.Vector3();

  constructor(segs: number, radSegs: number, ridgeAmp = 0.08, ridgeFreq = 5) {
    this.segs = segs;
    this.radSegs = radSegs;
    this.ridgeAmp = ridgeAmp;
    this.ridgeFreq = ridgeFreq;

    const vertCount = (segs + 1) * (radSegs + 1);
    this.positions = new Float32Array(vertCount * 3);
    this.normals = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);

    for (let i = 0; i <= segs; i++) {
      const v = i / segs;
      for (let j = 0; j <= radSegs; j++) {
        const u = j / radSegs;
        const idx = (i * (radSegs + 1) + j) * 2;
        uvs[idx] = u;
        uvs[idx + 1] = v;
      }
    }

    const indices: number[] = [];
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < radSegs; j++) {
        const a = i * (radSegs + 1) + j;
        const b = (i + 1) * (radSegs + 1) + j;
        const c = (i + 1) * (radSegs + 1) + (j + 1);
        const d = i * (radSegs + 1) + (j + 1);
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(this.normals, 3));
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.geometry.setIndex(indices);
  }

  public update(points: THREE.Vector3[], radii: number[] | ((t: number) => number)): void {
    const segs = this.segs;
    const radSegs = this.radSegs;

    // Initialize frame at segment 0
    this.tangent.subVectors(points[1], points[0]);
    if (this.tangent.lengthSq() < 1e-8) this.tangent.set(0, -1, 0);
    this.tangent.normalize();

    // Arbitrary perpendicular vector not parallel to tangent
    if (Math.abs(this.tangent.z) < 0.9) {
      this.normal.set(0, 0, 1).cross(this.tangent).normalize();
    } else {
      this.normal.set(1, 0, 0).cross(this.tangent).normalize();
    }
    this.binormal.crossVectors(this.tangent, this.normal).normalize();
    this.prevTangent.copy(this.tangent);

    for (let i = 0; i <= segs; i++) {
      if (i > 0) {
        if (i < segs) {
          this.tangent.subVectors(points[i + 1], points[i - 1]);
        } else {
          this.tangent.subVectors(points[i], points[i - 1]);
        }
        if (this.tangent.lengthSq() > 1e-8) {
          this.tangent.normalize();
          this.rotAxis.crossVectors(this.prevTangent, this.tangent);
          const sinA = this.rotAxis.length();
          if (sinA > 1e-5) {
            const cosA = THREE.MathUtils.clamp(this.prevTangent.dot(this.tangent), -1, 1);
            this.rotAxis.divideScalar(sinA);
            this.rotQuat.setFromAxisAngle(this.rotAxis, Math.atan2(sinA, cosA));
            this.normal.applyQuaternion(this.rotQuat).normalize();
            this.binormal.crossVectors(this.tangent, this.normal).normalize();
          }
          this.prevTangent.copy(this.tangent);
        }
      }

      const t = i / segs;
      const baseR = typeof radii === 'function' ? radii(t) : radii[i];
      const p = points[i];

      for (let j = 0; j <= radSegs; j++) {
        const theta = (j / radSegs) * Math.PI * 2;
        const ridge = 1 + this.ridgeAmp * Math.sin(theta * this.ridgeFreq + t * 8.0);
        const r = baseR * ridge;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        this.vertexOffset
          .copy(this.normal)
          .multiplyScalar(cosT)
          .addScaledVector(this.binormal, sinT);

        const vIdx = (i * (radSegs + 1) + j) * 3;
        this.positions[vIdx] = p.x + this.vertexOffset.x * r;
        this.positions[vIdx + 1] = p.y + this.vertexOffset.y * r;
        this.positions[vIdx + 2] = p.z + this.vertexOffset.z * r;

        this.normals[vIdx] = this.vertexOffset.x;
        this.normals[vIdx + 1] = this.vertexOffset.y;
        this.normals[vIdx + 2] = this.vertexOffset.z;
      }
    }

    (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.normal as THREE.BufferAttribute).needsUpdate = true;
    this.geometry.computeBoundingSphere();
  }

  public dispose(): void {
    this.geometry.dispose();
  }
}

/**
 * Creates one fleshy plano-convex bean cotyledon half (real kidney silhouette + thickness).
 * Placed so local origin is near the embryonic attachment margin, extending along +X/-X and +Y/-Y.
 */
function createCotyledonHalfGeometry(side: -1 | 1, detail = 1): THREE.BufferGeometry {
  // Build a parametric closed grid (u along bean length, v across width, front/back thickness)
  const uSegs = Math.round(20 * detail);
  const vSegs = Math.round(12 * detail);
  const geo = new THREE.SphereGeometry(1, uSegs, vSegs);
  const pos = geo.attributes.position;

  // Real bean cotyledon scale: ~1.36 cm length, ~0.78 cm height, ~0.27 cm half-thickness
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i); // -1..1
    let y = pos.getY(i); // -1..1
    let z = pos.getZ(i); // -1..1

    // Kidney bean curvature: dorsal edge arches up (+y), ventral hilum edge indents
    const kidneyBend = -0.26 * (1 - x * x);
    const taperEnds = 1 - 0.14 * x * x;

    // Flatten inner adaxial face (side * z < 0) so two halves press flush together
    const isInner = z * side < 0;
    const zThickness = isInner ? 0.055 : 0.255;

    const px = x * 0.68;
    const py = y * 0.39 * taperEnds + kidneyBend + 0.12;
    const pz = z * zThickness;

    pos.setXYZ(i, px, py, pz);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates one half-shell of the Phaseolus vulgaris seed coat (testa) with real wall thickness.
 */
function createTestaValveGeometry(side: -1 | 1, detail = 1): THREE.BufferGeometry {
  // Outer shell + inner thickness shell via Lathe/Sphere offset extrusion
  const geo = new THREE.SphereGeometry(1, Math.round(22 * detail), Math.round(14 * detail), 0, Math.PI * 2, 0, Math.PI);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);

    const kidneyBend = -0.27 * (1 - x * x);
    const taperEnds = 1 - 0.14 * x * x;

    // Keep only outer side of this valve, flattening inner edge near z=0 with slight overlap rim
    if (z * side < 0) {
      z = -side * 0.015;
    } else {
      z = z * 0.285;
    }

    pos.setXYZ(i, x * 0.71, y * 0.415 * taperEnds + kidneyBend + 0.12, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a thick, organically cambered cordate/ovate primary leaf blade (real 3D thickness, never a zero-thickness plane).
 */
function createCordateLeafGeometry(detail = 1): THREE.BufferGeometry {
  const uSegs = Math.round(16 * detail); // across width (-1..1)
  const vSegs = Math.round(20 * detail); // base (0) to apex (1)
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const leafLen = 2.05;
  const leafHalfW = 0.88;

  const evalLeafPoint = (u: number, v: number, isTop: boolean) => {
    // Cordate base notch near v = 0, widest around v = 0.32, acuminate tip at v = 1
    const absU = Math.abs(u);
    const widthProfile =
      Math.sin(Math.pow(v, 0.72) * Math.PI) * (1.0 + 0.25 * Math.exp(-v * 4.5));
    const x = u * leafHalfW * widthProfile;

    // Cordate basal lobes dip slightly back toward petiole at v near 0
    const lobeDip = -0.18 * (1 - v) * Math.sin(absU * Math.PI) * Math.exp(-v * 5.0);
    const zLen = v * leafLen + lobeDip;

    // Gentle arch along length + V-fold trough along midrib
    const archY = Math.sin(v * Math.PI) * 0.16 - Math.pow(v, 2.2) * 0.18;
    const vFold = absU * 0.11 * Math.sin(v * Math.PI);
    const midribKeel = Math.exp(-absU * 14.0) * (1 - v * 0.65) * 0.025;

    // Real lamina thickness tapering to beveled margin
    const edgeFade = Math.sqrt(Math.max(0.02, 1 - absU * absU)) * Math.sin(Math.max(0.05, v) * Math.PI);
    const halfThick = 0.011 + 0.014 * edgeFade + midribKeel;

    const y = archY + vFold + (isTop ? halfThick : -halfThick);
    return [x, y, zLen];
  };

  // Top surface vertices (0 .. (vSegs+1)*(uSegs+1)-1)
  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs;
    for (let iu = 0; iu <= uSegs; iu++) {
      const u = (iu / uSegs) * 2 - 1;
      const [x, y, z] = evalLeafPoint(u, v, true);
      positions.push(x, y, z);
      uvs.push(iu / uSegs, v);
    }
  }

  // Bottom surface vertices
  const botOffset = (vSegs + 1) * (uSegs + 1);
  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs;
    for (let iu = 0; iu <= uSegs; iu++) {
      const u = (iu / uSegs) * 2 - 1;
      const [x, y, z] = evalLeafPoint(u, v, false);
      positions.push(x, y, z);
      uvs.push(iu / uSegs, v);
    }
  }

  const stride = uSegs + 1;
  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      // Top faces
      const a = iv * stride + iu;
      const b = (iv + 1) * stride + iu;
      const c = (iv + 1) * stride + (iu + 1);
      const d = iv * stride + (iu + 1);
      indices.push(a, c, b);
      indices.push(a, d, c);

      // Bottom faces (reversed winding)
      const ba = botOffset + a;
      const bb = botOffset + b;
      const bc = botOffset + c;
      const bd = botOffset + d;
      indices.push(ba, bb, bc);
      indices.push(ba, bc, bd);
    }
  }

  // Stitch perimeter edges so margin has real beveled thickness
  for (let iv = 0; iv < vSegs; iv++) {
    // Left edge (iu = 0)
    const t0 = iv * stride;
    const t1 = (iv + 1) * stride;
    const b0 = botOffset + t0;
    const b1 = botOffset + t1;
    indices.push(t0, t1, b1);
    indices.push(t0, b1, b0);

    // Right edge (iu = uSegs)
    const rt0 = iv * stride + uSegs;
    const rt1 = (iv + 1) * stride + uSegs;
    const rb0 = botOffset + rt0;
    const rb1 = botOffset + rt1;
    indices.push(rt0, rb1, rt1);
    indices.push(rt0, rb0, rb1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createBeanPlant(
  textures: SceneTextureLibrary,
  hairCount: number,
  tier: ResolvedQuality = 'alta',
): BeanPlantRig {
  const detail = tier === 'ultra' ? 2 : tier === 'baixa' ? 0.7 : 1;
  const radial = (n: number) => Math.round(n * (tier === 'ultra' ? 1.7 : tier === 'baixa' ? 0.7 : 1));
  const maxHairs = Math.max(620, hairCount);
  const rootGroup = new THREE.Group();
  rootGroup.name = 'PlantaFeijao';

  const disposables: { dispose: () => void }[] = [];
  const inspectableMeshes: THREE.Object3D[] = [];
  const materialRegistry: { id: StructureId; mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial; baseColor: THREE.Color; baseEmissive: THREE.Color; baseOpacity: number; baseTransparent: boolean }[] = [];

  const registerPart = (
    obj: THREE.Object3D,
    id: StructureId,
    mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  ) => {
    obj.userData.structureId = id;
    obj.layers.enable(RAYCAST_LAYER);
    inspectableMeshes.push(obj);
    materialRegistry.push({
      id,
      mat,
      baseColor: mat.color.clone(),
      baseEmissive: mat.emissive.clone(),
      baseOpacity: mat.opacity,
      baseTransparent: mat.transparent,
    });
  };

  // ------------------------------------------------------------------
  // 1. COTYLEDONS (Left & Right Fleshy Halves)
  // ------------------------------------------------------------------
  const cotyledonGroup = new THREE.Group();
  rootGroup.add(cotyledonGroup);

  const cotMat = new THREE.MeshStandardMaterial({
    map: textures.leaf.map,
    normalMap: textures.leaf.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.56,
    metalness: 0.0,
    color: 0xe6dda8,
  });
  disposables.push(cotMat);

  const cotGeoL = createCotyledonHalfGeometry(-1, detail);
  const cotGeoR = createCotyledonHalfGeometry(1, detail);
  disposables.push(cotGeoL, cotGeoR);

  const cotPivotL = new THREE.Group();
  const cotPivotR = new THREE.Group();
  const cotMeshL = new THREE.Mesh(cotGeoL, cotMat);
  const cotMeshR = new THREE.Mesh(cotGeoR, cotMat);
  cotMeshL.castShadow = true;
  cotMeshL.receiveShadow = true;
  cotMeshR.castShadow = true;
  cotMeshR.receiveShadow = true;
  cotPivotL.add(cotMeshL);
  cotPivotR.add(cotMeshR);
  cotyledonGroup.add(cotPivotL, cotPivotR);
  registerPart(cotMeshL, 'cotiledones', cotMat);
  registerPart(cotMeshR, 'cotiledones', cotMat);

  // ------------------------------------------------------------------
  // 2. TESTA (Seed Coat Valves) + HILUM & MICROPYLE
  // ------------------------------------------------------------------
  const testaGroup = new THREE.Group();
  rootGroup.add(testaGroup);

  const testaMat = new THREE.MeshStandardMaterial({
    map: textures.testa.map,
    normalMap: textures.testa.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: textures.testa.roughnessMap,
    roughness: 0.48,
    metalness: 0.0,
    color: 0xffffff,
  });
  const hilumMat = new THREE.MeshStandardMaterial({
    color: 0x3b2316,
    roughness: 0.72,
    metalness: 0.0,
  });
  disposables.push(testaMat, hilumMat);

  const testaGeoL = createTestaValveGeometry(-1, detail);
  const testaGeoR = createTestaValveGeometry(1, detail);
  const testaMeshL = new THREE.Mesh(testaGeoL, testaMat);
  const testaMeshR = new THREE.Mesh(testaGeoR, testaMat);
  testaMeshL.castShadow = true;
  testaMeshR.castShadow = true;
  testaGroup.add(testaMeshL, testaMeshR);
  registerPart(testaMeshL, 'tegumento', testaMat);
  registerPart(testaMeshR, 'tegumento', testaMat);
  disposables.push(testaGeoL, testaGeoR);

  // Hilum elliptical scar + adjacent micropyle ring on outer ventral margin
  const hilumGeo = new THREE.CapsuleGeometry(0.048, 0.17, 6, 12);
  hilumGeo.rotateZ(Math.PI / 2);
  const micropyleGeo = new THREE.TorusGeometry(0.032, 0.013, 8, 14);
  const hilumMesh = new THREE.Mesh(hilumGeo, hilumMat);
  hilumMesh.position.set(0.02, -0.49, 0.14);
  hilumMesh.rotation.x = 0.55;
  const micropyleMesh = new THREE.Mesh(micropyleGeo, hilumMat);
  micropyleMesh.position.set(-0.24, -0.44, 0.13);
  micropyleMesh.rotation.set(0.85, 0.2, 0);
  testaMeshR.add(hilumMesh, micropyleMesh);
  registerPart(hilumMesh, 'hilo_micropila', hilumMat);
  registerPart(micropyleMesh, 'hilo_micropila', hilumMat);
  disposables.push(hilumGeo, micropyleGeo);

  // ------------------------------------------------------------------
  // 3. RADICLE (Primary Taproot with Ridges & Root Cap)
  // ------------------------------------------------------------------
  const radicleTube = new DynamicTaperedTube(RADICLE_SEGMENTS, radial(12), 0.075, 6);
  const radicleMat = new THREE.MeshPhysicalMaterial({
    map: textures.root.map,
    normalMap: textures.root.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: textures.root.roughnessMap,
    roughness: 0.36,
    clearcoat: 0.38,
    clearcoatRoughness: 0.25,
    color: 0xe9e1c4,
  });
  const radicleMesh = new THREE.Mesh(radicleTube.geometry, radicleMat);
  radicleMesh.castShadow = true;
  radicleMesh.receiveShadow = true;
  rootGroup.add(radicleMesh);
  registerPart(radicleMesh, 'radicula', radicleMat);
  disposables.push(radicleTube, radicleMat);

  // ------------------------------------------------------------------
  // 4. LATERAL ROOTS
  // ------------------------------------------------------------------
  const lateralTubes: DynamicTaperedTube[] = [];
  const lateralMeshes: THREE.Mesh[] = [];
  const lateralMat = new THREE.MeshStandardMaterial({
    map: textures.root.map,
    normalMap: textures.root.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.42,
    color: 0xe6dec2,
  });
  disposables.push(lateralMat);

  for (let l = 0; l < LATERAL_ROOT_COUNT; l++) {
    const tube = new DynamicTaperedTube(LATERAL_SEGMENTS, radial(8), 0.06, 4);
    const mesh = new THREE.Mesh(tube.geometry, lateralMat);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    rootGroup.add(mesh);
    registerPart(mesh, 'raizes_laterais', lateralMat);
    lateralTubes.push(tube);
    lateralMeshes.push(mesh);
    disposables.push(tube);
  }

  // ------------------------------------------------------------------
  // 5. ROOT HAIRS (Instanced Piliferous Zone Filaments)
  // ------------------------------------------------------------------
  const hairGeo = new THREE.ConeGeometry(0.011, 0.32, tier === 'baixa' ? 3 : 5, 1);
  // Pivot hair at base (y = 0) extending along +Y
  hairGeo.translate(0, 0.16, 0);
  const hairMat = new THREE.MeshPhysicalMaterial({
    color: 0xf7f5eb,
    roughness: 0.28,
    metalness: 0.0,
    clearcoat: 0.3,
    transparent: true,
    opacity: 0.78,
    emissive: 0x26241b,
    emissiveIntensity: 0.18,
  });
  const hairInstanced = new THREE.InstancedMesh(hairGeo, hairMat, maxHairs);
  hairInstanced.count = hairCount;
  hairInstanced.frustumCulled = false;
  hairInstanced.userData.noAO = true;
  rootGroup.add(hairInstanced);
  registerPart(hairInstanced, 'pelos_radiculares', hairMat);
  disposables.push(hairGeo, hairMat);

  // Pre-seed deterministic hair layout descriptors (0..1 along piliferous zone)
  const hairRng = new SeededRandom(SCENE_SEED + 303);
  const hairSpecs = Array.from({ length: maxHairs }, () => ({
    zoneU: hairRng.next(), // normalized position within piliferous zone
    angle: hairRng.range(0, Math.PI * 2),
    tilt: hairRng.range(-0.35, 0.25),
    lenScale: hairRng.range(0.55, 1.35),
    thickScale: hairRng.range(0.7, 1.2),
  }));

  // ------------------------------------------------------------------
  // 6. HYPOCOTYL & EPICOTYL STEM
  // ------------------------------------------------------------------
  const hypocotylTube = new DynamicTaperedTube(HYPOCOTYL_SEGMENTS, radial(12), 0.045, 5);
  const stemMat = new THREE.MeshStandardMaterial({
    map: textures.root.map,
    normalMap: textures.root.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.52,
    color: 0x98b56c,
  });
  const hypocotylMesh = new THREE.Mesh(hypocotylTube.geometry, stemMat);
  hypocotylMesh.castShadow = true;
  hypocotylMesh.receiveShadow = true;
  rootGroup.add(hypocotylMesh);
  registerPart(hypocotylMesh, 'hipocotilo', stemMat);
  disposables.push(hypocotylTube, stemMat);

  // Epicotyl shoot connecting cotyledon node to primary leaf node
  const epiGeo = new THREE.CylinderGeometry(0.055, 0.075, 1.0, radial(10));
  epiGeo.translate(0, 0.5, 0);
  const epicotylMesh = new THREE.Mesh(epiGeo, stemMat);
  epicotylMesh.castShadow = true;
  rootGroup.add(epicotylMesh);
  registerPart(epicotylMesh, 'folhas_primarias', stemMat);
  disposables.push(epiGeo);

  // ------------------------------------------------------------------
  // 7. PRIMARY LEAVES (Opposite Simple Cordate True Leaves)
  // ------------------------------------------------------------------
  const leavesGroup = new THREE.Group();
  rootGroup.add(leavesGroup);

  const leafMat = new THREE.MeshPhysicalMaterial({
    map: textures.leaf.map,
    normalMap: textures.leaf.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: textures.leaf.roughnessMap,
    roughness: 0.45,
    metalness: 0.0,
    sheen: 0.35,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(0x9bc478),
    color: 0x5c8c42,
  });
  disposables.push(leafMat);

  const leafBladeGeo = createCordateLeafGeometry(detail);
  const petioleGeo = new THREE.CylinderGeometry(0.024, 0.036, 0.48, 8);
  petioleGeo.rotateX(Math.PI / 2);
  petioleGeo.translate(0, 0, 0.24);
  disposables.push(leafBladeGeo, petioleGeo);

  const leafPivotL = new THREE.Group();
  const leafPivotR = new THREE.Group();

  const buildLeafArm = (pivot: THREE.Group) => {
    const petiole = new THREE.Mesh(petioleGeo, stemMat);
    petiole.castShadow = true;
    const blade = new THREE.Mesh(leafBladeGeo, leafMat);
    blade.position.set(0, 0, 0.44);
    blade.castShadow = true;
    blade.receiveShadow = true;
    pivot.add(petiole, blade);
    registerPart(petiole, 'folhas_primarias', stemMat);
    registerPart(blade, 'folhas_primarias', leafMat);
  };

  buildLeafArm(leafPivotL);
  buildLeafArm(leafPivotR);
  leavesGroup.add(leafPivotL, leafPivotR);

  // Scratch math objects (zero allocations in update loop)
  const _vA = new THREE.Vector3();
  const _vB = new THREE.Vector3();
  const _tangent = new THREE.Vector3();
  const _normal = new THREE.Vector3();
  const _binormal = new THREE.Vector3();
  const _hairDir = new THREE.Vector3();
  const _upY = new THREE.Vector3(0, 1, 0);
  const _quat = new THREE.Quaternion();
  const _mat4 = new THREE.Matrix4();
  const _scale = new THREE.Vector3();
  const _pos = new THREE.Vector3();
  const _colIvory = new THREE.Color(0xeae2b6);
  const _colGreen = new THREE.Color(0x4b7e34);
  const _colDryTesta = new THREE.Color(0xffffff);
  const _colWetTesta = new THREE.Color(0xb8a391);
  const _colStemUnder = new THREE.Color(0xe6e0be);
  const _colStemGreen = new THREE.Color(0x6b9a4b);
  const _colLeafBud = new THREE.Color(0x95b85e);
  const _colLeafMature = new THREE.Color(0x4c7e35);

  const update = (state: PlantMorphState, moisture: number) => {
    // 1. Cotyledons position, swelling, separation & greening
    const swell = 1 + 0.13 * state.imbibition - 0.12 * state.cotyledonShrink;
    cotyledonGroup.position.copy(state.cotyledonPos);
    cotyledonGroup.scale.set(swell, swell * (1 - 0.1 * state.cotyledonShrink), swell);

    // Orient cotyledons gently with hypocotyl tip direction
    const hookTilt = -state.hypocotylHookAngle * 0.42;
    cotyledonGroup.rotation.set(0, 0, hookTilt);

    const openAngle = state.cotyledonOpen * 1.12; // radians per half
    cotPivotL.rotation.set(openAngle, 0, 0);
    cotPivotR.rotation.set(-openAngle, 0, 0);
    cotPivotL.position.set(0, 0, -0.02 - state.cotyledonOpen * 0.08);
    cotPivotR.position.set(0, 0, 0.02 + state.cotyledonOpen * 0.08);

    cotMat.color.lerpColors(_colIvory, _colGreen, state.cotyledonGreen);

    // 2. Testa (Seed Coat) splitting & shedding
    const shed = state.testaShed;
    if (shed > 0.99) {
      // Rest shed husk on top of soil surface to the right of stem
      testaGroup.position.set(1.15, SOIL_SURFACE_Y + 0.16, 1.28);
      testaGroup.rotation.set(0.35, 0.4, -0.8);
      testaGroup.scale.setScalar(0.92);
    } else {
      testaGroup.position.copy(state.cotyledonPos);
      testaGroup.position.y -= shed * 1.1;
      testaGroup.position.x += shed * 0.65;
      testaGroup.rotation.set(shed * 0.5, shed * 0.3, hookTilt - shed * 0.7);
      testaGroup.scale.setScalar(1 + 0.14 * state.imbibition);
    }
    const splitSep = state.testaSplit * 0.11 + shed * 0.18;
    testaMeshL.position.set(0, 0, -splitSep);
    testaMeshR.position.set(0, 0, splitSep);
    testaMeshL.rotation.y = -state.testaSplit * 0.18;
    testaMeshR.rotation.y = state.testaSplit * 0.18;
    testaMat.color.lerpColors(_colDryTesta, _colWetTesta, moisture * 0.75);

    // 3. Radicle
    const radActive = state.radicleLength > 0.02;
    radicleMesh.visible = radActive;
    if (radActive) {
      radicleTube.update(state.radiclePoints, state.radicleRadii);
    }

    // 4. Lateral Roots
    for (let l = 0; l < LATERAL_ROOT_COUNT; l++) {
      const lat = state.lateralRoots[l];
      const mesh = lateralMeshes[l];
      mesh.visible = lat.active && lat.length > 0.03;
      if (mesh.visible) {
        lateralTubes[l].update(lat.points, (t) =>
          Math.max(0.006, lat.baseRadius * (1 - 0.75 * t)),
        );
      }
    }

    // 5. Root Hairs along piliferous maturation zone
    const zoneSpan = state.rootHairZoneEnd - state.rootHairZoneStart;
    const showHairs = radActive && zoneSpan > 0.15;
    hairInstanced.visible = showHairs;
    if (showHairs) {
      for (let i = 0; i < hairInstanced.count; i++) {
        const spec = hairSpecs[i];
        const distAlong = state.rootHairZoneStart + spec.zoneU * zoneSpan;
        const fracTotal = clamp01(distAlong / Math.max(0.01, state.radicleLength));
        const fSeg = fracTotal * RADICLE_SEGMENTS;
        const idx0 = Math.min(RADICLE_SEGMENTS - 1, Math.floor(fSeg));
        const alpha = fSeg - idx0;

        _vA.copy(state.radiclePoints[idx0]);
        _vB.copy(state.radiclePoints[idx0 + 1]);
        _pos.lerpVectors(_vA, _vB, alpha);

        _tangent.subVectors(_vB, _vA);
        if (_tangent.lengthSq() < 1e-8) _tangent.set(0, -1, 0);
        _tangent.normalize();

        if (Math.abs(_tangent.z) < 0.9) {
          _normal.set(0, 0, 1).cross(_tangent).normalize();
        } else {
          _normal.set(1, 0, 0).cross(_tangent).normalize();
        }
        _binormal.crossVectors(_tangent, _normal).normalize();

        const cosA = Math.cos(spec.angle);
        const sinA = Math.sin(spec.angle);
        _hairDir
          .copy(_normal)
          .multiplyScalar(cosA)
          .addScaledVector(_binormal, sinA)
          .addScaledVector(_tangent, spec.tilt)
          .normalize();

        const rootR = THREE.MathUtils.lerp(
          state.radicleRadii[idx0],
          state.radicleRadii[idx0 + 1],
          alpha,
        );
        _pos.addScaledVector(_hairDir, rootR * 0.85);

        // Smooth growth envelope: hairs emerge near young side and lengthen toward older side
        const ageEnvelope =
          smoothstep(0.0, 0.25, 1 - spec.zoneU) * smoothstep(0.0, 0.18, spec.zoneU);
        const lenScale = spec.lenScale * (0.35 + 0.65 * ageEnvelope);

        _quat.setFromUnitVectors(_upY, _hairDir);
        _scale.set(spec.thickScale, lenScale, spec.thickScale);
        _mat4.compose(_pos, _quat, _scale);
        hairInstanced.setMatrixAt(i, _mat4);
      }
      hairInstanced.instanceMatrix.needsUpdate = true;
    }

    // 6. Hypocotyl
    const hypoActive = state.day > 2.65;
    hypocotylMesh.visible = hypoActive;
    if (hypoActive) {
      hypocotylTube.update(state.hypocotylPoints, state.hypocotylRadii);
      const aboveSoilRatio = smoothstep(4.8, 7.6, state.day);
      stemMat.color.lerpColors(_colStemUnder, _colStemGreen, aboveSoilRatio);
    }

    // 7. Epicotyl & Primary Leaves
    const showLeaves = state.leafGrowth > 0.02;
    epicotylMesh.visible = showLeaves;
    leavesGroup.visible = showLeaves;
    if (showLeaves) {
      _vA.copy(state.cotyledonPos);
      _vB.copy(state.epicotylTop);
      _tangent.subVectors(_vB, _vA);
      const epiLen = _tangent.length();
      epicotylMesh.position.copy(_vA);
      if (epiLen > 0.01) {
        _tangent.divideScalar(epiLen);
        _quat.setFromUnitVectors(_upY, _tangent);
        epicotylMesh.quaternion.copy(_quat);
        epicotylMesh.scale.set(1, epiLen, 1);
      }

      leavesGroup.position.copy(state.epicotylTop);
      // Phototropic yaw leaning slightly toward window (-X)
      leavesGroup.rotation.set(0, state.leafPhototropicYaw, 0);

      const leafScale = 0.18 + 0.82 * state.leafGrowth;
      const unfold = smoothstep(0.15, 0.92, state.leafGrowth);
      // Folded vertically upward when budding, opening outward opposite to each other
      const pitch = THREE.MathUtils.lerp(-1.25, 0.14, unfold);

      leafPivotL.scale.setScalar(leafScale);
      leafPivotR.scale.setScalar(leafScale);

      leafPivotL.rotation.set(pitch, -Math.PI / 2, 0);
      leafPivotR.rotation.set(pitch, Math.PI / 2, 0);

      leafMat.color.lerpColors(_colLeafBud, _colLeafMature, unfold);
    }
  };

  const _highlightTint = new THREE.Color(0x3a2f12);
  const _hoverTint = new THREE.Color(0x282314);

  const setVisualHighlight = (
    hovered: StructureId | null,
    selected: StructureId | null,
    isolate: boolean,
  ) => {
    for (const entry of materialRegistry) {
      const isSelected = selected === entry.id;
      const isHovered = hovered === entry.id;

      if (isolate && selected !== null && !isSelected) {
        entry.mat.transparent = true;
        entry.mat.opacity = 0.14;
        entry.mat.emissive.copy(entry.baseEmissive);
      } else {
        entry.mat.transparent = entry.baseTransparent;
        entry.mat.opacity = entry.baseOpacity;
        if (isSelected) {
          entry.mat.emissive.copy(_highlightTint);
        } else if (isHovered) {
          entry.mat.emissive.copy(_hoverTint);
        } else {
          entry.mat.emissive.copy(entry.baseEmissive);
        }
      }
    }
  };

  return {
    rootGroup,
    inspectableMeshes,
    update,
    setVisualHighlight,
    setDetail: (count: number) => {
      hairInstanced.count = Math.min(count, maxHairs);
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
