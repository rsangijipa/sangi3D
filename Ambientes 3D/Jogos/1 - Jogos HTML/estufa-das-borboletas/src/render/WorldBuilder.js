/**
 * Reconstrução arquitetônica do Borboletário Tropical 3D:
 * Estrutura metálica com junções e parafusos, vidros com condensação,
 * venezianas articuladas, portas, caminho de pedras, passarelas, bancos,
 * jardins verticais, treliças, troncos caídos, estações de alimentação de frutas,
 * viveiro de crisálidas, laboratório de observação, área de germinação,
 * sistema de irrigação e vegetação externa.
 */

import * as THREE from 'three';
import { BED_COORDS, PLANT_SPECIES } from '../data/species.js';
import { createRng } from '../sim/EcosystemSimulation.js';

const NIVEL = (typeof window !== 'undefined' && window.S3D && window.S3D.nivel) || 'alto';
const detail = (leve, medio, alto, ultra) => ({ leve, medio, ultra }[NIVEL] ?? alto);

export class WorldBuilder {
  constructor(scene, texLib) {
    this.scene = scene;
    this.texLib = texLib;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.plotGroups = [];
    this.soilMeshes = [];
    this.pickables = [];
    this.ventLouvers = [];
    this.doors = [];
    this.sunbeams = [];
    this.fruitAnchors = [];
    this.disposables = [];

    this.materials = {
      ground: new THREE.MeshStandardMaterial({ color: 0x455b3e, roughness: 0.98 }),
      soil: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texLib.getSurface('soil'), roughness: 0.96 }),
      wood: new THREE.MeshStandardMaterial({ color: 0xffffff, map: texLib.getSurface('wood'), roughness: 0.78 }),
      rim: new THREE.MeshStandardMaterial({ color: 0x765336, map: texLib.getSurface('wood'), roughness: 0.82 }),
      stone: new THREE.MeshStandardMaterial({ color: 0xb7b1a1, map: texLib.getSurface('stone'), roughness: 0.90 }),
      moss: new THREE.MeshStandardMaterial({ color: 0x5d7c46, map: texLib.getSurface('moss'), roughness: 0.94 }),
      bark: new THREE.MeshStandardMaterial({ color: 0x5c4736, map: texLib.getSurface('bark'), roughness: 0.95 }),
      metal: new THREE.MeshStandardMaterial({ color: 0x3f564c, map: texLib.getSurface('metal'), roughness: 0.45, metalness: 0.72 }),
      brass: new THREE.MeshStandardMaterial({ color: 0xb89a56, roughness: 0.35, metalness: 0.78 }),
      glass: new (NIVEL === 'leve' ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial)({
        color: 0xcbe8e2,
        transparent: true,
        opacity: 0.14,
        roughness: 0.12,
        metalness: 0.08,
        ...(NIVEL === 'leve' ? {} : { reflectivity: 0.85 }),
        map: texLib.getGlassCondensationTexture(),
        side: THREE.DoubleSide,
        depthWrite: false
      }),
      leafDecor: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: texLib.getLeafTexture(),
        roughness: 0.65,
        side: THREE.DoubleSide
      })
    };

    this.geos = {
      box: new THREE.BoxGeometry(1, 1, 1),
      cyl: new THREE.CylinderGeometry(1, 1, 1, detail(7, 9, 12, 28)),
      sphere: new THREE.SphereGeometry(1, detail(8, 10, 12, 28), detail(6, 8, 10, 20)),
      bolt: new THREE.CylinderGeometry(0.018, 0.018, 0.04, 6),
      farSphere: new THREE.SphereGeometry(1, 14, 10)
    };

    this.buildTerrainAndPaths();
    this.buildConservatoryStructure();
    this.buildTwelveBeds();
    this.buildNaturalDetailsAndZones();
    this.buildExternalForest();
    this.buildSunbeams();
    if (NIVEL === 'ultra') this.buildDistantLandscape();
    this.batchStaticMeshes();
  }

  /** Junta peças estáticas repetidas (mesma geometria e material) em InstancedMesh. */
  batchStaticMeshes() {
    this.group.updateMatrixWorld(true);
    const skip = new Set([...this.pickables, ...this.sunbeams]);
    for (const v of this.ventLouvers) v.group.traverse((o) => skip.add(o));
    const buckets = new Map();
    this.group.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || skip.has(o) || o.material.transparent) return;
      const key = `${o.geometry.uuid}|${o.material.uuid}|${o.castShadow}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(o);
    });
    for (const list of buckets.values()) {
      if (list.length < 2) continue;
      const inst = new THREE.InstancedMesh(list[0].geometry, list[0].material, list.length);
      list.forEach((m, i) => {
        inst.setMatrixAt(i, m.matrixWorld);
        m.removeFromParent();
      });
      inst.castShadow = list[0].castShadow;
      inst.receiveShadow = true;
      this.group.add(inst);
      this.disposables.push(inst);
    }
  }

  /** Horizonte do nível ultra: relevo, mata em camadas e sub-bosque fora da estufa. */
  buildDistantLandscape() {
    const r = createRng(60217);
    const dummy = new THREE.Object3D();
    const clearFront = (x, z) => z > 4.5 && Math.abs(x) < 11;
    const scatter = (geo, mat, items, shadow = false) => {
      const inst = new THREE.InstancedMesh(geo, mat, items.length);
      items.forEach((q, i) => {
        dummy.position.set(...q.p);
        dummy.scale.set(...q.s);
        dummy.rotation.set(...(q.r || [0, 0, 0]));
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        if (q.c) inst.setColorAt(i, q.c);
      });
      inst.castShadow = shadow;
      this.group.add(inst);
      this.disposables.push(inst);
    };

    // Relevo: duas cristas de colinas; a mais distante se dissolve na névoa
    const hillMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
    this.materials.hill = hillMat;
    const hills = [];
    for (const [count, dist, height, light] of [
      [18, 40, 4.5, 0.24],
      [22, 56, 9, 0.34]
    ]) {
      for (let i = 0; i < count; i++) {
        const a = ((i + r() * 0.6) / count) * Math.PI * 2;
        const d = dist + r() * 6;
        hills.push({
          p: [Math.cos(a) * d, -0.6, Math.sin(a) * d],
          s: [7 + r() * 5, height * (0.6 + r() * 0.7), 7 + r() * 5],
          r: [0, r() * 3, 0],
          c: new THREE.Color().setHSL(0.29 + r() * 0.05, 0.26, light + r() * 0.05)
        });
      }
    }
    scatter(this.geos.farSphere, hillMat, hills);

    // Mata distante com copas em três volumes
    const trunks = [];
    const crowns = [];
    for (let i = 0; i < 260; i++) {
      const a = r() * Math.PI * 2;
      const d = 17 + r() * 20;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      const h = 2 + r() * 4.5;
      if (clearFront(x, z) && d < 30) continue;
      trunks.push({ p: [x, h * 0.5 - 0.1, z], s: [0.12 + r() * 0.1, h, 0.12 + r() * 0.1] });
      const tone = new THREE.Color().setHSL(0.27 + r() * 0.1, 0.4, 0.2 + r() * 0.16);
      for (let k = 0; k < 3; k++) {
        const size = 0.7 + r() * 0.8;
        crowns.push({
          p: [x + (r() - 0.5) * 1.6, h + 0.1 + r() * 0.9, z + (r() - 0.5) * 1.6],
          s: [size, size * (0.7 + r() * 0.3), size],
          r: [0, r() * 3, 0],
          c: tone.clone().multiplyScalar(0.9 + r() * 0.25)
        });
      }
    }
    scatter(this.geos.cyl, this.materials.bark, trunks);
    scatter(this.geos.farSphere, this.materials.leafDecor, crowns);

    // Sub-bosque e folhagem baixa junto às paredes de vidro
    const bushes = [];
    const fronds = [];
    for (let i = 0; i < 420; i++) {
      const a = r() * Math.PI * 2;
      const d = 7.2 + r() * 12;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (clearFront(x, z) || (Math.abs(x) < 6.4 && Math.abs(z) < 6.6)) continue;
      const size = 0.22 + r() * 0.42;
      const color = new THREE.Color().setHSL(0.25 + r() * 0.11, 0.45, 0.24 + r() * 0.18);
      bushes.push({ p: [x, size * 0.35, z], s: [size, size * 0.7, size], r: [0, r() * 3, 0], c: color });
      for (let k = 0; k < 4; k++) {
        fronds.push({
          p: [x + (r() - 0.5) * size * 2, size * (0.5 + r() * 0.8), z + (r() - 0.5) * size * 2],
          s: [0.7 + r(), 0.9 + r(), 1],
          r: [(r() - 0.5) * 1.2, r() * 6.28, (r() - 0.5) * 0.9],
          c: color.clone().multiplyScalar(1.1)
        });
      }
    }
    const frondGeo = new THREE.PlaneGeometry(0.28, 0.46);
    this.disposables.push(frondGeo);
    scatter(this.geos.farSphere, this.materials.leafDecor, bushes);
    scatter(frondGeo, this.materials.leafDecor, fronds);
  }

  addMesh(geo, mat, parent, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, shadow = true) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.castShadow = shadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  addRod(parent, mat, a, b, radius = 0.045) {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const diff = vb.clone().sub(va);
    const len = diff.length();
    const m = this.addMesh(
      this.geos.cyl,
      mat,
      parent,
      (a[0] + b[0]) * 0.5,
      (a[1] + b[1]) * 0.5,
      (a[2] + b[2]) * 0.5,
      radius,
      len,
      radius,
      true
    );
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
    return m;
  }

  buildTerrainAndPaths() {
    const r = createRng(4381);
    // Solo externo e piso interno de laje rústica
    this.addMesh(this.geos.box, this.materials.ground, this.group, 0, -0.22, 0, 85, 0.3, 85, false);
    this.addMesh(this.geos.box, this.materials.stone, this.group, 0, -0.06, -0.2, 11.4, 0.16, 11.8, false);

    // Caminho sinuoso de pedras naturais ao longo do eixo central
    const pavers = [];
    for (let z = -3.4; z <= 5.4; z += 0.46) {
      const sway = Math.sin(z * 0.55) * 0.24;
      for (const ox of [-0.52, 0, 0.52]) {
        pavers.push({
          p: [sway + ox + (r() - 0.5) * 0.06, 0.035, z + (r() - 0.5) * 0.05],
          s: [0.44 + r() * 0.08, 0.07, 0.38 + r() * 0.07],
          r: [0, (r() - 0.5) * 0.16, 0],
          c: new THREE.Color().setHSL(0.11, 0.1, 0.52 + r() * 0.14)
        });
      }
    }
    const inst = new THREE.InstancedMesh(this.geos.box, this.materials.stone, pavers.length);
    const dummy = new THREE.Object3D();
    pavers.forEach((q, i) => {
      dummy.position.set(...q.p);
      dummy.scale.set(...q.s);
      dummy.rotation.set(...q.r);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, q.c);
    });
    inst.receiveShadow = true;
    this.group.add(inst);
    this.disposables.push(inst);

    // Passarelas de madeira laterais ligando as alas dos canteiros
    for (const z of [-1.4, 1.1]) {
      this.addMesh(this.geos.box, this.materials.wood, this.group, -2.8, 0.05, z, 2.5, 0.06, 0.55, true);
      this.addMesh(this.geos.box, this.materials.wood, this.group, 2.8, 0.05, z, 2.5, 0.06, 0.55, true);
    }
  }

  buildConservatoryStructure() {
    const W = 5.6;
    const wallH = 3.25;
    const ridgeH = 4.95;
    const zSteps = [-5.8, -3.5, -1.2, 1.1, 3.4, 5.7];
    const bolts = [];

    // Mureta de pedra perimetral
    for (const x of [-W, W]) {
      this.addMesh(this.geos.box, this.materials.stone, this.group, x, 0.28, -0.05, 0.24, 0.56, 11.6, true);
    }
    this.addMesh(this.geos.box, this.materials.stone, this.group, 0, 0.28, -5.8, 11.4, 0.56, 0.24, true);
    // Mureta frontal com vão para portas articuladas
    this.addMesh(this.geos.box, this.materials.stone, this.group, -3.5, 0.28, 5.7, 4.4, 0.56, 0.24, true);
    this.addMesh(this.geos.box, this.materials.stone, this.group, 3.5, 0.28, 5.7, 4.4, 0.56, 0.24, true);

    // Pilares metálicos, tesouras do telhado, junções e parafusos
    for (const z of zSteps) {
      for (const x of [-W, W]) {
        this.addRod(this.group, this.materials.metal, [x, 0.3, z], [x, wallH, z], 0.065);
        this.addRod(this.group, this.materials.metal, [x, wallH, z], [0, ridgeH, z], 0.055);
        // Mão-francesa metálica
        this.addRod(this.group, this.materials.metal, [x, wallH - 0.65, z], [x * 0.84, wallH + 0.3, z], 0.03);
        // Chapa de junção (gusset) e parafusos
        this.addMesh(this.geos.box, this.materials.metal, this.group, x, wallH, z, 0.16, 0.18, 0.16, false);
        bolts.push([x - 0.05, wallH + 0.04, z + 0.07], [x + 0.05, wallH - 0.04, z + 0.07]);
      }
      // Tirante horizontal fino de travamento
      this.addRod(this.group, this.materials.metal, [-W * 0.72, wallH + 0.45, z], [W * 0.72, wallH + 0.45, z], 0.02);
    }

    // Longarinas e cumeeira
    for (const x of [-W, W]) {
      this.addRod(this.group, this.materials.metal, [x, wallH, -5.8], [x, wallH, 5.7], 0.065);
      this.addRod(this.group, this.materials.metal, [x, 0.58, -5.8], [x, 0.58, 5.7], 0.045);
    }
    this.addRod(this.group, this.materials.metal, [0, ridgeH, -5.8], [0, ridgeH, 5.7], 0.07);

    // Instância de parafusos estruturais
    const boltInst = new THREE.InstancedMesh(this.geos.bolt, this.materials.brass, bolts.length);
    const dummy = new THREE.Object3D();
    bolts.forEach((b, i) => {
      dummy.position.set(b[0], b[1], b[2]);
      dummy.rotation.set(Math.PI / 2, 0, 0);
      dummy.updateMatrix();
      boltInst.setMatrixAt(i, dummy.matrix);
    });
    this.group.add(boltInst);
    this.disposables.push(boltInst);

    // Painéis de vidro laterais e cobertura + venezianas articuladas no topo
    const slopeLen = Math.hypot(W, ridgeH - wallH);
    const slopeAng = Math.atan2(ridgeH - wallH, W);

    for (let i = 0; i < zSteps.length - 1; i++) {
      const z0 = zSteps[i];
      const z1 = zSteps[i + 1];
      const zMid = (z0 + z1) * 0.5;
      const span = z1 - z0 - 0.06;

      for (const x of [-W, W]) {
        const sideGlass = this.addMesh(this.geos.box, this.materials.glass, this.group, x, 1.9, zMid, 0.025, 2.6, span, false);
        sideGlass.renderOrder = 2;

        const roofGlass = this.addMesh(
          this.geos.box,
          this.materials.glass,
          this.group,
          x * 0.5,
          (wallH + ridgeH) * 0.5,
          zMid,
          slopeLen - 0.08,
          0.025,
          span,
          false
        );
        roofGlass.rotation.z = x < 0 ? slopeAng : -slopeAng;
        roofGlass.renderOrder = 3;

        // Veneziana de ventilação próxima à cumeeira
        const louver = new THREE.Group();
        louver.position.set(x * 0.16, ridgeH - 0.24, zMid);
        const blade = this.addMesh(this.geos.box, this.materials.metal, louver, 0, 0, 0, 0.52, 0.03, span * 0.72, false);
        blade.rotation.z = x < 0 ? slopeAng : -slopeAng;
        this.group.add(louver);
        this.ventLouvers.push({ group: louver, side: Math.sign(x) });
      }
    }

    // Fachada norte (fundo) envidraçada
    for (let x = -W; x < W - 0.1; x += 1.86) {
      const w = 1.8;
      const pane = this.addMesh(this.geos.box, this.materials.glass, this.group, x + w * 0.5, 1.9, -5.8, w, 2.6, 0.025, false);
      pane.renderOrder = 2;
      this.addRod(this.group, this.materials.metal, [x, 0.56, -5.8], [x, wallH + (1 - Math.abs(x) / W) * (ridgeH - wallH), -5.8], 0.04);
    }

    // Portas duplas articuladas na entrada sul (abertas parcialmente para convidar à entrada)
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 1.15, 0.05, 5.7);
      pivot.rotation.y = side * -0.55;
      this.addMesh(this.geos.box, this.materials.metal, pivot, -side * 0.55, 1.35, 0, 1.08, 2.65, 0.05, true);
      const doorGlass = this.addMesh(this.geos.box, this.materials.glass, pivot, -side * 0.55, 1.4, 0, 0.94, 2.3, 0.02, false);
      doorGlass.renderOrder = 2;
      this.group.add(pivot);
      this.doors.push(pivot);
    }

    // Tubulação aérea de irrigação com bicos aspersores de latão
    for (const x of [-2.8, 2.8]) {
      this.addRod(this.group, this.materials.metal, [x, 3.12, -4.5], [x, 3.12, 4.2], 0.022);
      for (const z of [-2.65, -0.15, 2.35]) {
        this.addMesh(this.geos.cyl, this.materials.brass, this.group, x, 3.07, z, 0.032, 0.07, 0.032, false);
      }
    }
  }

  buildTwelveBeds() {
    for (let i = 0; i < 12; i++) {
      const c = BED_COORDS[i];
      const g = new THREE.Group();
      g.position.set(c.x, 0, c.z);
      this.group.add(g);
      this.plotGroups.push(g);

      // Estrutura do canteiro elevado
      this.addMesh(this.geos.box, this.materials.wood, g, 0, 0.32, 0, 1.14, 0.58, 2.12, true);
      const soilMat = this.materials.soil.clone();
      const top = this.addMesh(this.geos.box, soilMat, g, 0, 0.63, 0, 1.04, 0.13, 1.98, true);
      top.userData.slot = i;
      this.soilMeshes.push(top);
      this.pickables.push(top);

      // Bordas superiores
      for (const x of [-0.55, 0.55]) this.addMesh(this.geos.box, this.materials.rim, g, x, 0.67, 0, 0.08, 0.11, 2.12, true);
      for (const z of [-1.03, 1.03]) this.addMesh(this.geos.box, this.materials.rim, g, 0, 0.67, z, 1.14, 0.11, 0.08, true);

      // Placa botânica identificadora em latão
      this.addMesh(this.geos.box, this.materials.brass, g, 0, 0.56, 1.075, 0.36, 0.21, 0.025, false);
      const cn = document.createElement('canvas');
      cn.width = 160;
      cn.height = 80;
      const cx = cn.getContext('2d');
      cx.fillStyle = '#d9c389';
      cx.fillRect(0, 0, 160, 80);
      cx.strokeStyle = '#6c5829';
      cx.lineWidth = 4;
      cx.strokeRect(4, 4, 152, 72);
      cx.fillStyle = '#25382e';
      cx.font = 'bold 34px Georgia';
      cx.textAlign = 'center';
      cx.fillText(String(i + 1).padStart(2, '0'), 80, 44);
      cx.font = '13px Georgia';
      cx.fillText('CANTEIRO', 80, 64);
      const tx = new THREE.CanvasTexture(cn);
      tx.colorSpace = THREE.SRGBColorSpace;
      this.disposables.push(tx);
      const plaqueFace = new THREE.Mesh(
        new THREE.PlaneGeometry(0.32, 0.16),
        new THREE.MeshBasicMaterial({ map: tx })
      );
      plaqueFace.position.set(0, 0.56, 1.09);
      g.add(plaqueFace);

      // Colisor invisível ampliado para facilitar clique/toque no canteiro
      const collider = this.addMesh(
        this.geos.box,
        new THREE.MeshBasicMaterial({ visible: false }),
        g,
        0,
        1.05,
        0,
        1.18,
        0.95,
        2.14,
        false
      );
      collider.userData.slot = i;
      this.pickables.push(collider);
    }
  }

  buildNaturalDetailsAndZones() {
    // 1. Bancos de contemplação em madeira e ferro
    for (const [bx, bz, rot] of [
      [-1.08, 3.85, 0.18],
      [1.08, 3.85, -0.18]
    ]) {
      const bench = new THREE.Group();
      bench.position.set(bx, 0, bz);
      bench.rotation.y = rot;
      this.addMesh(this.geos.box, this.materials.wood, bench, 0, 0.44, 0, 1.05, 0.06, 0.42, true);
      this.addMesh(this.geos.box, this.materials.wood, bench, 0, 0.72, -0.18, 1.05, 0.24, 0.05, true);
      for (const lx of [-0.44, 0.44]) {
        this.addMesh(this.geos.box, this.materials.metal, bench, lx, 0.22, 0, 0.05, 0.44, 0.38, true);
      }
      this.group.add(bench);
    }

    // 2. Troncos caídos com pequenas cavidades e musgo
    const logGroup = new THREE.Group();
    logGroup.position.set(-4.65, 0.22, 2.1);
    logGroup.rotation.set(0, 0.28, Math.PI / 2);
    this.addMesh(this.geos.cyl, this.materials.bark, logGroup, 0, 0, 0, 0.19, 1.75, 0.19, true);
    this.addMesh(this.geos.sphere, this.materials.moss, logGroup, 0.12, 0.2, 0, 0.14, 0.35, 0.14, false);
    this.group.add(logGroup);

    // 3. Estações de alimentação de frutas (2 bandejas suspensas para Morpho & Caligo)
    const feederPositions = [
      { x: -1.45, y: 1.48, z: -1.35 },
      { x: 1.45, y: 1.52, z: 1.15 }
    ];
    feederPositions.forEach((fp, idx) => {
      this.addRod(this.group, this.materials.metal, [fp.x, 3.1, fp.z], [fp.x, fp.y, fp.z], 0.01);
      this.addMesh(this.geos.cyl, this.materials.brass, this.group, fp.x, fp.y, fp.z, 0.22, 0.03, 0.22, true);
      // Fatias de fruta tropical (laranja/banana)
      const fruitMat = new THREE.MeshStandardMaterial({ color: 0xe68a2e, roughness: 0.5 });
      this.addMesh(this.geos.cyl, fruitMat, this.group, fp.x - 0.05, fp.y + 0.025, fp.z, 0.065, 0.02, 0.065, false);
      this.addMesh(this.geos.cyl, new THREE.MeshStandardMaterial({ color: 0xebd160, roughness: 0.55 }), this.group, fp.x + 0.06, fp.y + 0.025, fp.z + 0.03, 0.055, 0.02, 0.055, false);
      this.fruitAnchors.push({
        key: `fruit_${idx}`,
        kind: 'fruit',
        bedIndex: -1,
        x: fp.x,
        y: fp.y + 0.05,
        z: fp.z,
        bendImpulse: 0
      });
    });

    // 4. Viveiro de crisálidas (canto nordeste)
    const nursery = new THREE.Group();
    nursery.position.set(4.55, 0, -4.85);
    this.addMesh(this.geos.box, this.materials.wood, nursery, 0, 0.45, 0, 1.35, 0.9, 0.72, true);
    this.addMesh(this.geos.box, this.materials.glass, nursery, 0, 1.28, 0, 1.25, 0.75, 0.62, false);
    this.addRod(nursery, this.materials.wood, [-0.55, 1.56, 0], [0.55, 1.56, 0], 0.018);
    // Algumas crisálidas de exposição penduradas
    const pupaMat = new THREE.MeshStandardMaterial({ color: 0x77a368, roughness: 0.45 });
    for (let k = -2; k <= 2; k++) {
      this.addMesh(this.geos.sphere, pupaMat, nursery, k * 0.2, 1.42, 0, 0.032, 0.075, 0.032, false);
    }
    this.group.add(nursery);

    // 5. Laboratório de observação (canto noroeste) com microscópio
    const lab = new THREE.Group();
    lab.position.set(-4.55, 0, -4.85);
    this.addMesh(this.geos.box, this.materials.wood, lab, 0, 0.44, 0, 1.4, 0.88, 0.75, true);
    // Microscópio estilizado + caderno de campo
    this.addMesh(this.geos.box, this.materials.metal, lab, -0.25, 0.92, 0, 0.18, 0.04, 0.22, true);
    this.addRod(lab, this.materials.metal, [-0.28, 0.94, -0.05], [-0.22, 1.22, 0.02], 0.025);
    this.addRod(lab, this.materials.brass, [-0.22, 1.22, 0.02], [-0.18, 1.34, 0.08], 0.018);
    this.addMesh(this.geos.box, new THREE.MeshStandardMaterial({ color: 0xede5cc, roughness: 0.9 }), lab, 0.25, 0.90, 0.08, 0.28, 0.025, 0.22, false);
    this.group.add(lab);

    // 6. Área de germinação (bandejas ao sul-oeste)
    const germ = new THREE.Group();
    germ.position.set(-4.65, 0, 4.35);
    this.addMesh(this.geos.box, this.materials.wood, germ, 0, 0.36, 0, 1.15, 0.72, 0.75, true);
    for (const ox of [-0.28, 0.28]) {
      this.addMesh(this.geos.box, this.materials.soil, germ, ox, 0.75, 0, 0.45, 0.06, 0.56, false);
      for (let s = -1; s <= 1; s++) {
        this.addMesh(this.geos.cyl, this.materials.moss, germ, ox, 0.83, s * 0.16, 0.015, 0.1, 0.015, false);
      }
    }
    this.group.add(germ);

    // 7. Jardins verticais e treliças nas paredes laterais
    const r = createRng(1904);
    const leafGeo = new THREE.PlaneGeometry(0.32, 0.42);
    const verticalLeaves = [];
    for (const x of [-5.42, 5.42]) {
      for (const z of [-2.4, 0, 2.4]) {
        // Treliça de madeira
        this.addMesh(this.geos.box, this.materials.rim, this.group, x, 1.75, z, 0.04, 2.2, 1.1, false);
        for (let j = 0; j < 22; j++) {
          verticalLeaves.push({
            p: [x - Math.sign(x) * 0.08, 0.75 + r() * 2.1, z + (r() - 0.5) * 1.1],
            s: [0.8 + r() * 0.6, 0.8 + r() * 0.6, 1],
            r: [(r() - 0.5) * 0.8, (x < 0 ? Math.PI / 2 : -Math.PI / 2) + (r() - 0.5) * 0.5, (r() - 0.5) * 0.5],
            c: new THREE.Color().setHSL(0.28 + r() * 0.06, 0.44, 0.25 + r() * 0.14)
          });
        }
      }
    }
    const vertInst = new THREE.InstancedMesh(leafGeo, this.materials.leafDecor, verticalLeaves.length);
    const dummy = new THREE.Object3D();
    verticalLeaves.forEach((q, i) => {
      dummy.position.set(...q.p);
      dummy.scale.set(...q.s);
      dummy.rotation.set(...q.r);
      dummy.updateMatrix();
      vertInst.setMatrixAt(i, dummy.matrix);
      vertInst.setColorAt(i, q.c);
    });
    this.group.add(vertInst);
    this.disposables.push(vertInst, leafGeo);
  }

  buildExternalForest() {
    // Vegetação tropical externa visível através dos vidros
    const r = createRng(8823);
    const trunks = [];
    const canopies = [];
    for (let i = 0; i < 42; i++) {
      const ang = (i / 42) * Math.PI * 2 + r() * 0.2;
      const dist = 13.0 + r() * 15;
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist;
      // Mantém corredor frontal sul desobstruído para a câmera orbital
      if (z > 4.5 && Math.abs(x) < 11) continue;
      const h = 2.4 + r() * 3.8;
      trunks.push({ p: [x, h * 0.5 - 0.1, z], s: [0.16 + r() * 0.12, h, 0.16 + r() * 0.12], r: [0, r() * 3, 0] });
      canopies.push({
        p: [x, h + 0.4, z],
        s: [1.4 + r() * 1.3, 1.1 + r() * 0.9, 1.4 + r() * 1.3],
        r: [0, r() * 3, 0],
        c: new THREE.Color().setHSL(0.29 + r() * 0.07, 0.38, 0.22 + r() * 0.14)
      });
    }

    const trunkInst = new THREE.InstancedMesh(this.geos.cyl, this.materials.bark, trunks.length);
    const canInst = new THREE.InstancedMesh(this.geos.sphere, this.materials.leafDecor, canopies.length);
    const dummy = new THREE.Object3D();
    trunks.forEach((q, i) => {
      dummy.position.set(...q.p);
      dummy.scale.set(...q.s);
      dummy.rotation.set(...q.r);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);
    });
    canopies.forEach((q, i) => {
      dummy.position.set(...q.p);
      dummy.scale.set(...q.s);
      dummy.rotation.set(...q.r);
      dummy.updateMatrix();
      canInst.setMatrixAt(i, dummy.matrix);
      canInst.setColorAt(i, q.c);
    });
    this.group.add(trunkInst, canInst);
    this.disposables.push(trunkInst, canInst);
  }

  buildSunbeams() {
    const beamGeo = new THREE.ConeGeometry(1.4, 5.2, detail(10, 12, 16, 48), 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfff3d1,
      transparent: true,
      opacity: 0.045,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    for (const [x, z] of [
      [-1.4, -1.2],
      [1.3, 1.4]
    ]) {
      const m = new THREE.Mesh(beamGeo, beamMat);
      m.position.set(x, 2.4, z);
      m.rotation.z = -0.22;
      this.group.add(m);
      this.sunbeams.push(m);
    }
    this.beamMat = beamMat;
    this.disposables.push(beamGeo, beamMat);
  }

  update(env, plantsState) {
    // Venezianas respondem à ventilação
    const ventAngle = (env.ventilation ?? 0.35) * 0.65;
    for (const v of this.ventLouvers) {
      v.group.rotation.z = v.side * ventAngle;
    }

    // Condensação e chuva nos vidros
    this.materials.glass.opacity = 0.11 + (env.condensation ?? 0.1) * 0.22;
    this.materials.glass.roughness = 0.08 + (env.condensation ?? 0.1) * 0.35;

    // Escurecimento do solo conforme umidade de cada canteiro
    for (let i = 0; i < 12; i++) {
      const p = plantsState[i];
      const moist = p ? p.soilMoisture ?? 0.65 : 0.45;
      const shade = 1.0 - moist * 0.42;
      this.soilMeshes[i].material.color.setRGB(shade, shade * 0.96, shade * 0.9);
      this.soilMeshes[i].material.roughness = 0.98 - moist * 0.28;
    }

    // Feixes solares volumétricos aproximados
    const beamOp = Math.max(0, (env.luminosity - 0.35) * 0.075);
    this.beamMat.opacity = beamOp;
    for (const b of this.sunbeams) {
      b.visible = beamOp > 0.004;
    }
  }

  dispose() {
    for (const m of Object.values(this.materials)) m.dispose();
    for (const g of Object.values(this.geos)) g.dispose();
    for (const s of this.soilMeshes) s.material.dispose();
    for (const d of this.disposables) d.dispose();
  }
}
