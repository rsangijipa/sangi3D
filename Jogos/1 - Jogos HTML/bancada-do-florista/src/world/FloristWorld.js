import * as THREE from 'three';

// Reconstrução completa da floricultura artesanal em escala real (metros).
// Bancada central em y = 0.92m, área de composição centrada em (0, 0.92, 0.20).
export const WORKBENCH_Y = 0.92;
export const BOUQUET_ANCHOR = new THREE.Vector3(0, WORKBENCH_Y + 0.16, 0.22);

export class FloristWorld {
  constructor(scene, materials) {
    this.scene = scene;
    this.materials = materials;
    this.root = new THREE.Group();
    this.root.name = 'FloristWorld';
    this.scene.add(this.root);

    this.manifest = [];
    this.interactive = [];
    this.curtains = [];
    this.drawers = [];
    this.faucetStream = null;
    this.faucetOn = false;
    this.dustPoints = null;
    this.photoBackdropMesh = null;
    this.chillerDoor = null;
    this.chillerOpen = false;

    this._buildArchitecture();
    this._buildCentralWorkbench();
    this._buildWashingStation();
    this._buildFlowerRacksAndBuckets();
    this._buildCabinetsShelvesAndVases();
    this._buildWrappingAndCardStations();
    this._buildDryingAndChiller();
    this._buildPhotographyTable();
    this._buildVitrineAndGarden();
    this._buildAtmosphereParticles();
  }

  _register(id, obj, category, fn) {
    this.manifest.push({ id, category, fn, pos: obj.position.toArray() });
    return obj;
  }

  _addBox(parent, w, h, d, mat, x, y, z, cast = true, receive = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    parent.add(mesh);
    return mesh;
  }

  _buildArchitecture() {
    const floorMat = this.materials.getWoodMaterial('#7d5a3f', 0.78);
    const floor = this._addBox(this.root, 9.0, 0.08, 7.5, floorMat, 0, -0.04, -0.5, false, true);
    this._register('piso-madeira', floor, 'arquitetura', 'Piso de tábuas corridas');

    const wallMat = new THREE.MeshStandardMaterial({
      map: this.materials.plasterTexture('#ebe3d5'),
      roughness: 0.92,
      metalness: 0.0,
    });
    const sageWallMat = new THREE.MeshStandardMaterial({
      map: this.materials.plasterTexture('#cfd8cf'),
      roughness: 0.90,
      metalness: 0.0,
    });

    // Parede de fundo
    this._addBox(this.root, 9.0, 3.6, 0.16, sageWallMat, 0, 1.8, -3.6, false, true);
    // Parede esquerda com amplas janelas (vãos)
    this._addBox(this.root, 0.16, 0.9, 7.5, wallMat, -4.4, 0.45, -0.5, false, true);
    this._addBox(this.root, 0.16, 0.7, 7.5, wallMat, -4.4, 3.25, -0.5, false, true);
    this._addBox(this.root, 0.16, 2.0, 1.4, wallMat, -4.4, 1.9, -3.5, false, true);
    this._addBox(this.root, 0.16, 2.0, 1.2, wallMat, -4.4, 1.9, 0.0, false, true);
    this._addBox(this.root, 0.16, 2.0, 1.4, wallMat, -4.4, 1.9, 2.6, false, true);
    // Parede direita
    this._addBox(this.root, 0.16, 3.6, 7.5, wallMat, 4.4, 1.8, -0.5, false, true);

    // Esquadrias de madeira e vidros das janelas amplas
    const frameMat = this.materials.getWoodMaterial('#4a3525', 0.62);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#eef6f3',
      roughness: 0.08,
      transmission: 0.85,
      transparent: true,
      opacity: 0.3,
    });
    for (const wz of [-1.7, 1.3]) {
      this._addBox(this.root, 0.10, 2.0, 2.1, glassMat, -4.38, 1.9, wz, false, false);
      this._addBox(this.root, 0.14, 0.06, 2.15, frameMat, -4.38, 0.92, wz);
      this._addBox(this.root, 0.14, 0.06, 2.15, frameMat, -4.38, 2.88, wz);
      this._addBox(this.root, 0.08, 2.0, 0.05, frameMat, -4.36, 1.9, wz);
    }

    // Cortinas de linho balançando suavemente
    const curtainMat = new THREE.MeshStandardMaterial({
      map: this.materials.paperTexture('linen', '#f0e8da'),
      roughness: 0.88,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    for (const wz of [-2.4, -1.0, 0.6, 2.0]) {
      const geo = new THREE.PlaneGeometry(0.68, 2.25, 6, 12);
      const curtain = new THREE.Mesh(geo, curtainMat);
      curtain.position.set(-4.22, 1.92, wz);
      curtain.rotation.y = Math.PI / 2;
      curtain.castShadow = true;
      curtain.userData.baseX = -4.22;
      curtain.userData.phase = wz * 1.3;
      this.root.add(curtain);
      this.curtains.push(curtain);
    }

    // Vigas de madeira no teto
    for (let z = -3.0; z <= 2.4; z += 1.8) {
      this._addBox(this.root, 8.8, 0.16, 0.18, frameMat, 0, 3.5, z);
    }
  }

  _buildCentralWorkbench() {
    const g = new THREE.Group();
    g.name = 'CentralWorkbench';
    this.root.add(g);

    const oakMat = this.materials.getWoodMaterial('#9a6e4a', 0.62);
    const darkOak = this.materials.getWoodMaterial('#5c3e28', 0.68);
    const brassMat = new THREE.MeshStandardMaterial({ color: '#c9a653', metalness: 0.85, roughness: 0.28 });

    // Tampo em pranchas com junções visíveis
    for (let i = -2; i <= 2; i++) {
      this._addBox(g, 2.75, 0.065, 0.23, oakMat, 0, WORKBENCH_Y - 0.032, i * 0.235);
    }
    // Estrutura e pernas maciças
    for (const x of [-1.24, 1.24]) {
      for (const z of [-0.48, 0.48]) {
        this._addBox(g, 0.09, WORKBENCH_Y - 0.06, 0.09, darkOak, x, (WORKBENCH_Y - 0.06) / 2, z);
      }
      this._addBox(g, 0.07, 0.07, 0.96, darkOak, x, 0.22, 0);
    }
    this._addBox(g, 2.48, 0.05, 0.86, darkOak, 0, 0.22, 0);

    // 3 Gavetas funcionais com puxadores de latão e parafusos instanciados
    const screwGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.01, 8);
    const screws = new THREE.InstancedMesh(screwGeo, brassMat, 12);
    const dummy = new THREE.Object3D();
    let si = 0;

    for (let i = 0; i < 3; i++) {
      const dx = -0.82 + i * 0.82;
      const drawerGroup = new THREE.Group();
      drawerGroup.position.set(dx, WORKBENCH_Y - 0.16, 0.50);
      this._addBox(drawerGroup, 0.74, 0.14, 0.04, oakMat, 0, 0, 0);
      this._addBox(drawerGroup, 0.68, 0.11, 0.42, darkOak, 0, -0.01, -0.22);
      // Puxador de latão
      const handle = this._addBox(drawerGroup, 0.16, 0.022, 0.03, brassMat, 0, 0, 0.03);
      handle.userData.interactive = { type: 'drawer', index: i, label: `Gaveta de ferramentas ${i + 1}` };
      this.interactive.push(handle);
      g.add(drawerGroup);
      this.drawers.push({ group: drawerGroup, open: false, baseZ: 0.50 });

      for (const sx of [-0.32, 0.32]) {
        for (const sy of [-0.045, 0.045]) {
          dummy.position.set(dx + sx, WORKBENCH_Y - 0.16 + sy, 0.525);
          dummy.rotation.x = Math.PI / 2;
          dummy.updateMatrix();
          screws.setMatrixAt(si++, dummy.matrix);
        }
      }
    }
    g.add(screws);

    // Tapete de corte milimetrado na bancada
    const matTex = this.materials.cuttingMatTexture();
    const cuttingMat = new THREE.MeshStandardMaterial({ map: matTex, roughness: 0.85 });
    this._addBox(g, 0.92, 0.004, 0.62, cuttingMat, -0.68, WORKBENCH_Y + 0.002, 0.12, false, true);

    // Suporte central em madeira torneada e aro de latão para o buquê
    const holderMat = this.materials.getWoodMaterial('#6e4c34', 0.58);
    const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.15, 24), holderMat);
    holder.position.set(0, WORKBENCH_Y + 0.075, 0.22);
    holder.castShadow = true;
    holder.receiveShadow = true;
    g.add(holder);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.009, 12, 28), brassMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, WORKBENCH_Y + 0.15, 0.22);
    g.add(ring);

    this._register('bancada-central', g, 'mobiliario', 'Bancada principal de composição floral');
  }

  _buildWashingStation() {
    const g = new THREE.Group();
    g.position.set(-2.95, 0, -2.35);
    this.root.add(g);

    const woodMat = this.materials.getWoodMaterial('#7a573d', 0.72);
    const ceramicMat = new THREE.MeshPhysicalMaterial({ color: '#f2eee7', roughness: 0.2, clearcoat: 0.8 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#c8cfd0', metalness: 0.9, roughness: 0.2 });

    // Balcão da pia
    this._addBox(g, 1.35, 0.88, 0.68, woodMat, 0, 0.44, 0);
    // Cuba de cerâmica
    this._addBox(g, 0.68, 0.14, 0.46, ceramicMat, 0, 0.92, 0);
    // Torneira funcional
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.26, 12), chromeMat);
    pipe.position.set(0, 1.06, -0.22);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 12), chromeMat);
    spout.rotation.x = Math.PI / 2;
    spout.position.set(0, 1.18, -0.15);
    const valve = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.02, 0.02), chromeMat);
    valve.position.set(0.08, 1.02, -0.22);
    valve.userData.interactive = { type: 'faucet', label: 'Abrir/fechar torneira da pia' };
    this.interactive.push(valve);

    // Jato d'água (visível quando ligada)
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: '#d8f0f2',
      transmission: 0.82,
      roughness: 0.05,
      transparent: true,
      opacity: 0.65,
    });
    this.faucetStream = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.26, 10), waterMat);
    this.faucetStream.position.set(0, 1.04, -0.08);
    this.faucetStream.visible = false;

    g.add(pipe, spout, valve, this.faucetStream);
    this._register('area-lavagem', g, 'utilidades', 'Área de lavagem das hastes com torneira');
  }

  _buildFlowerRacksAndBuckets() {
    const rackMat = this.materials.getWoodMaterial('#6e4e35', 0.72);
    const galvMat = new THREE.MeshStandardMaterial({
      map: this.materials.galvanizedTexture(),
      metalness: 0.78,
      roughness: 0.36,
    });
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: '#a7cfd0',
      roughness: 0.08,
      transmission: 0.75,
      transparent: true,
      opacity: 0.7,
    });

    // Estante escalonada de flores ao fundo
    const rack = new THREE.Group();
    rack.position.set(-0.3, 0, -2.55);
    this.root.add(rack);
    this._addBox(rack, 3.3, 0.05, 0.45, rackMat, 0, 0.35, 0.35);
    this._addBox(rack, 3.3, 0.05, 0.45, rackMat, 0, 0.70, 0);
    this._addBox(rack, 3.3, 0.05, 0.45, rackMat, 0, 1.05, -0.35);
    for (const x of [-1.55, 0, 1.55]) {
      this._addBox(rack, 0.07, 1.08, 0.95, rackMat, x, 0.54, 0);
    }

    const bucketSpecs = [
      { id: 'rosa', nome: 'Balde de Rosas', x: -1.25, y: 0.38, z: 0.35, col: '#c66a81' },
      { id: 'girassol', nome: 'Balde de Girassóis', x: -0.62, y: 0.38, z: 0.35, col: '#e5b029' },
      { id: 'tulipa', nome: 'Balde de Tulipas', x: 0.02, y: 0.38, z: 0.35, col: '#d45a68' },
      { id: 'lavanda', nome: 'Balde de Lavandas', x: 0.65, y: 0.38, z: 0.35, col: '#8373ad' },
      { id: 'ipe', nome: 'Balde de Ipê-amarelo', x: 1.28, y: 0.38, z: 0.35, col: '#eac04b' },
      { id: 'lirio', nome: 'Balde de Lírios', x: -1.0, y: 0.73, z: 0.0, col: '#f2ece1' },
      { id: 'peonia', nome: 'Balde de Peônias', x: -0.32, y: 0.73, z: 0.0, col: '#e39aa8' },
      { id: 'eucalipto', nome: 'Balde de Eucalipto', x: 0.36, y: 0.73, z: 0.0, col: '#769c84' },
      { id: 'orquidea', nome: 'Balde de Orquídeas', x: 1.04, y: 0.73, z: 0.0, col: '#e9dce5' },
    ];

    const stemMat = new THREE.MeshStandardMaterial({ color: '#456a3f', roughness: 0.7 });
    for (const b of bucketSpecs) {
      const bg = new THREE.Group();
      bg.position.set(b.x, b.y, b.z);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.115, 0.32, 18, 1, true), galvMat);
      body.position.y = 0.16;
      body.material.side = THREE.DoubleSide;
      body.castShadow = true;
      const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.115, 16), galvMat);
      bottom.rotation.x = -Math.PI / 2;
      bottom.position.y = 0.005;
      const water = new THREE.Mesh(new THREE.CircleGeometry(0.132, 16), waterMat);
      water.rotation.x = -Math.PI / 2;
      water.position.y = 0.22;

      bg.add(body, bottom, water);

      // Hastes representativas dentro do balde
      const headMat = new THREE.MeshStandardMaterial({ color: b.col, roughness: 0.55 });
      for (let s = 0; s < 5; s++) {
        const ang = (s / 5) * Math.PI * 2;
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.38, 6), stemMat);
        st.position.set(Math.cos(ang) * 0.04, 0.28, Math.sin(ang) * 0.04);
        st.rotation.z = Math.cos(ang) * 0.16;
        st.rotation.x = Math.sin(ang) * 0.16;
        const hd = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), headMat);
        hd.position.set(Math.cos(ang) * 0.075, 0.47, Math.sin(ang) * 0.075);
        bg.add(st, hd);
      }

      body.userData.interactive = { type: 'bucket', speciesId: b.id, label: `Retirar ${b.nome.replace('Balde de ', '')}` };
      this.interactive.push(body);
      rack.add(bg);
    }

    this._register('estante-flores', rack, 'catalogo', 'Estante com baldes galvanizados');
  }

  _buildCabinetsShelvesAndVases() {
    const woodMat = this.materials.getWoodMaterial('#6b4c34', 0.68);
    const ceramicColors = ['#d8cfc2', '#496b5b', '#a66b50', '#f0ebe1'];

    // Armário e prateleiras na parede direita
    const shelfUnit = new THREE.Group();
    shelfUnit.position.set(3.85, 0, -1.6);
    this.root.add(shelfUnit);
    this._addBox(shelfUnit, 0.52, 0.9, 2.2, woodMat, 0, 0.45, 0);
    this._addBox(shelfUnit, 0.36, 0.04, 2.1, woodMat, 0.08, 1.35, 0);
    this._addBox(shelfUnit, 0.36, 0.04, 2.1, woodMat, 0.08, 1.85, 0);

    // Vasos de cerâmica artesanal nas prateleiras
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshPhysicalMaterial({ color: ceramicColors[i], roughness: 0.35, clearcoat: 0.4 });
      const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.22, 16), mat);
      vase.position.set(0.05, 1.48, -0.7 + i * 0.45);
      vase.castShadow = true;
      shelfUnit.add(vase);
    }
    this._register('armario-vasos', shelfUnit, 'armazenamento', 'Armário e prateleiras com vasos de cerâmica');
  }

  _buildWrappingAndCardStations() {
    const woodMat = this.materials.getWoodMaterial('#8c6342', 0.65);

    // Estação de embalagens (esquerda-fundo) com parede de rolos de papel e expositor de fitas
    const wrapStation = new THREE.Group();
    wrapStation.position.set(-2.9, 0, 0.55);
    this.root.add(wrapStation);
    this._addBox(wrapStation, 0.85, 0.86, 1.65, woodMat, 0, 0.43, 0);

    const rollColors = ['#ba8958', '#eee2cd', '#dca4a6', '#3c5449'];
    for (let i = 0; i < 4; i++) {
      const rMat = new THREE.MeshStandardMaterial({ color: rollColors[i], roughness: 0.82 });
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.58, 14), rMat);
      roll.rotation.x = Math.PI / 2;
      roll.position.set(-0.18 + i * 0.11, 0.91, -0.32);
      roll.castShadow = true;
      wrapStation.add(roll);
    }

    // Carretéis de fita
    const ribbonColors = ['#3d6250', '#bb7487', '#c99f43', '#9e5c45'];
    for (let i = 0; i < 4; i++) {
      const spMat = new THREE.MeshStandardMaterial({ color: ribbonColors[i], roughness: 0.3 });
      const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.035, 14), spMat);
      spool.position.set(0.18, 0.88, 0.25 + i * 0.11);
      wrapStation.add(spool);
    }

    // Estação de cartões sobre a bancada principal (lado direito)
    const cardStackMat = new THREE.MeshStandardMaterial({ color: '#f4ecdc', roughness: 0.85 });
    for (let i = 0; i < 4; i++) {
      this._addBox(this.root, 0.14, 0.004, 0.09, cardStackMat, 1.02, WORKBENCH_Y + 0.004 + i * 0.004, 0.25);
    }
    this._register('estacao-embalagens', wrapStation, 'embalagem', 'Estação de papéis, fitas e cartões');
  }

  _buildDryingAndChiller() {
    // Área de secagem botânica (ramos pendurados acima da parede direita)
    const dryGroup = new THREE.Group();
    dryGroup.position.set(2.4, 2.35, -3.15);
    this.root.add(dryGroup);
    const barMat = this.materials.getWoodMaterial('#5c3e28', 0.7);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.6, 10), barMat);
    bar.rotation.z = Math.PI / 2;
    dryGroup.add(bar);

    const dryColors = ['#8373ad', '#cbb078', '#c9886b', '#8b6f56'];
    for (let i = 0; i < 4; i++) {
      const bundle = new THREE.Mesh(
        new THREE.ConeGeometry(0.09, 0.34, 8),
        new THREE.MeshStandardMaterial({ color: dryColors[i], roughness: 0.92 })
      );
      bundle.position.set(-0.54 + i * 0.36, -0.22, 0);
      dryGroup.add(bundle);
    }

    // Câmara fria de conservação floral (canto direito-fundo)
    const chiller = new THREE.Group();
    chiller.position.set(2.85, 0, -2.9);
    this.root.add(chiller);
    const frameMat = new THREE.MeshStandardMaterial({ color: '#2b3d34', roughness: 0.45, metalness: 0.25 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#dff2ef',
      roughness: 0.08,
      transmission: 0.78,
      transparent: true,
      opacity: 0.36,
    });
    this._addBox(chiller, 1.3, 2.15, 0.78, frameMat, 0, 1.075, 0);
    const interiorLight = new THREE.PointLight('#d8f3ee', 0.85, 2.6);
    interiorLight.position.set(0, 1.75, 0.1);
    chiller.add(interiorLight);

    const doorPivot = new THREE.Group();
    doorPivot.position.set(-0.62, 1.08, 0.40);
    const doorMesh = this._addBox(doorPivot, 1.24, 1.95, 0.03, glassMat, 0.62, 0, 0, false, false);
    doorMesh.userData.interactive = { type: 'chiller', label: 'Abrir/fechar câmara de conservação' };
    this.interactive.push(doorMesh);
    this.chillerDoor = doorPivot;
    chiller.add(doorPivot);

    this._register('camara-conservacao', chiller, 'conservacao', 'Câmara fria de conservação floral');
  }

  _buildPhotographyTable() {
    const g = new THREE.Group();
    g.position.set(2.95, 0, 1.15);
    this.root.add(g);

    const woodMat = this.materials.getWoodMaterial('#a47a54', 0.62);
    this._addBox(g, 1.0, 0.82, 0.95, woodMat, 0, 0.41, 0);

    // Fundo infinito de papel fotográfico
    const backdropMat = new THREE.MeshStandardMaterial({ color: '#f3ede2', roughness: 0.85, side: THREE.DoubleSide });
    const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.85), backdropMat);
    backdrop.position.set(0, 1.24, -0.44);
    g.add(backdrop);
    this.photoBackdropMesh = backdrop;

    // Softbox em tripé
    const tripodMat = new THREE.MeshStandardMaterial({ color: '#2b2d2f', metalness: 0.6, roughness: 0.4 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 1.45, 8), tripodMat);
    pole.position.set(-0.62, 0.72, 0.42);
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.24, 0.14),
      new THREE.MeshStandardMaterial({ color: '#f7f4ec', emissive: '#fff7e6', emissiveIntensity: 0.35 })
    );
    box.position.set(-0.62, 1.45, 0.42);
    box.lookAt(0, 1.1, 0);
    g.add(pole, box);

    this._register('mesa-fotografia', g, 'estudio', 'Mesa de fotografia e softbox');
  }

  _buildVitrineAndGarden() {
    // Plantas ornamentais em vasos no piso
    const potMat = new THREE.MeshStandardMaterial({ color: '#a66b50', roughness: 0.82 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#3b6440', roughness: 0.58 });
    for (const [px, pz] of [[-3.75, -3.05], [3.65, 2.35]]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.38, 16), potMat);
      pot.position.set(px, 0.19, pz);
      pot.castShadow = true;
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 1), leafMat);
      crown.position.set(px, 0.68, pz);
      crown.castShadow = true;
      this.root.add(pot, crown);
    }

    // Área externa com jardim visível através das janelas (x < -4.6)
    const grassMat = new THREE.MeshStandardMaterial({ color: '#587c4b', roughness: 0.95 });
    const gardenGround = new THREE.Mesh(new THREE.PlaneGeometry(8, 12), grassMat);
    gardenGround.rotation.x = -Math.PI / 2;
    gardenGround.position.set(-8.6, -0.02, -0.5);
    this.root.add(gardenGround);

    const trunkMat = new THREE.MeshStandardMaterial({ color: '#5b402c', roughness: 0.9 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: '#4b7a42', roughness: 0.8 });
    const ipeBlossomMat = new THREE.MeshStandardMaterial({ color: '#eac04b', roughness: 0.6 });
    for (let i = 0; i < 4; i++) {
      const tz = -2.8 + i * 1.9;
      const tx = -6.2 - (i % 2) * 1.1;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.8, 8), trunkMat);
      trunk.position.set(tx, 0.9, tz);
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 1), i === 1 ? ipeBlossomMat : canopyMat);
      crown.position.set(tx, 2.1, tz);
      this.root.add(trunk, crown);
    }
  }

  _buildAtmosphereParticles() {
    // Partículas sutis iluminadas pelo sol entrando pela janela
    const count = 70;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 4.5;
      positions[i * 3 + 1] = 0.8 + Math.random() * 2.1;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 3.5;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: '#fff6de',
      size: 0.018,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    this.root.add(this.dustPoints);
  }

  toggleDrawer(index) {
    const d = this.drawers[index];
    if (!d) return false;
    d.open = !d.open;
    return d.open;
  }

  toggleFaucet() {
    this.faucetOn = !this.faucetOn;
    if (this.faucetStream) this.faucetStream.visible = this.faucetOn;
    return this.faucetOn;
  }

  toggleChiller() {
    this.chillerOpen = !this.chillerOpen;
    return this.chillerOpen;
  }

  update(dt, time, reducedMotion = false, particleBudget = 45) {
    // Animação suave das gavetas e porta da câmara fria
    for (const d of this.drawers) {
      const targetZ = d.open ? d.baseZ + 0.24 : d.baseZ;
      d.group.position.z += (targetZ - d.group.position.z) * Math.min(1, dt * 8);
    }
    if (this.chillerDoor) {
      const targetRot = this.chillerOpen ? -1.15 : 0;
      this.chillerDoor.rotation.y += (targetRot - this.chillerDoor.rotation.y) * Math.min(1, dt * 6);
    }

    if (reducedMotion) return;

    // Cortinas balançando com a brisa da janela
    for (const c of this.curtains) {
      c.position.x = c.userData.baseX + Math.sin(time * 0.9 + c.userData.phase) * 0.018;
      c.rotation.z = Math.sin(time * 0.7 + c.userData.phase) * 0.025;
    }

    // Partículas de pólen/poeira ao sol
    if (this.dustPoints) {
      this.dustPoints.visible = particleBudget > 0;
      if (this.dustPoints.visible) {
        const pos = this.dustPoints.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          let y = pos.getY(i) + Math.sin(time * 0.5 + i) * 0.0004;
          if (y > 2.9) y = 0.85;
          pos.setY(i, y);
        }
        pos.needsUpdate = true;
      }
    }
  }
}
