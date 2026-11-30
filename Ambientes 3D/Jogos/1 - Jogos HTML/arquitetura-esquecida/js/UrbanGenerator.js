import * as THREE from 'three';

/**
 * UrbanGenerator — Constructs the full 3D building ("Antigo Palacete dos Telégrafos, 1924"):
 * Facade & cobbled street, Lobby, Corridors, Grand Staircase, Upper Mezzanine,
 * Roof, Deterioration props (decayGroup), Historical props (histGroup),
 * and collision / floor-height queries.
 */
export class UrbanGenerator {
  constructor(scene, mats, arch) {
    this.scene = scene;
    this.mats = mats;
    this.arch = arch;

    this.root = new THREE.Group();
    this.decayGroup = new THREE.Group();
    this.histGroup = new THREE.Group();
    this.roofGroup = new THREE.Group();
    this.upperFloorGroup = new THREE.Group();

    this.swayingMeshes = [];
    this.histLights = [];
    this.colliders = []; // { minX, maxX, minZ, maxZ, minY, maxY }

    this.pois = [
      {
        id: 'facade',
        name: 'Fachada e Portão (1924)',
        zone: 'Fachada',
        pos: new THREE.Vector3(0, 1.7, 16.5),
        lookAt: new THREE.Vector3(0, 3.2, 10),
        mapPos: { x: 50, y: 88 },
        desc: 'Pórtico eclético brasileiro em pedra e reboco ocre, com gradil de ferro forjado e calçamento em paralelepípedos.',
      },
      {
        id: 'lobby',
        name: 'Saguão Principal',
        zone: 'Saguão',
        pos: new THREE.Vector3(0, 1.7, 6.2),
        lookAt: new THREE.Vector3(0, 2.4, 0),
        mapPos: { x: 50, y: 66 },
        desc: 'Pé-direito duplo com ladrilhos hidráulicos geométricos, balcão de atendimento e reboco desprendido revelando alvenaria.',
      },
      {
        id: 'staircase',
        name: 'Escadaria Monumental',
        zone: 'Escadaria',
        pos: new THREE.Vector3(0, 1.7, -1.2),
        lookAt: new THREE.Vector3(0, 3.5, -7.5),
        mapPos: { x: 50, y: 42 },
        desc: 'Escada central em madeira e pedra com balaustrada metálica oxidada ligando o saguão ao mezanino.',
      },
      {
        id: 'corridor',
        name: 'Corredor das Arcadas',
        zone: 'Corredor Leste',
        pos: new THREE.Vector3(8.5, 1.7, 5.5),
        lookAt: new THREE.Vector3(8.5, 2.0, -4),
        mapPos: { x: 80, y: 54 },
        desc: 'Galeria leste banhada por feixes de luz natural através de janelas altas, com cortinas rasgadas e trepadeiras.',
      },
      {
        id: 'west',
        name: 'Ala de Expedição (Oeste)',
        zone: 'Ala Oeste',
        pos: new THREE.Vector3(-8.5, 1.7, 4.5),
        lookAt: new THREE.Vector3(-9.5, 1.8, -3),
        mapPos: { x: 20, y: 54 },
        desc: 'Antigo depósito e triagem com estantes remanescentes, caixotes e manchas de umidade nas paredes.',
      },
      {
        id: 'upper',
        name: 'Sala dos Arquivos (Mezanino)',
        zone: 'Mezanino',
        pos: new THREE.Vector3(0, 5.9, -7.8),
        lookAt: new THREE.Vector3(0, 5.0, 2),
        mapPos: { x: 50, y: 18 },
        desc: 'Pavimento superior com prancheta de desenho, mesa de telégrafo e vista panorâmica sobre o saguão.',
      },
    ];

    this._buildAll();
  }

  _addBoxCollider(x, z, w, d, minY = 0, maxY = 4.2) {
    this.colliders.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      minY,
      maxY,
    });
  }

  _buildAll() {
    this._buildGroundAndStreet();
    this._buildFacadeAndWalls();
    this._buildInteriorDividers();
    this._buildStaircaseAndMezzanine();
    this._buildRoofAndSkylight();
    this._buildDecayDetails();
    this._buildHistoricalDetails();
    this._buildUrbanContext();

    this.root.add(this.roofGroup);
    this.root.add(this.upperFloorGroup);
    this.root.add(this.decayGroup);
    this.root.add(this.histGroup);
    this.scene.add(this.root);
  }

  _buildGroundAndStreet() {
    // Cobblestone street
    const street = new THREE.Mesh(new THREE.PlaneGeometry(44, 16), this.mats.cobble);
    street.rotation.x = -Math.PI / 2;
    street.position.set(0, -0.18, 18.5);
    street.receiveShadow = true;
    this.root.add(street);

    // Sidewalk
    const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(44, 0.18, 4.5), this.mats.stone);
    sidewalk.position.set(0, -0.09, 12.25);
    sidewalk.receiveShadow = true;
    this.root.add(sidewalk);

    // Lobby & Ground Floor (Hydraulic Tile)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(24, 0.2, 20), this.mats.hydraulicTile);
    floor.position.set(0, -0.1, 0);
    floor.receiveShadow = true;
    this.root.add(floor);
  }

  _buildFacadeAndWalls() {
    const H = 8.6;
    // Left & Right exterior walls (with tall windows on ground & upper floor)
    const sidePositions = [-8, -4, 0, 4, 8];
    for (const side of [-1, 1]) {
      const x = side * 12;
      for (const z of sidePositions) {
        // Ground floor window wall
        const w1 = this.arch.createArchedWindowWall({
          width: 4,
          height: 4.2,
          thickness: 0.4,
          winW: 1.7,
          winH: 2.5,
          sillY: 0.9,
          decayGroup: this.decayGroup,
          histGroup: this.histGroup,
          swayingMeshes: this.swayingMeshes,
        });
        w1.rotation.y = side === 1 ? -Math.PI / 2 : Math.PI / 2;
        w1.position.set(x, 0, z);
        this.root.add(w1);

        // Reparent window pane/curtain to world position so decay/hist toggles work cleanly
        if (w1.userData._histPane) {
          w1.userData._histPane.position.set(x + (side === 1 ? -0.02 : 0.02), 0.9 + 1.25, z);
          w1.userData._histPane.rotation.y = w1.rotation.y;
        }
        if (w1.userData._decayCurtain) {
          w1.userData._decayCurtain.position.set(x + (side === 1 ? -0.18 : 0.18), 0.9 + 1.25, z - 0.35);
          w1.userData._decayCurtain.rotation.y = w1.rotation.y;
        }

        // Upper floor window wall
        const w2 = this.arch.createArchedWindowWall({
          width: 4,
          height: 4.4,
          thickness: 0.4,
          winW: 1.6,
          winH: 2.3,
          sillY: 0.9,
          decayGroup: this.decayGroup,
          histGroup: this.histGroup,
          swayingMeshes: this.swayingMeshes,
        });
        w2.rotation.y = w1.rotation.y;
        w2.position.set(x, 4.2, z);
        this.root.add(w2);
        if (w2.userData._histPane) {
          w2.userData._histPane.position.set(x + (side === 1 ? -0.02 : 0.02), 4.2 + 0.9 + 1.15, z);
          w2.userData._histPane.rotation.y = w2.rotation.y;
        }
        if (w2.userData._decayCurtain) {
          w2.userData._decayCurtain.position.set(x + (side === 1 ? -0.18 : 0.18), 4.2 + 0.9 + 1.15, z - 0.35);
          w2.userData._decayCurtain.rotation.y = w2.rotation.y;
        }
      }
      this._addBoxCollider(x, 0, 0.5, 20, 0, H);
    }

    // Back wall (z = -10)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(24.4, H, 0.45), this.mats.plasterExt);
    backWall.position.set(0, H / 2, -10);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    this.root.add(backWall);
    this._addBoxCollider(0, -10, 24.4, 0.5, 0, H);

    // Front Facade (z = 10) with grand central entrance (x = -2.4..2.4)
    const frontXs = [-9.6, -5.2, 5.2, 9.6];
    for (const fx of frontXs) {
      const gw = this.arch.createArchedWindowWall({
        width: 4.4,
        height: 4.2,
        thickness: 0.45,
        winW: 1.8,
        winH: 2.6,
        sillY: 0.9,
        decayGroup: this.decayGroup,
        histGroup: this.histGroup,
        swayingMeshes: this.swayingMeshes,
      });
      gw.position.set(fx, 0, 10);
      this.root.add(gw);
      if (gw.userData._histPane) gw.userData._histPane.position.set(fx, 0.9 + 1.3, 10);
      if (gw.userData._decayCurtain) gw.userData._decayCurtain.position.set(fx - 0.4, 0.9 + 1.3, 9.85);

      const uw = this.arch.createArchedWindowWall({
        width: 4.4,
        height: 4.4,
        thickness: 0.45,
        winW: 1.7,
        winH: 2.4,
        sillY: 0.9,
        decayGroup: this.decayGroup,
        histGroup: this.histGroup,
        swayingMeshes: this.swayingMeshes,
      });
      uw.position.set(fx, 4.2, 10);
      this.root.add(uw);
      if (uw.userData._histPane) uw.userData._histPane.position.set(fx, 4.2 + 0.9 + 1.2, 10);
      if (uw.userData._decayCurtain) uw.userData._decayCurtain.position.set(fx - 0.4, 4.2 + 0.9 + 1.2, 9.85);
    }

    // Center facade above entrance (y = 3.8..8.6)
    const centerTop = new THREE.Mesh(new THREE.BoxGeometry(6.0, 4.8, 0.45), this.mats.plasterExt);
    centerTop.position.set(0, 6.2, 10);
    centerTop.castShadow = true;
    this.root.add(centerTop);

    // Entrance colliders (leaving x = -2.4..2.4 open)
    this._addBoxCollider(-7.5, 10, 9.2, 0.55, 0, H);
    this._addBoxCollider(7.5, 10, 9.2, 0.55, 0, H);

    // Portico columns & pediment
    const colL = this.arch.createColumn(4.2, 0.28);
    colL.position.set(-2.5, 0, 10.6);
    const colR = this.arch.createColumn(4.2, 0.28);
    colR.position.set(2.5, 0, 10.6);
    const entablature = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.55, 1.3), this.mats.stone);
    entablature.position.set(0, 4.45, 10.5);
    entablature.castShadow = true;
    this.root.add(colL, colR, entablature);

    // Ornamental facade cornice
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(24.8, 0.42, 0.75), this.mats.stone);
    cornice.position.set(0, 8.6, 10.15);
    this.root.add(cornice);

    // Wrought-iron gate (open leaves)
    for (const s of [-1, 1]) {
      const gate = new THREE.Mesh(new THREE.BoxGeometry(1.5, 3.2, 0.08), this.mats.iron);
      gate.position.set(s * 2.15, 1.6, 9.5);
      gate.rotation.y = s * 1.15;
      gate.castShadow = true;
      this.root.add(gate);
    }
  }

  _buildInteriorDividers() {
    // Colonnade / arched walls separating Lobby (x=-6..6) from East Corridor & West Wing
    // Leaving wide passages at z = 2..6 and z = -6..-2
    for (const side of [-1, 1]) {
      const x = side * 6;
      const piers = [
        { z: 8, d: 4 },
        { z: 0, d: 4 },
        { z: -8, d: 4 },
      ];
      for (const p of piers) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.2, p.d), this.mats.plasterInt);
        wall.position.set(x, 2.1, p.z);
        wall.castShadow = true;
        wall.receiveShadow = true;
        this.root.add(wall);
        this._addBoxCollider(x, p.z, 0.4, p.d, 0, 4.2);
      }
      // Header beam along x = ±6
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.45, 20), this.mats.stone);
      beam.position.set(x, 4.0, 0);
      this.root.add(beam);

      // Lobby columns
      for (const cz of [6.5, -2.5]) {
        const col = this.arch.createColumn(4.0, 0.22);
        col.position.set(side * 4.4, 0, cz);
        this.root.add(col);
      }
    }

    // Reception counter in lobby
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.05, 0.85), this.mats.wood);
    counter.position.set(-3.6, 0.525, 3.2);
    counter.castShadow = true;
    counter.receiveShadow = true;
    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.08, 0.98), this.mats.stone);
    counterTop.position.set(-3.6, 1.08, 3.2);
    this.root.add(counter, counterTop);
    this._addBoxCollider(-3.6, 3.2, 2.7, 1.0, 0, 1.5);

    // Central Chandelier
    const chandelier = this.arch.createChandelier(this.histLights);
    chandelier.position.set(0, 6.2, 3.5);
    this.root.add(chandelier);
  }

  _buildStaircaseAndMezzanine() {
    // Grand Staircase: x = -2..2, z = -2..-8.5, y = 0..4.2
    const steps = 16;
    const startZ = -2.0;
    const endZ = -8.5;
    const totalH = 4.2;
    const stepD = Math.abs(endZ - startZ) / steps;
    const stepH = totalH / steps;

    for (let i = 0; i < steps; i++) {
      const sy = (i + 0.5) * stepH;
      const sz = startZ - (i + 0.5) * stepD;
      const tread = new THREE.Mesh(new THREE.BoxGeometry(4.0, stepH, stepD + 0.04), this.mats.wood);
      tread.position.set(0, sy, sz);
      tread.castShadow = true;
      tread.receiveShadow = true;
      this.root.add(tread);
    }

    // Staircase handrails
    const railLen = Math.hypot(totalH, endZ - startZ);
    const railAngle = Math.atan2(totalH, Math.abs(endZ - startZ));
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, railLen), this.mats.iron);
      rail.position.set(s * 1.95, totalH / 2 + 0.92, (startZ + endZ) / 2);
      rail.rotation.x = railAngle;
      rail.castShadow = true;
      this.root.add(rail);
    }

    // Upper Mezzanine Floor (y = 4.2)
    // Back landing: x = -12..12, z = -10..-8.5
    const backSlab = new THREE.Mesh(new THREE.BoxGeometry(24, 0.24, 1.8), this.mats.wood);
    backSlab.position.set(0, 4.08, -9.1);
    backSlab.receiveShadow = true;
    backSlab.castShadow = true;
    this.upperFloorGroup.add(backSlab);

    // Side galleries: x = -12..-5.5 and x = 5.5..12, z = -8.5..9.8
    for (const side of [-1, 1]) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.24, 18.4), this.mats.wood);
      slab.position.set(side * 8.75, 4.08, 0.7);
      slab.receiveShadow = true;
      slab.castShadow = true;
      this.upperFloorGroup.add(slab);

      // Mezzanine balustrades overlooking the lobby
      const bal = this.arch.createBalustrade(18.0, 0.95);
      bal.rotation.y = Math.PI / 2;
      bal.position.set(side * 5.55, 4.2, 0.7);
      this.upperFloorGroup.add(bal);
    }

    // Back landing balustrades flanking staircase
    for (const side of [-1, 1]) {
      const balBack = this.arch.createBalustrade(3.5, 0.95);
      balBack.position.set(side * 3.8, 4.2, -8.3);
      this.upperFloorGroup.add(balBack);
    }

    // Upper floor furniture: Drafting table & Archive desk
    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.82, 1.0), this.mats.wood);
    desk.position.set(-8.2, 4.61, -4.5);
    desk.castShadow = true;
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.45, 10), this.mats.brass);
    lampBase.position.set(-7.6, 5.25, -4.5);
    this.upperFloorGroup.add(desk, lampBase);

    const archiveDesk = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.85, 0.9), this.mats.wood);
    archiveDesk.position.set(8.2, 4.62, -5.0);
    archiveDesk.castShadow = true;
    this.upperFloorGroup.add(archiveDesk);
  }

  _buildRoofAndSkylight() {
    // Pitched ceramic roof with central skylight opening over the lobby
    for (const side of [-1, 1]) {
      const slope = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.25, 21.5), this.mats.roofTile);
      slope.position.set(side * 7.5, 9.6, 0);
      slope.rotation.z = -side * 0.28;
      slope.castShadow = true;
      this.roofGroup.add(slope);
    }
    // Central skylight frame
    const skyFrame = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.35, 21.2), this.mats.iron);
    skyFrame.position.set(0, 10.4, 0);
    this.roofGroup.add(skyFrame);
  }

  _buildDecayDetails() {
    // Fallen plaster chunks on lobby & corridor floors
    const rubbleCoords = [
      [-2.1, 0.08, 7.2], [3.4, 0.08, 5.1], [7.8, 0.08, 2.3],
      [-7.9, 0.08, -1.5], [1.9, 0.08, 1.2], [-4.5, 0.08, 8.2],
    ];
    for (const [rx, ry, rz] of rubbleCoords) {
      const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 + Math.random() * 0.18, 0), this.mats.plasterInt);
      chunk.position.set(rx, ry, rz);
      chunk.scale.set(1.4, 0.45, 1.1);
      chunk.rotation.y = Math.random() * Math.PI;
      chunk.castShadow = true;
      chunk.receiveShadow = true;
      this.decayGroup.add(chunk);
    }

    // Spontaneous weeds in sidewalk cracks, entrance & east corridor
    const weedCoords = [
      [-4.2, 0, 11.2], [3.8, 0, 10.9], [-1.8, 0, 9.2], [9.8, 0, 4.2],
      [10.8, 0, -2.8], [-10.5, 0, 6.1], [6.4, 0, 7.9],
    ];
    for (const [wx, wy, wz] of weedCoords) {
      const w = this.arch.createWeedCluster(0.85 + Math.random() * 0.5);
      w.position.set(wx, wy, wz);
      this.decayGroup.add(w);
    }

    // Hanging creeping vines in East Corridor
    for (let i = 0; i < 4; i++) {
      const vine = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.01, 2.1, 6), this.mats.foliage);
      vine.position.set(11.4, 2.8, -4 + i * 3.2);
      vine.userData.swayPhase = i * 1.3;
      vine.userData.swayAmp = 0.06;
      this.decayGroup.add(vine);
      this.swayingMeshes.push(vine);
    }

    // Old wooden crates & rusted barrel in West Wing / Corridor
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.95), this.mats.wood);
    crate.position.set(-9.2, 0.425, 3.0);
    crate.rotation.y = 0.25;
    crate.castShadow = true;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.05, 14), this.mats.iron);
    barrel.position.set(-8.6, 0.525, 4.3);
    barrel.castShadow = true;
    this.decayGroup.add(crate, barrel);
  }

  _buildHistoricalDetails() {
    // Neat velvet/wood benches in lobby & corridor
    for (const [bx, bz, rot] of [[3.8, 3.2, Math.PI / 2], [9.2, 0, Math.PI / 2]]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.48, 0.55), this.mats.wood);
      bench.position.set(bx, 0.24, bz);
      bench.rotation.y = rot;
      bench.castShadow = true;
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 0.48), this.mats.fabric);
      cushion.position.set(bx, 0.52, bz);
      cushion.rotation.y = rot;
      this.histGroup.add(bench, cushion);
    }

    // Brass historical plaque above portico
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 0.08), this.mats.brass);
    plaque.position.set(0, 4.45, 11.18);
    this.histGroup.add(plaque);

    // Warm wall sconces in historical mode
    const sconceMat = new THREE.MeshStandardMaterial({
      color: 0xffe0a8,
      emissive: 0xffa844,
      emissiveIntensity: 1.5,
    });
    for (const [lx, ly, lz] of [[6.25, 2.8, 0], [-6.25, 2.8, 0], [8.5, 6.2, -5.0]]) {
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), sconceMat);
      globe.position.set(lx, ly, lz);
      const pt = new THREE.PointLight(0xffb45a, 0, 10, 1.8);
      pt.position.set(lx, ly, lz);
      this.histGroup.add(globe, pt);
      this.histLights.push({ light: pt, bulbMat: sconceMat, maxIntensity: 12 });
    }
  }

  _buildUrbanContext() {
    // Cast-iron streetlamp on sidewalk
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 4.4, 10), this.mats.iron);
    pole.position.set(-7.5, 2.2, 13.6);
    pole.castShadow = true;
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), this.mats.glass);
    lantern.position.set(-7.5, 4.55, 13.6);
    this.root.add(pole, lantern);

    // Neighboring low-detail urban context silhouettes
    const neighborMat = new THREE.MeshStandardMaterial({ color: 0x5c5850, roughness: 0.95 });
    for (const side of [-1, 1]) {
      const nb = new THREE.Mesh(new THREE.BoxGeometry(10, 7.5, 18), neighborMat);
      nb.position.set(side * 19, 3.75, 0);
      this.root.add(nb);
    }
  }

  /**
   * Toggle timeline between 0 (current decay) and 1 (historical 1924).
   */
  setTimeline(t) {
    const k = Math.max(0, Math.min(1, t));
    this.decayGroup.visible = k < 0.55;
    this.histGroup.visible = k >= 0.45;
    for (const hl of this.histLights) {
      hl.light.intensity = k >= 0.45 ? hl.maxIntensity * ((k - 0.45) / 0.55) : 0;
      hl.bulbMat.emissiveIntensity = k >= 0.45 ? 1.8 * ((k - 0.45) / 0.55) : 0;
    }
  }

  setCutaway(enabled) {
    this.roofGroup.visible = !enabled;
  }

  /**
   * Returns walkable floor elevation at (x, z) for FPS mode (including staircase).
   */
  getFloorHeight(x, z, currentY = 0) {
    // Street
    if (z > 14.5) return -0.18;
    // Staircase ramp: x in [-2, 2], z in [-8.5, -2]
    if (Math.abs(x) <= 2.0 && z <= -2.0 && z >= -8.5) {
      const progress = (-2.0 - z) / 6.5;
      return progress * 4.2;
    }
    // Upper mezzanine if already elevated (> 2.6m)
    if (currentY > 2.6) {
      if (z <= -8.2 && Math.abs(x) <= 11.6) return 4.2;
      if (Math.abs(x) >= 5.5 && Math.abs(x) <= 11.6 && z >= -9.5 && z <= 9.6) return 4.2;
    }
    return 0;
  }

  /**
   * Resolves horizontal circle vs AABB wall collisions for FPS walker.
   */
  resolveCollision(pos, radius = 0.45) {
    // Outer world bounds
    pos.x = THREE.MathUtils.clamp(pos.x, -11.4, 11.4);
    pos.z = THREE.MathUtils.clamp(pos.z, -9.4, 21.0);

    for (const c of this.colliders) {
      if (pos.y > c.maxY || pos.y + 1.7 < c.minY) continue;
      const closestX = THREE.MathUtils.clamp(pos.x, c.minX, c.maxX);
      const closestZ = THREE.MathUtils.clamp(pos.z, c.minZ, c.maxZ);
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius && distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const push = (radius - dist) / dist;
        pos.x += dx * push;
        pos.z += dz * push;
      }
    }
  }
}
