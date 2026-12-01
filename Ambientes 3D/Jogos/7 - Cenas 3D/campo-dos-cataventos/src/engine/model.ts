import * as THREE from 'three';
import {
  getPaletteById,
  PaletteId,
  PINWHEEL_SIZES,
  PinwheelSize,
  PinwheelStyle,
} from '../types/meadow';
import {
  createContactShadowTexture,
  createCraftPaperTextures,
  createMeadowGroundTextures,
  createStoneTextures,
  createWoodTextures,
  groundHeightAt,
  groundNormalAt,
  PBRTextureSet,
} from './pbr';

/** Tapered organic tube along a 3D curve (for wooden stems, trunks, branches) */
export function createTaperedTubeGeometry(
  curve: THREE.Curve<THREE.Vector3>,
  rStart: number,
  rEnd: number,
  tubularSegments = 12,
  radialSegments = 8,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, P);
    N.copy(frames.normals[i]);
    B.copy(frames.binormals[i]);
    const radius = rStart + (rEnd - rStart) * t;

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      const sin = Math.sin(theta);
      const cos = -Math.cos(theta);

      v.set(
        cos * N.x + sin * B.x,
        cos * N.y + sin * B.y,
        cos * N.z + sin * B.z,
      ).normalize();

      positions.push(P.x + radius * v.x, P.y + radius * v.y, P.z + radius * v.z);
      normals.push(v.x, v.y, v.z);
      uvs.push(u, t * 2);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/** Build a sculpted 3D curved pinwheel blade for each handcrafted style */
function buildBladeGeometry(style: PinwheelStyle): THREE.BufferGeometry {
  if (style === 'classic') {
    // Classic curled origami pinwheel sail: starts near hub, flares outward and curls gracefully forward
    const segU = 10;
    const segV = 8;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV; // radial 0..1
      const r = 0.08 + v * 0.92;
      const width = (0.16 + Math.sin(v * Math.PI * 0.85) * 0.52) * (1 - v * 0.14);
      const curlForward = Math.sin(v * Math.PI) * 0.24;
      const twist = 0.42 + v * 0.34; // aerodynamic pitch angle

      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU; // across blade -0.25..0.75
        const across = (u - 0.22) * width;
        const scoop = Math.sin(u * Math.PI) * 0.12 * Math.sin(v * Math.PI * 0.9);
        const foldLip = Math.pow(u, 2.2) * 0.14 * (1 - v * 0.35);

        const localX = across * Math.cos(twist);
        const localY = r;
        const localZ = across * Math.sin(twist) + curlForward + scoop + foldLip;

        positions.push(localX, localY, localZ);
        uvs.push(u, v);
      }
    }

    const stride = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * stride + iu;
        const b = (iv + 1) * stride + iu;
        const c = (iv + 1) * stride + (iu + 1);
        const d = iv * stride + (iu + 1);
        indices.push(a, b, d, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  if (style === 'tulip' || style === 'double') {
    // Soft rounded botanical petal with parabolic scoop and gentle pitch twist
    const segU = 10;
    const segV = 10;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const r = 0.09 + v * 0.91;
      const envelope = Math.sin(Math.pow(v, 0.72) * Math.PI);
      const width = (style === 'double' ? 0.44 : 0.56) * envelope + 0.05 * (1 - v);
      const twist = 0.46 + v * 0.22;
      const arch = Math.sin(v * Math.PI * 0.95) * 0.15;

      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const centered = (u - 0.5) * width;
        const cup = (1 - Math.pow((u - 0.5) * 2, 2)) * 0.095 * envelope;

        const x = centered * Math.cos(twist);
        const y = r;
        const z = centered * Math.sin(twist) + arch + cup;
        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }

    const stride = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * stride + iu;
        const b = (iv + 1) * stride + iu;
        const c = (iv + 1) * stride + (iu + 1);
        const d = iv * stride + (iu + 1);
        indices.push(a, b, d, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  if (style === 'sunburst') {
    // Sleek slanted sunburst ray vane with pointed rounded tip and clean dihedral camber
    const shape = new THREE.Shape();
    shape.moveTo(-0.07, 0.08);
    shape.quadraticCurveTo(-0.18, 0.52, -0.11, 0.88);
    shape.quadraticCurveTo(0.0, 1.04, 0.11, 0.88);
    shape.quadraticCurveTo(0.18, 0.52, 0.07, 0.08);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 2,
      curveSegments: 10,
    });
    geo.translate(0, 0, -0.011);
    // Twist blade around Y axis for realistic aerodynamic pitch
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const ang = 0.52 + y * 0.25;
      const nx = x * Math.cos(ang) - z * Math.sin(ang);
      const nz = x * Math.sin(ang) + z * Math.cos(ang) + Math.sin(y * Math.PI) * 0.06;
      pos.setXYZ(i, nx, y, nz);
    }
    geo.computeVertexNormals();
    return geo;
  }

  if (style === 'windmill') {
    // Rustic beveled linen sail panel with angled spar pitch
    const shape = new THREE.Shape();
    shape.moveTo(-0.05, 0.14);
    shape.lineTo(0.32, 0.18);
    shape.quadraticCurveTo(0.37, 0.58, 0.31, 0.96);
    shape.lineTo(-0.04, 0.94);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.009,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    geo.translate(0, 0, -0.009);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const ang = 0.44 - y * 0.14;
      const nx = x * Math.cos(ang) - z * Math.sin(ang);
      const nz = x * Math.sin(ang) + z * Math.cos(ang);
      pos.setXYZ(i, nx, y, nz);
    }
    geo.computeVertexNormals();
    return geo;
  }

  // 'origami': Pleated diamond wing with crisp origami central crease
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.07);
  shape.lineTo(-0.24, 0.44);
  shape.lineTo(0.03, 1.0);
  shape.lineTo(0.24, 0.5);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.015,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.007,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.0075);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const crease = Math.abs(x) * 0.28;
    const ang = 0.48 + y * 0.18;
    const nx = x * Math.cos(ang) - (z + crease) * Math.sin(ang);
    const nz = x * Math.sin(ang) + (z + crease) * Math.cos(ang);
    pos.setXYZ(i, nx, y, nz);
  }
  geo.computeVertexNormals();
  return geo;
}

export class MeadowAssetLibrary {
  public readonly paperTex: PBRTextureSet;
  public readonly woodTex: PBRTextureSet;
  public readonly meadowTex: PBRTextureSet;
  public readonly stoneTex: PBRTextureSet;
  public readonly contactShadowTex: THREE.CanvasTexture;

  public readonly woodMaterial: THREE.MeshStandardMaterial;
  public readonly darkWoodMaterial: THREE.MeshStandardMaterial;
  public readonly brassMaterial: THREE.MeshStandardMaterial;
  public readonly stoneMaterial: THREE.MeshStandardMaterial;
  public readonly contactShadowMaterial: THREE.MeshBasicMaterial;
  public readonly selectionRingMaterial: THREE.MeshBasicMaterial;

  private readonly paperMaterialCache = new Map<string, THREE.MeshPhysicalMaterial>();
  private readonly bladeGeometries = new Map<PinwheelStyle, THREE.BufferGeometry>();

  public readonly hubCapGeo: THREE.LatheGeometry;
  public readonly axlePinGeo: THREE.LatheGeometry;
  public readonly ferruleGeo: THREE.LatheGeometry;
  public readonly tailFinGeo: THREE.ExtrudeGeometry;
  public readonly pebbleCollarGeo: THREE.LatheGeometry;
  public readonly windmillSparGeo: THREE.CylinderGeometry;
  public readonly shadowPlaneGeo: THREE.PlaneGeometry;
  public readonly selectionRingGeo: THREE.RingGeometry;
  public readonly stemGeoUnit: THREE.BufferGeometry;

  constructor(anisotropy = 4) {
    this.paperTex = createCraftPaperTextures(256, anisotropy);
    this.woodTex = createWoodTextures(256, anisotropy);
    this.meadowTex = createMeadowGroundTextures(512, anisotropy);
    this.stoneTex = createStoneTextures(256, anisotropy);
    this.contactShadowTex = createContactShadowTexture(128);

    this.woodMaterial = new THREE.MeshStandardMaterial({
      color: 0xe6d2b5,
      map: this.woodTex.map,
      normalMap: this.woodTex.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: this.woodTex.roughnessMap,
      roughness: 0.85,
      metalness: 0.0,
    });

    this.darkWoodMaterial = new THREE.MeshStandardMaterial({
      color: 0x9c7654,
      map: this.woodTex.map,
      normalMap: this.woodTex.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: this.woodTex.roughnessMap,
      roughness: 0.88,
      metalness: 0.0,
    });

    this.brassMaterial = new THREE.MeshStandardMaterial({
      color: 0xd9a84e,
      roughness: 0.3,
      metalness: 0.86,
    });

    this.stoneMaterial = new THREE.MeshStandardMaterial({
      color: 0xdad5ca,
      map: this.stoneTex.map,
      normalMap: this.stoneTex.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: this.stoneTex.roughnessMap,
      roughness: 0.86,
      metalness: 0.02,
    });

    this.contactShadowMaterial = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.5,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    this.selectionRingMaterial = new THREE.MeshBasicMaterial({
      color: 0xfef7d6,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // Shared turned lathe geometries (zero raw primitives)
    this.hubCapGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.08, 0.0),
        new THREE.Vector2(0.09, 0.03),
        new THREE.Vector2(0.072, 0.075),
        new THREE.Vector2(0.035, 0.102),
        new THREE.Vector2(0.0, 0.112),
      ],
      16,
    );
    this.hubCapGeo.rotateX(Math.PI / 2);

    this.axlePinGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.024, -0.05),
        new THREE.Vector2(0.028, 0.0),
        new THREE.Vector2(0.026, 0.11),
        new THREE.Vector2(0.038, 0.125),
        new THREE.Vector2(0.02, 0.145),
        new THREE.Vector2(0.0, 0.152),
      ],
      14,
    );
    this.axlePinGeo.rotateX(Math.PI / 2);

    this.ferruleGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.028, -0.055),
        new THREE.Vector2(0.036, -0.04),
        new THREE.Vector2(0.038, 0.0),
        new THREE.Vector2(0.036, 0.04),
        new THREE.Vector2(0.024, 0.058),
      ],
      14,
    );

    this.pebbleCollarGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.095, 0.0),
        new THREE.Vector2(0.088, 0.026),
        new THREE.Vector2(0.06, 0.052),
        new THREE.Vector2(0.034, 0.062),
        new THREE.Vector2(0.026, 0.064),
      ],
      14,
    );

    // Sculpted wooden weathervane tail feather
    const tailShape = new THREE.Shape();
    tailShape.moveTo(0, 0);
    tailShape.quadraticCurveTo(0.09, 0.075, 0.26, 0.092);
    tailShape.quadraticCurveTo(0.22, 0.02, 0.25, -0.048);
    tailShape.quadraticCurveTo(0.11, -0.065, 0, -0.015);
    tailShape.closePath();

    this.tailFinGeo = new THREE.ExtrudeGeometry(tailShape, {
      depth: 0.014,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.005,
      bevelSegments: 2,
    });
    this.tailFinGeo.translate(0, 0, -0.007);
    this.tailFinGeo.rotateY(-Math.PI / 2); // Align along -Z (downwind behind rotor)

    this.windmillSparGeo = new THREE.CylinderGeometry(0.014, 0.018, 0.96, 8);
    this.windmillSparGeo.translate(0, 0.48, 0);

    this.shadowPlaneGeo = new THREE.PlaneGeometry(1, 1);
    this.shadowPlaneGeo.rotateX(-Math.PI / 2);

    this.selectionRingGeo = new THREE.RingGeometry(0.32, 0.4, 32);
    this.selectionRingGeo.rotateX(-Math.PI / 2);

    // Tapered slightly organic dowel stem of height 1.0 (scaled per size)
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.004, 0.35, 0.002),
      new THREE.Vector3(-0.003, 0.72, -0.002),
      new THREE.Vector3(0, 1.0, 0),
    ]);
    this.stemGeoUnit = createTaperedTubeGeometry(stemCurve, 0.032, 0.02, 10, 8);

    const styles: PinwheelStyle[] = ['classic', 'tulip', 'sunburst', 'windmill', 'origami', 'double'];
    for (const s of styles) {
      this.bladeGeometries.set(s, buildBladeGeometry(s));
    }
  }

  public getPaperMaterial(hex: string): THREE.MeshPhysicalMaterial {
    let mat = this.paperMaterialCache.get(hex);
    if (!mat) {
      mat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(hex),
        map: this.paperTex.map,
        normalMap: this.paperTex.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: this.paperTex.roughnessMap,
        roughness: 0.78,
        metalness: 0.0,
        sheen: 0.38,
        sheenRoughness: 0.65,
        sheenColor: new THREE.Color(0xfff6e8),
        side: THREE.DoubleSide,
      });
      this.paperMaterialCache.set(hex, mat);
    }
    return mat;
  }

  public getBladeGeometry(style: PinwheelStyle): THREE.BufferGeometry {
    return this.bladeGeometries.get(style) ?? this.bladeGeometries.get('classic')!;
  }

  public dispose(): void {
    this.paperTex.dispose();
    this.woodTex.dispose();
    this.meadowTex.dispose();
    this.stoneTex.dispose();
    this.contactShadowTex.dispose();

    this.woodMaterial.dispose();
    this.darkWoodMaterial.dispose();
    this.brassMaterial.dispose();
    this.stoneMaterial.dispose();
    this.contactShadowMaterial.dispose();
    this.selectionRingMaterial.dispose();
    this.paperMaterialCache.forEach((m) => m.dispose());
    this.bladeGeometries.forEach((g) => g.dispose());

    this.hubCapGeo.dispose();
    this.axlePinGeo.dispose();
    this.ferruleGeo.dispose();
    this.tailFinGeo.dispose();
    this.pebbleCollarGeo.dispose();
    this.windmillSparGeo.dispose();
    this.shadowPlaneGeo.dispose();
    this.selectionRingGeo.dispose();
    this.stemGeoUnit.dispose();
  }
}

export interface PinwheelActor {
  id: string;
  root: THREE.Group;
  stemPivot: THREE.Group;
  yawGroup: THREE.Group;
  rotorGroup: THREE.Group;
  backRotorGroup: THREE.Group | null;
  selectionRing: THREE.Mesh;
  pickTarget: THREE.Mesh;
}

/** Build a complete handcrafted 8–10 part pinwheel grounded at bottom-center (y = 0) */
export function buildPinwheelActor(
  id: string,
  style: PinwheelStyle,
  size: PinwheelSize,
  paletteId: PaletteId,
  assets: MeadowAssetLibrary,
): PinwheelActor {
  const sizeSpec = PINWHEEL_SIZES[size];
  const palette = getPaletteById(paletteId);
  const root = new THREE.Group();
  root.userData.pinwheelId = id;

  // 1. Contact shadow radial decal grounded flush above grass
  const shadow = new THREE.Mesh(assets.shadowPlaneGeo, assets.contactShadowMaterial);
  const shadowScale = sizeSpec.rotorRadius * 2.5;
  shadow.scale.set(shadowScale, 1, shadowScale);
  shadow.position.y = 0.025;
  shadow.userData.noAO = true;
  root.add(shadow);

  // 2. Subtle selection/hover highlight ring
  const selectionRing = new THREE.Mesh(assets.selectionRingGeo, assets.selectionRingMaterial);
  const ringScale = 0.85 + sizeSpec.rotorRadius * 1.1;
  selectionRing.scale.set(ringScale, 1, ringScale);
  selectionRing.position.y = 0.04;
  selectionRing.visible = false;
  selectionRing.userData.noAO = true;
  root.add(selectionRing);

  // 3. Turned wooden base collar grounding the stem into the meadow soil
  const collar = new THREE.Mesh(assets.pebbleCollarGeo, assets.darkWoodMaterial);
  collar.castShadow = true;
  collar.receiveShadow = true;
  root.add(collar);

  // 4. Flexible wooden dowel stem pivot
  const stemPivot = new THREE.Group();
  root.add(stemPivot);

  const stemMesh = new THREE.Mesh(assets.stemGeoUnit, assets.woodMaterial);
  stemMesh.scale.set(
    size === 'grande' ? 1.25 : size === 'pequeno' ? 0.82 : 1.0,
    sizeSpec.stemHeight,
    size === 'grande' ? 1.25 : size === 'pequeno' ? 0.82 : 1.0,
  );
  stemMesh.castShadow = true;
  stemMesh.receiveShadow = true;
  stemPivot.add(stemMesh);

  // 5. Weathervaning top head assembly (rotates around Y to face wind direction)
  const yawGroup = new THREE.Group();
  yawGroup.position.y = sizeSpec.stemHeight;
  stemPivot.add(yawGroup);

  // Brass swivel ferrule at top of pole
  const ferrule = new THREE.Mesh(assets.ferruleGeo, assets.brassMaterial);
  ferrule.castShadow = true;
  yawGroup.add(ferrule);

  // Horizontal wooden bearing arm
  const armLen = 0.14 + sizeSpec.rotorRadius * 0.28;
  const arm = new THREE.Mesh(assets.windmillSparGeo, assets.darkWoodMaterial);
  arm.scale.set(1.15, armLen, 1.15);
  arm.rotation.x = -Math.PI / 2;
  arm.position.set(0, 0.01, armLen * 0.32);
  arm.castShadow = true;
  yawGroup.add(arm);

  // Sculpted tailfin weathervane (downwind behind bearing, painted in accent tone)
  const tailMat = assets.getPaperMaterial(palette.accent);
  const tailFin = new THREE.Mesh(assets.tailFinGeo, tailMat);
  const tailScale = 0.65 + sizeSpec.rotorRadius * 1.15;
  tailFin.scale.setScalar(tailScale);
  tailFin.position.set(0, 0.02, -armLen * 0.58);
  tailFin.castShadow = true;
  yawGroup.add(tailFin);

  // Brass axle pin pointing forward (+Z)
  const axle = new THREE.Mesh(assets.axlePinGeo, assets.brassMaterial);
  axle.position.set(0, 0.01, armLen * 0.32);
  axle.castShadow = true;
  yawGroup.add(axle);

  // 6. Primary spinning rotor
  const rotorGroup = new THREE.Group();
  rotorGroup.position.set(0, 0.01, armLen * 0.32 + 0.055);
  yawGroup.add(rotorGroup);

  const bladeGeo = assets.getBladeGeometry(style);
  const bladeCount =
    style === 'classic' || style === 'windmill'
      ? 4
      : style === 'origami'
        ? 5
        : style === 'sunburst'
          ? 8
          : 6;

  for (let i = 0; i < bladeCount; i++) {
    const angle = (i / bladeCount) * Math.PI * 2;
    const holder = new THREE.Group();
    holder.rotation.z = angle;

    const colorHex = palette.colors[i % palette.colors.length];
    const bladeMesh = new THREE.Mesh(bladeGeo, assets.getPaperMaterial(colorHex));
    bladeMesh.scale.setScalar(sizeSpec.rotorRadius);
    bladeMesh.castShadow = true;
    bladeMesh.receiveShadow = true;
    holder.add(bladeMesh);

    if (style === 'windmill') {
      const spar = new THREE.Mesh(assets.windmillSparGeo, assets.darkWoodMaterial);
      spar.scale.set(0.7, sizeSpec.rotorRadius * 1.02, 0.7);
      spar.castShadow = true;
      holder.add(spar);
    }

    rotorGroup.add(holder);
  }

  // Turned wooden & brass central nose cap
  const hubCap = new THREE.Mesh(assets.hubCapGeo, assets.getPaperMaterial(palette.accent));
  hubCap.scale.setScalar(0.55 + sizeSpec.rotorRadius * 1.1);
  hubCap.position.z = 0.015;
  hubCap.castShadow = true;
  rotorGroup.add(hubCap);

  const rivet = new THREE.Mesh(assets.hubCapGeo, assets.brassMaterial);
  rivet.scale.setScalar(0.28 + sizeSpec.rotorRadius * 0.45);
  rivet.position.z = 0.075 * (0.55 + sizeSpec.rotorRadius * 1.1);
  rotorGroup.add(rivet);

  // 7. Secondary counter-rotating rear flower tier for 'double' style
  let backRotorGroup: THREE.Group | null = null;
  if (style === 'double') {
    backRotorGroup = new THREE.Group();
    backRotorGroup.position.set(0, 0.01, armLen * 0.32 - 0.035);
    yawGroup.add(backRotorGroup);
    const backCount = 6;
    for (let i = 0; i < backCount; i++) {
      const holder = new THREE.Group();
      holder.rotation.z = ((i + 0.5) / backCount) * Math.PI * 2;
      const colorHex = palette.colors[(i + 2) % palette.colors.length];
      const bladeMesh = new THREE.Mesh(bladeGeo, assets.getPaperMaterial(colorHex));
      bladeMesh.scale.set(-sizeSpec.rotorRadius * 1.16, sizeSpec.rotorRadius * 1.16, sizeSpec.rotorRadius * 1.16);
      bladeMesh.castShadow = true;
      bladeMesh.receiveShadow = true;
      holder.add(bladeMesh);
      backRotorGroup.add(holder);
    }
  }

  // 8. Generous invisible picking proxy (easy to tap on mobile & for kids)
  const pickGeo = new THREE.CylinderGeometry(
    Math.max(0.36, sizeSpec.rotorRadius * 1.15),
    0.26,
    sizeSpec.stemHeight + sizeSpec.rotorRadius * 1.25,
    8,
  );
  pickGeo.translate(0, (sizeSpec.stemHeight + sizeSpec.rotorRadius * 1.1) * 0.5, 0);
  const pickTarget = new THREE.Mesh(
    pickGeo,
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  pickTarget.userData.pinwheelId = id;
  pickTarget.userData.noAO = true;
  root.add(pickTarget);

  return {
    id,
    root,
    stemPivot,
    yawGroup,
    rotorGroup,
    backRotorGroup,
    selectionRing,
    pickTarget,
  };
}

export interface MeadowWorldHandles {
  terrainMesh: THREE.Mesh;
  compassArrow: THREE.Group;
  treeFoliageMaterials: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

/** Build the rolling meadow terrain, stepping stone path, cozy fence, perimeter trees, and wind compass */
export function buildMeadowWorld(
  scene: THREE.Scene,
  assets: MeadowAssetLibrary,
  windUniforms: {
    uTime: { value: number };
    uWindDir: { value: THREE.Vector2 };
    uWindSpeed: { value: number };
  },
): MeadowWorldHandles {
  const disposables: { dispose: () => void }[] = [];
  const treeFoliageMaterials: THREE.MeshStandardMaterial[] = [];

  // 1. Continuous rolling meadow hillscape (radius 95m, fading softly into horizon fog)
  const terrainGeo = new THREE.PlaneGeometry(190, 190, 112, 112);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  const colorArr = new Float32Array(posAttr.count * 3);
  const colTmp = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = groundHeightAt(x, z);
    posAttr.setY(i, y);

    // Subtle vertex color variation: warm sunlit dirt along winding path, lush sunlit sage on hills
    const pathCurveX = Math.sin(z * 0.14) * 3.2;
    const distToPath = Math.abs(x - pathCurveX);
    const pathBlend =
      Math.abs(z) < 13.5 ? Math.max(0, 1 - distToPath / 1.9) * 0.55 : 0;

    const r = Math.hypot(x, z);
    const hillTint = Math.min(1, Math.max(0, (r - 12) / 36));
    colTmp.setRGB(
      0.86 + pathBlend * 0.14 - hillTint * 0.08,
      0.94 - pathBlend * 0.06 - hillTint * 0.04,
      0.78 - pathBlend * 0.08 + hillTint * 0.04,
    );
    colorArr[i * 3] = colTmp.r;
    colorArr[i * 3 + 1] = colTmp.g;
    colorArr[i * 3 + 2] = colTmp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colorArr, 3));
  terrainGeo.computeVertexNormals();
  disposables.push(terrainGeo);

  const terrainMat = new THREE.MeshStandardMaterial({
    map: assets.meadowTex.map,
    normalMap: assets.meadowTex.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: assets.meadowTex.roughnessMap,
    roughness: 0.92,
    metalness: 0.0,
    vertexColors: true,
  });
  disposables.push(terrainMat);

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.name = 'MeadowTerrain';
  scene.add(terrainMesh);

  // 2. Winding stepping stone path through the cozy meadow
  const stoneShape = new THREE.Shape();
  stoneShape.absellipse(0, 0, 0.54, 0.42, 0, Math.PI * 2, false, 0);
  const stoneGeo = new THREE.ExtrudeGeometry(stoneShape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.045,
    bevelSegments: 2,
    curveSegments: 12,
  });
  stoneGeo.rotateX(Math.PI / 2);
  disposables.push(stoneGeo);

  const stoneGroup = new THREE.Group();
  const upVec = new THREE.Vector3(0, 1, 0);
  const normTmp = new THREE.Vector3();
  const quatTmp = new THREE.Quaternion();

  for (let i = 0; i < 19; i++) {
    const z = -11.5 + i * 1.28;
    const x = Math.sin(z * 0.14) * 3.2 + (i % 2 === 0 ? -0.22 : 0.22);
    if (Math.hypot(x, z) < 1.85) continue; // Keep center plinth clear
    const y = groundHeightAt(x, z);
    groundNormalAt(x, z, normTmp);

    const stone = new THREE.Mesh(stoneGeo, assets.stoneMaterial);
    stone.position.set(x, y + 0.045, z);
    quatTmp.setFromUnitVectors(upVec, normTmp);
    stone.quaternion.copy(quatTmp);
    stone.rotateY((i * 1.37) % (Math.PI * 2));
    const sx = 0.78 + ((i * 37) % 10) * 0.04;
    const sz = 0.8 + ((i * 53) % 10) * 0.035;
    stone.scale.set(sx, 1, sz);
    stone.castShadow = true;
    stone.receiveShadow = true;
    stoneGroup.add(stone);
  }
  scene.add(stoneGroup);

  // 3. Central Stone Wind-Compass Plinth with rotating brass weathervane pointer
  const compassGroup = new THREE.Group();
  const centerY = groundHeightAt(0, 0);
  compassGroup.position.set(0, centerY, 0);

  const plinthGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.92, 0.0),
      new THREE.Vector2(0.88, 0.11),
      new THREE.Vector2(0.76, 0.16),
      new THREE.Vector2(0.72, 0.22),
      new THREE.Vector2(0.0, 0.22),
    ],
    24,
  );
  disposables.push(plinthGeo);
  const plinth = new THREE.Mesh(plinthGeo, assets.stoneMaterial);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  compassGroup.add(plinth);

  const brassRingGeo = new THREE.TorusGeometry(0.62, 0.025, 10, 32);
  brassRingGeo.rotateX(Math.PI / 2);
  disposables.push(brassRingGeo);
  const brassRing = new THREE.Mesh(brassRingGeo, assets.brassMaterial);
  brassRing.position.y = 0.228;
  compassGroup.add(brassRing);

  const compassArrow = new THREE.Group();
  compassArrow.position.y = 0.27;
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(0.48, 0);
  arrowShape.lineTo(0.16, 0.13);
  arrowShape.lineTo(0.22, 0.04);
  arrowShape.lineTo(-0.42, 0.04);
  arrowShape.lineTo(-0.48, 0.1);
  arrowShape.lineTo(-0.38, 0);
  arrowShape.lineTo(-0.48, -0.1);
  arrowShape.lineTo(-0.42, -0.04);
  arrowShape.lineTo(0.22, -0.04);
  arrowShape.lineTo(0.16, -0.13);
  arrowShape.closePath();

  const arrowGeo = new THREE.ExtrudeGeometry(arrowShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  arrowGeo.rotateX(-Math.PI / 2);
  disposables.push(arrowGeo);
  const arrowMesh = new THREE.Mesh(arrowGeo, assets.brassMaterial);
  arrowMesh.castShadow = true;
  compassArrow.add(arrowMesh);
  compassGroup.add(compassArrow);
  scene.add(compassGroup);

  // 4. Rustic Curved Cedar Fence along the back ridge
  const fencePostCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.01, 0.55, 0),
    new THREE.Vector3(0, 1.05, 0),
  ]);
  const fencePostGeo = createTaperedTubeGeometry(fencePostCurve, 0.075, 0.06, 6, 8);
  disposables.push(fencePostGeo);

  const fenceGroup = new THREE.Group();
  const postPositions: THREE.Vector3[] = [];
  const fenceCount = 13;
  for (let i = 0; i < fenceCount; i++) {
    const t = i / (fenceCount - 1);
    const angle = -Math.PI * 0.82 + t * Math.PI * 0.64;
    const rad = 16.5;
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;
    const y = groundHeightAt(x, z);
    const p = new THREE.Vector3(x, y, z);
    postPositions.push(p);

    const post = new THREE.Mesh(fencePostGeo, assets.darkWoodMaterial);
    post.position.copy(p);
    post.rotation.y = -angle;
    post.castShadow = true;
    post.receiveShadow = true;
    fenceGroup.add(post);
  }

  for (let i = 0; i < postPositions.length - 1; i++) {
    const a = postPositions[i];
    const b = postPositions[i + 1];
    for (const hOff of [0.42, 0.82]) {
      const railCurve = new THREE.LineCurve3(
        new THREE.Vector3(a.x, a.y + hOff, a.z),
        new THREE.Vector3(b.x, b.y + hOff, b.z),
      );
      const railGeo = createTaperedTubeGeometry(railCurve, 0.036, 0.034, 4, 6);
      disposables.push(railGeo);
      const rail = new THREE.Mesh(railGeo, assets.woodMaterial);
      rail.castShadow = true;
      rail.receiveShadow = true;
      fenceGroup.add(rail);
    }
  }
  scene.add(fenceGroup);

  // 5. Cozy Storybook Perimeter Trees with GPU Wind Sway (and swaying depth shadows!)
  const makeCanopyMaterial = (hex: number) => {
    const mat = new THREE.MeshStandardMaterial({
      color: hex,
      roughness: 0.86,
      metalness: 0.0,
    });
    const injectWind = (shader: THREE.WebGLProgramParametersWithUniforms) => {
      shader.uniforms.uTime = windUniforms.uTime;
      shader.uniforms.uWindDir = windUniforms.uWindDir;
      shader.uniforms.uWindSpeed = windUniforms.uWindSpeed;
      shader.vertexShader =
        `uniform float uTime;\nuniform vec2 uWindDir;\nuniform float uWindSpeed;\n` +
        shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 worldPos = modelMatrix * vec4(transformed, 1.0);
         float swayAmt = max(0.0, position.y + 0.5) * (0.04 + uWindSpeed * 0.011);
         float phase = worldPos.x * 0.35 + worldPos.z * 0.28 + uTime * (1.5 + uWindSpeed * 0.14);
         float wave = sin(phase) * 0.65 + cos(phase * 0.55) * 0.35;
         transformed.x += uWindDir.x * wave * swayAmt;
         transformed.z += uWindDir.y * wave * swayAmt;`,
      );
    };
    mat.onBeforeCompile = injectWind;
    treeFoliageMaterials.push(mat);
    disposables.push(mat);
    return mat;
  };

  const canopyMats = [
    makeCanopyMaterial(0x5b8f5a),
    makeCanopyMaterial(0x6fa162),
    makeCanopyMaterial(0x88b060),
    makeCanopyMaterial(0xe3a8b8), // Soft blossom cherry tree accent!
  ];

  // Custom depth material so tree shadows sway in sync with wind
  const canopyDepthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
  });
  canopyDepthMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniforms.uTime;
    shader.uniforms.uWindDir = windUniforms.uWindDir;
    shader.uniforms.uWindSpeed = windUniforms.uWindSpeed;
    shader.vertexShader =
      `uniform float uTime;\nuniform vec2 uWindDir;\nuniform float uWindSpeed;\n` +
      shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vec4 worldPos = modelMatrix * vec4(transformed, 1.0);
       float swayAmt = max(0.0, position.y + 0.5) * (0.04 + uWindSpeed * 0.011);
       float phase = worldPos.x * 0.35 + worldPos.z * 0.28 + uTime * (1.5 + uWindSpeed * 0.14);
       float wave = sin(phase) * 0.65 + cos(phase * 0.55) * 0.35;
       transformed.x += uWindDir.x * wave * swayAmt;
       transformed.z += uWindDir.y * wave * swayAmt;`,
    );
  };
  disposables.push(canopyDepthMat);

  const puffGeo = new THREE.IcosahedronGeometry(1.0, 2);
  // Gently displace vertices so tree foliage reads organic, never geometric spheres
  const puffPos = puffGeo.attributes.position;
  for (let i = 0; i < puffPos.count; i++) {
    const vx = puffPos.getX(i);
    const vy = puffPos.getY(i);
    const vz = puffPos.getZ(i);
    const wobble =
      1 +
      0.13 * Math.sin(vx * 3.7 + vy * 2.5) +
      0.09 * Math.cos(vz * 4.1 - vx * 2.1);
    puffPos.setXYZ(i, vx * wobble, vy * wobble * 0.86, vz * wobble);
  }
  puffGeo.computeVertexNormals();
  disposables.push(puffGeo);

  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.14, 1.1, -0.08),
    new THREE.Vector3(-0.08, 2.3, 0.06),
    new THREE.Vector3(0.02, 3.1, 0),
  ]);
  const trunkGeo = createTaperedTubeGeometry(trunkCurve, 0.34, 0.14, 10, 8);
  disposables.push(trunkGeo);

  const branchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 2.1, 0),
    new THREE.Vector3(0.55, 2.55, 0.2),
    new THREE.Vector3(0.95, 2.85, 0.35),
  ]);
  const branchGeo = createTaperedTubeGeometry(branchCurve, 0.11, 0.05, 6, 6);
  disposables.push(branchGeo);

  const treeGroup = new THREE.Group();
  const treeCount = 18;
  for (let i = 0; i < treeCount; i++) {
    const angle = (i / treeCount) * Math.PI * 2 + 0.18;
    // Leave front-south camera approach more open so meadow view stays inviting
    if (angle > 0.95 && angle < 2.15 && i % 2 === 0) continue;

    const dist = 20.5 + ((i * 7.3) % 11.5);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const y = groundHeightAt(x, z);

    const tree = new THREE.Group();
    tree.position.set(x, y - 0.12, z);
    tree.rotation.y = i * 2.1;
    const scale = 0.85 + ((i * 19) % 10) * 0.055;
    tree.scale.setScalar(scale);

    const trunk = new THREE.Mesh(trunkGeo, assets.darkWoodMaterial);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    tree.add(trunk);

    const br = new THREE.Mesh(branchGeo, assets.darkWoodMaterial);
    br.castShadow = true;
    tree.add(br);

    const mat = i % 5 === 2 ? canopyMats[3] : canopyMats[i % 3];
    const puffs: [number, number, number, number][] = [
      [0, 3.45, 0, 1.55],
      [1.05, 3.05, 0.4, 1.15],
      [-0.95, 3.0, -0.35, 1.18],
      [0.25, 3.15, -0.95, 1.05],
      [-0.2, 4.25, 0.2, 1.02],
    ];
    for (const [px, py, pz, ps] of puffs) {
      const puff = new THREE.Mesh(puffGeo, mat);
      puff.position.set(px, py, pz);
      puff.scale.setScalar(ps);
      puff.castShadow = true;
      puff.receiveShadow = true;
      puff.customDepthMaterial = canopyDepthMat;
      tree.add(puff);
    }

    treeGroup.add(tree);
  }
  scene.add(treeGroup);

  return {
    terrainMesh,
    compassArrow,
    treeFoliageMaterials,
    dispose: () => {
      scene.remove(terrainMesh);
      scene.remove(stoneGroup);
      scene.remove(compassGroup);
      scene.remove(fenceGroup);
      scene.remove(treeGroup);
      disposables.forEach((d) => d.dispose());
    },
  };
}
