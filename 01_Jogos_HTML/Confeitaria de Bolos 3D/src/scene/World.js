import { CONFIG, MASSES, FILLINGS, FROSTINGS } from '../core/Config.js';
import { clamp, mixHexColors } from '../core/Utils.js';

export function createWorld(THREE, scene, mats, foodGeometry, decorFactory, creamSim, pipingSim) {
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  function addMesh(geometry, material, x = 0, y = 0, z = 0, parent = worldGroup, shadow = true) {
    const obj = new THREE.Mesh(geometry, material);
    obj.position.set(x, y, z);
    obj.castShadow = shadow;
    obj.receiveShadow = true;
    parent.add(obj);
    return obj;
  }

  const box = (w, h, d, m, x, y, z, p = worldGroup) => addMesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, p);
  const cyl = (r1, r2, h, m, x, y, z, p = worldGroup, n = 28) =>
    addMesh(new THREE.CylinderGeometry(r1, r2, h, n), m, x, y, z, p);
  const sphere = (r, m, x, y, z, p = worldGroup) => addMesh(new THREE.SphereGeometry(r, 14, 10), m, x, y, z, p);
  const lathe = (pts, m, x, y, z, p = worldGroup, n = 48) =>
    addMesh(
      new THREE.LatheGeometry(
        pts.map(([a, b]) => new THREE.Vector2(a, b)),
        n,
      ),
      m,
      x,
      y,
      z,
      p,
    );

  // Palette materials
  const marble = mats.mat('#ece0d1', 0.35, 0, 'marble');
  const wood = mats.mat('#b59476', 0.65, 0, 'grain');
  const darkWood = mats.mat('#6b4d3b', 0.6, 0, 'grain');
  const brass = mats.mat('#c29c5c', 0.28, 0.78);
  const ceramic = mats.mat('#f7f0e4', 0.25);
  const rose = mats.mat('#b58a83', 0.62);
  const wall = mats.mat('#d7bfa9', 0.85);
  const tileMat = mats.mat('#efe3d5', 0.42, 0, 'tile');
  const steel = mats.mat('#c2bfb8', 0.24, 0.84);
  const glass = mats.glassMat('#eef6f8', 0.32);

  // 1. Floor, Walls, Wainscoting & Atelier Window
  box(22, 0.16, 20, wood, 0, -0.09, 0);
  box(18, 8.5, 0.2, wall, 0, 4.0, -4.6);
  box(0.2, 8.5, 14, mats.mat('#cbb39f', 0.88), -6.5, 4.0, 0);
  box(0.2, 8.5, 14, mats.mat('#d6c2b0', 0.88), 6.5, 4.0, 0);
  box(17, 1.4, 0.08, tileMat, 0, 1.8, -4.46);
  for (let i = -6; i <= 6; i++) {
    box(0.04, 3.1, 0.045, mats.mat('#b79b85', 0.78), i * 1.05, 2.5, -4.42);
  }
  box(17, 0.08, 0.09, mats.mat('#e5cfb6', 0.58), 0, 1.1, -4.38);

  // Window with sunlit glass
  box(2.7, 2.6, 0.12, mats.mat('#f4dfc4', 0.8), -3.5, 3.45, -4.38);
  box(2.4, 2.34, 0.1, new THREE.MeshBasicMaterial({ color: '#fbf0dc' }), -3.5, 3.45, -4.3, worldGroup, false);
  for (const x of [-4.7, -3.5, -2.3]) box(0.06, 2.42, 0.16, wood, x, 3.45, -4.2);
  for (const y of [2.28, 3.45, 4.62]) box(2.46, 0.06, 0.16, wood, -3.5, y, -4.2);

  // 2. Main Marble Island & Modeled Cabinetry
  box(9.6, 0.18, 4.0, marble, 0, 0.95, 0);
  box(9.2, 0.84, 3.65, rose, 0, 0.44, 0);
  box(9.35, 0.025, 0.02, brass, 0, 0.87, 1.86);
  for (let i = -3; i <= 3; i++) {
    box(1.14, 0.7, 0.045, mats.mat('#b98e87', 0.64), i * 1.24, 0.45, 1.84);
    box(0.36, 0.036, 0.09, brass, i * 1.24, 0.65, 1.9);
  }

  // 3. Shelves with Transparent Glass Jars & Porcelain Ware
  box(4.6, 0.12, 0.68, wood, 1.9, 3.15, -4.1);
  box(4.6, 0.12, 0.68, wood, 1.9, 4.42, -4.1);
  const jarColors = ['#f6eedc', '#faf7f0', '#6b3e26', '#e0a8a3', '#c9cfb2', '#d6c1a4'];
  for (let j = 0; j < 6; j++) {
    const x = 0.0 + j * 0.76;
    cyl(0.21, 0.21, 0.56, glass, x, 3.49, -4.12, worldGroup, 18);
    cyl(0.18, 0.18, 0.36, mats.mat(jarColors[j], 0.75), x, 3.4, -4.12, worldGroup, 16);
    cyl(0.22, 0.22, 0.06, brass, x, 3.79, -4.12, worldGroup, 18);
    cyl(0.2, 0.23, 0.24, ceramic, x, 4.6, -4.12, worldGroup, 18);
  }

  // 4. Interactive Professional Oven (Left-Back Station: x = -4.6, z = -2.2)
  const ovenGroup = new THREE.Group();
  ovenGroup.position.set(-4.6, 0, -2.2);
  worldGroup.add(ovenGroup);
  box(1.9, 2.1, 1.6, steel, 0, 1.05, 0, ovenGroup);
  box(1.65, 1.05, 1.35, mats.mat('#2e2826', 0.6), 0, 1.35, 0.12, ovenGroup);
  box(1.6, 0.04, 1.2, steel, 0, 1.15, 0.12, ovenGroup); // Oven rack
  // Oven door (pivots around bottom hinge)
  const ovenDoorPivot = new THREE.Group();
  ovenDoorPivot.position.set(0, 0.85, 0.82);
  ovenGroup.add(ovenDoorPivot);
  box(1.72, 1.0, 0.06, steel, 0, 0.5, 0, ovenDoorPivot);
  box(1.32, 0.66, 0.07, glass, 0, 0.52, 0, ovenDoorPivot);
  box(1.1, 0.05, 0.1, brass, 0, 0.92, 0.07, ovenDoorPivot);
  // Oven pan & dynamic batter inside oven
  const ovenPan = cyl(0.42, 0.39, 0.16, steel, 0, 1.25, 0.12, ovenGroup, 24);
  const ovenBatterMat = new THREE.MeshStandardMaterial({ color: '#d5a467', roughness: 0.85 });
  const ovenBatter = addMesh(new THREE.CylinderGeometry(0.39, 0.39, 0.14, 24), ovenBatterMat, 0, 1.28, 0.12, ovenGroup);
  ovenBatter.visible = false;

  // 5. Functional Planetary Stand Mixer (Right-Back Station: x = 3.2, z = -1.1)
  const mixerGroup = new THREE.Group();
  mixerGroup.position.set(3.2, 1.04, -1.05);
  worldGroup.add(mixerGroup);
  box(0.65, 0.08, 0.9, mats.mat('#e8dcd0', 0.32), 0, 0.04, 0, mixerGroup);
  box(0.28, 0.68, 0.34, mats.mat('#e8dcd0', 0.32), 0, 0.4, -0.26, mixerGroup);
  box(0.32, 0.24, 0.78, mats.mat('#e8dcd0', 0.32), 0, 0.72, -0.02, mixerGroup);
  cyl(0.06, 0.06, 0.12, brass, 0.17, 0.72, -0.06, mixerGroup, 12).rotation.z = Math.PI / 2;
  // Mixer stainless bowl
  lathe(
    [
      [0, 0],
      [0.22, 0],
      [0.32, 0.16],
      [0.34, 0.38],
      [0.31, 0.38],
      [0.28, 0.17],
      [0.19, 0.04],
      [0, 0.04],
    ],
    steel,
    0,
    0.08,
    0.16,
    mixerGroup,
    24,
  );
  // Mixer rotating beater & dynamic batter
  const beaterPivot = new THREE.Group();
  beaterPivot.position.set(0, 0.6, 0.16);
  mixerGroup.add(beaterPivot);
  cyl(0.02, 0.02, 0.32, steel, 0, -0.16, 0, beaterPivot, 10);
  addMesh(new THREE.TorusGeometry(0.11, 0.012, 8, 16), steel, 0, -0.3, 0, beaterPivot);
  const mixerBatterMat = new THREE.MeshStandardMaterial({ color: '#f5ede0', roughness: 0.48 });
  const mixerBatter = addMesh(
    new THREE.CylinderGeometry(0.27, 0.2, 0.14, 20),
    mixerBatterMat,
    0,
    0.2,
    0.16,
    mixerGroup,
  );
  mixerBatter.visible = false;

  // 6. Refrigerated Display Case (Right-Back: x = 4.6, z = -3.1)
  const fridgeGroup = new THREE.Group();
  fridgeGroup.position.set(4.5, 0, -3.2);
  worldGroup.add(fridgeGroup);
  box(2.1, 1.0, 1.3, darkWood, 0, 0.5, 0, fridgeGroup);
  box(2.05, 1.25, 1.22, glass, 0, 1.62, 0, fridgeGroup);
  box(1.9, 0.04, 1.0, glass, 0, 1.45, 0, fridgeGroup);
  box(1.9, 0.04, 1.0, glass, 0, 1.9, 0, fridgeGroup);
  cyl(0.26, 0.26, 0.16, mats.mat('#e0a4a9', 0.45), -0.45, 1.56, 0, fridgeGroup, 18);
  cyl(0.22, 0.22, 0.18, mats.mat('#70442c', 0.4), 0.45, 1.57, 0, fridgeGroup, 18);

  // 7. Prep Station (Left Counter: Digital Scale, Bowls, Cutting Board, Knife, Fruit Basket)
  // Digital Scale (x = -2.4, z = 0.85)
  const scaleGroup = new THREE.Group();
  scaleGroup.position.set(-2.35, 1.05, 0.85);
  worldGroup.add(scaleGroup);
  box(0.55, 0.07, 0.65, ceramic, 0, 0.035, 0, scaleGroup);
  cyl(0.22, 0.22, 0.025, steel, 0, 0.08, -0.05, scaleGroup, 20);
  const scaleCanvas = document.createElement('canvas');
  scaleCanvas.width = 128;
  scaleCanvas.height = 48;
  const scaleCtx = scaleCanvas.getContext('2d');
  const scaleTex = new THREE.CanvasTexture(scaleCanvas);
  const scaleScreen = addMesh(
    new THREE.PlaneGeometry(0.32, 0.12),
    new THREE.MeshBasicMaterial({ map: scaleTex }),
    0,
    0.072,
    0.22,
    scaleGroup,
    false,
  );
  scaleScreen.rotation.x = -Math.PI / 2;

  function updateScaleDisplay(grams) {
    scaleCtx.fillStyle = '#d7e3d4';
    scaleCtx.fillRect(0, 0, 128, 48);
    scaleCtx.fillStyle = '#1f2b22';
    scaleCtx.font = 'bold 24px monospace';
    scaleCtx.textAlign = 'right';
    scaleCtx.fillText(`${Math.round(grams)} g`, 118, 32);
    scaleTex.needsUpdate = true;
  }
  updateScaleDisplay(0);

  // Cutting Board & Knife (x = -1.6, z = 1.15)
  box(0.75, 0.045, 0.52, wood, -1.6, 1.06, 1.15);
  const knife = box(0.05, 0.02, 0.42, steel, -1.38, 1.09, 1.16);
  knife.rotation.y = 0.25;
  box(0.045, 0.03, 0.18, darkWood, -1.33, 1.095, 1.38).rotation.y = 0.25;

  // Fruit Basket (x = -3.4, z = -0.3)
  lathe(
    [
      [0, 0],
      [0.36, 0],
      [0.52, 0.2],
      [0.48, 0.22],
      [0.34, 0.03],
      [0, 0.03],
    ],
    mats.mat('#b5895a', 0.8, 0, 'grain'),
    -3.4,
    1.04,
    -0.3,
    worldGroup,
    20,
  );
  const basketFruits = [
    ['Morango', '#c43145', -3.5, 1.12, -0.32],
    ['Limão', '#e6d453', -3.3, 1.14, -0.22],
    ['Mirtilo', '#39466e', -3.38, 1.12, -0.38],
    ['Pêssego', '#f09c67', -3.26, 1.14, -0.34],
  ];
  for (const [fKind, fCol, fx, fy, fz] of basketFruits) {
    const fObj = addMesh(foodGeometry.makeFruitGeometry(fKind, false), mats.mat(fCol, 0.36, 0, 'fruit'), fx, fy, fz);
    fObj.scale.setScalar(0.14);
  }

  // Porcelain bowls, piping bag, spatula, potted herb (right side)
  for (let i = 0; i < 4; i++) cyl(0.64, 0.6, 0.045, ceramic, -2.55, 1.06 + i * 0.052, 0.03);
  cyl(0.55, 0.55, 0.27, mats.mat(MASSES.Baunilha.color, 0.88, 0, 'cake'), -2.55, 1.28, 0.03);
  cyl(0.46, 0.46, 0.23, mats.mat(MASSES.Chocolate.color, 0.88, 0, 'cake'), -2.7, 1.18, -1.03);

  function addBowl(x, z, color, r = 0.43, matOverride = ceramic) {
    lathe(
      [
        [0, 0],
        [r * 0.52, 0],
        [r * 0.58, 0.06],
        [r * 0.83, 0.13],
        [r, 0.32],
        [r, 0.35],
        [r * 0.92, 0.35],
        [r * 0.84, 0.21],
        [r * 0.48, 0.08],
        [0, 0.08],
      ],
      matOverride,
      x,
      1.05,
      z,
    );
    lathe(
      [
        [0, 0.23],
        [r * 0.77, 0.23],
        [r * 0.85, 0.26],
        [r * 0.7, 0.32],
        [r * 0.42, 0.35],
        [0, 0.34],
      ],
      mats.mat(color, 0.45, 0, 'cream'),
      x,
      1.05,
      z,
    );
  }
  addBowl(2.35, 0.48, '#dda3a5');
  addBowl(3.28, 0.05, '#f8e5c5', 0.36, glass);
  addBowl(2.78, -0.85, '#694332', 0.38, steel);

  // Piping bag & Spatula on counter
  const bag = new THREE.Group();
  worldGroup.add(bag);
  bag.position.set(2.0, 1.13, 1.25);
  bag.rotation.set(Math.PI / 2.05, 0, -0.8);
  lathe(
    [
      [0, 0],
      [0.075, 0.07],
      [0.13, 0.25],
      [0.22, 0.62],
      [0.19, 0.74],
      [0.12, 0.8],
      [0, 0.81],
    ],
    mats.mat('#e6c7b5', 0.72, 0, 'grain'),
    0,
    0,
    0,
    bag,
  );
  lathe(
    [
      [0.025, -0.2],
      [0.075, -0.06],
      [0.095, 0.07],
      [0.06, 0.08],
    ],
    steel,
    0,
    0,
    0,
    bag,
  );
  const spat = box(0.16, 0.035, 0.58, steel, 1.25, 1.07, 1.32);
  spat.rotation.y = -0.5;
  box(0.13, 0.08, 0.48, wood, 1.49, 1.09, 1.72).rotation.y = -0.5;

  // Potted herb
  cyl(0.35, 0.25, 0.39, mats.mat('#c1a18b', 0.85), 4.0, 1.24, -1.13);
  cyl(0.32, 0.32, 0.025, mats.mat('#70533c', 0.95), 4.0, 1.45, -1.13);
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4;
    const h = 0.35 + (i % 3) * 0.16;
    const stem = cyl(0.013, 0.016, h, mats.mat('#64714b', 0.8), 4 + Math.sin(a) * 0.08, 1.45 + h / 2, -1.13 + Math.cos(a) * 0.08, worldGroup, 8);
    stem.rotation.z = Math.sin(a) * 0.25;
    const leaf = sphere(0.15, mats.mat(i % 2 ? '#73835a' : '#8a9665', 0.7), 4 + Math.sin(a) * 0.23, 1.45 + h, -1.13 + Math.cos(a) * 0.23);
    leaf.scale.set(0.52, 1.6, 0.18);
    leaf.rotation.set(0.6, a, Math.sin(a) * 0.7);
  }

  // Contact shadow under turntable
  {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 3, 64, 64, 64);
    g.addColorStop(0, '#49342870');
    g.addColorStop(1, '#49342800');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false });
    const o = addMesh(new THREE.PlaneGeometry(3.8, 3.8), m, 0, 1.042, 0, worldGroup, false);
    o.rotation.x = -Math.PI / 2;
  }

  // Linen napkin
  const fabric = box(1.18, 0.028, 0.77, mats.mat('#b88180', 0.98, 0, 'grain'), -2.3, 1.055, 1.23);
  fabric.rotation.y = -0.12;

  // 8. Photo Studio Corner (Right-Side Backdrop: x = 4.6, z = 0.2)
  const studioBackdrop = addMesh(
    new THREE.CylinderGeometry(1.5, 1.5, 2.2, 24, 1, true, Math.PI * 0.7, Math.PI * 0.9),
    mats.mat('#f4ece1', 0.9),
    4.6,
    2.14,
    0.2,
  );
  studioBackdrop.material.side = THREE.DoubleSide;

  // 9. Turntable & Hero Cake Group
  const turn = new THREE.Group();
  turn.position.y = CONFIG.base;
  worldGroup.add(turn);
  lathe(
    [
      [0, 0],
      [0.68, 0],
      [0.72, 0.025],
      [0.73, 0.065],
      [0.48, 0.1],
      [0.23, 0.15],
      [0.17, 0.23],
      [0.23, 0.29],
      [0.82, 0.31],
      [1.39, 0.31],
      [1.43, 0.34],
      [1.43, 0.39],
      [1.4, 0.42],
      [0, 0.42],
    ],
    ceramic,
    0,
    0.88,
    0,
    worldGroup,
    64,
  );
  cyl(1.36, 1.36, 0.045, brass, 0, 1.292, 0, worldGroup, 48);
  cyl(1.26, 1.26, 0.055, mats.mat('#fbf1dd', 0.45), 0, 0.027, 0, turn, 48);

  const cakeGroup = new THREE.Group();
  cakeGroup.position.y = 0.055;
  turn.add(cakeGroup);

  const bodyGroup = new THREE.Group();
  const decorGroup = new THREE.Group();
  const strokeGroup = new THREE.Group();
  cakeGroup.add(bodyGroup, decorGroup, strokeGroup);

  let hitMeshes = [];
  let bodyKey = '';
  let decorKey = '';
  let strokeKey = '';
  const decorMeshes = [];

  function creamRadius(y, angle, top, finish, baseRadius = CONFIG.radius, useField = false) {
    const edge = Math.max(0, Math.min(y, top - y));
    let r = baseRadius + 0.048 - 0.022 * Math.max(0, 1 - edge / 0.062) ** 2;
    if (finish === 'Espatulado') {
      r += 0.005 * Math.sin(y * 88 + angle * 2) + 0.004 * Math.sin(angle * 18 + y * 20);
    } else if (finish === 'Ondulado') {
      r += 0.015 * Math.cos(angle * 20) + 0.006 * Math.sin(y * 25);
    } else if (finish === 'Rústico') {
      r += 0.012 * Math.sin(angle * 7 + y * 14) + 0.008 * Math.cos(y * 32);
    }
    if (useField) {
      const sample = creamSim.sampleSide(clamp(y / Math.max(0.01, top), 0, 1), (angle + Math.PI) / (Math.PI * 2));
      r += (sample.t - 0.052) * 0.7;
    }
    return r;
  }

  function buildFrostingMesh(top, finish, shape, baseRadius, cutAngle, matObj) {
    if (shape === 'Quadrado' || shape === 'Retangular' || shape === 'Coração') {
      const geo = foodGeometry.makeCakeLayerGeometry(shape, baseRadius + 0.04, top, false, 0, cutAngle);
      return addMesh(geo, matObj, 0, 0, 0, bodyGroup);
    }

    const positions = [];
    const indices = [];
    const uvs = [];
    const radial = 72;
    const vertical = Math.max(8, Math.ceil(top * 28));
    const rings = [
      [0, 0],
      [0, 0.96],
    ];
    for (let i = 0; i <= vertical; i++) rings.push([0.008 + ((top - 0.019) * i) / vertical, 1]);
    rings.push([top - 0.002, 0.98], [top, 0.94], [top, 0.65], [top, 0.3], [top, 0]);

    const thetaTotal = cutAngle > 0 ? Math.PI * 2 - cutAngle : Math.PI * 2;
    for (let row = 0; row < rings.length; row++) {
      const [y, fraction] = rings[row];
      for (let col = 0; col <= radial; col++) {
        const angle = (col / radial) * thetaTotal;
        const r = creamRadius(y, angle, top, finish, baseRadius, true) * fraction;
        positions.push(r * Math.cos(angle), y, r * Math.sin(angle));
        uvs.push(col / radial, (row + y) / rings.length);
        if (row < rings.length - 1 && col < radial) {
          const a = row * (radial + 1) + col;
          indices.push(a, a + radial + 1, a + 1, a + 1, a + radial + 1, a + radial + 2);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return addMesh(geo, matObj, 0, 0, 0, bodyGroup);
  }

  function syncCake(state, physicsMetrics, forceBody = false) {
    const nextBodyKey = JSON.stringify([state.shape, state.layers, state.coat, state.finish, state.cutAngle, forceBody ? Math.random() : 0]);
    if (bodyKey !== nextBodyKey) {
      bodyKey = nextBodyKey;
      for (const child of [...bodyGroup.children]) {
        bodyGroup.remove(child);
        child.geometry?.dispose();
      }
      hitMeshes = [];

      const shape = state.shape || 'Redondo';
      const cutAngle = state.cutAngle || 0;
      const bounds = foodGeometry.getShapeBounds(shape, 0);
      const baseRadius = bounds.rx;

      if (state.coat && state.layers.length) {
        const fSpec = FROSTINGS[state.coat] || FROSTINGS.Marfim;
        const totalH = state.layers.reduce((acc, l, i) => {
          const compH = physicsMetrics?.compressedFillings[i]?.height ?? (l.f ? CONFIG.fillingHeight : 0);
          return acc + l.h + compH;
        }, 0) + CONFIG.coatHeight;

        const creamMat = mats.mat(fSpec.color, fSpec.roughness, 0, 'cream');
        if (shape === 'Andares') {
          let y = 0;
          state.layers.forEach((l, i) => {
            const r = CONFIG.radius * (l.scale ?? Math.max(0.55, 1 - i * 0.22));
            const h = l.h + CONFIG.coatHeight;
            const m = buildFrostingMesh(h, state.finish, 'Redondo', r, cutAngle, creamMat);
            m.position.set(l.offsetX || 0, y, l.offsetZ || 0);
            hitMeshes.push(m);
            y += l.h + (l.f ? CONFIG.fillingHeight * 0.5 : 0);
          });
        } else {
          hitMeshes.push(buildFrostingMesh(totalH, state.finish, shape, baseRadius, cutAngle, creamMat));
        }
      } else {
        let y = 0;
        state.layers.forEach((layer, i) => {
          const mSpec = MASSES[layer.m] || MASSES.Baunilha;
          const r = baseRadius * (layer.scale ?? 1);
          const color = mixHexColors(mSpec.color, '#3e2314', clamp(((layer.browning ?? 0.45) - 0.45) * 0.8, 0, 0.7));
          const spongeMat = mats.mat(color, 0.88, 0, 'cake');
          const geo = foodGeometry.makeCakeLayerGeometry(shape, r, layer.h, true, layer.dome ?? 0, cutAngle);
          const mObj = addMesh(geo, spongeMat, layer.offsetX || 0, y, layer.offsetZ || 0, bodyGroup);
          hitMeshes.push(mObj);
          y += layer.h;

          if (layer.f) {
            const comp = physicsMetrics?.compressedFillings[i];
            const fH = comp?.height ?? CONFIG.fillingHeight;
            const bulge = comp?.bulge ?? 1;
            const fSpec = FILLINGS[layer.f] || FILLINGS.Morango;
            const fGeo = foodGeometry.makeCakeLayerGeometry(shape, (r + 0.008) * bulge, fH, false, 0, cutAngle);
            const fObj = addMesh(
              fGeo,
              mats.mat(fSpec.color, fSpec.roughness, 0, 'cream'),
              layer.offsetX || 0,
              y,
              layer.offsetZ || 0,
              bodyGroup,
            );
            hitMeshes.push(fObj);
            y += fH;
          }
        });
      }
    }

    // Sync decorations
    const nextDecorKey = JSON.stringify([state.decor, state.layers.length, state.coat, state.shape]);
    if (decorKey !== nextDecorKey) {
      decorKey = nextDecorKey;
      for (const m of decorMeshes) decorGroup.remove(m);
      decorMeshes.length = 0;

      const totalH = state.layers.reduce((a, l) => a + l.h + (l.f ? CONFIG.fillingHeight : 0), 0);
      const topY = totalH + (state.coat ? CONFIG.coatHeight : 0);
      const up = new THREE.Vector3(0, 1, 0);

      for (const d of state.decor) {
        const geo = decorFactory.getGeometry(d.kind);
        const baseMat = decorFactory.getMaterial(d.kind).clone();
        baseMat.color.set(d.color);
        const obj = new THREE.Mesh(geo, baseMat);
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.userData.decorId = d.id;

        if (d.side) {
          const y = clamp(d.u * totalH, 0.06, Math.max(0.06, totalH - 0.075));
          const angle = Math.atan2(d.z, d.x);
          const r = state.coat ? creamRadius(y, angle, topY, state.finish) : CONFIG.radius;
          obj.position.set(r * Math.cos(angle), y, r * Math.sin(angle));
          const norm = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
          obj.quaternion.setFromUnitVectors(up, norm);
        } else {
          obj.position.set(d.x, topY, d.z);
          obj.rotation.set(0, d.rotY ?? 0, 0);
        }
        obj.scale.setScalar(d.size);
        decorGroup.add(obj);
        decorMeshes.push(obj);
      }
    }

    // Sync continuous piping strokes
    const nextStrokeKey = JSON.stringify(state.strokes || []);
    if (strokeKey !== nextStrokeKey) {
      strokeKey = nextStrokeKey;
      for (const c of [...strokeGroup.children]) {
        strokeGroup.remove(c);
        c.geometry?.dispose();
        c.material?.dispose();
      }
      for (const stroke of state.strokes || []) {
        const geo = pipingSim.buildStrokeGeometry(stroke);
        if (!geo) continue;
        const m = new THREE.MeshPhysicalMaterial({
          color: stroke.color,
          roughness: 0.44,
          clearcoat: 0.16,
          clearcoatRoughness: 0.45,
        });
        const meshObj = new THREE.Mesh(geo, m);
        meshObj.castShadow = true;
        meshObj.receiveShadow = true;
        strokeGroup.add(meshObj);
      }
    }
  }

  function updateStationVisuals(thermal, mixing, prepSummary) {
    // Oven door rotation & batter rise/browning
    const targetRot = thermal.state.doorOpen ? Math.PI * 0.42 : 0;
    ovenDoorPivot.rotation.x += (targetRot - ovenDoorPivot.rotation.x) * 0.2;
    ovenBatter.visible = thermal.state.panInserted;
    if (thermal.state.panInserted) {
      const mSpec = MASSES[thermal.state.massType] || MASSES.Baunilha;
      const browned = mixHexColors(mSpec.color, '#2e160a', clamp(thermal.state.browning, 0, 1));
      ovenBatterMat.color.set(browned);
      ovenBatter.scale.y = 0.55 + thermal.state.rise * 0.75;
    }

    // Mixer beater rotation & batter inside stainless bowl
    beaterPivot.rotation.y = mixing.state.beaterAngle;
    mixerBatter.visible = prepSummary.totalMass > 0;
    if (mixerBatter.visible) {
      mixerBatterMat.color.set(prepSummary.color);
      mixerBatter.scale.y = 0.4 + prepSummary.fillLevel * 0.9;
      mixerBatter.rotation.y = mixing.state.swirlAngle;
    }
    updateScaleDisplay(prepSummary.totalMass);
  }

  function dispose() {
    worldGroup.traverse((o) => {
      o.geometry?.dispose();
    });
  }

  return {
    turn,
    cakeGroup,
    get hitMeshes() {
      return hitMeshes;
    },
    get decorMeshes() {
      return decorMeshes;
    },
    syncCake,
    updateStationVisuals,
    dispose,
  };
}
