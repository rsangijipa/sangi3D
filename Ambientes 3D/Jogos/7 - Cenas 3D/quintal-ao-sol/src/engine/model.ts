import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { PBRMaterialLibrary } from './pbr';

/**
 * Generates an organic tapered tube along a 3D Catmull-Rom curve.
 */
export function createTaperedTube(
  points: THREE.Vector3[],
  radiusStart: number,
  radiusEnd: number,
  tubularSegments = 18,
  radialSegments = 8,
  wobble = 0.0
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const p = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, p);
    const rBase = THREE.MathUtils.lerp(radiusStart, radiusEnd, t);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = Math.cos(v);
      const r = rBase * (1 + wobble * Math.sin(t * 14 + v * 3));

      n.set(
        cos * N.x + sin * B.x,
        cos * N.y + sin * B.y,
        cos * N.z + sin * B.z
      ).normalize();

      positions.push(p.x + r * n.x, p.y + r * n.y, p.z + r * n.z);
      normals.push(n.x, n.y, n.z);
      uvs.push(j / radialSegments, t * 2);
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

/**
 * Creates a displaced LatheGeometry for organic pottery, pillows, or stones.
 */
export function createLatheDisplaced(
  profile: [number, number][],
  segments = 24,
  rippleAmp = 0.0,
  rippleFreq = 6
): THREE.BufferGeometry {
  const pts = profile.map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(pts, segments);
  if (rippleAmp > 0) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const angle = Math.atan2(z, x);
      const disp = 1 + Math.sin(angle * rippleFreq + y * 5) * rippleAmp;
      pos.setXYZ(i, x * disp, y, z * disp);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }
  return geo;
}

/**
 * Creates a soft radial contact shadow decal plane anchored just above ground.
 */
export function createContactShadow(
  tex: THREE.Texture,
  rx: number,
  rz: number,
  opacity = 0.42
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(rx * 2, rz * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.014;
  mesh.userData.noAO = true;
  mesh.receiveShadow = false;
  mesh.castShadow = false;
  return mesh;
}

/**
 * Composite 4-part spring wooden clothespin (painted jaw A, jaw B, finger grooves, steel spring).
 * Pivot sits at the gripping mouth so it straddles the clothesline rope cleanly!
 */
export function createClothespinModel(colorHex: string): THREE.Group {
  const group = new THREE.Group();
  const jawMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex),
    roughness: 0.62,
    metalness: 0.02,
  });
  const springMat = new THREE.MeshStandardMaterial({
    color: 0xd0d4da,
    roughness: 0.28,
    metalness: 0.88,
  });

  // Left & Right wooden prongs (slightly splayed at top handle, pinched at bottom grip)
  const jawGeo = new RoundedBoxGeometry(0.024, 0.115, 0.015, 3, 0.004);
  const jawFront = new THREE.Mesh(jawGeo, jawMat);
  jawFront.position.set(0, 0.028, 0.011);
  jawFront.rotation.x = -0.06;
  jawFront.castShadow = true;
  jawFront.receiveShadow = true;

  const jawBack = new THREE.Mesh(jawGeo, jawMat);
  jawBack.position.set(0, 0.028, -0.011);
  jawBack.rotation.x = 0.06;
  jawBack.castShadow = true;
  jawBack.receiveShadow = true;

  // Coiled spring center ring
  const springGeo = new THREE.TorusGeometry(0.014, 0.0032, 8, 16);
  const spring = new THREE.Mesh(springGeo, springMat);
  spring.position.set(0, 0.036, 0);
  spring.rotation.y = Math.PI / 2;

  // Wire clamp arms wrapping the jaws
  const wireGeo = new THREE.CylinderGeometry(0.0022, 0.0022, 0.032, 6);
  const wire = new THREE.Mesh(wireGeo, springMat);
  wire.rotation.z = Math.PI / 2;
  wire.position.set(0, 0.036, 0);

  group.add(jawFront, jawBack, spring, wire);
  return group;
}

/**
 * Composite 6-part rounded wicker laundry basket (wet basket or clean folded basket).
 * Pivot at bottom-center (y = 0).
 */
export function createWickerBasket(
  pbr: PBRMaterialLibrary,
  contactTex: THREE.Texture,
  options: {
    wickerHex: string;
    linerHex: string;
    handleHex: string;
    kind: 'wet' | 'clean';
  }
): THREE.Group {
  const group = new THREE.Group();
  const wickerMat = pbr.createWickerMaterial(options.wickerHex, options.kind === 'wet' ? 42 : 73);
  const rimMat = pbr.createWoodMaterial(options.handleHex, 2, 1, 27);
  const linerMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(options.linerHex),
    roughness: 0.9,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  // 1. Main woven body (organic flared rounded lathe)
  const bodyGeo = createLatheDisplaced(
    [
      [0.01, 0.02],
      [0.36, 0.02],
      [0.41, 0.07],
      [0.48, 0.28],
      [0.54, 0.54],
      [0.51, 0.56],
      [0.45, 0.28],
      [0.37, 0.07],
      [0.01, 0.06],
    ],
    28,
    0.008,
    14
  );
  const body = new THREE.Mesh(bodyGeo, wickerMat);
  body.castShadow = true;
  body.receiveShadow = true;

  // 2. Braided top rim torus
  const rimGeo = new THREE.TorusGeometry(0.53, 0.036, 12, 32);
  rimGeo.rotateX(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.position.y = 0.55;
  rim.castShadow = true;
  rim.receiveShadow = true;

  // 3. Soft linen cuff overhanging upper inner edge
  const cuffGeo = createLatheDisplaced(
    [
      [0.48, 0.44],
      [0.545, 0.535],
      [0.565, 0.545],
      [0.562, 0.43],
    ],
    28,
    0.015,
    10
  );
  const cuff = new THREE.Mesh(cuffGeo, linerMat);
  cuff.castShadow = true;
  cuff.receiveShadow = true;

  // 4 & 5. Curved side handles (tapered tubes)
  const makeHandle = (side: number) => {
    const pts = [
      new THREE.Vector3(side * 0.51, 0.51, -0.14),
      new THREE.Vector3(side * 0.61, 0.61, -0.07),
      new THREE.Vector3(side * 0.62, 0.64, 0),
      new THREE.Vector3(side * 0.61, 0.61, 0.07),
      new THREE.Vector3(side * 0.51, 0.51, 0.14),
    ];
    const hGeo = createTaperedTube(pts, 0.022, 0.022, 14, 8);
    const handle = new THREE.Mesh(hGeo, rimMat);
    handle.castShadow = true;
    return handle;
  };

  // 6. Contact shadow grounded beneath basket
  const shadow = createContactShadow(contactTex, 0.66, 0.66, 0.46);

  group.add(body, rim, cuff, makeHandle(-1), makeHandle(1), shadow);
  return group;
}

/**
 * Creates a neatly folded or rumpled garment pile mesh inside a laundry basket.
 */
export function createFoldedGarmentPile(
  primaryHex: string,
  secondaryHex: string,
  folded: boolean
): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(primaryHex),
    roughness: folded ? 0.9 : 0.72,
    metalness: 0.0,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(secondaryHex),
    roughness: 0.9,
    metalness: 0.0,
  });

  if (folded) {
    // Cozy neatly folded rectangle with rounded puffed corners + visible accent stripe
    const blockGeo = new RoundedBoxGeometry(0.42, 0.11, 0.34, 4, 0.045);
    const block = new THREE.Mesh(blockGeo, mat);
    block.castShadow = true;
    block.receiveShadow = true;

    const bandGeo = new RoundedBoxGeometry(0.43, 0.032, 0.12, 3, 0.012);
    const band = new THREE.Mesh(bandGeo, trimMat);
    band.position.y = 0.015;
    group.add(block, band);
  } else {
    // Soft organic mound of damp laundry waiting to be hung
    const moundGeo = createLatheDisplaced(
      [
        [0.01, 0.0],
        [0.2, 0.01],
        [0.25, 0.08],
        [0.21, 0.16],
        [0.11, 0.2],
        [0.01, 0.19],
      ],
      18,
      0.11,
      5
    );
    const mound = new THREE.Mesh(moundGeo, mat);
    mound.castShadow = true;
    mound.receiveShadow = true;

    const foldGeo = new RoundedBoxGeometry(0.24, 0.06, 0.16, 3, 0.025);
    const fold = new THREE.Mesh(foldGeo, trimMat);
    fold.position.set(0.05, 0.14, 0.02);
    fold.rotation.set(0.18, 0.4, -0.14);
    group.add(mound, fold);
  }
  return group;
}

/**
 * Composite 7-part rustic timber clothesline T-post with stone footing, knee braces,
 * iron brackets, and brass hooks for two parallel clotheslines.
 */
export function createClotheslinePost(
  woodMat: THREE.Material,
  stoneMat: THREE.Material,
  ironMat: THREE.Material,
  brassMat: THREE.Material,
  contactTex: THREE.Texture
): THREE.Group {
  const group = new THREE.Group();

  // 1. Stone footing collar anchored into soil
  const footingGeo = createLatheDisplaced(
    [
      [0.01, 0],
      [0.22, 0],
      [0.2, 0.18],
      [0.15, 0.24],
      [0.01, 0.24],
    ],
    14,
    0.04,
    6
  );
  const footing = new THREE.Mesh(footingGeo, stoneMat);
  footing.castShadow = true;
  footing.receiveShadow = true;

  // 2. Main vertical chamfered post
  const uprightGeo = new RoundedBoxGeometry(0.14, 2.52, 0.14, 3, 0.018);
  const upright = new THREE.Mesh(uprightGeo, woodMat);
  upright.position.y = 1.32;
  upright.castShadow = true;
  upright.receiveShadow = true;

  // 3. Crossbar T-arm (spans Z from -0.78 to +0.78 for front & back lines)
  const crossGeo = new RoundedBoxGeometry(0.12, 0.12, 1.66, 3, 0.016);
  const cross = new THREE.Mesh(crossGeo, woodMat);
  cross.position.y = 2.48;
  cross.castShadow = true;
  cross.receiveShadow = true;

  // 4 & 5. Angled wooden knee braces
  const braceGeo = new RoundedBoxGeometry(0.075, 0.58, 0.075, 2, 0.012);
  const braceFront = new THREE.Mesh(braceGeo, woodMat);
  braceFront.position.set(0, 2.24, 0.26);
  braceFront.rotation.x = Math.PI / 4;
  braceFront.castShadow = true;

  const braceBack = new THREE.Mesh(braceGeo, woodMat);
  braceBack.position.set(0, 2.24, -0.26);
  braceBack.rotation.x = -Math.PI / 4;
  braceBack.castShadow = true;

  // 6. Wrought-iron T-junction strap collar
  const strapGeo = new RoundedBoxGeometry(0.155, 0.16, 0.16, 2, 0.008);
  const strap = new THREE.Mesh(strapGeo, ironMat);
  strap.position.y = 2.46;

  // 7. Brass eye-hooks at line attachment heights (z = +0.62 and z = -0.62)
  const hookGeo = new THREE.TorusGeometry(0.032, 0.009, 8, 16);
  const hookFront = new THREE.Mesh(hookGeo, brassMat);
  hookFront.position.set(0, 2.42, 0.62);
  const hookBack = new THREE.Mesh(hookGeo, brassMat);
  hookBack.position.set(0, 2.42, -0.62);

  const shadow = createContactShadow(contactTex, 0.45, 0.45, 0.4);

  group.add(footing, upright, cross, braceFront, braceBack, strap, hookFront, hookBack, shadow);
  return group;
}

/**
 * Small wooden bucket/caddy filled with spare colorful clothespins next to the baskets.
 */
export function createClothespinCaddy(
  woodMat: THREE.Material,
  contactTex: THREE.Texture,
  pinColors: string[]
): THREE.Group {
  const group = new THREE.Group();
  const bucketGeo = createLatheDisplaced(
    [
      [0.01, 0.01],
      [0.14, 0.01],
      [0.18, 0.22],
      [0.165, 0.23],
      [0.13, 0.04],
      [0.01, 0.04],
    ],
    18
  );
  const bucket = new THREE.Mesh(bucketGeo, woodMat);
  bucket.castShadow = true;
  bucket.receiveShadow = true;
  group.add(bucket);

  // Decorative iron hoop around caddy
  const hoopMat = new THREE.MeshStandardMaterial({ color: 0x4b4642, roughness: 0.45, metalness: 0.72 });
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.008, 8, 24), hoopMat);
  hoop.rotation.x = Math.PI / 2;
  hoop.position.y = 0.16;
  group.add(hoop);

  // Colorful pins perched around the rim & poking out
  pinColors.forEach((hex, idx) => {
    const angle = (idx / pinColors.length) * Math.PI * 2 + 0.3;
    const pin = createClothespinModel(hex);
    pin.position.set(Math.cos(angle) * 0.155, 0.22, Math.sin(angle) * 0.155);
    pin.rotation.set(0.22, -angle + Math.PI / 2, 0.15);
    pin.scale.setScalar(1.05);
    group.add(pin);
  });

  group.add(createContactShadow(contactTex, 0.26, 0.26, 0.36));
  return group;
}

/**
 * Builds the sunlit cozy garden backyard environment (cottage facade, picket fence,
 * stone path, wooden bench, terracotta pots, organic fruit tree with wind-animated foliage
 * and customDepthMaterial shadows, rolling outer hills, instanced grass tufts & daisies).
 */
export interface BackyardEnvironmentHandles {
  root: THREE.Group;
  windUniforms: { uTime: { value: number }; uWindStrength: { value: number } };
  foliageMaterial: THREE.MeshStandardMaterial;
  grassMaterial: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createBackyardEnvironment(
  pbr: PBRMaterialLibrary,
  contactTex: THREE.Texture,
  grassCount: number
): BackyardEnvironmentHandles {
  const root = new THREE.Group();
  const disposables: (THREE.BufferGeometry | THREE.Material)[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T) => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T) => {
    disposables.push(m);
    return m;
  };

  const windUniforms = {
    uTime: { value: 0 },
    uWindStrength: { value: 0.45 },
  };

  // Materials
  const lawnMat = pbr.createLawnMaterial(88);
  const warmWoodMat = pbr.createWoodMaterial('#b8895c', 1, 2, 15);
  const darkWoodMat = pbr.createWoodMaterial('#7a5538', 1, 2, 29);
  const fenceWoodMat = pbr.createWoodMaterial('#e6dcc8', 1, 2, 51);
  const plasterMat = pbr.createPlasterMaterial('#f2e5cf', 211);
  const roofMat = pbr.createRoofTileMaterial(409);
  const stoneMat = pbr.createStoneMaterial('#cfc0aa', 2, 105);
  const terracottaMat = pbr.createTerracottaMaterial('#c76b48', 313);
  const shutterMat = pbr.createWoodMaterial('#628c7a', 1, 1, 91);

  // 1. Rolling sun-dappled lawn extending smoothly to distant hills (no floating void box!)
  const groundGeo = trackGeo(new THREE.PlaneGeometry(88, 88, 48, 48));
  groundGeo.rotateX(-Math.PI / 2);
  const gPos = groundGeo.attributes.position;
  for (let i = 0; i < gPos.count; i++) {
    const x = gPos.getX(i);
    const z = gPos.getZ(i);
    const dist = Math.hypot(x, z);
    // Keep the central interactive yard flat (r < 6.8), rise gently into hills beyond
    const hillBlend = THREE.MathUtils.smoothstep(dist, 6.8, 28);
    const h =
      hillBlend *
      (1.35 * Math.sin(x * 0.11 + 0.6) * Math.cos(z * 0.1) +
        1.1 * Math.cos(dist * 0.08) +
        1.45);
    gPos.setY(i, Math.max(0, h));
  }
  gPos.needsUpdate = true;
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(groundGeo, lawnMat);
  ground.receiveShadow = true;
  root.add(ground);

  // 2. Stepping stone garden path leading from cottage toward the laundry baskets
  const stonePositions = [
    [-2.8, -3.5, 0.56, 0.42, 0.15],
    [-2.0, -2.7, 0.5, 0.4, -0.2],
    [-1.2, -1.9, 0.58, 0.44, 0.1],
    [-0.4, -1.1, 0.52, 0.42, -0.15],
    [0.15, -0.25, 0.56, 0.46, 0.22],
    [0.3, 0.75, 0.52, 0.44, -0.08],
    [-0.55, 1.55, 0.54, 0.42, 0.3],
    [1.15, 1.45, 0.5, 0.4, -0.25],
  ];
  for (const [sx, sz, rx, rz, rot] of stonePositions) {
    const sGeo = trackGeo(
      createLatheDisplaced(
        [
          [0.01, 0],
          [0.95, 0],
          [1.0, 0.035],
          [0.88, 0.06],
          [0.01, 0.062],
        ],
        14,
        0.08,
        5
      )
    );
    const stone = new THREE.Mesh(sGeo, stoneMat);
    stone.position.set(sx, 0.002, sz);
    stone.scale.set(rx, 1, rz);
    stone.rotation.y = rot;
    stone.receiveShadow = true;
    stone.castShadow = true;
    root.add(stone);
  }

  // 3. Cozy Garden Cottage corner in the back-left (warm architectural anchor)
  const cottage = new THREE.Group();
  cottage.position.set(-5.8, 0, -5.6);
  cottage.rotation.y = 0.28;

  // Stone plinth foundation
  const plinth = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(6.2, 0.55, 4.4, 2, 0.04)),
    stoneMat
  );
  plinth.position.y = 0.27;
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  // Limewash plaster cottage body
  const wall = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(6.0, 3.6, 4.2, 3, 0.06)),
    plasterMat
  );
  wall.position.y = 2.25;
  wall.castShadow = true;
  wall.receiveShadow = true;

  // Sloped terracotta tile roof (two pitched panels + timber ridge)
  const roofPanelGeo = trackGeo(new RoundedBoxGeometry(6.9, 0.16, 3.1, 2, 0.03));
  const roofFront = new THREE.Mesh(roofPanelGeo, roofMat);
  roofFront.position.set(0, 4.48, 1.28);
  roofFront.rotation.x = 0.38;
  roofFront.castShadow = true;
  roofFront.receiveShadow = true;

  const roofBack = new THREE.Mesh(roofPanelGeo, roofMat);
  roofBack.position.set(0, 4.48, -1.28);
  roofBack.rotation.x = -0.38;
  roofBack.castShadow = true;

  const ridge = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(7.0, 0.2, 0.26, 2, 0.05)),
    terracottaMat
  );
  ridge.position.set(0, 5.06, 0);

  // Shuttered cozy window facing the backyard
  const winGroup = new THREE.Group();
  winGroup.position.set(0.6, 2.35, 2.13);
  const frame = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(1.38, 1.48, 0.12, 2, 0.02)),
    warmWoodMat
  );
  // Warm amber interior pane (no transmission — crisp clearcoat + soft warm emissive)
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x3b4856,
      emissive: 0xffcf88,
      emissiveIntensity: 0.45,
      roughness: 0.14,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    })
  );
  const pane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.18, 1.28)), glassMat);
  pane.position.z = 0.055;
  const mullionV = new THREE.Mesh(trackGeo(new RoundedBoxGeometry(0.05, 1.3, 0.05, 1, 0.01)), warmWoodMat);
  mullionV.position.z = 0.07;
  const mullionH = new THREE.Mesh(trackGeo(new RoundedBoxGeometry(1.2, 0.05, 0.05, 1, 0.01)), warmWoodMat);
  mullionH.position.z = 0.07;

  const shutterGeo = trackGeo(new RoundedBoxGeometry(0.54, 1.44, 0.06, 2, 0.015));
  const shutterL = new THREE.Mesh(shutterGeo, shutterMat);
  shutterL.position.set(-0.92, 0, 0.06);
  shutterL.rotation.y = 0.22;
  shutterL.castShadow = true;

  const shutterR = new THREE.Mesh(shutterGeo, shutterMat);
  shutterR.position.set(0.92, 0, 0.06);
  shutterR.rotation.y = -0.22;
  shutterR.castShadow = true;

  // Flowerbox under window
  const flowerBox = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(1.42, 0.26, 0.34, 2, 0.03)),
    terracottaMat
  );
  flowerBox.position.set(0, -0.84, 0.16);
  flowerBox.castShadow = true;

  winGroup.add(frame, pane, mullionV, mullionH, shutterL, shutterR, flowerBox);

  // Timber roof porch posts
  const porchPostGeo = trackGeo(new RoundedBoxGeometry(0.16, 3.6, 0.16, 2, 0.02));
  const pPostL = new THREE.Mesh(porchPostGeo, darkWoodMat);
  pPostL.position.set(-2.6, 2.0, 2.55);
  pPostL.castShadow = true;
  const pPostR = new THREE.Mesh(porchPostGeo, darkWoodMat);
  pPostR.position.set(2.6, 2.0, 2.55);
  pPostR.castShadow = true;

  cottage.add(plinth, wall, roofFront, roofBack, ridge, winGroup, pPostL, pPostR);
  root.add(cottage);

  // 4. Rustic whitewashed picket fence enclosing the sunny garden perimeter gracefully
  const picketGeo = trackGeo(new RoundedBoxGeometry(0.11, 1.08, 0.032, 2, 0.008));
  const picketMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  const addFenceSpan = (x1: number, z1: number, x2: number, z2: number) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const angle = Math.atan2(x2 - x1, z2 - z1);
    const count = Math.max(2, Math.floor(len / 0.24));

    // Horizontal rails
    const railGeo = trackGeo(new RoundedBoxGeometry(0.06, 0.075, len, 2, 0.01));
    for (const ry of [0.34, 0.82]) {
      const rail = new THREE.Mesh(railGeo, fenceWoodMat);
      rail.position.set((x1 + x2) * 0.5, ry, (z1 + z2) * 0.5);
      rail.rotation.y = angle;
      rail.castShadow = true;
      rail.receiveShadow = true;
      root.add(rail);
    }

    // End posts
    const postGeo = trackGeo(new RoundedBoxGeometry(0.14, 1.24, 0.14, 2, 0.018));
    const endPost = new THREE.Mesh(postGeo, fenceWoodMat);
    endPost.position.set(x1, 0.62, z1);
    endPost.castShadow = true;
    root.add(endPost);

    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const px = THREE.MathUtils.lerp(x1, x2, t);
      const pz = THREE.MathUtils.lerp(z1, z2, t);
      dummy.position.set(px, 0.54 + Math.sin(i * 1.7) * 0.012, pz);
      dummy.rotation.set(0, angle + Math.PI / 2, (Math.sin(i * 2.3) - 0.5) * 0.015);
      dummy.scale.set(1, 0.98 + (i % 3) * 0.02, 1);
      dummy.updateMatrix();
      picketMatrices.push(dummy.matrix.clone());
    }
  };

  addFenceSpan(-2.0, -5.8, 6.2, -5.8);
  addFenceSpan(6.2, -5.8, 7.6, -1.2);
  addFenceSpan(7.6, -1.2, 6.8, 4.8);
  addFenceSpan(-7.4, -2.5, -7.2, 4.2);

  const picketInst = new THREE.InstancedMesh(picketGeo, fenceWoodMat, picketMatrices.length);
  picketMatrices.forEach((m, i) => picketInst.setMatrixAt(i, m));
  picketInst.castShadow = true;
  picketInst.receiveShadow = true;
  picketInst.computeBoundingSphere();
  root.add(picketInst);

  // 5. Cozy Wooden Garden Bench (composite 7-part model)
  const bench = new THREE.Group();
  bench.position.set(3.8, 0, -3.55);
  bench.rotation.y = -0.36;
  const slatGeo = trackGeo(new RoundedBoxGeometry(1.56, 0.055, 0.16, 2, 0.012));
  for (let i = 0; i < 3; i++) {
    const seat = new THREE.Mesh(slatGeo, warmWoodMat);
    seat.position.set(0, 0.48, -0.18 + i * 0.18);
    seat.castShadow = true;
    seat.receiveShadow = true;
    bench.add(seat);
  }
  for (let i = 0; i < 2; i++) {
    const back = new THREE.Mesh(slatGeo, warmWoodMat);
    back.position.set(0, 0.72 + i * 0.2, -0.26 - i * 0.04);
    back.rotation.x = -0.2;
    back.castShadow = true;
    bench.add(back);
  }
  const legGeo = trackGeo(new RoundedBoxGeometry(0.08, 0.96, 0.08, 2, 0.012));
  for (const lx of [-0.62, 0.62]) {
    const backLeg = new THREE.Mesh(legGeo, darkWoodMat);
    backLeg.position.set(lx, 0.48, -0.24);
    backLeg.castShadow = true;
    const frontLeg = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(0.08, 0.48, 0.08, 2, 0.012)),
      darkWoodMat
    );
    frontLeg.position.set(lx, 0.24, 0.18);
    frontLeg.castShadow = true;
    bench.add(backLeg, frontLeg);
  }
  bench.add(createContactShadow(contactTex, 0.95, 0.46, 0.42));
  root.add(bench);

  // 6. Terracotta flowerpots with rounded bushes & colorful blossoms
  const potPositions: [number, number, number, string][] = [
    [-3.1, -2.9, 1.0, '#e36f62'],
    [2.9, -4.2, 0.88, '#e8b647'],
    [5.0, -2.5, 1.08, '#9d7cc2'],
    [-4.3, 1.6, 0.92, '#e27b58'],
  ];
  const potGeo = trackGeo(
    createLatheDisplaced(
      [
        [0.01, 0],
        [0.16, 0],
        [0.24, 0.34],
        [0.27, 0.36],
        [0.27, 0.43],
        [0.22, 0.43],
        [0.2, 0.35],
        [0.01, 0.33],
      ],
      20
    )
  );
  const soilMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b3828, roughness: 0.95 }));
  const bushMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x568443, roughness: 0.88 }));

  for (const [px, pz, scale, bloomHex] of potPositions) {
    const potGroup = new THREE.Group();
    potGroup.position.set(px, 0, pz);
    potGroup.scale.setScalar(scale);

    const pot = new THREE.Mesh(potGeo, terracottaMat);
    pot.castShadow = true;
    pot.receiveShadow = true;
    const soil = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.21, 0.21, 0.05, 14)), soilMat);
    soil.position.y = 0.34;

    // Multi-lobe bush cluster
    const bloomMat = trackMat(new THREE.MeshStandardMaterial({ color: bloomHex, roughness: 0.72 }));
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const lobe = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(0.14, 1)), bushMat);
      lobe.position.set(Math.cos(a) * 0.11, 0.48 + (k % 2) * 0.06, Math.sin(a) * 0.11);
      lobe.castShadow = true;
      potGroup.add(lobe);

      const flower = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(0.052, 1)), bloomMat);
      flower.position.set(Math.cos(a + 0.3) * 0.14, 0.59 + (k % 2) * 0.06, Math.sin(a + 0.3) * 0.14);
      potGroup.add(flower);
    }

    potGroup.add(pot, soil, createContactShadow(contactTex, 0.32, 0.32, 0.38));
    root.add(potGroup);
  }

  // 7. Sun-dappled Fruit Tree with organic tapered trunk/branches + wind-swaying InstancedMesh foliage
  //    AND matching customDepthMaterial so dappled shadows move with the breeze!
  const leafTex = pbr.createLeafClusterTexture();
  const foliageMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      map: leafTex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.78,
      metalness: 0.0,
    })
  );

  const injectLeafWind = (shader: THREE.WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uTime = windUniforms.uTime;
    shader.uniforms.uWindStrength = windUniforms.uWindStrength;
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
         vec4 worldBase = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
         float phase = worldBase.x * 0.8 + worldBase.z * 0.65;
         float sway = sin(uTime * 1.9 + phase) * 0.14 * uWindStrength * (0.3 + uv.y);
         float flutter = cos(uTime * 3.4 + phase * 1.7 + position.x * 4.0) * 0.045 * uWindStrength;
         transformed.x += sway + flutter;
         transformed.z += sway * 0.55;`
      );
  };

  foliageMaterial.onBeforeCompile = injectLeafWind;
  foliageMaterial.customProgramCacheKey = () => 'cozy-foliage-wind-v1';

  const foliageDepthMat = trackMat(
    new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: leafTex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
    })
  );
  foliageDepthMat.onBeforeCompile = injectLeafWind;
  foliageDepthMat.customProgramCacheKey = () => 'cozy-foliage-depth-wind-v1';

  // Helper to spawn a lush organic tree
  const leafMatrices: THREE.Matrix4[] = [];
  const leafColors: THREE.Color[] = [];
  const leafPalette = ['#72a655', '#5e9244', '#86b562', '#64984a', '#95bf6b'];

  const addTree = (tx: number, tz: number, scale: number, rotY: number, hasOranges: boolean) => {
    const tree = new THREE.Group();
    tree.position.set(tx, 0, tz);
    tree.rotation.y = rotY;
    tree.scale.setScalar(scale);

    // Tapered organic trunk
    const trunkGeo = trackGeo(
      createTaperedTube(
        [
          new THREE.Vector3(0, -0.05, 0),
          new THREE.Vector3(0.08, 0.9, 0.04),
          new THREE.Vector3(-0.04, 1.9, -0.05),
          new THREE.Vector3(0.06, 2.85, 0.02),
        ],
        0.34,
        0.16,
        14,
        10,
        0.04
      )
    );
    const trunk = new THREE.Mesh(trunkGeo, darkWoodMat);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    tree.add(trunk);

    // 5 tapered limbs
    const branchSpecs: THREE.Vector3[][] = [
      [new THREE.Vector3(0.0, 2.2, 0), new THREE.Vector3(0.95, 2.85, 0.55), new THREE.Vector3(1.65, 3.35, 0.9)],
      [new THREE.Vector3(0.0, 2.35, 0), new THREE.Vector3(-0.85, 2.95, 0.62), new THREE.Vector3(-1.55, 3.45, 0.95)],
      [new THREE.Vector3(0.0, 2.4, 0), new THREE.Vector3(0.35, 3.15, -0.95), new THREE.Vector3(0.65, 3.65, -1.55)],
      [new THREE.Vector3(0.0, 2.55, 0), new THREE.Vector3(-0.95, 3.2, -0.55), new THREE.Vector3(-1.6, 3.7, -0.85)],
      [new THREE.Vector3(0.04, 2.7, 0), new THREE.Vector3(0.15, 3.55, 0.12), new THREE.Vector3(0.2, 4.15, 0.05)],
    ];

    const orangeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6842e, roughness: 0.48 }));
    const orangeGeo = trackGeo(new THREE.SphereGeometry(0.095, 10, 8));

    branchSpecs.forEach((pts, bIdx) => {
      const bGeo = trackGeo(createTaperedTube(pts, 0.14, 0.04, 10, 7, 0.03));
      const bMesh = new THREE.Mesh(bGeo, darkWoodMat);
      bMesh.castShadow = true;
      tree.add(bMesh);

      const tip = pts[pts.length - 1];
      // Cluster leaf cards around branch tip
      for (let k = 0; k < 18; k++) {
        const theta = (k / 18) * Math.PI * 2 + bIdx * 1.1;
        const phi = ((k * 7) % 10) * 0.14 - 0.55;
        const rad = 0.45 + ((k * 13) % 10) * 0.085;

        const localPos = new THREE.Vector3(
          tip.x + Math.cos(theta) * Math.cos(phi) * rad,
          tip.y + Math.sin(phi) * rad * 0.72 + 0.15,
          tip.z + Math.sin(theta) * Math.cos(phi) * rad
        );
        localPos.multiplyScalar(scale).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
        localPos.x += tx;
        localPos.z += tz;

        dummy.position.copy(localPos);
        dummy.rotation.set(
          (Math.sin(k * 3.1 + bIdx) - 0.5) * 0.9,
          theta + rotY,
          (Math.cos(k * 2.7) - 0.5) * 0.7
        );
        const cardScale = (0.72 + ((k * 5) % 7) * 0.08) * scale;
        dummy.scale.setScalar(cardScale);
        dummy.updateMatrix();
        leafMatrices.push(dummy.matrix.clone());
        leafColors.push(new THREE.Color(leafPalette[(k + bIdx) % leafPalette.length]));
      }

      if (hasOranges && bIdx < 4) {
        for (let o = 0; o < 2; o++) {
          const fruit = new THREE.Mesh(orangeGeo, orangeMat);
          fruit.position.set(
            tip.x * 0.85 + (o === 0 ? 0.25 : -0.22),
            tip.y - 0.18 - o * 0.12,
            tip.z * 0.85 + (o === 0 ? -0.15 : 0.2)
          );
          tree.add(fruit);
        }
      }
    });

    tree.add(createContactShadow(contactTex, 1.85, 1.85, 0.34));
    root.add(tree);
  };

  // Hero orange tree casting dappled sunlight near the right side of the yard
  addTree(5.2, -3.9, 1.05, 0.4, true);
  // Background perimeter grove trees for natural horizon framing
  addTree(-8.4, -7.2, 1.25, 1.4, false);
  addTree(9.2, -7.8, 1.35, 2.2, false);
  addTree(10.5, 2.4, 1.15, 0.8, false);
  addTree(-9.6, 2.8, 1.2, 2.7, false);

  // Build single InstancedMesh for all crossed leaf cards
  const leafCardGeo = trackGeo(new THREE.PlaneGeometry(0.92, 0.92));
  const foliageInst = new THREE.InstancedMesh(leafCardGeo, foliageMaterial, leafMatrices.length);
  leafMatrices.forEach((m, i) => {
    foliageInst.setMatrixAt(i, m);
    foliageInst.setColorAt(i, leafColors[i]);
  });
  foliageInst.castShadow = true;
  foliageInst.receiveShadow = true;
  foliageInst.customDepthMaterial = foliageDepthMat;
  foliageInst.computeBoundingSphere();
  root.add(foliageInst);

  // 8. Instanced swaying meadow grass tufts & tiny daisies around the sunny yard
  const bladeGeo = trackGeo(new THREE.ConeGeometry(0.028, 0.22, 3, 2));
  bladeGeo.translate(0, 0.11, 0);

  const grassMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.0,
    })
  );
  grassMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniforms.uTime;
    shader.uniforms.uWindStrength = windUniforms.uWindStrength;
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
         vec4 wb = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
         float bend = smoothstep(0.0, 0.22, position.y);
         float wave = sin(uTime * 2.2 + wb.x * 0.9 + wb.z * 0.7) * 0.08 * uWindStrength;
         transformed.x += wave * bend;
         transformed.z += wave * 0.4 * bend;`
      );
  };
  grassMaterial.customProgramCacheKey = () => 'cozy-grass-wind-v1';

  const grassInst = new THREE.InstancedMesh(bladeGeo, grassMaterial, grassCount);
  const grassPalette = ['#73a64e', '#5f9442', '#82b458', '#689c47'];
  let placed = 0;
  let attempts = 0;
  while (placed < grassCount && attempts < grassCount * 4) {
    attempts++;
    const s1 = Math.sin(attempts * 12.9898) * 43758.5453;
    const s2 = Math.sin(attempts * 78.233) * 24634.6345;
    const r1 = s1 - Math.floor(s1);
    const r2 = s2 - Math.floor(s2);
    const gx = (r1 - 0.5) * 14.5;
    const gz = (r2 - 0.5) * 11.5;

    // Leave footpath and immediate basket pads tidy
    if (Math.hypot(gx + 0.7, gz - 1.55) < 0.85) continue;
    if (Math.hypot(gx - 1.15, gz - 1.45) < 0.85) continue;
    if (gx < -2.6 && gz < -3.0) continue;

    dummy.position.set(gx, 0, gz);
    dummy.rotation.set(0, r1 * Math.PI * 2, (r2 - 0.5) * 0.2);
    const sc = 0.75 + r2 * 0.65;
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    grassInst.setMatrixAt(placed, dummy.matrix);
    grassInst.setColorAt(placed, new THREE.Color(grassPalette[placed % grassPalette.length]));
    placed++;
  }
  grassInst.count = placed;
  grassInst.receiveShadow = true;
  grassInst.computeBoundingSphere();
  root.add(grassInst);

  // Tiny scattered white & yellow garden daisies
  const daisyCount = Math.min(72, Math.floor(grassCount * 0.14));
  const daisyGeo = trackGeo(new THREE.CircleGeometry(0.055, 6));
  daisyGeo.rotateX(-Math.PI / 2);
  const daisyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.75,
      side: THREE.DoubleSide,
    })
  );
  const daisyInst = new THREE.InstancedMesh(daisyGeo, daisyMat, daisyCount);
  const daisyPalette = ['#fffbf0', '#ffe47a', '#ffd5c2'];
  for (let i = 0; i < daisyCount; i++) {
    const a = (i / daisyCount) * Math.PI * 2 + (i % 5) * 0.7;
    const rad = 2.6 + ((i * 19) % 10) * 0.42;
    const dx = Math.cos(a) * rad;
    const dz = Math.sin(a) * rad * 0.78;
    dummy.position.set(dx, 0.045, dz);
    dummy.rotation.set((i % 3 - 1) * 0.15, a, 0);
    dummy.scale.setScalar(0.8 + (i % 4) * 0.15);
    dummy.updateMatrix();
    daisyInst.setMatrixAt(i, dummy.matrix);
    daisyInst.setColorAt(i, new THREE.Color(daisyPalette[i % daisyPalette.length]));
  }
  daisyInst.computeBoundingSphere();
  root.add(daisyInst);

  return {
    root,
    windUniforms,
    foliageMaterial,
    grassMaterial,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
