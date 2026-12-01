import * as THREE from 'three';
import { AnatomicalLayerId } from '../types/anatomy';
import { createRng, fbm3, smoothstep } from './noise';
import { PassionFruitTextureBundle } from './pbr';

export interface MucilageShaderUniforms {
  uKeyLightDir: { value: THREE.Vector3 };
  uBackLightDir: { value: THREE.Vector3 };
  uTranslucencyBoost: { value: number };
  uSubsurfaceColor: { value: THREE.Color };
}

export interface PulpClusterHandle {
  id: number;
  halfIndex: 0 | 1; // 0 = left, 1 = right
  group: THREE.Group;
  homeParent: THREE.Group;
  homePos: THREE.Vector3;
  homeRot: THREE.Euler;
  dishPos: THREE.Vector3;
  dishRot: THREE.Euler;
  separated: boolean;
  progress: number; // 0 = in cavity, 1 = on watch dish
  hoverMesh: THREE.Mesh;
}

export interface PassionFruitRig {
  root: THREE.Group;
  leftHalfPivot: THREE.Group;
  rightHalfPivot: THREE.Group;
  leftHalfSpinGroup: THREE.Group;
  rightHalfSpinGroup: THREE.Group;
  leftContactShadow: THREE.Mesh;
  rightContactShadow: THREE.Mesh;
  combinedContactShadow: THREE.Mesh;
  pulpClusters: PulpClusterHandle[];
  heroSeedGroup: THREE.Group;
  heroSeedMucilage: THREE.Mesh;
  heroSeedCore: THREE.Mesh;
  watchGlassPos: THREE.Vector3;
  juiceDropletsGroup: THREE.Group;
  dustPoints: THREE.Points;
  hoverRing: THREE.Mesh;
  mucilageUniforms: MucilageShaderUniforms;
  boardWetnessUniform: { value: number };
  pickables: THREE.Object3D[];
  updateOpenState: (
    openProgress: number,
    leftSpin: number,
    rightSpin: number,
    seedIsolatedProgress: number,
    seedSpinTime: number,
    dustTime: number,
    reducedMotion: boolean,
  ) => void;
  setHoverTarget: (pos: THREE.Vector3 | null, radius?: number) => void;
  dispose: () => void;
}

// Shared organic fruit surface radius in local fruit coordinates (1 unit = 10 cm)
// Polar axis is X: -RX = stem/calyx apex, +RX = basal pole
const FRUIT_RX = 0.445;
const FRUIT_RY = 0.398;
const FRUIT_RZ = 0.406;

function fruitOuterPoint(theta: number, phi: number, out: THREE.Vector3): THREE.Vector3 {
  // theta: 0 at -X pole (stem), PI at +X pole (base), PI/2 at equator (x = 0)
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const cosP = Math.cos(phi);
  const sinP = Math.sin(phi);

  const nx = -cosT;
  const ny = sinT * cosP;
  const nz = sinT * sinP;

  // Tricarpellary subtle organic 3-lobe contour + gentle ripeness undulation
  const lobes = Math.sin(phi * 3.0 + 0.4) * 0.014 * Math.pow(sinT, 1.3);
  const slightPear = -0.018 * nx * sinT * sinT;
  const dimpleNoise = (fbm3(nx * 2.6 + 1.1, ny * 2.6 - 0.5, nz * 2.6 + 0.8, 3, 41) - 0.5) * 0.032;
  const fineRipeness = (fbm3(nx * 6.0, ny * 6.0, nz * 6.0, 2, 83) - 0.5) * 0.008;

  // Subtle indentation at the stem apex and basal dimple
  const poleIndent = Math.pow(Math.abs(cosT), 10) * -0.018;

  const radialScale = 1.0 + lobes + slightPear + dimpleNoise + fineRipeness + poleIndent;

  // Tiny natural wave along the equatorial cut line so closed seam feels organic
  const seamBand = Math.exp(-Math.pow((theta - Math.PI * 0.5) * 7.5, 2));
  const seamWave = Math.sin(phi * 4.0 + 0.7) * 0.0055 * seamBand;

  out.set(
    nx * FRUIT_RX * radialScale + seamWave,
    ny * FRUIT_RY * radialScale,
    nz * FRUIT_RZ * radialScale,
  );
  return out;
}

function fruitInnerPoint(theta: number, phi: number, out: THREE.Vector3): THREE.Vector3 {
  fruitOuterPoint(theta, phi, out);
  // Mesocarp thickness ~5.5mm => ~0.185 of radius, thicker near poles, slightly uneven
  const sinT = Math.sin(theta);
  const pithRatio = 0.785 + 0.022 * sinT;
  // Authentic tricarpellary parietal placentation ridges protruding slightly inward
  const ridge = Math.pow(0.5 + 0.5 * Math.cos(phi * 3.0 - 0.3), 6.0) * 0.022 * sinT;
  const scale = pithRatio - ridge;

  // Keep equatorial x aligned at exact cut plane
  const seamBand = Math.exp(-Math.pow((theta - Math.PI * 0.5) * 7.5, 2));
  const seamWave = Math.sin(phi * 4.0 + 0.7) * 0.0055 * seamBand;
  const xWithoutWave = out.x - seamWave;

  out.set(xWithoutWave * scale + seamWave, out.y * scale, out.z * scale);
  return out;
}

function buildExocarpHalfGeometry(side: -1 | 1, segPhi: number, segTheta: number): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();

  // side -1: theta from 0.001 (stem pole) to PI/2 (equator)
  // side +1: theta from PI/2 (equator) to PI - 0.001 (basal pole)
  const tStart = side === -1 ? 0.004 : Math.PI * 0.5;
  const tEnd = side === -1 ? Math.PI * 0.5 : Math.PI - 0.004;

  for (let iy = 0; iy <= segTheta; iy++) {
    const v = iy / segTheta;
    const theta = tStart + (tEnd - tStart) * v;
    for (let ix = 0; ix <= segPhi; ix++) {
      const u = ix / segPhi;
      const phi = u * Math.PI * 2;
      fruitOuterPoint(theta, phi, p);
      positions.push(p.x, p.y, p.z);
      uvs.push(u * 2.0, theta / Math.PI);
    }
  }

  const stride = segPhi + 1;
  for (let iy = 0; iy < segTheta; iy++) {
    for (let ix = 0; ix < segPhi; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildEndocarpHalfGeometry(side: -1 | 1, segPhi: number, segTheta: number): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();

  const tStart = side === -1 ? 0.01 : Math.PI * 0.5;
  const tEnd = side === -1 ? Math.PI * 0.5 : Math.PI - 0.01;

  for (let iy = 0; iy <= segTheta; iy++) {
    const v = iy / segTheta;
    const theta = tStart + (tEnd - tStart) * v;
    for (let ix = 0; ix <= segPhi; ix++) {
      const u = ix / segPhi;
      const phi = u * Math.PI * 2;
      fruitInnerPoint(theta, phi, p);
      positions.push(p.x, p.y, p.z);
      uvs.push(u * 2.0, theta / Math.PI);
    }
  }

  // Reversed winding so normals point inward into the cavity
  const stride = segPhi + 1;
  for (let iy = 0; iy < segTheta; iy++) {
    for (let ix = 0; ix < segPhi; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, d, b);
      indices.push(a, c, d);
    }
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildMesocarpCutRingGeometry(side: -1 | 1, segPhi: number): THREE.BufferGeometry {
  // Annular bevelled cross-section wall bridging exocarp edge to endocarp cavity lip
  const rings = 7;
  const geo = new THREE.BufferGeometry();
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const pOut = new THREE.Vector3();
  const pIn = new THREE.Vector3();
  const pCur = new THREE.Vector3();

  const colOuterRindEdge = new THREE.Color('#e2b144'); // thin yellow-ochre transition
  const colSubRindBlush = new THREE.Color('#eed4b5'); // authentic warm pinkish-cream outer pith
  const colWhitePith = new THREE.Color('#f7f2e6'); // spongy creamy white albedo
  const colInnerMembrane = new THREE.Color('#ebdab8'); // damp inner cavity edge
  const tmpCol = new THREE.Color();

  for (let ir = 0; ir <= rings; ir++) {
    const t = ir / rings; // 0 = outer skin edge, 1 = inner cavity lip
    // Gentle convex pillow profile along the cut face (bulges slightly outward toward the cut plane)
    const bevel = Math.sin(t * Math.PI) * 0.011 * -side;

    // Color gradient across the cut section
    if (t < 0.14) {
      tmpCol.lerpColors(colOuterRindEdge, colSubRindBlush, t / 0.14);
    } else if (t < 0.35) {
      tmpCol.lerpColors(colSubRindBlush, colWhitePith, (t - 0.14) / 0.21);
    } else if (t < 0.85) {
      tmpCol.copy(colWhitePith);
    } else {
      tmpCol.lerpColors(colWhitePith, colInnerMembrane, (t - 0.85) / 0.15);
    }

    for (let ix = 0; ix <= segPhi; ix++) {
      const u = ix / segPhi;
      const phi = u * Math.PI * 2;
      fruitOuterPoint(Math.PI * 0.5, phi, pOut);
      fruitInnerPoint(Math.PI * 0.5, phi, pIn);

      pCur.lerpVectors(pOut, pIn, t);
      pCur.x += bevel;

      positions.push(pCur.x, pCur.y, pCur.z);
      uvs.push(pCur.y * 2.4 + 0.5, pCur.z * 2.4 + 0.5);
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }
  }

  const stride = segPhi + 1;
  for (let ir = 0; ir < rings; ir++) {
    for (let ix = 0; ix < segPhi; ix++) {
      const a = ir * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      if (side === -1) {
        // Cut face faces +X
        indices.push(a, b, d);
        indices.push(a, d, c);
      } else {
        // Cut face faces -X
        indices.push(a, d, b);
        indices.push(a, c, d);
      }
    }
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildArilGeometry(detail = 18): THREE.BufferGeometry {
  // Plump organic teardrop mucilage sac (slightly flattened ovoid with tapered funiculus base)
  const geo = new THREE.SphereGeometry(0.056, detail, Math.max(10, Math.round(detail * 0.75)));
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Elongate along Y (teardrop), slightly flatten Z
    const yn = y / 0.056; // -1..1
    const taper = 1.0 - smoothstep(-1.0, 1.0, -yn) * 0.28;
    const bulge = 1.0 + Math.sin((yn + 0.25) * Math.PI * 0.5) * 0.14;
    const n = (fbm3(x * 26 + 2.1, y * 26, z * 26 - 1.3, 2, 19) - 0.5) * 0.14;

    x = x * 0.92 * taper * bulge * (1 + n);
    y = y * 1.32 * (1 + n * 0.6);
    z = z * 0.74 * taper * bulge * (1 + n);

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildSeedGeometry(detail = 16): THREE.BufferGeometry {
  // Authentic Passiflora edulis seed: flattened heart-ovate with pointed micropylar beak & rim
  const geo = new THREE.SphereGeometry(0.032, detail, Math.max(10, Math.round(detail * 0.75)));
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const yn = y / 0.032; // -1 (beak) to +1 (rounded crown)
    // Pointed bottom micropylar tip, broader rounded top
    const widthProfile = 0.68 + 0.34 * smoothstep(-1.0, 0.45, yn) - 0.08 * smoothstep(0.55, 1.0, yn);
    // Subtle tri-dentate notch at top crown (botanical trait of Passiflora seeds)
    const crownFlatten = smoothstep(0.6, 1.0, yn) * 0.08;
    const thickness = 0.42 * (1.0 - Math.pow(Math.abs(yn), 2.4) * 0.45);
    // Subtle foveolate macro-pitting on hero detail
    const pit =
      detail >= 24
        ? (fbm3(x * 95 + 3.0, y * 95, z * 95, 2, 97) - 0.5) * 0.0022
        : 0;

    x = x * widthProfile * 0.92 + pit;
    y = y * (1.28 - crownFlatten) + pit * 0.5;
    z = z * thickness + (z >= 0 ? pit : -pit);

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildStemAndCalyx(
  stemMat: THREE.Material,
  calyxMat: THREE.Material,
  layerId: AnatomicalLayerId,
): THREE.Group {
  const group = new THREE.Group();

  // Curved woody peduncle (tapered tube along organic CatmullRomCurve3)
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.05, 0.015, 0.008),
    new THREE.Vector3(-0.115, 0.048, 0.024),
    new THREE.Vector3(-0.165, 0.072, 0.014),
  ]);
  const tubeGeo = new THREE.TubeGeometry(curve, 16, 0.022, 10, false);
  const pos = tubeGeo.attributes.position;
  const center = new THREE.Vector3();
  const vtx = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const ringIdx = Math.floor(i / 11);
    const t = Math.min(1, ringIdx / 16);
    curve.getPointAt(t, center);
    vtx.fromBufferAttribute(pos, i).sub(center);
    // Flared base receptacle tapering toward cut stem end
    const radiusScale = 1.45 * Math.pow(1 - t, 1.6) + 0.65;
    vtx.multiplyScalar(radiusScale).add(center);
    pos.setXYZ(i, vtx.x, vtx.y, vtx.z);
  }
  tubeGeo.computeVertexNormals();
  const stemMesh = new THREE.Mesh(tubeGeo, stemMat);
  stemMesh.castShadow = true;
  stemMesh.receiveShadow = true;
  stemMesh.userData.layerId = layerId;
  group.add(stemMesh);

  // 5 curled dried papery calyx sepals radiating around stem base
  for (let s = 0; s < 5; s++) {
    const angle = (s / 5) * Math.PI * 2 + 0.25;
    const sepalShape = new THREE.Shape();
    sepalShape.moveTo(0, -0.022);
    sepalShape.quadraticCurveTo(0.045, -0.032, 0.088, -0.012);
    sepalShape.quadraticCurveTo(0.112, 0, 0.088, 0.014);
    sepalShape.quadraticCurveTo(0.045, 0.032, 0, 0.022);
    sepalShape.closePath();

    const sepalGeo = new THREE.ExtrudeGeometry(sepalShape, {
      depth: 0.006,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 2,
      curveSegments: 8,
    });
    // Curve sepal outward to hug the fruit shoulder and curl gently at tip
    const sp = sepalGeo.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const sx = sp.getX(i);
      const sy = sp.getY(i);
      const sz = sp.getZ(i);
      const curl = Math.pow(sx / 0.11, 2) * 0.032 - Math.pow(sx / 0.11, 3) * 0.016;
      sp.setXYZ(i, sx, sy, sz + curl);
    }
    sepalGeo.computeVertexNormals();

    const sepal = new THREE.Mesh(sepalGeo, calyxMat);
    sepal.rotation.x = angle;
    sepal.rotation.y = Math.PI * 0.5 - 0.18;
    sepal.position.set(-0.006, Math.cos(angle) * 0.018, Math.sin(angle) * 0.018);
    sepal.castShadow = true;
    sepal.receiveShadow = true;
    sepal.userData.layerId = layerId;
    group.add(sepal);
  }

  return group;
}

function buildCuttingBoard(
  woodMat: THREE.MeshStandardMaterial,
  grooveMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const boardGroup = new THREE.Group();
  const w = 3.45;
  const d = 2.35;
  const h = 0.2;
  const r = 0.14;

  const shape = new THREE.Shape();
  const hw = w * 0.5;
  const hd = d * 0.5;
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h - 0.036,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.022,
    bevelSegments: 4,
    curveSegments: 14,
  });
  geo.rotateX(-Math.PI / 2);

  // Align top face precisely to y = 0 so fruit & props sit flush at y = 0
  geo.computeBoundingBox();
  const maxY = geo.boundingBox ? geo.boundingBox.max.y : h;
  geo.translate(0, -maxY, 0);

  // Planar world-meter UV mapping so wood grain runs naturally across the board
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, (x + hw) / w, (z + hd) / d);
  }
  uv.needsUpdate = true;

  const boardMesh = new THREE.Mesh(geo, woodMat);
  boardMesh.castShadow = true;
  boardMesh.receiveShadow = true;
  boardGroup.add(boardMesh);

  // Subtle recessed juice groove frame around the top perimeter (clean laboratory cutting board detail)
  const grooveInset = 0.18;
  const gw = w - grooveInset * 2;
  const gd = d - grooveInset * 2;
  const groovePts = [
    new THREE.Vector3(-gw * 0.5, 0.001, -gd * 0.5),
    new THREE.Vector3(gw * 0.5, 0.001, -gd * 0.5),
    new THREE.Vector3(gw * 0.5, 0.001, gd * 0.5),
    new THREE.Vector3(-gw * 0.5, 0.001, gd * 0.5),
  ];
  // Build 4 beveled groove rails slightly darkened to simulate routed recessed channel
  for (let i = 0; i < 4; i++) {
    const a = groovePts[i];
    const b = groovePts[(i + 1) % 4];
    const len = a.distanceTo(b);
    const barGeo = new THREE.BoxGeometry(len, 0.004, 0.022);
    const bar = new THREE.Mesh(barGeo, grooveMat);
    bar.position.lerpVectors(a, b, 0.5);
    if (i === 1 || i === 3) {
      bar.rotation.y = Math.PI * 0.5;
    }
    bar.receiveShadow = true;
    boardGroup.add(bar);
  }

  return boardGroup;
}

function buildWatchGlass(glassMat: THREE.MeshPhysicalMaterial): THREE.Group {
  const group = new THREE.Group();
  // Shallow laboratory borosilicate watch-glass dish
  const pts: THREE.Vector2[] = [];
  const radius = 0.37;
  const rimH = 0.056;
  const thickness = 0.011;

  // Outer underside curve from center to rim
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const r = t * radius;
    const y = Math.pow(t, 2.2) * rimH;
    pts.push(new THREE.Vector2(r, y));
  }
  // Rounded rim lip
  pts.push(new THREE.Vector2(radius + 0.005, rimH + thickness * 0.5));
  // Inner concave curve back to center
  for (let i = 14; i >= 0; i--) {
    const t = i / 14;
    const r = t * (radius - 0.006);
    const y = Math.pow(t, 2.2) * rimH + thickness;
    pts.push(new THREE.Vector2(r, y));
  }

  const geo = new THREE.LatheGeometry(pts, 44);
  const dish = new THREE.Mesh(geo, glassMat);
  dish.renderOrder = 4;
  dish.userData.noAO = true;
  dish.receiveShadow = false;
  dish.castShadow = false;
  group.add(dish);

  // Subtle specular frosted rim highlight ring
  const rimGeo = new THREE.TorusGeometry(radius, 0.004, 10, 48);
  rimGeo.rotateX(Math.PI / 2);
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: 0xeaf2f4,
    roughness: 0.14,
    metalness: 0.0,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.position.y = rimH + thickness * 0.5;
  rim.renderOrder = 5;
  rim.userData.noAO = true;
  group.add(rim);

  return group;
}

function createMucilageMaterial(
  uniforms: MucilageShaderUniforms,
  opacity = 0.72,
): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#f4a61a'),
    emissive: new THREE.Color('#421c00'),
    emissiveIntensity: 0.16,
    roughness: 0.07,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    iridescence: 0.18,
    iridescenceIOR: 1.36,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uKeyLightDir = uniforms.uKeyLightDir;
    shader.uniforms.uBackLightDir = uniforms.uBackLightDir;
    shader.uniforms.uTranslucencyBoost = uniforms.uTranslucencyBoost;
    shader.uniforms.uSubsurfaceColor = uniforms.uSubsurfaceColor;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vWorldPosMucilage;
         varying vec3 vWorldNormalMucilage;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vec4 mWorldPos = vec4(transformed, 1.0);
         #ifdef USE_INSTANCING
           mWorldPos = instanceMatrix * mWorldPos;
         #endif
         mWorldPos = modelMatrix * mWorldPos;
         vWorldPosMucilage = mWorldPos.xyz;
         vec3 mNormal = objectNormal;
         #ifdef USE_INSTANCING
           mNormal = mat3(instanceMatrix) * mNormal;
         #endif
         vWorldNormalMucilage = normalize(mat3(modelMatrix) * mNormal);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform vec3 uKeyLightDir;
         uniform vec3 uBackLightDir;
         uniform float uTranslucencyBoost;
         uniform vec3 uSubsurfaceColor;
         varying vec3 vWorldPosMucilage;
         varying vec3 vWorldNormalMucilage;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `vec3 viewDirW = normalize(cameraPosition - vWorldPosMucilage);
         vec3 normW = normalize(vWorldNormalMucilage);
         float ndotv = clamp(dot(normW, viewDirW), 0.0, 1.0);
         float fresnel = pow(1.0 - ndotv, 2.6);

         // Approximate refraction & forward subsurface scattering through amber mucilage
         float backScatter = pow(clamp(dot(viewDirW, -normalize(uBackLightDir) + normW * 0.45), 0.0, 1.0), 2.4);
         float keyScatter = pow(clamp(dot(viewDirW, -normalize(uKeyLightDir) + normW * 0.42), 0.0, 1.0), 2.8);
         float thinRim = (0.35 + 0.65 * fresnel);

         vec3 sssGlow = uSubsurfaceColor * (backScatter * 1.45 * uTranslucencyBoost + keyScatter * 0.42) * thinRim;
         // Subtle internal caustics glint at grazing edges
         vec3 rimSpec = vec3(1.0, 0.88, 0.56) * fresnel * (0.22 + 0.25 * uTranslucencyBoost);
         gl_FragColor.rgb += sssGlow + rimSpec;
         // Center stays more transparent so dark pitted seed inside reads clearly; edges thicken optically
         gl_FragColor.a = clamp(gl_FragColor.a * (0.76 + 0.42 * fresnel + 0.12 * backScatter * uTranslucencyBoost), 0.42, 0.94);
         #include <dithering_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => `passion-mucilage-v1-${opacity.toFixed(2)}`;
  return mat;
}

export function createPassionFruitRig(
  textures: PassionFruitTextureBundle,
  highDetail: boolean,
): PassionFruitRig {
  const root = new THREE.Group();
  const rng = createRng(202611);
  const disposables: { dispose: () => void }[] = [];
  const pickables: THREE.Object3D[] = [];

  const mucilageUniforms: MucilageShaderUniforms = {
    uKeyLightDir: { value: new THREE.Vector3(0.5, 0.72, 0.48).normalize() },
    uBackLightDir: { value: new THREE.Vector3(-0.3, 0.55, -0.78).normalize() },
    uTranslucencyBoost: { value: 0.75 },
    uSubsurfaceColor: { value: new THREE.Color('#ffaa1c') },
  };
  const boardWetnessUniform = { value: 0.0 };

  // === MATERIALS ===
  const exocarpMat = new THREE.MeshPhysicalMaterial({
    map: textures.exocarp.map,
    normalMap: textures.exocarp.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: textures.exocarp.roughnessMap,
    roughness: 0.92,
    metalness: 0.0,
    clearcoat: 0.16,
    clearcoatRoughness: 0.48,
    envMapIntensity: 0.85,
  });
  disposables.push(exocarpMat);

  const mesocarpMat = new THREE.MeshStandardMaterial({
    map: textures.mesocarp.map,
    normalMap: textures.mesocarp.normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: textures.mesocarp.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    vertexColors: true,
    envMapIntensity: 0.45,
  });
  disposables.push(mesocarpMat);

  const endocarpMat = new THREE.MeshPhysicalMaterial({
    map: textures.endocarp.map,
    normalMap: textures.endocarp.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: textures.endocarp.roughnessMap,
    roughness: 0.85,
    metalness: 0.0,
    clearcoat: 0.32,
    clearcoatRoughness: 0.25,
    envMapIntensity: 0.7,
  });
  disposables.push(endocarpMat);

  const seedMat = new THREE.MeshPhysicalMaterial({
    map: textures.seed.map,
    normalMap: textures.seed.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: textures.seed.roughnessMap,
    roughness: 0.65,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.35,
  });
  disposables.push(seedMat);

  const arilInstancedMat = createMucilageMaterial(mucilageUniforms, 0.70);
  const arilClusterMat = createMucilageMaterial(mucilageUniforms, 0.74);
  const heroArilMat = createMucilageMaterial(mucilageUniforms, 0.66);
  disposables.push(arilInstancedMat, arilClusterMat, heroArilMat);

  const juiceBedMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#de820b'),
    emissive: new THREE.Color('#3b1600'),
    emissiveIntensity: 0.12,
    roughness: 0.05,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    transparent: true,
    opacity: 0.82,
  });
  disposables.push(juiceBedMat);

  const funiculusMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#efe4c4'),
    roughness: 0.55,
    metalness: 0.0,
    transparent: true,
    opacity: 0.72,
  });
  disposables.push(funiculusMat);

  const stemMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#6f5e39'),
    roughness: 0.88,
    metalness: 0.0,
    normalMap: textures.woodBoard.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
  });
  const calyxMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#897447'),
    roughness: 0.92,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  disposables.push(stemMat, calyxMat);

  // Light wood cutting board with subtle dynamic moisture darkening around fruit cut
  const woodBoardMat = new THREE.MeshStandardMaterial({
    map: textures.woodBoard.map,
    normalMap: textures.woodBoard.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: textures.woodBoard.roughnessMap,
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.65,
  });
  woodBoardMat.onBeforeCompile = (shader) => {
    shader.uniforms.uBoardWetness = boardWetnessUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBoardWorldPos;')
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvBoardWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uBoardWetness;\nvarying vec3 vBoardWorldPos;',
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float wetDist = length((vBoardWorldPos.xz - vec2(-0.18, -0.02)) * vec2(1.0, 1.35));
         float wetPatch = smoothstep(0.62, 0.14, wetDist) * uBoardWetness * step(-0.02, vBoardWorldPos.y);
         diffuseColor.rgb *= mix(1.0, 0.74, wetPatch);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         float wetDistR = length((vBoardWorldPos.xz - vec2(-0.18, -0.02)) * vec2(1.0, 1.35));
         float wetPatchR = smoothstep(0.62, 0.14, wetDistR) * uBoardWetness * step(-0.02, vBoardWorldPos.y);
         roughnessFactor = mix(roughnessFactor, 0.24, wetPatchR);`,
      );
  };
  woodBoardMat.customProgramCacheKey = () => 'light-oak-board-wet-v1';
  disposables.push(woodBoardMat);

  const woodGrooveMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#a48b67'),
    roughness: 0.82,
    metalness: 0.0,
  });
  disposables.push(woodGrooveMat);

  const benchtopMat = new THREE.MeshStandardMaterial({
    map: textures.benchtop.map,
    normalMap: textures.benchtop.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: textures.benchtop.roughnessMap,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.45,
  });
  disposables.push(benchtopMat);

  const watchGlassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e8f1f2'),
    roughness: 0.06,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    iridescence: 0.24,
    iridescenceIOR: 1.48,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposables.push(watchGlassMat);

  // === LABORATORY BENCHTOP & PROPS ===
  const benchGeo = new THREE.PlaneGeometry(24, 24);
  benchGeo.rotateX(-Math.PI / 2);
  const benchMesh = new THREE.Mesh(benchGeo, benchtopMat);
  benchMesh.position.y = -0.205;
  benchMesh.receiveShadow = true;
  root.add(benchMesh);
  disposables.push(benchGeo);

  // Soft board contact shadow on the stone benchtop
  const contactShadowMatBase = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  disposables.push(contactShadowMatBase);

  const boardShadowGeo = new THREE.PlaneGeometry(4.1, 2.95);
  boardShadowGeo.rotateX(-Math.PI / 2);
  const boardShadow = new THREE.Mesh(boardShadowGeo, contactShadowMatBase);
  boardShadow.position.set(0, -0.201, 0.04);
  boardShadow.userData.noAO = true;
  root.add(boardShadow);
  disposables.push(boardShadowGeo);

  // Light wood cutting board (top surface at y = 0)
  const cuttingBoard = buildCuttingBoard(woodBoardMat, woodGrooveMat);
  root.add(cuttingBoard);

  // Calibrated millimeter laboratory scale bar on front-left of cutting board
  const rulerGeo = new THREE.BoxGeometry(1.5, 0.016, 0.26);
  const rulerEdgeMat = new THREE.MeshStandardMaterial({
    color: 0xb5afa5,
    roughness: 0.35,
    metalness: 0.78,
  });
  const rulerTopMat = new THREE.MeshStandardMaterial({
    map: textures.scaleRulerMap,
    roughness: 0.36,
    metalness: 0.62,
  });
  const rulerMesh = new THREE.Mesh(rulerGeo, [
    rulerEdgeMat,
    rulerEdgeMat,
    rulerTopMat,
    rulerEdgeMat,
    rulerEdgeMat,
    rulerEdgeMat,
  ]);
  rulerMesh.position.set(-0.68, 0.008, 0.86);
  rulerMesh.rotation.y = 0.03;
  rulerMesh.castShadow = true;
  rulerMesh.receiveShadow = true;
  root.add(rulerMesh);
  disposables.push(rulerGeo, rulerEdgeMat, rulerTopMat);

  // Borosilicate laboratory watch glass on right-front of cutting board
  const watchGlassPos = new THREE.Vector3(1.12, 0.002, 0.48);
  const watchGlass = buildWatchGlass(watchGlassMat);
  watchGlass.position.copy(watchGlassPos);
  root.add(watchGlass);

  const dishShadowGeo = new THREE.PlaneGeometry(0.84, 0.84);
  dishShadowGeo.rotateX(-Math.PI / 2);
  const dishShadowMat = contactShadowMatBase.clone();
  dishShadowMat.opacity = 0.24;
  const dishShadow = new THREE.Mesh(dishShadowGeo, dishShadowMat);
  dishShadow.position.set(watchGlassPos.x, 0.001, watchGlassPos.z);
  dishShadow.userData.noAO = true;
  root.add(dishShadow);
  disposables.push(dishShadowGeo, dishShadowMat);

  // === PASSION FRUIT ANATOMY (LEFT & RIGHT HALVES) ===
  const segPhi = highDetail ? 56 : 40;
  const segTheta = highDetail ? 28 : 20;

  const arilGeo = buildArilGeometry(highDetail ? 16 : 12);
  const seedGeo = buildSeedGeometry(highDetail ? 14 : 10);
  const heroSeedGeo = buildSeedGeometry(highDetail ? 28 : 20);
  const heroArilGeo = buildArilGeometry(highDetail ? 24 : 18);
  disposables.push(arilGeo, seedGeo, heroSeedGeo, heroArilGeo);

  const pulpClusters: PulpClusterHandle[] = [];

  // Watch-dish landing positions for the 6 separable clusters
  const dishSlots: THREE.Vector3[] = [
    new THREE.Vector3(watchGlassPos.x - 0.13, 0.055, watchGlassPos.z - 0.10),
    new THREE.Vector3(watchGlassPos.x + 0.12, 0.055, watchGlassPos.z - 0.09),
    new THREE.Vector3(watchGlassPos.x - 0.14, 0.055, watchGlassPos.z + 0.11),
    new THREE.Vector3(watchGlassPos.x + 0.13, 0.055, watchGlassPos.z + 0.10),
    new THREE.Vector3(watchGlassPos.x + 0.0, 0.050, watchGlassPos.z - 0.16),
    new THREE.Vector3(watchGlassPos.x + 0.0, 0.052, watchGlassPos.z + 0.16),
  ];

  let clusterCounter = 0;

  function buildFruitHalf(side: -1 | 1): {
    pivot: THREE.Group;
    spinGroup: THREE.Group;
  } {
    const pivot = new THREE.Group();
    const spinGroup = new THREE.Group();
    pivot.add(spinGroup);

    // 1. Exocarp shell
    const exoGeo = buildExocarpHalfGeometry(side, segPhi, segTheta);
    const exoMesh = new THREE.Mesh(exoGeo, exocarpMat);
    exoMesh.castShadow = true;
    exoMesh.receiveShadow = true;
    exoMesh.userData.layerId = 'exocarpo' as AnatomicalLayerId;
    exoMesh.userData.halfSide = side;
    spinGroup.add(exoMesh);
    pickables.push(exoMesh);
    disposables.push(exoGeo);

    // 2. Mesocarp white spongy cross-section wall
    const mesoGeo = buildMesocarpCutRingGeometry(side, segPhi);
    const mesoMesh = new THREE.Mesh(mesoGeo, mesocarpMat);
    mesoMesh.castShadow = true;
    mesoMesh.receiveShadow = true;
    mesoMesh.userData.layerId = 'mesocarpo' as AnatomicalLayerId;
    mesoMesh.userData.halfSide = side;
    spinGroup.add(mesoMesh);
    pickables.push(mesoMesh);
    disposables.push(mesoGeo);

    // 3. Endocarp inner cavity lining
    const endoGeo = buildEndocarpHalfGeometry(side, segPhi, segTheta);
    const endoMesh = new THREE.Mesh(endoGeo, endocarpMat);
    endoMesh.receiveShadow = true;
    endoMesh.userData.layerId = 'endocarpo' as AnatomicalLayerId;
    endoMesh.userData.halfSide = side;
    spinGroup.add(endoMesh);
    pickables.push(endoMesh);
    disposables.push(endoGeo);

    // 4. Stem peduncle + calyx on left half (-X pole), small basal scar on right half (+X pole)
    if (side === -1) {
      const stemGroup = buildStemAndCalyx(stemMat, calyxMat, 'pedunculo');
      stemGroup.position.set(-FRUIT_RX * 0.96, 0.005, 0);
      spinGroup.add(stemGroup);
      stemGroup.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          child.userData.halfSide = side;
          pickables.push(child);
        }
      });
    } else {
      const scarGeo = new THREE.CylinderGeometry(0.026, 0.036, 0.014, 12);
      scarGeo.rotateZ(Math.PI / 2);
      const scarMesh = new THREE.Mesh(scarGeo, stemMat);
      scarMesh.position.set(FRUIT_RX * 0.975, 0, 0);
      scarMesh.userData.layerId = 'exocarpo' as AnatomicalLayerId;
      scarMesh.userData.halfSide = side;
      spinGroup.add(scarMesh);
      disposables.push(scarGeo);
    }

    // 5. Glistening golden juice bed nestled cleanly inside the cavity behind the cut plane
    const poolGeo = new THREE.SphereGeometry(0.285, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5);
    if (side === -1) {
      poolGeo.rotateZ(-Math.PI / 2);
    } else {
      poolGeo.rotateZ(Math.PI / 2);
    }
    poolGeo.scale(0.42, 0.94, 0.94);
    const poolMesh = new THREE.Mesh(poolGeo, juiceBedMat);
    poolMesh.position.set(side * 0.21, 0, 0);
    poolMesh.renderOrder = 1;
    poolMesh.userData.layerId = 'arilo' as AnatomicalLayerId;
    poolMesh.userData.halfSide = side;
    spinGroup.add(poolMesh);
    disposables.push(poolGeo);

    // 6. Generate packed aril + nested seed positions inside the inner cavity
    const fixedTransforms: { pos: THREE.Vector3; rot: THREE.Euler; scale: number; tint: THREE.Color }[] = [];
    const fixedCount = highDetail ? 42 : 30;
    const amberPalette = [
      new THREE.Color('#f7b224'),
      new THREE.Color('#ed9511'),
      new THREE.Color('#f9be34'),
      new THREE.Color('#df8409'),
    ];

    for (let i = 0; i < fixedCount; i++) {
      // Golden-angle Fibonacci spiral packing inside the open hemispherical cavity
      const frac = (i + 0.5) / fixedCount;
      const radial = Math.sqrt(frac) * 0.235;
      const angle = i * 2.399963 + (side === 1 ? 1.1 : 0);
      const y = Math.cos(angle) * radial;
      const z = Math.sin(angle) * radial;

      // Depth inside the cavity (tucked behind x = 0 so nothing protrudes when closed)
      const shellDepth = Math.sqrt(Math.max(0.01, 0.285 * 0.285 - radial * radial));
      const depthLayer = 0.16 + rng() * 0.62;
      const x = side * (0.068 + shellDepth * depthLayer * 0.62);

      const pos = new THREE.Vector3(x, y, z);
      const rot = new THREE.Euler(
        (rng() - 0.5) * 1.6,
        (rng() - 0.5) * 1.6,
        Math.atan2(y, z) + (rng() - 0.5) * 0.8,
      );
      const scale = 0.84 + rng() * 0.34;
      const tint = amberPalette[Math.floor(rng() * amberPalette.length)];
      fixedTransforms.push({ pos, rot, scale, tint });
    }

    // Fixed seeds (opaque, rendered first)
    const seedInst = new THREE.InstancedMesh(seedGeo, seedMat, fixedTransforms.length);
    seedInst.renderOrder = 1;
    seedInst.userData.layerId = 'semente' as AnatomicalLayerId;
    seedInst.userData.halfSide = side;

    // Fixed translucent mucilage arils (rendered second over seeds)
    const arilInst = new THREE.InstancedMesh(arilGeo, arilInstancedMat, fixedTransforms.length);
    arilInst.renderOrder = 2;
    arilInst.userData.noAO = true;
    arilInst.userData.layerId = 'arilo' as AnatomicalLayerId;
    arilInst.userData.halfSide = side;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < fixedTransforms.length; i++) {
      const item = fixedTransforms[i];
      dummy.position.copy(item.pos);
      dummy.rotation.copy(item.rot);
      dummy.scale.setScalar(item.scale);
      dummy.updateMatrix();
      arilInst.setMatrixAt(i, dummy.matrix);
      arilInst.setColorAt(i, item.tint);

      // Nested seed slightly centered inside the aril
      dummy.scale.setScalar(item.scale * 0.94);
      dummy.updateMatrix();
      seedInst.setMatrixAt(i, dummy.matrix);
    }
    arilInst.instanceMatrix.needsUpdate = true;
    if (arilInst.instanceColor) arilInst.instanceColor.needsUpdate = true;
    seedInst.instanceMatrix.needsUpdate = true;
    arilInst.computeBoundingSphere();
    seedInst.computeBoundingSphere();

    spinGroup.add(seedInst);
    spinGroup.add(arilInst);
    pickables.push(arilInst);

    // 7. Delicate white placental funiculi filaments anchoring peripheral sacs
    for (let f = 0; f < 9; f++) {
      const a = (f / 9) * Math.PI * 2 + (side === 1 ? 0.35 : 0);
      const rEdge = 0.29;
      const p0 = new THREE.Vector3(side * 0.14, Math.cos(a) * rEdge, Math.sin(a) * rEdge);
      const p1 = new THREE.Vector3(side * 0.10, Math.cos(a) * 0.20, Math.sin(a) * 0.20);
      const fCurve = new THREE.LineCurve3(p0, p1);
      const fGeo = new THREE.TubeGeometry(fCurve, 4, 0.0055, 5, false);
      const fMesh = new THREE.Mesh(fGeo, funiculusMat);
      fMesh.userData.layerId = 'endocarpo' as AnatomicalLayerId;
      spinGroup.add(fMesh);
      disposables.push(fGeo);
    }

    // 8. 3 Interactive Separable Pulp Clusters perched near the exposed cut face of each half
    const clusterOffsets: [number, number, number][] = [
      [side * 0.082, 0.115, 0.075],
      [side * 0.08, -0.105, 0.095],
      [side * 0.084, 0.012, -0.125],
    ];

    clusterOffsets.forEach(([cx, cy, cz]) => {
      const cGroup = new THREE.Group();
      const homePos = new THREE.Vector3(cx, cy, cz);
      const homeRot = new THREE.Euler(0, 0, 0);
      cGroup.position.copy(homePos);

      // Each separable portion is a natural clump of 4 translucent arils + 4 embedded dark wet seeds
      const subOffsets: [number, number, number, number][] = [
        [0, 0, 0, 1.05],
        [side * 0.012, 0.052, 0.028, 0.94],
        [-side * 0.008, -0.048, 0.036, 0.92],
        [side * 0.015, 0.012, -0.052, 0.88],
      ];

      subOffsets.forEach(([ox, oy, oz, sc], sIdx) => {
        const rx = (sIdx * 1.1 + clusterCounter * 0.7) % Math.PI;
        const ry = (sIdx * 1.7 + side) % Math.PI;
        const rz = (sIdx * 0.9) % Math.PI;

        const seedMesh = new THREE.Mesh(seedGeo, seedMat);
        seedMesh.position.set(ox, oy, oz);
        seedMesh.rotation.set(rx, ry, rz);
        seedMesh.scale.setScalar(sc * 0.96);
        seedMesh.renderOrder = 1;
        seedMesh.castShadow = true;
        seedMesh.userData.clusterId = clusterCounter;
        seedMesh.userData.layerId = 'semente' as AnatomicalLayerId;
        cGroup.add(seedMesh);

        const arilMesh = new THREE.Mesh(arilGeo, arilClusterMat);
        arilMesh.position.set(ox, oy, oz);
        arilMesh.rotation.set(rx, ry, rz);
        arilMesh.scale.setScalar(sc);
        arilMesh.renderOrder = 2;
        arilMesh.userData.noAO = true;
        arilMesh.userData.clusterId = clusterCounter;
        arilMesh.userData.layerId = 'arilo' as AnatomicalLayerId;
        cGroup.add(arilMesh);
      });

      // Simplified invisible sphere collider for snappy raycast picking
      const hitGeo = new THREE.SphereGeometry(0.11, 10, 8);
      const hitMat = new THREE.MeshBasicMaterial({ visible: false });
      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.userData.clusterId = clusterCounter;
      hitMesh.userData.layerId = 'arilo' as AnatomicalLayerId;
      hitMesh.userData.halfSide = side;
      cGroup.add(hitMesh);
      pickables.push(hitMesh);
      disposables.push(hitGeo, hitMat);

      spinGroup.add(cGroup);

      const slot = dishSlots[clusterCounter % dishSlots.length];
      pulpClusters.push({
        id: clusterCounter,
        halfIndex: side === -1 ? 0 : 1,
        group: cGroup,
        homeParent: spinGroup,
        homePos,
        homeRot,
        dishPos: slot.clone(),
        dishRot: new THREE.Euler(0.35 + clusterCounter * 0.4, clusterCounter * 0.9, 0.25),
        separated: false,
        progress: 0,
        hoverMesh: hitMesh,
      });

      clusterCounter++;
    });

    return { pivot, spinGroup };
  }

  const leftBuilt = buildFruitHalf(-1);
  const rightBuilt = buildFruitHalf(1);

  const leftHalfPivot = leftBuilt.pivot;
  const rightHalfPivot = rightBuilt.pivot;
  const leftHalfSpinGroup = leftBuilt.spinGroup;
  const rightHalfSpinGroup = rightBuilt.spinGroup;

  root.add(leftHalfPivot);
  root.add(rightHalfPivot);

  // Contact shadows under closed fruit & opened halves (anchored flush on top of wood board)
  const fruitShadowGeo = new THREE.PlaneGeometry(0.95, 0.95);
  fruitShadowGeo.rotateX(-Math.PI / 2);

  const combinedShadowMat = contactShadowMatBase.clone();
  combinedShadowMat.opacity = 0.46;
  const combinedContactShadow = new THREE.Mesh(fruitShadowGeo, combinedShadowMat);
  combinedContactShadow.position.set(-0.18, 0.002, -0.02);
  combinedContactShadow.scale.set(1.25, 1, 0.92);
  combinedContactShadow.userData.noAO = true;
  root.add(combinedContactShadow);

  const leftShadowMat = contactShadowMatBase.clone();
  leftShadowMat.opacity = 0.0;
  const leftContactShadow = new THREE.Mesh(fruitShadowGeo, leftShadowMat);
  leftContactShadow.position.set(-0.62, 0.002, 0.06);
  leftContactShadow.userData.noAO = true;
  root.add(leftContactShadow);

  const rightShadowMat = contactShadowMatBase.clone();
  rightShadowMat.opacity = 0.0;
  const rightContactShadow = new THREE.Mesh(fruitShadowGeo, rightShadowMat);
  rightContactShadow.position.set(0.32, 0.002, -0.10);
  rightContactShadow.userData.noAO = true;
  root.add(rightContactShadow);
  disposables.push(fruitShadowGeo, combinedShadowMat, leftShadowMat, rightShadowMat);

  // === HERO ISOLATABLE SEED SPECIMEN (MACRO INSPECTION) ===
  const heroSeedGroup = new THREE.Group();
  heroSeedGroup.visible = false;

  const heroSeedCore = new THREE.Mesh(heroSeedGeo, seedMat);
  heroSeedCore.scale.setScalar(1.55); // Slight scientific presentation clarity (~1.5x subtle macro scale when isolated)
  heroSeedCore.castShadow = true;
  heroSeedCore.receiveShadow = true;
  heroSeedCore.renderOrder = 1;
  heroSeedCore.userData.layerId = 'semente' as AnatomicalLayerId;
  heroSeedCore.userData.isHeroSeed = true;
  heroSeedGroup.add(heroSeedCore);
  pickables.push(heroSeedCore);

  const heroSeedMucilage = new THREE.Mesh(heroArilGeo, heroArilMat);
  heroSeedMucilage.scale.setScalar(1.58);
  heroSeedMucilage.renderOrder = 3;
  heroSeedMucilage.userData.noAO = true;
  heroSeedMucilage.userData.layerId = 'arilo' as AnatomicalLayerId;
  heroSeedMucilage.userData.isHeroSeed = true;
  heroSeedGroup.add(heroSeedMucilage);

  root.add(heroSeedGroup);

  // === GLISTENING AMBER JUICE DROPLETS ON THE OAK BOARD ===
  const juiceDropletsGroup = new THREE.Group();
  const dropGeo = new THREE.SphereGeometry(0.022, 12, 10);
  dropGeo.scale(1.0, 0.36, 1.0);
  const dropCoords: [number, number, number][] = [
    [-0.14, 0.24, 1.1],
    [-0.02, 0.34, 0.72],
    [0.18, 0.29, 0.85],
    [-0.28, -0.31, 0.65],
    [0.06, -0.24, 1.25],
    [0.42, 0.26, 0.6],
    [0.86, 0.34, 0.55],
    [-0.48, 0.38, 0.78],
  ];
  dropCoords.forEach(([dx, dz, sc]) => {
    const drop = new THREE.Mesh(dropGeo, juiceBedMat);
    drop.position.set(dx, 0.005 * sc, dz);
    drop.scale.setScalar(sc);
    drop.userData.noAO = true;
    juiceDropletsGroup.add(drop);
  });
  root.add(juiceDropletsGroup);
  disposables.push(dropGeo);

  // === SUBTLE HOVER SELECTION RING ===
  const hoverRingGeo = new THREE.RingGeometry(0.095, 0.115, 32);
  const hoverRingMat = new THREE.MeshBasicMaterial({
    color: 0xf7c552,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthTest: false,
  });
  const hoverRing = new THREE.Mesh(hoverRingGeo, hoverRingMat);
  hoverRing.visible = false;
  hoverRing.renderOrder = 10;
  hoverRing.userData.noAO = true;
  root.add(hoverRing);
  disposables.push(hoverRingGeo, hoverRingMat);

  // === SUBTLE ATMOSPHERIC LABORATORY DUST MOTES ===
  const dustCount = highDetail ? 90 : 45;
  const dustPos = new Float32Array(dustCount * 3);
  const dustPhase = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (rng() - 0.5) * 4.6;
    dustPos[i * 3 + 1] = 0.25 + rng() * 2.4;
    dustPos[i * 3 + 2] = (rng() - 0.5) * 3.8;
    dustPhase[i] = rng() * Math.PI * 2;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xfff2d6,
    size: 0.016,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.userData.noAO = true;
  dustPoints.frustumCulled = false;
  root.add(dustPoints);
  disposables.push(dustGeo, dustMat);

  // Reusable scratch vectors (zero per-frame GC)
  const _homeWorld = new THREE.Vector3();
  const _arcPos = new THREE.Vector3();
  const _basePos = new THREE.Vector3();
  const _heroStart = new THREE.Vector3();
  const _heroEnd = new THREE.Vector3();

  // Store initial dust Y positions for gentle sine drift
  const dustBaseY = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    dustBaseY[i] = dustPos[i * 3 + 1];
  }

  function updateOpenState(
    openProgress: number,
    leftSpin: number,
    rightSpin: number,
    seedIsolatedProgress: number,
    seedSpinTime: number,
    dustTime: number,
    reducedMotion: boolean,
  ): void {
    const t = Math.max(0, Math.min(1, openProgress));
    const ease = t * t * (3 - 2 * t);

    // Closed position: whole fruit centered slightly left-of-center for editorial balance with the watch-glass
    const closedX = -0.18;
    const closedY = FRUIT_RY * 0.99;
    const closedZ = -0.02;

    // Opened left half: slides left, tilts upward resting flush on the oak cutting board
    const leftX = THREE.MathUtils.lerp(closedX, -0.66, ease);
    const leftY = THREE.MathUtils.lerp(closedY, 0.39, ease) + Math.sin(ease * Math.PI) * 0.06;
    const leftZ = THREE.MathUtils.lerp(closedZ, 0.08, ease);

    leftHalfPivot.position.set(leftX, leftY, leftZ);
    // Tilt left half open: rotates around Y toward viewer and slightly around Z so cavity faces up-front
    leftHalfPivot.rotation.set(
      THREE.MathUtils.lerp(0.06, 0.22, ease),
      THREE.MathUtils.lerp(0.14, 0.92, ease),
      THREE.MathUtils.lerp(0.02, 0.62, ease),
    );
    leftHalfSpinGroup.rotation.set(leftSpin, 0, 0);

    // Opened right half: slides right-back, resting flush on the oak cutting board
    const rightX = THREE.MathUtils.lerp(closedX, 0.28, ease);
    const rightY = THREE.MathUtils.lerp(closedY, 0.39, ease) + Math.sin(ease * Math.PI) * 0.08;
    const rightZ = THREE.MathUtils.lerp(closedZ, -0.16, ease);

    rightHalfPivot.position.set(rightX, rightY, rightZ);
    rightHalfPivot.rotation.set(
      THREE.MathUtils.lerp(0.06, 0.26, ease),
      THREE.MathUtils.lerp(0.14, -1.08, ease),
      THREE.MathUtils.lerp(0.02, -0.58, ease),
    );
    rightHalfSpinGroup.rotation.set(rightSpin, 0, 0);

    // Sync board moisture darkening & droplets with open state
    boardWetnessUniform.value = ease * 0.85;
    juiceDropletsGroup.visible = ease > 0.12;
    const dropScale = smoothstep(0.12, 0.72, ease);
    juiceDropletsGroup.scale.setScalar(Math.max(0.001, dropScale));

    // Sync contact shadows cleanly between closed single shadow and split half shadows
    combinedContactShadow.visible = ease < 0.85;
    combinedShadowMat.opacity = 0.46 * (1 - smoothstep(0.0, 0.55, ease));

    leftContactShadow.visible = ease > 0.08;
    leftContactShadow.position.set(leftX - 0.04, 0.002, leftZ + 0.02);
    leftShadowMat.opacity = 0.40 * smoothstep(0.1, 0.65, ease);

    rightContactShadow.visible = ease > 0.08;
    rightContactShadow.position.set(rightX + 0.04, 0.002, rightZ + 0.02);
    rightShadowMat.opacity = 0.40 * smoothstep(0.1, 0.65, ease);

    // Update matrices before reparenting/interpolating separable clusters
    leftHalfPivot.updateMatrixWorld(true);
    rightHalfPivot.updateMatrixWorld(true);

    // Animate separable pulp clusters smoothly along a parabolic arc between cavity and watch glass
    for (let i = 0; i < pulpClusters.length; i++) {
      const cluster = pulpClusters[i];
      if (cluster.progress <= 0.001) {
        if (cluster.group.parent !== cluster.homeParent) {
          cluster.homeParent.add(cluster.group);
        }
        cluster.group.position.copy(cluster.homePos);
        cluster.group.rotation.copy(cluster.homeRot);
      } else {
        if (cluster.group.parent !== root) {
          root.add(cluster.group);
        }
        _homeWorld.copy(cluster.homePos);
        cluster.homeParent.localToWorld(_homeWorld);
        const cp = cluster.progress;
        const cEase = cp * cp * (3 - 2 * cp);
        _arcPos.lerpVectors(_homeWorld, cluster.dishPos, cEase);
        _arcPos.y += Math.sin(cEase * Math.PI) * 0.34;
        cluster.group.position.copy(_arcPos);
        cluster.group.rotation.set(
          THREE.MathUtils.lerp(0, cluster.dishRot.x, cEase),
          THREE.MathUtils.lerp(0, cluster.dishRot.y, cEase),
          THREE.MathUtils.lerp(0, cluster.dishRot.z, cEase),
        );
      }
    }

    // Hero isolated seed specimen resting / gently elevated over the watch glass center
    if (seedIsolatedProgress <= 0.005) {
      heroSeedGroup.visible = false;
    } else {
      heroSeedGroup.visible = true;
      const se = seedIsolatedProgress * seedIsolatedProgress * (3 - 2 * seedIsolatedProgress);
      _heroStart.set(leftX + 0.08, leftY + 0.06, leftZ + 0.05);
      _heroEnd.set(watchGlassPos.x, 0.165, watchGlassPos.z);
      _basePos.lerpVectors(_heroStart, _heroEnd, se);
      _basePos.y += Math.sin(se * Math.PI) * 0.22;
      if (!reducedMotion) {
        _basePos.y += Math.sin(seedSpinTime * 1.4) * 0.006 * se;
      }
      heroSeedGroup.position.copy(_basePos);
      heroSeedGroup.rotation.set(
        0.25,
        reducedMotion ? 0.65 : seedSpinTime * 0.35,
        0.18,
      );
      heroSeedGroup.scale.setScalar(0.35 + 0.65 * se);
    }

    // Subtle dust drift
    if (!reducedMotion) {
      const posAttr = dustGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < dustCount; i++) {
        posAttr.setY(i, dustBaseY[i] + Math.sin(dustTime * 0.45 + dustPhase[i]) * 0.04);
      }
      posAttr.needsUpdate = true;
    }
  }

  function setHoverTarget(pos: THREE.Vector3 | null, radius = 1): void {
    if (!pos) {
      hoverRing.visible = false;
      return;
    }
    hoverRing.visible = true;
    hoverRing.position.copy(pos);
    hoverRing.scale.setScalar(radius);
  }

  // Initialize closed editorial pose
  updateOpenState(0, 0, 0, 0, 0, 0, false);

  return {
    root,
    leftHalfPivot,
    rightHalfPivot,
    leftHalfSpinGroup,
    rightHalfSpinGroup,
    leftContactShadow,
    rightContactShadow,
    combinedContactShadow,
    pulpClusters,
    heroSeedGroup,
    heroSeedMucilage,
    heroSeedCore,
    watchGlassPos,
    juiceDropletsGroup,
    dustPoints,
    hoverRing,
    mucilageUniforms,
    boardWetnessUniform,
    pickables,
    updateOpenState,
    setHoverTarget,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
