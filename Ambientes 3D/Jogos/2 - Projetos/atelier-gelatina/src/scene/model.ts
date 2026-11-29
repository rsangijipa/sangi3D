import * as THREE from 'three';
import { JellyShape } from '../types/jelly';
import { PBRTextureSet } from './pbr';

export const TRAY_SURFACE_Y = 0.048;
export const TRAY_HALF_W = 1.88;
export const TRAY_HALF_D = 1.32;

/**
 * Generates a smooth, densely subdivided, bottom-center grounded (y in [0, h])
 * rounded gelatin geometry suitable for real-time vertex squash, shear, and finger denting.
 */
export function createJellyGeometry(
  shape: JellyShape,
  width: number,
  height: number,
  depth: number,
): THREE.BufferGeometry {
  if (shape === 'dome') {
    const radialSegs = 40;
    const profilePts: THREE.Vector2[] = [];
    const baseR = Math.min(width, depth) * 0.5;
    const steps = 18;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps; // 0 = bottom, 1 = top center
      let r: number;
      let y: number;
      if (t < 0.14) {
        const k = t / 0.14;
        r = baseR * (0.86 + 0.14 * Math.sin((k * Math.PI) / 2));
        y = height * 0.06 * k;
      } else if (t < 0.8) {
        const k = (t - 0.14) / 0.66;
        // Slight taper inward like a handmade pudding mould
        r = baseR * (1.0 - 0.26 * Math.pow(k, 1.15));
        y = height * (0.06 + 0.78 * k);
      } else {
        const k = (t - 0.8) / 0.2;
        const angle = (k * Math.PI) / 2;
        r = baseR * 0.74 * Math.cos(angle);
        y = height * (0.84 + 0.16 * Math.sin(angle));
      }
      profilePts.push(new THREE.Vector2(Math.max(0.002, r), y));
    }

    const geo = new THREE.LatheGeometry(profilePts, radialSegs);
    const pos = geo.attributes.position;
    const sx = width / (baseR * 2);
    const sz = depth / (baseR * 2);
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const angle = Math.atan2(vz, vx);
      const hNorm = Math.min(1, Math.max(0, vy / Math.max(0.05, height)));
      // Gentle artisan 8-flute scallop along sides, fading at base and top dome
      const fluteMask = Math.sin(hNorm * Math.PI) * (1 - Math.pow(hNorm, 3));
      const flute = 1 + Math.cos(angle * 8) * 0.055 * fluteMask;
      pos.setXYZ(i, vx * flute * sx, vy, vz * flute * sz);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  // Smooth rounded box or pillowy cushion via analytic box-SDF rounding on a dense BoxGeometry
  const segsX = 16;
  const segsY = 14;
  const segsZ = 16;
  const geo = new THREE.BoxGeometry(width, height, depth, segsX, segsY, segsZ);
  const pos = geo.attributes.position;

  const hx = width * 0.5;
  const hy = height * 0.5;
  const hz = depth * 0.5;
  const minHalf = Math.min(hx, hy, hz);
  const bevel = shape === 'cushion' ? minHalf * 0.44 : minHalf * 0.26;
  const ix = Math.max(0.001, hx - bevel);
  const iy = Math.max(0.001, hy - bevel);
  const iz = Math.max(0.001, hz - bevel);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const cx = Math.max(-ix, Math.min(ix, x));
    const cy = Math.max(-iy, Math.min(iy, y));
    const cz = Math.max(-iz, Math.min(iz, z));

    let dx = x - cx;
    let dy = y - cy;
    let dz = z - cz;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (len > 1e-5) {
      dx = (dx / len) * bevel;
      dy = (dy / len) * bevel;
      dz = (dz / len) * bevel;
    }

    let rx = cx + dx;
    let ry = cy + dy + hy; // Shift pivot to bottom-center (y in [0, height])
    let rz = cz + dz;

    if (shape === 'cushion') {
      const hNorm = Math.min(1, Math.max(0, ry / Math.max(0.05, height)));
      // Slight cozy gravity-settled belly widen near the lower third
      const belly = 1 + Math.sin(hNorm * Math.PI) * 0.075 - hNorm * 0.04;
      rx *= belly;
      rz *= belly;
      // Soft pillowed crown on top
      const radialDist = Math.min(1, Math.hypot(rx / Math.max(0.05, hx), rz / Math.max(0.05, hz)));
      if (hNorm > 0.55) {
        ry += (1 - radialDist * radialDist) * height * 0.075 * ((hNorm - 0.55) / 0.45);
      }
    }

    pos.setXYZ(i, rx, ry, rz);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export function createRoundedBoxSolid(
  w: number,
  h: number,
  d: number,
  radius: number,
  segs = 6,
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(w, h, d, segs, segs, segs);
  const pos = geo.attributes.position;
  const hx = w * 0.5;
  const hy = h * 0.5;
  const hz = d * 0.5;
  const r = Math.min(radius, hx * 0.85, hy * 0.85, hz * 0.85);
  const ix = Math.max(0.001, hx - r);
  const iy = Math.max(0.001, hy - r);
  const iz = Math.max(0.001, hz - r);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const cx = Math.max(-ix, Math.min(ix, x));
    const cy = Math.max(-iy, Math.min(iy, y));
    const cz = Math.max(-iz, Math.min(iz, z));
    const dx = x - cx;
    const dy = y - cy;
    const dz = z - cz;
    const len = Math.hypot(dx, dy, dz);
    if (len > 1e-5) {
      pos.setXYZ(i, cx + (dx / len) * r, cy + (dy / len) * r, cz + (dz / len) * r);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createTaperedTube(
  points: THREE.Vector3[],
  rStart: number,
  rEnd: number,
  radialSegs = 10,
  tubularSegs = 20,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, pt);
    const radius = THREE.MathUtils.lerp(rStart, rEnd, t);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    for (let j = 0; j <= radialSegs; j++) {
      const v = (j / radialSegs) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);
      normal.set(
        cos * N.x + sin * B.x,
        cos * N.y + sin * B.y,
        cos * N.z + sin * B.z,
      ).normalize();

      positions.push(pt.x + radius * normal.x, pt.y + radius * normal.y, pt.z + radius * normal.z);
      normals.push(normal.x, normal.y, normal.z);
      uvs.push(j / radialSegs, t);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + j + 1;
      const d = i * stride + j + 1;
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

export interface AtelierEnvironmentRefs {
  root: THREE.Group;
  trayGroup: THREE.Group;
  windowSkyMat: THREE.MeshBasicMaterial;
  lampShadeMat: THREE.MeshStandardMaterial;
  mintWindUniforms: { uTime: { value: number }; uMotionScale: { value: number } };
  disposables: Array<{ dispose: () => void }>;
}

export interface AtelierTextures {
  wood: PBRTextureSet;
  ceramic: PBRTextureSet;
  plaster: PBRTextureSet;
  linen: PBRTextureSet;
  contactShadow: THREE.Texture;
  mintLeaf: THREE.Texture;
}

export function buildAtelierEnvironment(textures: AtelierTextures): AtelierEnvironmentRefs {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  // --- 1. Oak Craft Table ---
  const woodMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.wood.map,
      normalMap: textures.wood.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: textures.wood.roughnessMap,
      roughness: 0.72,
      metalness: 0.0,
    }),
  );
  textures.wood.map.repeat.set(2.4, 1.8);
  textures.wood.normalMap.repeat.set(2.4, 1.8);
  textures.wood.roughnessMap.repeat.set(2.4, 1.8);

  const darkWoodMat = track(
    new THREE.MeshStandardMaterial({
      color: '#9A724F',
      map: textures.wood.map,
      normalMap: textures.wood.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.76,
      metalness: 0.0,
    }),
  );

  // Tabletop top surface rests exactly at y = 0
  const tableTopGeo = track(createRoundedBoxSolid(8.4, 0.22, 5.4, 0.06, 8));
  const tableTop = new THREE.Mesh(tableTopGeo, woodMat);
  tableTop.position.set(0, -0.11, 0);
  tableTop.receiveShadow = true;
  tableTop.castShadow = true;
  root.add(tableTop);

  // Table under-apron
  const apronGeo = track(createRoundedBoxSolid(7.5, 0.24, 4.5, 0.03, 4));
  const apron = new THREE.Mesh(apronGeo, darkWoodMat);
  apron.position.set(0, -0.32, 0);
  apron.receiveShadow = true;
  root.add(apron);

  // 4 tapered turned legs
  const legProfile = [
    new THREE.Vector2(0.065, 0),
    new THREE.Vector2(0.075, 0.15),
    new THREE.Vector2(0.095, 1.8),
    new THREE.Vector2(0.115, 2.2),
  ];
  const legGeo = track(new THREE.LatheGeometry(legProfile, 16));
  const legCoords: Array<[number, number]> = [
    [-3.45, -1.95],
    [3.45, -1.95],
    [-3.45, 1.95],
    [3.45, 1.95],
  ];
  for (const [lx, lz] of legCoords) {
    const leg = new THREE.Mesh(legGeo, darkWoodMat);
    leg.position.set(lx, -2.55, lz);
    root.add(leg);
  }

  // --- 2. Glazed Stoneware Serving Tray (where jellies live & wiggle!) ---
  const trayGroup = new THREE.Group();
  root.add(trayGroup);

  const ceramicMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#FAF3E8',
      map: textures.ceramic.map,
      normalMap: textures.ceramic.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughnessMap: textures.ceramic.roughnessMap,
      roughness: 0.28,
      metalness: 0.0,
      clearcoat: 0.55,
      clearcoatRoughness: 0.18,
    }),
  );

  const ceramicRimMat = track(
    new THREE.MeshStandardMaterial({
      color: '#DEC9B1',
      normalMap: textures.ceramic.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.72,
      metalness: 0.0,
    }),
  );

  // Main flat glazed tray slab (top at TRAY_SURFACE_Y = 0.048)
  const trayBaseGeo = track(createRoundedBoxSolid(4.12, 0.056, 2.98, 0.025, 8));
  const trayBase = new THREE.Mesh(trayBaseGeo, ceramicMat);
  trayBase.position.set(0, 0.02, 0);
  trayBase.receiveShadow = true;
  trayBase.castShadow = true;
  trayGroup.add(trayBase);

  // Softly curved raised ceramic rim around the platter (4 rounded border moldings + corners)
  const rimH = 0.072;
  const rimThick = 0.1;
  const rimY = 0.056;
  const rimLongGeo = track(createRoundedBoxSolid(4.12, rimH, rimThick, 0.032, 6));
  const rimShortGeo = track(createRoundedBoxSolid(rimThick, rimH, 2.98, 0.032, 6));

  const rimNorth = new THREE.Mesh(rimLongGeo, ceramicRimMat);
  rimNorth.position.set(0, rimY, -1.44);
  rimNorth.castShadow = true;
  rimNorth.receiveShadow = true;
  trayGroup.add(rimNorth);

  const rimSouth = new THREE.Mesh(rimLongGeo, ceramicRimMat);
  rimSouth.position.set(0, rimY, 1.44);
  rimSouth.castShadow = true;
  rimSouth.receiveShadow = true;
  trayGroup.add(rimSouth);

  const rimWest = new THREE.Mesh(rimShortGeo, ceramicRimMat);
  rimWest.position.set(-2.01, rimY, 0);
  rimWest.castShadow = true;
  rimWest.receiveShadow = true;
  trayGroup.add(rimWest);

  const rimEast = new THREE.Mesh(rimShortGeo, ceramicRimMat);
  rimEast.position.set(2.01, rimY, 0);
  rimEast.castShadow = true;
  rimEast.receiveShadow = true;
  trayGroup.add(rimEast);

  // Sculpted brass side handles on the serving tray
  const brassMat = track(
    new THREE.MeshStandardMaterial({
      color: '#D4A55D',
      roughness: 0.28,
      metalness: 0.88,
    }),
  );

  for (const side of [-1, 1]) {
    const handleCurve = [
      new THREE.Vector3(side * 2.04, 0.06, -0.34),
      new THREE.Vector3(side * 2.22, 0.095, -0.22),
      new THREE.Vector3(side * 2.24, 0.11, 0),
      new THREE.Vector3(side * 2.22, 0.095, 0.22),
      new THREE.Vector3(side * 2.04, 0.06, 0.34),
    ];
    const handleGeo = track(createTaperedTube(handleCurve, 0.024, 0.024, 10, 18));
    const handle = new THREE.Mesh(handleGeo, brassMat);
    handle.castShadow = true;
    trayGroup.add(handle);
  }

  // Contact shadow under the tray
  const shadowDecalMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const trayShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(4.65, 3.45)), shadowDecalMat);
  trayShadow.rotation.x = -Math.PI / 2;
  trayShadow.position.set(0, 0.002, 0);
  trayShadow.userData.noAO = true;
  root.add(trayShadow);

  // --- 3. Cozy Sunlit Plaster Room & Arched Studio Window ---
  const plasterMat = track(
    new THREE.MeshStandardMaterial({
      color: '#F5ECE0',
      map: textures.plaster.map,
      normalMap: textures.plaster.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughnessMap: textures.plaster.roughnessMap,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );

  // Back wall
  const backWall = new THREE.Mesh(track(new THREE.BoxGeometry(16, 8, 0.3)), plasterMat);
  backWall.position.set(0, 2.2, -3.55);
  backWall.receiveShadow = true;
  root.add(backWall);

  // Left wall with window opening (4 pieces framing window opening)
  const leftWallLower = new THREE.Mesh(track(new THREE.BoxGeometry(0.35, 2.6, 12)), plasterMat);
  leftWallLower.position.set(-4.65, -0.65, 0.5);
  leftWallLower.receiveShadow = true;
  root.add(leftWallLower);

  const leftWallUpper = new THREE.Mesh(track(new THREE.BoxGeometry(0.35, 2.2, 12)), plasterMat);
  leftWallUpper.position.set(-4.65, 4.95, 0.5);
  root.add(leftWallUpper);

  const leftWallBack = new THREE.Mesh(track(new THREE.BoxGeometry(0.35, 3.4, 3.6)), plasterMat);
  leftWallBack.position.set(-4.65, 2.2, -3.45);
  leftWallBack.receiveShadow = true;
  root.add(leftWallBack);

  const leftWallFront = new THREE.Mesh(track(new THREE.BoxGeometry(0.35, 3.4, 5.2)), plasterMat);
  leftWallFront.position.set(-4.65, 2.2, 3.85);
  root.add(leftWallFront);

  // Warm wooden window frame, sill, and mullions casting soft shadow strips
  const windowFrameMat = track(
    new THREE.MeshStandardMaterial({
      color: '#C7A07A',
      roughness: 0.62,
      metalness: 0.0,
    }),
  );
  const sillGeo = track(createRoundedBoxSolid(0.58, 0.12, 3.15, 0.025, 4));
  const sill = new THREE.Mesh(sillGeo, windowFrameMat);
  sill.position.set(-4.52, 0.65, -0.2);
  sill.receiveShadow = true;
  sill.castShadow = true;
  root.add(sill);

  const mullionV = new THREE.Mesh(track(createRoundedBoxSolid(0.1, 3.25, 0.08, 0.015, 3)), windowFrameMat);
  mullionV.position.set(-4.62, 2.25, -0.2);
  mullionV.castShadow = true;
  root.add(mullionV);

  const mullionH = new THREE.Mesh(track(createRoundedBoxSolid(0.1, 0.08, 2.95, 0.015, 3)), windowFrameMat);
  mullionH.position.set(-4.62, 2.35, -0.2);
  mullionH.castShadow = true;
  root.add(mullionH);

  // Luminous sunlit sky plane visible outside the studio window
  const windowSkyMat = track(
    new THREE.MeshBasicMaterial({
      color: '#FFF6DC',
      fog: false,
    }),
  );
  const windowSky = new THREE.Mesh(track(new THREE.PlaneGeometry(5.5, 5.5)), windowSkyMat);
  windowSky.rotation.y = Math.PI / 2;
  windowSky.position.set(-5.35, 2.25, -0.2);
  windowSky.userData.noAO = true;
  root.add(windowSky);

  // Warm wooden wall shelf on the back wall (composite: shelf + 2 brass brackets + 2 decorative ceramic jars)
  const shelfGeo = track(createRoundedBoxSolid(3.4, 0.09, 0.56, 0.022, 4));
  const shelf = new THREE.Mesh(shelfGeo, darkWoodMat);
  shelf.position.set(0.5, 1.85, -3.12);
  shelf.castShadow = true;
  shelf.receiveShadow = true;
  root.add(shelf);

  for (const bx of [-0.7, 1.7]) {
    const bracketCurve = [
      new THREE.Vector3(bx, 1.48, -3.38),
      new THREE.Vector3(bx, 1.66, -3.26),
      new THREE.Vector3(bx, 1.81, -2.92),
    ];
    const bracket = new THREE.Mesh(track(createTaperedTube(bracketCurve, 0.022, 0.022, 8, 12)), brassMat);
    root.add(bracket);
  }

  // --- 4. Draped Woven Linen Napkin (left of tray) ---
  const linenMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#F2E7D8',
      map: textures.linen.map,
      normalMap: textures.linen.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: textures.linen.roughnessMap,
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.65,
      sheenRoughness: 0.78,
      sheenColor: new THREE.Color('#FFF8EE'),
    }),
  );
  const napkinGeo = track(new THREE.BoxGeometry(1.15, 0.018, 1.55, 14, 1, 16));
  const nPos = napkinGeo.attributes.position;
  for (let i = 0; i < nPos.count; i++) {
    const nx = nPos.getX(i);
    const ny = nPos.getY(i);
    const nz = nPos.getZ(i);
    const ripple = Math.sin(nx * 5.2 + nz * 3.1) * 0.008 + Math.cos(nz * 6.4) * 0.004;
    nPos.setY(i, ny + 0.012 + Math.max(0, ripple));
  }
  nPos.needsUpdate = true;
  napkinGeo.computeVertexNormals();
  const napkin = new THREE.Mesh(napkinGeo, linenMat);
  napkin.position.set(-2.78, 0.002, 0.25);
  napkin.rotation.y = 0.14;
  napkin.receiveShadow = true;
  root.add(napkin);

  // --- 5. Composite Prop: Ceramic Mixing Bowl + Wooden Spoon (Back-Left) ---
  const bowlGroup = new THREE.Group();
  bowlGroup.position.set(-2.92, 0, -1.52);
  root.add(bowlGroup);

  const sageCeramicMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#B8CBB8',
      normalMap: textures.ceramic.normalMap,
      normalScale: new THREE.Vector2(0.25, 0.25),
      roughness: 0.26,
      clearcoat: 0.6,
      clearcoatRoughness: 0.15,
    }),
  );
  const bowlPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.28, 0.0),
    new THREE.Vector2(0.42, 0.12),
    new THREE.Vector2(0.5, 0.34),
    new THREE.Vector2(0.52, 0.44),
    new THREE.Vector2(0.47, 0.45),
    new THREE.Vector2(0.43, 0.32),
    new THREE.Vector2(0.25, 0.07),
    new THREE.Vector2(0.0, 0.05),
  ];
  const bowlMesh = new THREE.Mesh(track(new THREE.LatheGeometry(bowlPts, 32)), sageCeramicMat);
  bowlMesh.castShadow = true;
  bowlMesh.receiveShadow = true;
  bowlGroup.add(bowlMesh);

  // Carved wooden spoon resting inside bowl
  const spoonHandleCurve = [
    new THREE.Vector3(-0.18, 0.16, 0.06),
    new THREE.Vector3(0.08, 0.34, -0.02),
    new THREE.Vector3(0.46, 0.58, -0.14),
  ];
  const spoonHandle = new THREE.Mesh(track(createTaperedTube(spoonHandleCurve, 0.022, 0.032, 10, 14)), woodMat);
  spoonHandle.castShadow = true;
  bowlGroup.add(spoonHandle);

  const spoonHead = new THREE.Mesh(track(new THREE.SphereGeometry(0.11, 14, 10)), woodMat);
  spoonHead.scale.set(1.35, 0.42, 0.9);
  spoonHead.position.set(-0.22, 0.14, 0.08);
  spoonHead.rotation.z = 0.42;
  bowlGroup.add(spoonHead);

  const bowlShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(1.15, 1.15)), shadowDecalMat);
  bowlShadow.rotation.x = -Math.PI / 2;
  bowlShadow.position.set(0, 0.003, 0);
  bowlShadow.userData.noAO = true;
  bowlGroup.add(bowlShadow);

  // --- 6. Composite Prop: Glass Confectionery Jar with Cork Lid & Instanced Jelly Pearls (Back-Right) ---
  const jarGroup = new THREE.Group();
  jarGroup.position.set(2.86, 0, -1.48);
  root.add(jarGroup);

  const glassJarMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.34,
      roughness: 0.06,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      iridescence: 0.25,
      depthWrite: false,
    }),
  );

  const jarPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.32, 0.0),
    new THREE.Vector2(0.36, 0.08),
    new THREE.Vector2(0.36, 0.62),
    new THREE.Vector2(0.28, 0.72),
    new THREE.Vector2(0.28, 0.8),
    new THREE.Vector2(0.31, 0.82),
  ];
  const jarBody = new THREE.Mesh(track(new THREE.LatheGeometry(jarPts, 28)), glassJarMat);
  jarBody.renderOrder = 3;
  jarBody.userData.noAO = true;
  jarGroup.add(jarBody);

  // Cork stopper
  const corkMat = track(
    new THREE.MeshStandardMaterial({
      color: '#C39467',
      normalMap: textures.plaster.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  const corkPts = [
    new THREE.Vector2(0.24, 0.74),
    new THREE.Vector2(0.28, 0.92),
    new THREE.Vector2(0.26, 0.96),
    new THREE.Vector2(0.0, 0.96),
  ];
  const cork = new THREE.Mesh(track(new THREE.LatheGeometry(corkPts, 22)), corkMat);
  cork.castShadow = true;
  jarGroup.add(cork);

  // Instanced colorful jelly pearls inside the jar
  const pearlCount = 26;
  const pearlGeo = track(new THREE.SphereGeometry(0.068, 12, 10));
  const pearlMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#FFFFFF',
      roughness: 0.14,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    }),
  );
  const pearls = new THREE.InstancedMesh(pearlGeo, pearlMat, pearlCount);
  const pearlPalette = ['#E84A63', '#F38B2A', '#48C27E', '#4A8FE7', '#F4A261', '#9A63D9'];
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  for (let i = 0; i < pearlCount; i++) {
    const layer = Math.floor(i / 7);
    const angle = (i % 7) * ((Math.PI * 2) / 7) + layer * 0.55;
    const rad = i % 7 === 0 ? 0.04 : 0.19;
    dummy.position.set(Math.cos(angle) * rad, 0.09 + layer * 0.115, Math.sin(angle) * rad);
    const s = 0.88 + ((i * 19) % 10) * 0.025;
    dummy.scale.set(s, s * 0.92, s);
    dummy.updateMatrix();
    pearls.setMatrixAt(i, dummy.matrix);
    tmpColor.set(pearlPalette[i % pearlPalette.length]);
    pearls.setColorAt(i, tmpColor);
  }
  pearls.instanceMatrix.needsUpdate = true;
  if (pearls.instanceColor) pearls.instanceColor.needsUpdate = true;
  pearls.computeBoundingSphere();
  jarGroup.add(pearls);

  const jarShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(0.95, 0.95)), shadowDecalMat);
  jarShadow.rotation.x = -Math.PI / 2;
  jarShadow.position.set(0, 0.003, 0);
  jarShadow.userData.noAO = true;
  jarGroup.add(jarShadow);

  // --- 7. Composite Prop: Potted Mint Herb with Swaying Leaves (Back-Center-Left) ---
  const potGroup = new THREE.Group();
  potGroup.position.set(-1.58, 0, -2.14);
  root.add(potGroup);

  const terracottaMat = track(
    new THREE.MeshStandardMaterial({
      color: '#C77A57',
      normalMap: textures.plaster.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughness: 0.85,
      metalness: 0.0,
    }),
  );
  const potPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.22, 0.0),
    new THREE.Vector2(0.29, 0.36),
    new THREE.Vector2(0.32, 0.38),
    new THREE.Vector2(0.32, 0.45),
    new THREE.Vector2(0.27, 0.45),
    new THREE.Vector2(0.26, 0.38),
  ];
  const potMesh = new THREE.Mesh(track(new THREE.LatheGeometry(potPts, 24)), terracottaMat);
  potMesh.castShadow = true;
  potMesh.receiveShadow = true;
  potGroup.add(potMesh);

  const soilMat = track(new THREE.MeshStandardMaterial({ color: '#533E2E', roughness: 0.96 }));
  const soil = new THREE.Mesh(track(new THREE.SphereGeometry(0.26, 16, 8)), soilMat);
  soil.scale.set(1, 0.25, 1);
  soil.position.set(0, 0.39, 0);
  potGroup.add(soil);

  const stemMat = track(new THREE.MeshStandardMaterial({ color: '#4E7D52', roughness: 0.72 }));
  const mintWindUniforms = {
    uTime: { value: 0 },
    uMotionScale: { value: 1 },
  };

  const leafMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.mintLeaf,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.52,
      metalness: 0.0,
    }),
  );
  leafMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = mintWindUniforms.uTime;
    shader.uniforms.uMotionScale = mintWindUniforms.uMotionScale;
    shader.vertexShader =
      'uniform float uTime;\nuniform float uMotionScale;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float sway = sin(uTime * 1.9 + position.x * 6.0 + uv.y * 4.0) * 0.018 * uv.y * uMotionScale;
        transformed.x += sway;
        transformed.z += sway * 0.5;
        `,
      );
  };

  const leafDepthMat = track(
    new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: textures.mintLeaf,
      alphaTest: 0.42,
    }),
  );
  leafDepthMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = mintWindUniforms.uTime;
    shader.uniforms.uMotionScale = mintWindUniforms.uMotionScale;
    shader.vertexShader =
      'uniform float uTime;\nuniform float uMotionScale;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float sway = sin(uTime * 1.9 + position.x * 6.0 + uv.y * 4.0) * 0.018 * uv.y * uMotionScale;
        transformed.x += sway;
        transformed.z += sway * 0.5;
        `,
      );
  };

  // Curved mint leaf card geometry
  const leafGeo = track(new THREE.PlaneGeometry(0.24, 0.28, 3, 4));
  const lPos = leafGeo.attributes.position;
  for (let i = 0; i < lPos.count; i++) {
    const lx = lPos.getX(i);
    const ly = Math.max(0, lPos.getY(i) + 0.14); // anchor at stem base (guard Float32 precision)
    const bend = Math.pow(ly / 0.28, 1.8) * 0.065;
    lPos.setXYZ(i, lx, ly, -bend + Math.abs(lx) * 0.14);
  }
  lPos.needsUpdate = true;
  leafGeo.computeVertexNormals();

  const stemSpecs = [
    { dx: -0.09, dz: 0.05, h: 0.44 },
    { dx: 0.08, dz: 0.06, h: 0.5 },
    { dx: -0.02, dz: -0.08, h: 0.54 },
    { dx: 0.11, dz: -0.05, h: 0.42 },
    { dx: -0.1, dz: -0.04, h: 0.38 },
  ];
  const leafMatrices: THREE.Matrix4[] = [];
  const leafDummy = new THREE.Object3D();

  for (const s of stemSpecs) {
    const stemPts = [
      new THREE.Vector3(s.dx * 0.3, 0.39, s.dz * 0.3),
      new THREE.Vector3(s.dx * 0.85, 0.39 + s.h * 0.55, s.dz * 0.85),
      new THREE.Vector3(s.dx * 1.35, 0.39 + s.h, s.dz * 1.35),
    ];
    const stem = new THREE.Mesh(track(createTaperedTube(stemPts, 0.014, 0.007, 6, 8)), stemMat);
    stem.castShadow = true;
    potGroup.add(stem);

    for (let k = 0; k < 4; k++) {
      const frac = 0.42 + k * 0.19;
      const px = s.dx * (0.4 + frac * 0.95);
      const py = 0.39 + s.h * frac;
      const pz = s.dz * (0.4 + frac * 0.95);
      for (const side of [-1, 1]) {
        leafDummy.position.set(px, py, pz);
        leafDummy.rotation.set(0.55 + k * 0.1, Math.atan2(s.dz, s.dx) + side * 1.2 + k * 0.7, side * 0.35);
        const sc = 0.82 + (1 - k * 0.14) * 0.25;
        leafDummy.scale.set(sc, sc, sc);
        leafDummy.updateMatrix();
        leafMatrices.push(leafDummy.matrix.clone());
      }
    }
  }

  const leafInstanced = new THREE.InstancedMesh(leafGeo, leafMat, leafMatrices.length);
  leafInstanced.customDepthMaterial = leafDepthMat;
  leafInstanced.castShadow = true;
  leafInstanced.receiveShadow = true;
  for (let i = 0; i < leafMatrices.length; i++) {
    leafInstanced.setMatrixAt(i, leafMatrices[i]);
    tmpColor.setHSL(0.35 + ((i * 7) % 10) * 0.005, 0.36, 0.56 + ((i * 11) % 7) * 0.02);
    leafInstanced.setColorAt(i, tmpColor);
  }
  leafInstanced.instanceMatrix.needsUpdate = true;
  if (leafInstanced.instanceColor) leafInstanced.instanceColor.needsUpdate = true;
  leafInstanced.computeBoundingSphere();
  potGroup.add(leafInstanced);

  const potShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(0.85, 0.85)), shadowDecalMat);
  potShadow.rotation.x = -Math.PI / 2;
  potShadow.position.set(0, 0.003, 0);
  potShadow.userData.noAO = true;
  potGroup.add(potShadow);

  // --- 8. Composite Prop: Warm Ceramic Table Lamp (Far Right Back) ---
  const lampGroup = new THREE.Group();
  lampGroup.position.set(3.25, 0, -2.02);
  root.add(lampGroup);

  const lampBasePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.28, 0.0),
    new THREE.Vector2(0.32, 0.18),
    new THREE.Vector2(0.24, 0.42),
    new THREE.Vector2(0.11, 0.58),
    new THREE.Vector2(0.11, 0.66),
  ];
  const lampBase = new THREE.Mesh(track(new THREE.LatheGeometry(lampBasePts, 24)), ceramicMat);
  lampBase.castShadow = true;
  lampBase.receiveShadow = true;
  lampGroup.add(lampBase);

  const lampStem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.05, 0.25, 16)), brassMat);
  lampStem.position.set(0, 0.74, 0);
  lampGroup.add(lampStem);

  const lampShadeMat = track(
    new THREE.MeshStandardMaterial({
      color: '#FFF3DF',
      emissive: new THREE.Color('#FFB86C'),
      emissiveIntensity: 0.12,
      roughness: 0.84,
      side: THREE.DoubleSide,
    }),
  );
  const shadePts = [
    new THREE.Vector2(0.52, 0.78),
    new THREE.Vector2(0.48, 0.96),
    new THREE.Vector2(0.32, 1.24),
    new THREE.Vector2(0.24, 1.28),
  ];
  const lampShade = new THREE.Mesh(track(new THREE.LatheGeometry(shadePts, 28)), lampShadeMat);
  lampShade.castShadow = true;
  lampGroup.add(lampShade);

  // --- 9. Composite Prop: Brass & Oak Pastry Wire Cutter (Front-Right beside tray) ---
  const cutterGroup = new THREE.Group();
  cutterGroup.position.set(2.68, 0.032, 0.62);
  cutterGroup.rotation.y = -0.32;
  root.add(cutterGroup);

  const cutterHandle = new THREE.Mesh(track(createRoundedBoxSolid(0.14, 0.06, 0.44, 0.025, 4)), darkWoodMat);
  cutterHandle.castShadow = true;
  cutterGroup.add(cutterHandle);

  const bowCurve = [
    new THREE.Vector3(0, 0.01, -0.2),
    new THREE.Vector3(0.2, 0.02, -0.34),
    new THREE.Vector3(0.34, 0.02, -0.18),
    new THREE.Vector3(0.34, 0.02, 0.18),
    new THREE.Vector3(0.2, 0.02, 0.34),
    new THREE.Vector3(0, 0.01, 0.2),
  ];
  const cutterBow = new THREE.Mesh(track(createTaperedTube(bowCurve, 0.012, 0.012, 8, 22)), brassMat);
  cutterBow.castShadow = true;
  cutterGroup.add(cutterBow);

  return {
    root,
    trayGroup,
    windowSkyMat,
    lampShadeMat,
    mintWindUniforms,
    disposables,
  };
}
