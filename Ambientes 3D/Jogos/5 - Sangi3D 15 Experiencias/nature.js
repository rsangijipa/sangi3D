import { THREE, clamp, rng } from './runtime.js';
import { navigator, withNavigation, atmosphereAudio } from './navigation.js';
import { atmosphere, mat, glow, wood, box, beam, orb, tube, rocks, boxes, group, sign, lamp, precip, mesh, cuspTerrain, trees, surfaceMaterial, specks, batch } from './scenery.js';

// ─── PASS 01: URBAN BLOCKOUT ────────────────────────────────────────────────

function createUrbanBlock(ctx) {
  const scene = ctx.scene;
  const random = rng(42);
  const buildings = [];
  const streets = [];
  const plazas = [];
  // Coletas de detalhes instanciáveis (reduz draw calls drasticamente)
  const windowFrames = []; // [x,y,z,w,h,d] já em espaço de mundo
  const windows = [];
  const trims = [];

  // Ground plane — asphalt base
  const groundMat = surfaceMaterial(0x3a3a3a, 'asphalt', 8);
  const ground = mesh(scene, new THREE.PlaneGeometry(120, 120), groundMat, [0, 0, 0]);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;

  // Sidewalk borders
  const sidewalkMat = surfaceMaterial(0x8a8a7a, 'stone', 4);
  const sidewalkGeo = new THREE.BoxGeometry(1, 0.15, 1);
  const sidewalks = [];

  // Street grid: 3x3 blocks with streets between
  const blockSize = 24;
  const streetWidth = 8;
  const totalSize = blockSize * 3 + streetWidth * 2;

  for (let bx = 0; bx < 3; bx++) {
    for (let bz = 0; bz < 3; bz++) {
      const cx = (bx - 1) * (blockSize + streetWidth);
      const cz = (bz - 1) * (blockSize + streetWidth);

      // Sidewalk perimeter
      const sw = blockSize + 2;
      sidewalks.push([cx, 0.075, cz - blockSize / 2 - 0.5, sw, 0.15, 1]);
      sidewalks.push([cx, 0.075, cz + blockSize / 2 + 0.5, sw, 0.15, 1]);
      sidewalks.push([cx - blockSize / 2 - 0.5, 0.075, cz, 1, 0.15, sw]);
      sidewalks.push([cx + blockSize / 2 + 0.5, 0.075, cz, 1, 0.15, sw]);

      // Determine block type
      const isPlaza = (bx === 1 && bz === 1); // Center block is plaza
      const isPark = (bx === 0 && bz === 2);  // One corner is transition park

      if (isPlaza) {
        plazas.push({ x: cx, z: cz, w: blockSize, d: blockSize, type: 'plaza' });
        // Plaza floor — lighter stone
        const plazaMat = surfaceMaterial(0x9a8f7a, 'stone', 6);
        const plazaFloor = mesh(scene, new THREE.PlaneGeometry(blockSize, blockSize), plazaMat, [cx, 0.02, cz]);
        plazaFloor.rotation.x = -Math.PI / 2;
        // Central fountain base
        box(scene, sidewalkMat, cx, 0.3, cz, 4, 0.6, 4);
        box(scene, sidewalkMat, cx, 0.65, cz, 3.6, 0.15, 3.6);
        // Benches around plaza
        for (const [dx, dz, ry] of [[-6, 0, 0], [6, 0, Math.PI], [0, -6, Math.PI / 2], [0, 6, -Math.PI / 2]]) {
          const bench = group(scene, cx + dx, 0, cz + dz);
          bench.rotation.y = ry;
          box(bench, wood(0x6b4c2a), 0, 0.45, 0, 1.8, 0.08, 0.5);
          box(bench, wood(0x6b4c2a), 0, 0.7, -0.22, 1.8, 0.5, 0.06);
          for (const sx of [-0.7, 0.7]) box(bench, mat(0x4a4a4a, { metalness: .6 }), sx, 0.22, 0, 0.08, 0.45, 0.4);
        }
      } else if (isPark) {
        plazas.push({ x: cx, z: cz, w: blockSize, d: blockSize, type: 'park' });
        // Park — soil/grass base
        const parkMat = surfaceMaterial(0x5a7a4a, 'soil', 4);
        const parkFloor = mesh(scene, new THREE.PlaneGeometry(blockSize, blockSize), parkMat, [cx, 0.02, cz]);
        parkFloor.rotation.x = -Math.PI / 2;
      } else {
        // Building block — 2-4 buildings per block
        const numBuildings = 2 + Math.floor(random() * 3);
        const buildingPlots = subdivideBlock(cx, cz, blockSize, numBuildings, random);
        for (const plot of buildingPlots) {
          const height = 6 + random() * 18;
          const style = Math.floor(random() * 4);
          const building = createBuilding(scene, plot.x, plot.z, plot.w, plot.d, height, style, random, windowFrames, windows, trims);
          buildings.push(building);
        }
      }
    }
  }

  // Batch sidewalks
  boxes(scene, sidewalkMat, sidewalks);

  // Instancia janelas e molduras — poucas draw calls em vez de milhares
  const frameGeo = new THREE.BoxGeometry(1, 1, 1);
  const windowGeo = new THREE.BoxGeometry(1, 1, 1);
  const frameMat = mat(0x8a7d6e);
  const windowMat = mat(0x2a4a6a, { metalness: .3, roughness: .1, emissive: 0x1a2a3a, emissiveIntensity: .2 });
  const trimGeo = new THREE.BoxGeometry(1, 1, 1);
  const trimMat = mat(0x8a7d6e);
  const frameMesh = batch(scene, frameGeo, frameMat, windowFrames);
  const windowMesh = batch(scene, windowGeo, windowMat, windows);
  const trimMesh = batch(scene, trimGeo, trimMat, trims);
  frameMesh.castShadow = false; windowMesh.castShadow = false; trimMesh.castShadow = false;

  // Street markings
  const markingMat = mat(0xccccaa, { roughness: .9 });
  const markings = [];
  for (let i = -1; i <= 1; i++) {
    const offset = i * (blockSize + streetWidth);
    for (let x = -totalSize / 2; x < totalSize / 2; x += 4) {
      markings.push([x, 0.01, offset, 2, 0.02, 0.15]);
    }
    for (let z = -totalSize / 2; z < totalSize / 2; z += 4) {
      markings.push([offset, 0.01, z, 0.15, 0.02, 2]);
    }
  }
  boxes(scene, markingMat, markings);

  // Street lamps — instanciados (poucas draw calls)
  const lampPosts = [];
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      const x = i * (blockSize + streetWidth) + blockSize / 2 + 1;
      const z = j * (blockSize + streetWidth) + blockSize / 2 + 1;
      lampPosts.push([x, 2.5, z, 0.06, 5, 0.06]);
      lampPosts.push([-x, 2.5, z, 0.06, 5, 0.06]);
      lampPosts.push([x, 2.5, -z, 0.06, 5, 0.06]);
      lampPosts.push([-x, 2.5, -z, 0.06, 5, 0.06]);
    }
  }
  const poleMat = mat(0x3a3a3a, { metalness: .7, roughness: .4 });
  batch(scene, new THREE.CylinderGeometry(1, 1, 1, 8), poleMat, lampPosts);
  // Lâmpadas instanciadas como esferas emissivas
  const bulbMat = glow(0xffeebb, .6);
  batch(scene, new THREE.SphereGeometry(0.15, 8, 6), bulbMat, lampPosts.map(([x, y, z]) => [x, y + 2.6, z, 1, 1, 1]));

  return { buildings, plazas, streets, blockSize, streetWidth };
}

function subdivideBlock(cx, cz, size, count, random) {
  const plots = [];
  const half = size / 2;
  if (count === 2) {
    const split = (random() - 0.5) * size * 0.3;
    plots.push({ x: cx - half / 2 + split / 2, z: cz, w: half + split - 1, d: size - 2 });
    plots.push({ x: cx + half / 2 + split / 2, z: cz, w: half - split - 1, d: size - 2 });
  } else if (count === 3) {
    plots.push({ x: cx, z: cz - half / 2, w: size - 2, d: half - 1 });
    plots.push({ x: cx - half / 2, z: cz + half / 2, w: half - 1, d: half - 1 });
    plots.push({ x: cx + half / 2, z: cz + half / 2, w: half - 1, d: half - 1 });
  } else {
    plots.push({ x: cx - half / 2, z: cz - half / 2, w: half - 1, d: half - 1 });
    plots.push({ x: cx + half / 2, z: cz - half / 2, w: half - 1, d: half - 1 });
    plots.push({ x: cx - half / 2, z: cz + half / 2, w: half - 1, d: half - 1 });
    plots.push({ x: cx + half / 2, z: cz + half / 2, w: half - 1, d: half - 1 });
  }
  return plots;
}

function createBuilding(scene, x, z, w, d, height, style, random, windowFrames, windows, trims) {
  const building = group(scene, x, 0, z);
  const id = `bld-${Math.round(x)}-${Math.round(z)}`;
  const floors = Math.max(2, Math.floor(height / 3.2));
  const floorHeight = height / floors;

  // Style palettes
  const palettes = [
    { wall: 0xb5a89a, trim: 0x8a7d6e, roof: 0x6a5a4a, name: 'Residencial clássico' },
    { wall: 0x9a8a7a, trim: 0x7a6a5a, roof: 0x5a4a3a, name: 'Comercial antigo' },
    { wall: 0xa0a0a0, trim: 0x808080, roof: 0x606060, name: 'Moderno neutro' },
    { wall: 0xb0a090, trim: 0x908070, roof: 0x706050, name: 'Misto contemporâneo' },
  ];
  const pal = palettes[style];

  // Main body — malha individual para permitir inspeção por raycast
  const wallMat = surfaceMaterial(pal.wall, 'brick', 2);
  const body = box(building, wallMat, 0, height / 2, 0, w, height, d);
  body.castShadow = true;
  body.receiveShadow = true;
  body.userData = { buildingId: id, name: pal.name, floors, style };

  // Roof
  const roofMat = mat(pal.roof, { roughness: .85 });
  if (style === 0 || style === 1) {
    const roofGeo = new THREE.ConeGeometry(Math.max(w, d) * 0.72, 2.5, 4);
    const roof = mesh(building, roofGeo, roofMat, [0, height + 1.25, 0]);
    roof.rotation.y = Math.PI / 4;
  } else {
    box(building, roofMat, 0, height + 0.15, 0, w + 0.3, 0.3, d + 0.3);
    box(building, mat(pal.trim), 0, height + 0.45, 0, w + 0.1, 0.3, d + 0.1);
  }

  // Janelas — acumuladas em listas para instancing global (espaço de mundo)
  const windowW = 0.8, windowH = 1.2;
  const windowsPerFloor = Math.max(2, Math.floor(w / 3));
  for (let f = 0; f < floors; f++) {
    const fy = f * floorHeight + floorHeight * 0.55;
    for (let wi = 0; wi < windowsPerFloor; wi++) {
      const wx = -w / 2 + (wi + 0.5) * (w / windowsPerFloor);
      // Frente e fundo
      windowFrames.push([x + wx, fy, z + d / 2 + 0.04, windowW + 0.15, windowH + 0.15, 0.08]);
      windows.push([x + wx, fy, z + d / 2 + 0.08, windowW, windowH, 0.04]);
      windowFrames.push([x + wx, fy, z - d / 2 - 0.04, windowW + 0.15, windowH + 0.15, 0.08]);
      windows.push([x + wx, fy, z - d / 2 - 0.08, windowW, windowH, 0.04]);
    }
    // Laterais
    const sideWindows = Math.max(1, Math.floor(d / 4));
    for (let wi = 0; wi < sideWindows; wi++) {
      const wz = -d / 2 + (wi + 0.5) * (d / sideWindows);
      windowFrames.push([x + w / 2 + 0.04, fy, z + wz, 0.08, windowH + 0.15, windowW + 0.15]);
      windows.push([x + w / 2 + 0.08, fy, z + wz, 0.04, windowH, windowW]);
      windowFrames.push([x - w / 2 - 0.04, fy, z + wz, 0.08, windowH + 0.15, windowW + 0.15]);
      windows.push([x - w / 2 - 0.08, fy, z + wz, 0.04, windowH, windowW]);
    }
    // Cornija entre andares — instanciada
    if (f > 0) {
      trims.push([x, fy - floorHeight * 0.5, z + d / 2 + 0.04, w + 0.1, 0.12, 0.06]);
      trims.push([x, fy - floorHeight * 0.5, z - d / 2 - 0.04, w + 0.1, 0.12, 0.06]);
    }
  }

  // Ground floor entrance
  const doorMat = wood(0x4a2a1a);
  box(building, mat(pal.trim), 0, 1.1, d / 2 + 0.05, 1.4, 2.2, 0.12);
  box(building, doorMat, 0, 1.1, d / 2 + 0.1, 1.1, 2.0, 0.06);
  orb(building, mat(0xccaa66, { metalness: .8 }), 0.35, 1.1, d / 2 + 0.15, 0.04);

  // Balconies for residential
  if (style === 0 && floors > 2) {
    for (let f = 1; f < Math.min(floors, 4); f++) {
      const by = f * floorHeight + 0.1;
      box(building, mat(pal.trim), 0, by, d / 2 + 0.6, w * 0.6, 0.08, 1.2);
      for (let bx = -w * 0.28; bx <= w * 0.28; bx += 0.4) {
        tube(building, mat(0x3a3a3a, { metalness: .6 }), bx, by + 0.5, d / 2 + 1.1, 0.02, 1.0);
      }
      box(building, mat(0x3a3a3a, { metalness: .6 }), 0, by + 1.0, d / 2 + 1.1, w * 0.6, 0.04, 0.04);
    }
  }

  return { id, group: building, x, z, w, d, height, floors, style, name: pal.name, body };
}

// ─── PASS 02: ARCHITECTURAL ASSETS ──────────────────────────────────────────

function createArchitecturalDetails(ctx, urbanData) {
  const scene = ctx.scene;
  const random = rng(77);
  const details = [];
  // Coleções instanciáveis em espaço de mundo
  const escPlatform = [], escRail = [], pipes = [], steps = [], planters = [], awnings = [];

  for (const bld of urbanData.buildings) {
    const bx = bld.x, bz = bld.z, bw = bld.w, bd = bld.d;
    // Storefront awnings for commercial
    if (bld.style === 1) {
      const awningColors = [0x8a3a2a, 0x2a5a3a, 0x3a4a6a, 0x6a5a2a];
      const awnMat = mat(awningColors[Math.floor(random() * 4)], { roughness: .8 });
      const awn = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.8, 0.06, 1.5), awnMat);
      awn.position.set(bx, 3.2, bz + bd / 2 + 0.8);
      awn.rotation.x = -0.2;
      scene.add(awn);
      for (const sx of [-bw * 0.35, bw * 0.35]) {
        pipes.push([bx + sx, 1.6, bz + bd / 2 + 1.4, 0.03, 3.2, 0.03]);
      }
    }

    // Fire escape for taller buildings
    if (bld.height > 12 && bld.style !== 2) {
      for (let f = 1; f < Math.min(bld.floors, 5); f++) {
        const fy = f * (bld.height / bld.floors);
        escPlatform.push([bx + bw / 2 + 0.5, fy, bz, 1.0, 0.06, 2.0]);
        escRail.push([bx + bw / 2 + 1.0, fy + 0.5, bz - 0.9, 0.02, 1.0, 0.02]);
        escRail.push([bx + bw / 2 + 1.0, fy + 0.5, bz + 0.9, 0.02, 1.0, 0.02]);
      }
    }

    // Drainage pipes
    pipes.push([bx + bw / 2 - 0.1, bld.height / 2, bz + bd / 2 + 0.1, 0.05, bld.height, 0.05]);

    // Ground floor details — steps, planters
    if (random() > 0.3) {
      steps.push([bx, 0.1, bz + bd / 2 + 0.5, 2.0, 0.2, 1.0]);
    }
    if (random() > 0.5) {
      planters.push([bx + bw / 2 - 0.5, 0.3, bz + bd / 2 + 0.5, 0.6, 0.6, 0.6]);
    }
  }

  // Instancia os grupos coletados
  if (escPlatform.length) batch(scene, new THREE.BoxGeometry(1, 1, 1), mat(0x4a4a4a, { metalness: .7, roughness: .5 }), escPlatform);
  if (escRail.length) batch(scene, new THREE.CylinderGeometry(1, 1, 1, 6), mat(0x4a4a4a, { metalness: .7, roughness: .5 }), escRail);
  if (pipes.length) batch(scene, new THREE.CylinderGeometry(1, 1, 1, 8), mat(0x5a5a5a, { metalness: .5, roughness: .6 }), pipes);
  if (steps.length) batch(scene, new THREE.BoxGeometry(1, 1, 1), surfaceMaterial(0x9a8f7a, 'stone', 1), steps);
  if (planters.length) batch(scene, new THREE.BoxGeometry(1, 1, 1), surfaceMaterial(0x7a6a5a, 'stone', 1), planters);

  // Street furniture
  const benchMat = wood(0x5a3a1a);
  const metalMat = mat(0x3a3a3a, { metalness: .7 });

  // Bus stop
  const busStop = group(scene, 16, 0, -4);
  box(busStop, metalMat, 0, 1.5, 0, 3, 0.06, 1.5);
  for (const sx of [-1.4, 1.4]) tube(busStop, metalMat, sx, 0.75, 0, 0.04, 1.5);
  box(busStop, mat(0x2a4a6a, { transparent: true, opacity: .3 }), 0, 1.0, -0.7, 3, 1.5, 0.04);
  box(busStop, benchMat, 0, 0.45, 0, 2.5, 0.06, 0.4);

  // Trash bins — instanciados
  const binBodies = [], binTops = [];
  for (const [x, z] of [[12, 4], [-12, -4], [4, 12], [-4, -12], [20, 20], [-20, -20]]) {
    binBodies.push([x, 0.4, z, 0.25, 0.8, 0.25]);
    binTops.push([x, 0.82, z, 0.27, 0.04, 0.27]);
  }
  batch(scene, new THREE.CylinderGeometry(1, 1, 1, 10), mat(0x4a5a4a, { metalness: .4 }), binBodies);
  batch(scene, new THREE.CylinderGeometry(1, 1, 1, 10), metalMat, binTops);

  // Traffic lights — instanciados (poste, caixa e lentes)
  const tlPoles = [], tlBoxes = [], tlGreen = [], tlRed = [];
  for (const [x, z] of [[16, 16], [-16, 16], [16, -16], [-16, -16]]) {
    tlPoles.push([x, 2, z, 0.05, 4, 0.05]);
    tlBoxes.push([x, 4.2, z, 0.3, 0.8, 0.3]);
    tlGreen.push([x, 4.4, z + 0.16, 0.06, 0.06, 0.06]);
    tlRed.push([x, 4.0, z + 0.16, 0.06, 0.06, 0.06]);
  }
  batch(scene, new THREE.CylinderGeometry(1, 1, 1, 8), metalMat, tlPoles);
  batch(scene, new THREE.BoxGeometry(1, 1, 1), mat(0x2a2a2a), tlBoxes);
  batch(scene, new THREE.SphereGeometry(1, 8, 6), glow(0x00ff00, .5), tlGreen);
  batch(scene, new THREE.SphereGeometry(1, 8, 6), glow(0xff0000, .3), tlRed);

  return details;
}

// ─── PASS 03: URBAN MATERIALS ───────────────────────────────────────────────

function createDeteriorationSystem(ctx, urbanData) {
  const deteriorationOverlays = [];

  for (const bld of urbanData.buildings) {
    // Create crack/damage overlay planes that become visible with time
    const crackMat = new THREE.MeshStandardMaterial({
      color: 0x3a3a2a,
      transparent: true,
      opacity: 0,
      roughness: .95,
      depthWrite: false,
    });

    // Crack planes on walls
    const crackGeo = new THREE.PlaneGeometry(bld.w * 0.9, bld.height * 0.85);
    const frontCrack = mesh(bld.group, crackGeo, crackMat.clone(), [0, bld.height / 2, bld.d / 2 + 0.07]);
    const backCrack = mesh(bld.group, crackGeo, crackMat.clone(), [0, bld.height / 2, -bld.d / 2 - 0.07]);
    backCrack.rotation.y = Math.PI;

    // Moss/stain overlay at base
    const mossMat = new THREE.MeshStandardMaterial({
      color: 0x3a5a2a,
      transparent: true,
      opacity: 0,
      roughness: .9,
      depthWrite: false,
    });
    const mossGeo = new THREE.PlaneGeometry(bld.w + 0.2, 2);
    const frontMoss = mesh(bld.group, mossGeo, mossMat.clone(), [0, 1, bld.d / 2 + 0.08]);
    const backMoss = mesh(bld.group, mossGeo, mossMat.clone(), [0, 1, -bld.d / 2 - 0.08]);
    backMoss.rotation.y = Math.PI;

    // Rust stains on metal elements
    const rustMat = new THREE.MeshStandardMaterial({
      color: 0x6a3a1a,
      transparent: true,
      opacity: 0,
      roughness: .95,
      depthWrite: false,
    });

    deteriorationOverlays.push({
      building: bld,
      cracks: [frontCrack, backCrack],
      moss: [frontMoss, backMoss],
      rust: rustMat,
    });
  }

  // Ground deterioration — cracks in asphalt
  const groundCrackMat = new THREE.MeshStandardMaterial({
    color: 0x2a2a2a,
    transparent: true,
    opacity: 0,
    roughness: .95,
    depthWrite: false,
  });
  const groundCracks = [];
  const random = rng(99);
  for (let i = 0; i < 30; i++) {
    const x = (random() - 0.5) * 80;
    const z = (random() - 0.5) * 80;
    const w = 0.5 + random() * 3;
    const crack = mesh(ctx.scene, new THREE.PlaneGeometry(w, 0.1 + random() * 0.3), groundCrackMat.clone(), [x, 0.03, z]);
    crack.rotation.x = -Math.PI / 2;
    crack.rotation.z = random() * Math.PI;
    groundCracks.push(crack);
  }

  return { deteriorationOverlays, groundCracks };
}

function updateDeterioration(system, year) {
  const t = clamp(year / 30, 0, 1);

  for (const overlay of system.deteriorationOverlays) {
    const crackOpacity = clamp(t * 0.6, 0, 0.5);
    const mossOpacity = clamp((t - 0.1) * 0.8, 0, 0.6);

    for (const crack of overlay.cracks) {
      crack.material.opacity = crackOpacity;
      crack.visible = crackOpacity > 0.01;
    }
    for (const moss of overlay.moss) {
      moss.material.opacity = mossOpacity;
      moss.visible = mossOpacity > 0.01;
      moss.scale.y = 1 + t * 2; // Moss grows upward
      moss.position.y = 1 + t * 1.5;
    }
  }

  for (const crack of system.groundCracks) {
    crack.material.opacity = clamp(t * 0.7, 0, 0.6);
    crack.visible = crack.material.opacity > 0.01;
  }
}

// ─── PASS 04: CINEMATIC LIGHTING ────────────────────────────────────────────

function createCinematicLighting(ctx) {
  const scene = ctx.scene;

  // Ambient / hemisphere
  const hemi = new THREE.HemisphereLight(0x87ceeb, 0x3a5a3a, 0.6);
  scene.add(hemi);

  // Main sun
  const sun = new THREE.DirectionalLight(0xfff5e0, 1.8);
  sun.position.set(30, 50, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 2048;
  sun.shadow.mapSize.height = 2048;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 120;
  sun.shadow.camera.left = -50;
  sun.shadow.camera.right = 50;
  sun.shadow.camera.top = 50;
  sun.shadow.camera.bottom = -50;
  sun.shadow.bias = -0.001;
  scene.add(sun);
  scene.add(sun.target);

  // Fill light (soft blue from sky)
  const fill = new THREE.DirectionalLight(0x8ab4d8, 0.3);
  fill.position.set(-20, 30, -10);
  scene.add(fill);

  // Fog
  scene.fog = new THREE.FogExp2(0xc8d8e0, 0.008);
  scene.background = new THREE.Color(0x87ceeb);

  // Time-of-day state
  const lighting = {
    hemi, sun, fill,
    timeOfDay: 0.35, // 0=midnight, 0.25=sunrise, 0.5=noon, 0.75=sunset
    update(hour) {
      this.timeOfDay = hour;
      const angle = hour * Math.PI * 2 - Math.PI / 2;
      const elevation = Math.sin(angle);
      const azimuth = Math.cos(angle);

      // Sun position
      sun.position.set(azimuth * 40, Math.max(elevation * 50, -5), 20 + azimuth * 10);
      sun.target.position.set(0, 0, 0);

      // Color temperature
      const dayFactor = clamp(elevation * 2 + 0.3, 0, 1);
      const goldenFactor = clamp(1 - Math.abs(elevation) * 3, 0, 1) * dayFactor;

      // Sun color: warm at sunrise/sunset, white at noon
      const sunColor = new THREE.Color();
      if (elevation < -0.1) {
        sunColor.set(0x1a2a4a); // Night
        sun.intensity = 0.05;
      } else {
        sunColor.lerpColors(
          new THREE.Color(0xff8c42), // Golden hour
          new THREE.Color(0xfff5e0), // Noon
          clamp(elevation * 2, 0, 1)
        );
        sun.intensity = clamp(elevation * 2.5, 0.1, 2.0);
      }
      sun.color.copy(sunColor);

      // Hemisphere
      const skyColor = new THREE.Color().lerpColors(
        new THREE.Color(0x0a1a3a), // Night sky
        new THREE.Color(0x87ceeb), // Day sky
        dayFactor
      );
      const groundColor = new THREE.Color().lerpColors(
        new THREE.Color(0x1a1a2a),
        new THREE.Color(0x3a5a3a),
        dayFactor
      );
      hemi.color.copy(skyColor);
      hemi.groundColor.copy(groundColor);
      hemi.intensity = 0.2 + dayFactor * 0.5;

      // Background
      const bgColor = new THREE.Color().lerpColors(
        new THREE.Color(0x0a0a1a),
        new THREE.Color(0x87ceeb),
        dayFactor
      );
      // Add golden tint at sunrise/sunset
      if (goldenFactor > 0.1) {
        bgColor.lerp(new THREE.Color(0xffaa66), goldenFactor * 0.3);
      }
      scene.background = bgColor;
      scene.fog.color.copy(bgColor);
      scene.fog.density = 0.006 + (1 - dayFactor) * 0.006;

      // Fill light
      fill.intensity = 0.1 + dayFactor * 0.25;
      fill.color.set(dayFactor > 0.5 ? 0x8ab4d8 : 0x2a3a5a);
    }
  };

  lighting.update(0.35);
  return lighting;
}

// ─── PASS 05: ENVIRONMENTAL MOTION ──────────────────────────────────────────

function createVegetationSystem(ctx, urbanData) {
  const scene = ctx.scene;
  const random = rng(123);
  const vegetation = {
    pioneers: [],   // Small spontaneous plants
    climbers: [],   // Vines on buildings
    shrubs: [],     // Medium bushes
    youngTrees: [], // Small trees
    forestTrees: [],// Mature trees
    roots: [],      // Root systems breaking pavement
    animals: [],    // Birds, insects
  };

  // Pioneer plants — small tufts between cracks
  const pioneerMat = mat(0x5a8a3a, { roughness: .8 });
  const pioneerGeo = new THREE.ConeGeometry(0.08, 0.3, 4);
  const pioneerPositions = [];
  for (let i = 0; i < 200; i++) {
    const x = (random() - 0.5) * 80;
    const z = (random() - 0.5) * 80;
    pioneerPositions.push([x, 0.15, z, 0.5 + random(), 0.5 + random() * 2, 0.5 + random(), random() * Math.PI]);
  }
  const pioneerMesh = batch(scene, pioneerGeo, pioneerMat, pioneerPositions);
  pioneerMesh.visible = false;
  vegetation.pioneers.push(pioneerMesh);

  // Climbing vines on buildings — InstancedMesh único por edifício (evita centenas de draw calls)
  const vineMat = mat(0x3a6a2a, { roughness: .85 });
  const vineGeo = new THREE.SphereGeometry(1, 4, 3);
  for (const bld of urbanData.buildings) {
    const vineTransforms = [];
    const numVines = 3 + Math.floor(random() * 4);
    for (let v = 0; v < numVines; v++) {
      const vx = (random() - 0.5) * bld.w * 0.8;
      const vineHeight = bld.height * (0.3 + random() * 0.7);
      const segments = Math.floor(vineHeight / 0.5);
      for (let s = 0; s < segments; s++) {
        const sy = s * 0.5;
        const sway = Math.sin(s * 0.8 + v) * 0.15;
        const r = 0.12 + random() * 0.08;
        vineTransforms.push([vx + sway, sy, bld.d / 2 + 0.1 + Math.sin(s * 0.5) * 0.05, r, r * 0.6, r * 0.3]);
      }
    }
    const vineMesh = new THREE.InstancedMesh(vineGeo, vineMat, Math.max(1, vineTransforms.length));
    const dummy = new THREE.Object3D();
    vineTransforms.forEach(([x, y, z, sx, sy, sz], i) => {
      dummy.position.set(bld.x + x, y, bld.z + z);
      dummy.scale.set(sx, sy, sz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      vineMesh.setMatrixAt(i, dummy.matrix);
    });
    vineMesh.instanceMatrix.needsUpdate = true;
    vineMesh.visible = false;
    vineMesh.frustumCulled = false;
    scene.add(vineMesh);
    vegetation.climbers.push({ mesh: vineMesh, building: bld, maxHeight: bld.height });
  }

  // Shrubs — medium bushes in plazas and between buildings
  const shrubMat = surfaceMaterial(0x4a7a3a, 'soil', 1);
  const shrubGeo = new THREE.IcosahedronGeometry(0.5, 1);
  const shrubPositions = [];
  for (const plaza of urbanData.plazas) {
    for (let i = 0; i < 15; i++) {
      const x = plaza.x + (random() - 0.5) * plaza.w * 0.8;
      const z = plaza.z + (random() - 0.5) * plaza.d * 0.8;
      shrubPositions.push([x, 0.3, z, 0.5 + random() * 0.8, 0.4 + random() * 0.6, 0.5 + random() * 0.8, random() * Math.PI]);
    }
  }
  // Shrubs along building bases
  for (const bld of urbanData.buildings) {
    for (let i = 0; i < 3; i++) {
      const x = bld.x + (random() - 0.5) * (bld.w + 2);
      const z = bld.z + bld.d / 2 + 0.5 + random();
      shrubPositions.push([x, 0.25, z, 0.3 + random() * 0.5, 0.3 + random() * 0.4, 0.3 + random() * 0.5, random() * Math.PI]);
    }
  }
  const shrubMesh = batch(scene, shrubGeo, shrubMat, shrubPositions);
  shrubMesh.visible = false;
  vegetation.shrubs.push(shrubMesh);

  // Young trees
  const youngTreePositions = [];
  for (const plaza of urbanData.plazas) {
    for (let i = 0; i < 5; i++) {
      const x = plaza.x + (random() - 0.5) * plaza.w * 0.6;
      const z = plaza.z + (random() - 0.5) * plaza.d * 0.6;
      youngTreePositions.push([x, 0, z, 2 + random() * 2, random() * Math.PI * 2]);
    }
  }
  // Trees between buildings
  for (let i = 0; i < 10; i++) {
    const x = (random() - 0.5) * 60;
    const z = (random() - 0.5) * 60;
    youngTreePositions.push([x, 0, z, 1.5 + random() * 2, random() * Math.PI * 2]);
  }
  const youngTreeGroup = new THREE.Group();
  scene.add(youngTreeGroup);
  youngTreeGroup.visible = false;
  trees(youngTreeGroup, youngTreePositions, 'deciduous');
  vegetation.youngTrees.push(youngTreeGroup);

  // Mature forest trees
  const forestPositions = [];
  for (const plaza of urbanData.plazas) {
    for (let i = 0; i < 8; i++) {
      const x = plaza.x + (random() - 0.5) * plaza.w * 0.9;
      const z = plaza.z + (random() - 0.5) * plaza.d * 0.9;
      forestPositions.push([x, 0, z, 5 + random() * 5, random() * Math.PI * 2]);
    }
  }
  for (let i = 0; i < 20; i++) {
    const x = (random() - 0.5) * 70;
    const z = (random() - 0.5) * 70;
    forestPositions.push([x, 0, z, 4 + random() * 6, random() * Math.PI * 2]);
  }
  const forestGroup = new THREE.Group();
  scene.add(forestGroup);
  forestGroup.visible = false;
  trees(forestGroup, forestPositions, 'deciduous');
  vegetation.forestTrees.push(forestGroup);

  // Root systems breaking pavement
  const rootMat = surfaceMaterial(0x5a4a3a, 'bark', 1);
  const rootGroup = new THREE.Group();
  scene.add(rootGroup);
  rootGroup.visible = false;
  for (let i = 0; i < 25; i++) {
    const x = (random() - 0.5) * 60;
    const z = (random() - 0.5) * 60;
    const angle = random() * Math.PI * 2;
    const len = 1 + random() * 3;
    beam(rootGroup, rootMat, [x, 0.05, z], [x + Math.cos(angle) * len, 0.08 + random() * 0.15, z + Math.sin(angle) * len], 0.06 + random() * 0.06, true);
  }
  vegetation.roots.push(rootGroup);

  // Animals — birds (simple particle-like)
  const birdGroup = new THREE.Group();
  scene.add(birdGroup);
  birdGroup.visible = false;
  const birdMat = mat(0x3a3a3a);
  const birdData = [];
  for (let i = 0; i < 12; i++) {
    const bird = mesh(birdGroup, new THREE.ConeGeometry(0.08, 0.3, 3), birdMat, [0, 0, 0]);
    bird.rotation.x = Math.PI / 2;
    birdData.push({
      mesh: bird,
      cx: (random() - 0.5) * 40,
      cz: (random() - 0.5) * 40,
      cy: 8 + random() * 12,
      radius: 3 + random() * 8,
      speed: 0.3 + random() * 0.5,
      phase: random() * Math.PI * 2,
    });
  }
  vegetation.animals = birdData;

  // Falling leaves particles
  const leafCount = 150;
  const leafCoords = new Float32Array(leafCount * 3);
  const leafData = [];
  for (let i = 0; i < leafCount; i++) {
    leafData.push({
      x: (random() - 0.5) * 50,
      z: (random() - 0.5) * 50,
      startY: 3 + random() * 10,
      speed: 0.3 + random() * 0.5,
      drift: (random() - 0.5) * 0.5,
      phase: random() * Math.PI * 2,
    });
  }
  const leafPoints = specks(scene, leafCoords, 0x8a6a2a, 0.06, 0.7);
  leafPoints.visible = false;
  vegetation.leaves = { points: leafPoints, data: leafData, coords: leafCoords };

  // Insects / fireflies
  const insectCount = 60;
  const insectCoords = new Float32Array(insectCount * 3);
  const insectData = [];
  for (let i = 0; i < insectCount; i++) {
    insectData.push({
      cx: (random() - 0.5) * 30,
      cz: (random() - 0.5) * 30,
      cy: 0.5 + random() * 3,
      radius: 1 + random() * 3,
      speed: 0.5 + random() * 1.5,
      phase: random() * Math.PI * 2,
    });
  }
  const insectPoints = specks(scene, insectCoords, 0xaaffaa, 0.04, 0.6);
  insectPoints.visible = false;
  vegetation.insects = { points: insectPoints, data: insectData, coords: insectCoords };

  return vegetation;
}

function updateVegetation(veg, year, time, env) {
  const t = clamp(year / 30, 0, 1);
  const rainFactor = env.rain / 100;
  const tempFactor = clamp((env.temp - 5) / 33, 0, 1);
  const growthFactor = t * (0.5 + rainFactor * 0.3 + tempFactor * 0.2);

  // Stage 1: Pioneers (year 1+)
  const pioneerVisible = year >= 1;
  for (const p of veg.pioneers) {
    p.visible = pioneerVisible;
    if (pioneerVisible) {
      const scale = clamp(growthFactor * 3, 0.1, 1);
      p.scale.set(scale, scale, scale);
    }
  }

  // Stage 2: Climbers (year 3+)
  const climberVisible = year >= 3;
  for (const c of veg.climbers) {
    c.mesh.visible = climberVisible;
    if (climberVisible) {
      const heightFactor = clamp((year - 3) / 15, 0, 1);
      c.mesh.scale.y = 0.2 + heightFactor * 0.8;
      c.mesh.scale.x = 0.3 + heightFactor * 0.7;
      c.mesh.scale.z = 0.3 + heightFactor * 0.7;
    }
  }

  // Stage 3: Shrubs (year 5+)
  const shrubVisible = year >= 5;
  for (const s of veg.shrubs) {
    s.visible = shrubVisible;
    if (shrubVisible) {
      const scale = clamp((year - 5) / 10, 0.1, 1);
      s.scale.set(scale, scale, scale);
    }
  }

  // Stage 4: Young trees (year 10+)
  const youngVisible = year >= 10;
  for (const yt of veg.youngTrees) {
    yt.visible = youngVisible;
    if (youngVisible) {
      const scale = clamp((year - 10) / 15, 0.1, 1);
      yt.scale.set(scale, scale, scale);
    }
  }

  // Stage 5: Forest (year 18+)
  const forestVisible = year >= 18;
  for (const ft of veg.forestTrees) {
    ft.visible = forestVisible;
    if (forestVisible) {
      const scale = clamp((year - 18) / 12, 0.1, 1);
      ft.scale.set(scale, scale, scale);
    }
  }

  // Roots (year 8+)
  const rootVisible = year >= 8;
  for (const r of veg.roots) {
    r.visible = rootVisible;
  }

  // Animals (year 5+)
  const animalsVisible = year >= 5;
  if (veg.animals.length > 0 && veg.animals[0].mesh.parent) {
    veg.animals[0].mesh.parent.visible = animalsVisible;
  }
  if (animalsVisible) {
    for (const bird of veg.animals) {
      const angle = time * bird.speed + bird.phase;
      bird.mesh.position.set(
        bird.cx + Math.cos(angle) * bird.radius,
        bird.cy + Math.sin(time * 0.5 + bird.phase) * 0.5,
        bird.cz + Math.sin(angle) * bird.radius
      );
      bird.mesh.rotation.z = -angle;
    }
  }

  // Falling leaves (year 10+)
  const leavesVisible = year >= 10;
  veg.leaves.points.visible = leavesVisible;
  if (leavesVisible) {
    const windFactor = env.wind / 100;
    for (let i = 0; i < veg.leaves.data.length; i++) {
      const d = veg.leaves.data[i];
      const y = ((d.startY - time * d.speed) % d.startY + d.startY) % d.startY;
      veg.leaves.coords[i * 3] = d.x + Math.sin(time * 0.5 + d.phase) * (0.5 + windFactor);
      veg.leaves.coords[i * 3 + 1] = y;
      veg.leaves.coords[i * 3 + 2] = d.z + Math.cos(time * 0.3 + d.phase) * d.drift;
    }
    veg.leaves.points.geometry.attributes.position.needsUpdate = true;
  }

  // Insects (year 8+)
  const insectsVisible = year >= 8;
  veg.insects.points.visible = insectsVisible;
  if (insectsVisible) {
    for (let i = 0; i < veg.insects.data.length; i++) {
      const d = veg.insects.data[i];
      const angle = time * d.speed + d.phase;
      veg.insects.coords[i * 3] = d.cx + Math.cos(angle) * d.radius;
      veg.insects.coords[i * 3 + 1] = d.cy + Math.sin(time * 2 + d.phase) * 0.3;
      veg.insects.coords[i * 3 + 2] = d.cz + Math.sin(angle * 0.7) * d.radius;
    }
    veg.insects.points.geometry.attributes.position.needsUpdate = true;
  }
}

// ─── MAIN SCENE FACTORY ─────────────────────────────────────────────────────

export function natureReturns(ctx) {
  const scene = ctx.scene;
  const random = rng(42);

  // PASS 01: Urban Blockout
  const urbanData = createUrbanBlock(ctx);

  // PASS 02: Architectural Details
  const archDetails = createArchitecturalDetails(ctx, urbanData);

  // PASS 03: Materials & Deterioration
  const deterioration = createDeteriorationSystem(ctx, urbanData);

  // PASS 04: Cinematic Lighting
  const lighting = createCinematicLighting(ctx);

  // PASS 05: Environmental Motion
  const vegetation = createVegetationSystem(ctx, urbanData);

  // State
  let currentYear = 0;
  let isPlaying = false;
  let playSpeed = 1; // years per second
  let yearAccum = 0; // acumulador fracionário para a passagem do tempo
  const env = { rain: 30, temp: 22, sun: 70, wind: 20 };

  // Navigation
  const nav = navigator(ctx, {
    start: [0, 1.7, 20],
    yaw: 0,
    speed: 4,
    canWalk: (x, z) => Math.abs(x) < 55 && Math.abs(z) < 55,
    ground: () => 0,
  });

  // Building inspection via raycasting
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  const inspectPanel = document.getElementById('inspect-panel');
  const inspectTitle = document.getElementById('inspect-title');
  const inspectDesc = document.getElementById('inspect-desc');
  const inspectVeg = document.getElementById('inspect-vegetation');
  const inspectClose = document.getElementById('inspect-close');

  if (inspectClose) {
    ctx.on(inspectClose, 'click', () => { inspectPanel.classList.remove('visible'); });
  }

  ctx.on(ctx.canvas, 'click', (event) => {
    const rect = ctx.canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(mouse, ctx.camera);

    const buildingBodies = urbanData.buildings.map(b => b.body);
    const intersects = raycaster.intersectObjects(buildingBodies, false);
    if (intersects.length > 0) {
      const hit = intersects[0].object;
      const bld = urbanData.buildings.find(b => b.body === hit);
      if (bld && inspectPanel) {
        inspectTitle.textContent = bld.name;
        inspectDesc.textContent = `${bld.floors} andares · ${Math.round(bld.height)}m · Estilo ${['clássico', 'comercial', 'moderno', 'contemporâneo'][bld.style]}`;
        const vegStage = currentYear < 3 ? 'Sem vegetação' :
          currentYear < 5 ? 'Plantas pioneiras na base' :
          currentYear < 10 ? 'Trepadeiras nas paredes' :
          currentYear < 18 ? 'Arbustos e raízes no alicerce' :
          'Árvores próximas, musgo extenso';
        inspectVeg.textContent = `Vegetação: ${vegStage}`;
        inspectPanel.classList.add('visible');
      }
    } else if (inspectPanel) {
      inspectPanel.classList.remove('visible');
    }
  });

  // Timeline UI
  const eraDisplay = document.getElementById('era-display');
  const timelineFill = document.getElementById('timeline-fill');
  const timelineMarkers = document.getElementById('timeline-markers');
  const timePlay = document.getElementById('time-play');
  const timeBack = document.getElementById('time-back');
  const timeFwd = document.getElementById('time-fwd');
  const timeReset = document.getElementById('time-reset');
  const successionStages = document.querySelectorAll('.succession-stage');

  // Create timeline markers
  if (timelineMarkers) {
    for (let y = 0; y <= 30; y += 5) {
      const marker = document.createElement('div');
      marker.className = 'timeline-marker' + (y === 0 ? ' active' : '');
      marker.dataset.year = y;
      marker.title = `Ano ${y}`;
      ctx.on(marker, 'click', () => { setYear(y); });
      timelineMarkers.appendChild(marker);
    }
  }

  function getEraName(year) {
    if (year === 0) return 'Ano 0 — Ocupação';
    if (year <= 3) return `Ano ${year} — Pioneiras`;
    if (year <= 7) return `Ano ${year} — Trepadeiras`;
    if (year <= 12) return `Ano ${year} — Arbustos`;
    if (year <= 20) return `Ano ${year} — Árvores jovens`;
    return `Ano ${year} — Floresta urbana`;
  }

  function getSuccessionStage(year) {
    if (year < 3) return 0;
    if (year < 7) return 1;
    if (year < 12) return 2;
    if (year < 20) return 3;
    return 4;
  }

  function setYear(year) {
    currentYear = clamp(Math.round(year), 0, 30);
    yearAccum = 0;
    updateUI();
  }

  function updateUI() {
    if (eraDisplay) eraDisplay.textContent = getEraName(currentYear);
    if (timelineFill) timelineFill.style.width = `${(currentYear / 30) * 100}%`;

    // Update markers
    if (timelineMarkers) {
      timelineMarkers.querySelectorAll('.timeline-marker').forEach(m => {
        m.classList.toggle('active', parseInt(m.dataset.year) <= currentYear);
      });
    }

    // Update succession stages
    const stage = getSuccessionStage(currentYear);
    successionStages.forEach((el, i) => {
      el.classList.toggle('active', i <= stage);
    });

    // Update 3D
    updateDeterioration(deterioration, currentYear);
  }

  if (timePlay) {
    ctx.on(timePlay, 'click', () => {
      isPlaying = !isPlaying;
      timePlay.textContent = isPlaying ? '⏸ Pausar' : '▶ Reproduzir';
    });
  }
  if (timeBack) ctx.on(timeBack, 'click', () => setYear(currentYear - 5));
  if (timeFwd) ctx.on(timeFwd, 'click', () => setYear(currentYear + 5));
  if (timeReset) ctx.on(timeReset, 'click', () => { setYear(0); isPlaying = false; if (timePlay) timePlay.textContent = '▶ Reproduzir'; });

  // Environment controls
  const rainSlider = document.getElementById('rain');
  const tempSlider = document.getElementById('temp');
  const sunSlider = document.getElementById('sun');
  const windSlider = document.getElementById('wind');

  if (rainSlider) ctx.on(rainSlider, 'input', () => {
    env.rain = parseInt(rainSlider.value);
    document.getElementById('rain-val').textContent = `${env.rain}%`;
  });
  if (tempSlider) ctx.on(tempSlider, 'input', () => {
    env.temp = parseInt(tempSlider.value);
    document.getElementById('temp-val').textContent = `${env.temp}°C`;
  });
  if (sunSlider) ctx.on(sunSlider, 'input', () => {
    env.sun = parseInt(sunSlider.value);
    document.getElementById('sun-val').textContent = `${env.sun}%`;
    lighting.update(0.15 + (env.sun / 100) * 0.6);
  });
  if (windSlider) ctx.on(windSlider, 'input', () => {
    env.wind = parseInt(windSlider.value);
    document.getElementById('wind-val').textContent = `${env.wind}%`;
  });

  // Precipitation
  const rain = precip(ctx, { size: 80, height: 15, count: 800, color: 0xaaccdd });

  // Audio
  const audio = atmosphereAudio(ctx, { cutoff: 600 });

  // Navigation spots
  nav.add(
    { x: 0, z: 0, label: 'Praça central', action: () => ctx.say('Praça central — observe a fonte e os bancos.') },
    { x: -32, z: 32, label: 'Parque de transição', action: () => ctx.say('Área de transição ecológica — a natureza começa aqui.') },
  );

  // Initial state
  updateUI();
  ctx.say('Explore o quarteirão. Use a linha temporal para avançar os anos.');

  return withNavigation(nav, {
    mute: audio.mute,
    dispose: audio.dispose,
    tutorial: [
      'WASD ou setas para andar; arraste na cena para olhar. Clique nos edifícios para inspecionar.',
      'Use a linha temporal para avançar de 0 a 30 anos e observe a sucessão vegetal.',
      'Ajuste chuva, temperatura, luz solar e vento para influenciar o crescimento.',
    ],
    update(dt, time) {
      // Time progression — usa acumulador fracionário para não perder o avanço
      if (isPlaying && !ctx.timers.paused) {
        yearAccum += dt * playSpeed;
        if (yearAccum >= 1 / 60) {
          const next = currentYear + yearAccum;
          yearAccum = 0;
          if (next >= 30) {
            currentYear = 30;
            isPlaying = false;
            if (timePlay) timePlay.textContent = '▶ Reproduzir';
            updateUI();
          } else {
            currentYear = next;
            updateUI();
          }
        }
      }

      // Update vegetation
      updateVegetation(vegetation, currentYear, time, env);

      // Rain
      rain(time, env.rain / 100);

      // Audio ambience follows vegetation
      const natureLevel = clamp(currentYear / 20, 0, 1);
      audio.set(0.05 + natureLevel * 0.08 + (env.rain / 100) * 0.06, 400 + natureLevel * 800);
    },
    reset() {
      setYear(0);
      isPlaying = false;
      if (timePlay) timePlay.textContent = '▶ Reproduzir';
      if (inspectPanel) inspectPanel.classList.remove('visible');
      ctx.say('Quarteirão restaurado ao ano zero.');
    },
  });
}
