/**
 * Passarelas, Ponte Suspensa, Cabana, Barco e Árvores do Parque
 * Projeto: 02. Trilha do Mestre Mandou
 */

import * as THREE from 'three';
import { getTerrainHeightAt } from './terrain.ts';

export function createParkEnvironment() {
  const group = new THREE.Group();
  group.name = 'ambiente_parque';

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x6d4930, // madeira rústica de passarela
    roughness: 0.76,
    metalness: 0.04
  });

  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0xc8b082, // corda de cânhamo
    roughness: 0.85
  });

  // 1. Ponte Suspensa Arqueada sobre o Riacho
  // Liga o lado esquerdo (x: 0, z: -2) ao platô do Sino Azul (x: 10, z: -5)
  const bridgeGroup = new THREE.Group();
  bridgeGroup.name = 'ponte_suspensa';

  const plankCount = 28;
  const plankGeo = new THREE.BoxGeometry(0.31, 0.095, 1.45, 2, 1, 4);
  const plankMats = [0x705039, 0x806044, 0x634631, 0x8a6847].map(color => new THREE.MeshStandardMaterial({ color, roughness: 0.89, metalness: 0.015 }));
  const startP = new THREE.Vector3(0.0, 1.4, -2.0);
  const endP = new THREE.Vector3(10.5, 2.9, -5.2);

  const planks = new THREE.InstancedMesh(plankGeo, plankMats[0], plankCount + 1);
  planks.name = 'tabuas_ponte_instanciadas';
  const plankDummy = new THREE.Object3D();
  for (let i = 0; i <= plankCount; i++) {
    const t = i / plankCount;
    const p = new THREE.Vector3().lerpVectors(startP, endP, t);
    // Arco catenário suave da ponte suspensa
    p.y += Math.sin(t * Math.PI) * 0.45;

    plankDummy.position.copy(p);
    plankDummy.rotation.set(Math.sin(t * Math.PI) * 0.018, -0.32, (Math.sin(i * 17.31) * 0.5) * 0.025);
    const scale = 0.94 + (Math.sin(i * 12.71) * 0.5 + 0.5) * 0.12;
    plankDummy.scale.set(scale, 0.88 + (i % 3) * 0.07, 0.94 + (i % 4) * 0.03);
    plankDummy.updateMatrix(); planks.setMatrixAt(i, plankDummy.matrix);
    const tint = new THREE.Color(plankMats[i % plankMats.length].color);
    planks.setColorAt(i, tint);
  }
  planks.instanceMatrix.needsUpdate = true;
  planks.instanceColor!.needsUpdate = true;
  planks.castShadow = true; planks.receiveShadow = true;
  bridgeGroup.add(planks);

  // Cordas do corrimão duplo
  [-0.65, 0.65].forEach(zOffset => {
    const ropeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(startP.x, startP.y + 0.75, startP.z + zOffset),
      new THREE.Vector3((startP.x + endP.x) * 0.5, (startP.y + endP.y) * 0.5 + 1.1, (startP.z + endP.z) * 0.5 + zOffset),
      new THREE.Vector3(endP.x, endP.y + 0.75, endP.z + zOffset)
    ]);
    const ropeGeo = new THREE.TubeGeometry(ropeCurve, 24, 0.025, 8, false);
    const ropeMesh = new THREE.Mesh(ropeGeo, ropeMat);
    ropeMesh.name = 'corda';
    ropeMesh.castShadow = true;
    bridgeGroup.add(ropeMesh);

    // Vertical hemp suspenders with visible spacing and timber anchors.
    const suspenderCount = 15;
    const cableInstances = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 6), ropeMat, suspenderCount - 1);
    const knotInstances = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6), ropeMat, suspenderCount - 1);
    const unitY = new THREE.Vector3(0, 1, 0);
    const cableMatrix = new THREE.Matrix4();
    const cableQuaternion = new THREE.Quaternion();
    let cableIndex = 0;
    for (let i = 1; i < suspenderCount; i++) {
      const t = i / suspenderCount;
      const deck = new THREE.Vector3().lerpVectors(startP, endP, t);
      deck.y += Math.sin(t * Math.PI) * 0.45 + 0.2;
      const railY = deck.y + 0.8 + Math.sin(t * Math.PI) * 0.42;
      const cableLength = railY - deck.y;
      cableQuaternion.setFromUnitVectors(unitY, new THREE.Vector3(endP.x - startP.x, cableLength, endP.z - startP.z).normalize());
      cableMatrix.compose(new THREE.Vector3(deck.x, (railY + deck.y) * 0.5, deck.z + zOffset), cableQuaternion, new THREE.Vector3(1, cableLength, 1));
      cableInstances.setMatrixAt(cableIndex, cableMatrix);
      cableMatrix.compose(new THREE.Vector3(deck.x, deck.y + 0.07, deck.z + zOffset), new THREE.Quaternion(), new THREE.Vector3(1, 0.65, 1));
      knotInstances.setMatrixAt(cableIndex, cableMatrix);
      cableIndex++;
    }
    cableInstances.castShadow = knotInstances.castShadow = true;
    bridgeGroup.add(cableInstances, knotInstances);
  });

  group.add(bridgeGroup);

  // 2. Plataformas com Símbolos Pintados
  // A) Plataforma Estrela
  const platStarGroup = new THREE.Group();
  platStarGroup.position.set(2.0, 2.2, -8.0);
  platStarGroup.name = 'plataforma_estrela';

  const deckGeo = new THREE.CylinderGeometry(1.8, 1.8, 0.16, 24);
  const deck = new THREE.Mesh(deckGeo, woodMat);
  deck.receiveShadow = true;
  deck.castShadow = true;
  platStarGroup.add(deck);
  const platformPlankGeo = new THREE.BoxGeometry(0.54, 0.11, 3.05, 1, 1, 3);
  for (let i = 0; i < 7; i++) {
    const plank = new THREE.Mesh(platformPlankGeo, plankMats[(i + 1) % plankMats.length]);
    plank.position.set(-1.5 + i * 0.5, 0.105, 0);
    plank.castShadow = true; plank.receiveShadow = true;
    platStarGroup.add(plank);
  }

  // Símbolo da estrela dourada
  const starShape = new THREE.Shape();
  const numPts = 5;
  for (let i = 0; i < numPts * 2; i++) {
    const r = i % 2 === 0 ? 0.75 : 0.35;
    const a = (i * Math.PI) / numPts;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) starShape.moveTo(x, y);
    else starShape.lineTo(x, y);
  }
  const starGeo = new THREE.ShapeGeometry(starShape);
  starGeo.rotateX(-Math.PI / 2);
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xe5bc58, // dourado
    roughness: 0.4
  });
  const starMesh = new THREE.Mesh(starGeo, starMat);
  starMesh.position.y = 0.085;
  starMesh.receiveShadow = true;
  platStarGroup.add(starMesh);

  // Pilares de sustentação da plataforma
  const legGeo = new THREE.CylinderGeometry(0.1, 0.12, 2.8, 8);
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 2) {
    const leg = new THREE.Mesh(legGeo, woodMat);
    leg.position.set(Math.cos(a) * 1.3, -1.3, Math.sin(a) * 1.3);
    leg.castShadow = true;
    platStarGroup.add(leg);
  }
  group.add(platStarGroup);

  // B) Plataforma Espiral
  const platSpiralGroup = new THREE.Group();
  platSpiralGroup.position.set(-4.0, 1.2, 4.0);
  platSpiralGroup.name = 'plataforma_espiral';

  const spiralDeck = new THREE.Mesh(deckGeo, woodMat);
  spiralDeck.receiveShadow = true;
  spiralDeck.castShadow = true;
  platSpiralGroup.add(spiralDeck);
  for (let i = 0; i < 7; i++) {
    const plank = new THREE.Mesh(platformPlankGeo, plankMats[(i + 2) % plankMats.length]);
    plank.position.set(-1.5 + i * 0.5, 0.105, 0);
    plank.castShadow = true; plank.receiveShadow = true;
    platSpiralGroup.add(plank);
  }

  // Espiral pintada em verde sálvia
  const spiralMat = new THREE.MeshStandardMaterial({ color: 0x81945b, roughness: 0.5 });
  const spiralPoints: THREE.Vector3[] = [];
  for (let i = 0; i <= 96; i++) {
    const t = i / 96;
    const a = t * Math.PI * 4.6;
    const r = 0.08 + t * 0.92;
    spiralPoints.push(new THREE.Vector3(Math.cos(a) * r, 0.092, Math.sin(a) * r));
  }
  const spiralCurve = new THREE.CatmullRomCurve3(spiralPoints);
  const spiralGeo = new THREE.TubeGeometry(spiralCurve, 96, 0.045, 6, false);
  const spiral = new THREE.Mesh(spiralGeo, spiralMat);
  platSpiralGroup.add(spiral);

  group.add(platSpiralGroup);

  // 3. Portão Rústico de Entrada da Trilha
  const gateGroup = new THREE.Group();
  gateGroup.name = 'portao_trilha';
  gateGroup.position.set(0.0, 0.5, -20.0);

  const gatePostGeo = new THREE.CylinderGeometry(0.18, 0.22, 4.0, 12);
  [-1.6, 1.6].forEach(x => {
    const post = new THREE.Mesh(gatePostGeo, woodMat);
    post.position.set(x, 2.0, 0);
    post.castShadow = true;
    post.receiveShadow = true;
    gateGroup.add(post);

    // Lanterna rústica no topo do poste
    const lanternGeo = new THREE.CylinderGeometry(0.12, 0.08, 0.32, 8);
    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0xe5bc58,
      emissive: 0xe5bc58,
      emissiveIntensity: 0.4
    });
    const lantern = new THREE.Mesh(lanternGeo, lanternMat);
    lantern.position.set(x, 4.2, 0);
    gateGroup.add(lantern);
  });

  const gateLintelGeo = new THREE.BoxGeometry(3.8, 0.35, 0.28);
  const lintel = new THREE.Mesh(gateLintelGeo, woodMat);
  lintel.position.set(0, 3.8, 0);
  lintel.castShadow = true;
  gateGroup.add(lintel);

  group.add(gateGroup);

  // 4. Cabana de Madeira do Mirante
  const cabinGroup = new THREE.Group();
  cabinGroup.name = 'cabana_mirante';
  cabinGroup.position.set(-14.0, 3.8, 10.0);

  // Paredes de toras de madeira
  const wallsGeo = new THREE.BoxGeometry(4.2, 2.8, 3.8);
  const wallsMat = new THREE.MeshStandardMaterial({ color: 0x5a3d28, roughness: 0.8 });
  const walls = new THREE.Mesh(wallsGeo, wallsMat);
  walls.position.y = 1.4;
  walls.castShadow = true;
  walls.receiveShadow = true;
  cabinGroup.add(walls);
  // Horizontal log courses and corner posts make the cabin read as built timber.
  const logGeo = new THREE.CylinderGeometry(0.09, 0.11, 1, 8, 1);
  const logMat = new THREE.MeshStandardMaterial({ color: 0x775338, roughness: 0.91 });
  for (let row = 0; row < 7; row++) {
    const y = 0.28 + row * 0.36;
    for (const side of [-1, 1]) {
      const log = new THREE.Mesh(logGeo, logMat);
      log.rotation.z = Math.PI / 2; log.scale.y = 4.35;
      log.position.set(0, y, side * 1.88); log.castShadow = true;
      cabinGroup.add(log);
      const endLog = new THREE.Mesh(logGeo, logMat);
      endLog.rotation.x = Math.PI / 2; endLog.scale.y = 3.85;
      endLog.position.set(side * 2.08, y, 0); endLog.castShadow = true;
      cabinGroup.add(endLog);
    }
  }

  // Telhado de duas águas
  const roofGeo = new THREE.ConeGeometry(3.05, 2.1, 4);
  roofGeo.rotateY(Math.PI / 4);
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x365a43, roughness: 0.7 });
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 3.6;
  roof.castShadow = true;
  cabinGroup.add(roof);
  const roofTileMat = new THREE.MeshStandardMaterial({ color: 0x435b40, roughness: 0.84 });
  for (let side = -1; side <= 1; side += 2) {
    for (let row = 0; row < 4; row++) {
      const tile = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.09, 0.56), roofTileMat);
      tile.position.set(0, 3.05 + row * 0.28, side * (0.47 + row * 0.42));
      tile.rotation.x = side * 0.48;
      tile.castShadow = true;
      cabinGroup.add(tile);
    }
  }

  // Varanda com tábuas e mastro
  const porchGeo = new THREE.BoxGeometry(4.2, 0.15, 1.6);
  const porch = new THREE.Mesh(porchGeo, woodMat);
  porch.position.set(0, 0.1, 2.4);
  porch.castShadow = true;
  cabinGroup.add(porch);

  group.add(cabinGroup);

  // 5. Barco do Remanso
  const boatGroup = new THREE.Group();
  boatGroup.name = 'barco_remanso';
  boatGroup.position.set(4.0, -0.15, 18.0);
  boatGroup.rotation.y = 0.45;

  const hullShape = new THREE.Shape();
  hullShape.moveTo(-0.72, -1.55); hullShape.quadraticCurveTo(-0.82, -0.2, -0.58, 1.25);
  hullShape.quadraticCurveTo(0, 1.82, 0.58, 1.25); hullShape.quadraticCurveTo(0.82, -0.2, 0.72, -1.55);
  hullShape.quadraticCurveTo(0, -1.85, -0.72, -1.55);
  const hullGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 0.48, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: 0.07, bevelThickness: 0.06 });
  hullGeo.rotateX(Math.PI / 2);
  const boat = new THREE.Mesh(hullGeo, new THREE.MeshStandardMaterial({ color: 0x79553a, roughness: 0.82 }));
  boat.position.y = 0.2; boat.castShadow = true; boat.receiveShadow = true; boat.name = 'casco_barco';
  boatGroup.add(boat);
  const gunwaleMat = new THREE.MeshStandardMaterial({ color: 0xa37a50, roughness: 0.76 });
  for (const side of [-1, 1]) {
    const gunwale = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.2, 8), gunwaleMat);
    gunwale.rotation.x = Math.PI / 2; gunwale.position.set(side * 0.67, 0.48, 0);
    boatGroup.add(gunwale);
  }
  const benchGeo = new THREE.BoxGeometry(1.1, 0.1, 0.18);
  for (const z of [-0.7, 0.5]) {
    const bench = new THREE.Mesh(benchGeo, woodMat);
    bench.position.set(0, 0.46, z); bench.castShadow = true; boatGroup.add(bench);
  }

  // Remos de madeira
  const oarGeo = new THREE.CylinderGeometry(0.025, 0.035, 2.2, 8);
  [-0.75, 0.75].forEach(x => {
    const oar = new THREE.Mesh(oarGeo, woodMat);
    oar.position.set(x, 0.45, 0);
    oar.rotation.z = x > 0 ? 0.6 : -0.6;
    boatGroup.add(oar);
  });

  group.add(boatGroup);

  // 6. Povoamento Vegetal: troncos, raízes e copas orgânicas instanciadas.
  const treeGroup = new THREE.Group();
  treeGroup.name = 'arvores_e_rochas';

  let seed = 0x6d2b79f5;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.42, 1, 10, 5);
  const trunkPos = trunkGeo.attributes.position;
  for (let i = 0; i < trunkPos.count; i++) {
    const y = trunkPos.getY(i) + 0.5;
    const bend = Math.sin(y * 2.5) * 0.11 * y;
    trunkPos.setX(i, trunkPos.getX(i) + bend);
    trunkPos.setZ(i, trunkPos.getZ(i) + Math.cos(y * 2.2) * 0.08 * y);
  }
  trunkGeo.translate(0, 0.5, 0);
  trunkGeo.computeVertexNormals();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x60432f, roughness: 0.91 });
  const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, 82);
  trunkMesh.name = 'troncos_curvos';

  const rootGeo = new THREE.CylinderGeometry(0.1, 0.035, 1, 6, 1);
  rootGeo.translate(0, 0.5, 0);
  const rootMesh = new THREE.InstancedMesh(rootGeo, trunkMat, 82 * 4);
  rootMesh.name = 'raizes_radiais';
  const branchGeo = new THREE.CylinderGeometry(0.035, 0.105, 1, 6, 2);
  branchGeo.translate(0, 0.5, 0);
  const branchMesh = new THREE.InstancedMesh(branchGeo, trunkMat, 82 * 3);
  branchMesh.name = 'galhos_secundarios';

  const canopyGeo = new THREE.IcosahedronGeometry(1, 1);
  const canopyPos = canopyGeo.attributes.position;
  for (let i = 0; i < canopyPos.count; i++) {
    const x = canopyPos.getX(i), y = canopyPos.getY(i), z = canopyPos.getZ(i);
    const irregularity = 1 + 0.075 * Math.sin(x * 13 + y * 8) * Math.cos(z * 11 - y * 5);
    canopyPos.setXYZ(i, x * irregularity, y * irregularity, z * irregularity);
  }
  canopyGeo.computeVertexNormals();
  const canopyMats = [0x365a43, 0x456449, 0x536d4b].map(color => new THREE.MeshStandardMaterial({ color, roughness: 0.88 }));
  const canopies = canopyMats.map((mat, idx) => {
    const mesh = new THREE.InstancedMesh(canopyGeo, mat, 164);
    mesh.name = `copas_folhas_${idx}`;
    mesh.castShadow = true;
    return mesh;
  });

  const dummy = new THREE.Object3D();
  let treeIdx = 0;
  const canopyCounts = [0, 0, 0];
  const rootsPerTree = 4, branchesPerTree = 3;
  for (let i = 0; i < 82; i++) {
    const angle = random() * Math.PI * 2;
    const dist = 17 + random() * 15;
    const tx = Math.cos(angle) * dist;
    const tz = Math.sin(angle) * dist;
    const nearPlayable = Math.hypot(tx - 14, tz + 6) < 6.4 || Math.hypot(tx + 14, tz - 10) < 6.0 || (Math.abs(tz + 3.6 + tx * 0.3) < 2.8 && tx > -1 && tx < 12);
    if (nearPlayable || (Math.abs(tx) < 6.8 && Math.abs(tz) < 22)) continue;
    const ty = getTerrainHeightAt(tx, tz);
    const height = 3.0 + random() * 2.1;
    const width = 0.72 + random() * 0.48;
    const yaw = random() * Math.PI * 2;
    dummy.position.set(tx, ty, tz);
    dummy.rotation.set(0, yaw, (random() - 0.5) * 0.12);
    dummy.scale.set(0.72 + random() * 0.45, height, 0.72 + random() * 0.45);
    dummy.updateMatrix(); trunkMesh.setMatrixAt(treeIdx, dummy.matrix);

    for (let r = 0; r < rootsPerTree; r++) {
      const a = (r / rootsPerTree) * Math.PI * 2 + yaw;
      const len = 0.7 + random() * 0.42;
      dummy.position.set(tx + Math.cos(a) * len * 0.36, ty + 0.08, tz + Math.sin(a) * len * 0.36);
      dummy.rotation.set(Math.sin(a) * 0.68, 0, Math.cos(a) * 0.68);
      dummy.scale.set(0.2 + random() * 0.12, len, 0.2 + random() * 0.12);
      dummy.updateMatrix(); rootMesh.setMatrixAt(treeIdx * rootsPerTree + r, dummy.matrix);
    }
    for (let b = 0; b < branchesPerTree; b++) {
      const a = yaw + b * (Math.PI * 2 / branchesPerTree) + random() * 0.35;
      const startY = ty + height * (0.55 + b * 0.08);
      dummy.position.set(tx + Math.cos(a) * 0.42, startY, tz + Math.sin(a) * 0.42);
      dummy.rotation.set(-Math.sin(a) * 0.78, 0, Math.cos(a) * 0.78);
      const len = 1.1 + random() * 0.45;
      dummy.scale.set(1, len, 1); dummy.updateMatrix();
      branchMesh.setMatrixAt(treeIdx * branchesPerTree + b, dummy.matrix);
    }

    const tier = Math.min(2, Math.floor(random() * 3));
    const clusterCount = 2;
    for (let c = 0; c < clusterCount; c++) {
      const a = yaw + c * Math.PI + random() * 0.8;
      dummy.position.set(tx + Math.cos(a) * width * 0.26, ty + height * (0.76 + random() * 0.12), tz + Math.sin(a) * width * 0.26);
      dummy.rotation.set((random() - 0.5) * 0.35, random() * Math.PI * 2, (random() - 0.5) * 0.3);
      const canopyScale = width * (0.88 + random() * 0.48);
      dummy.scale.set(canopyScale, canopyScale * (0.7 + random() * 0.34), canopyScale * (0.86 + random() * 0.4));
      dummy.updateMatrix();
      canopies[tier].setMatrixAt(canopyCounts[tier]++, dummy.matrix);
    }
    treeIdx++;
  }

  trunkMesh.count = treeIdx;
  rootMesh.count = treeIdx * rootsPerTree;
  branchMesh.count = treeIdx * branchesPerTree;
  trunkMesh.instanceMatrix.needsUpdate = true;
  rootMesh.instanceMatrix.needsUpdate = true;
  branchMesh.instanceMatrix.needsUpdate = true;
  trunkMesh.castShadow = rootMesh.castShadow = branchMesh.castShadow = true;
  treeGroup.add(trunkMesh, rootMesh, branchMesh);
  for (let i = 0; i < canopies.length; i++) {
    const canopy = canopies[i];
    canopy.count = canopyCounts[i];
    canopy.instanceMatrix.needsUpdate = true;
    treeGroup.add(canopy);
  }
  group.add(treeGroup);

  return group;
}
