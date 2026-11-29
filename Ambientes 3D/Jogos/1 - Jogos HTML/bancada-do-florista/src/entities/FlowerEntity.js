import * as THREE from 'three';
import { CATALOG } from '../data/catalog.js';
import { seededRng } from '../botany/BotanicalFactory.js';

let _nextUid = 1;

// Entidade individual de flor/folhagem com identificador persistente, geometria própria,
// cadeia de partículas para física XPBD e serialização independente.
export class FlowerEntity {
  constructor(data = {}, botanicalFactory) {
    const def = CATALOG.find((c) => c.id === data.id) || CATALOG[0];
    this.uid = data.uid || `fl_${Date.now().toString(36)}_${_nextUid++}`;
    this.id = def.id;
    this.def = def;
    this.seed = typeof data.seed === 'number' ? data.seed : Math.floor(Math.random() * 999999);
    this.color = data.color || def.cor;
    this.variety = data.variety || def.variedades[0] || def.cor;
    this.stemLength = typeof data.stemLength === 'number' ? data.stemLength : def.defaultLength;
    this.thickness = typeof data.thickness === 'number' ? data.thickness : 1.0;
    this.curvature = typeof data.curvature === 'number' ? data.curvature : 0.14;
    this.stage = data.stage || 'bloom'; // 'bud' | 'semi' | 'bloom'
    this.scale = typeof data.scale === 'number' ? data.scale : 1.0;
    this.position = Array.isArray(data.position) ? [...data.position] : [0, 0, 0];
    this.rotation = Array.isArray(data.rotation) ? [...data.rotation] : [0, 0, 0];
    this.cut = Boolean(data.cut);
    this.hydration = typeof data.hydration === 'number' ? data.hydration : 1.0;
    this.selected = false;
    this.groupTag = data.groupTag || 'principal';
    this.leavesStripped = Boolean(data.leavesStripped);
    this.thornsRemoved = Boolean(data.thornsRemoved);

    this.factory = botanicalFactory;
    this.group = new THREE.Group();
    this.group.name = `Flower_${this.uid}`;
    this.group.userData.entityUid = this.uid;

    this.stemMesh = null;
    this.headGroup = null;
    this.foliageGroup = new THREE.Group();
    this.selectionRing = null;

    // Nós físicos da haste (da base = 0 até o topo = N-1)
    this.nodes = [];
    this.prevNodes = [];
    this.restDirs = [];

    this._buildVisuals();
  }

  _buildVisuals() {
    while (this.group.children.length) {
      const ch = this.group.children[0];
      this.group.remove(ch);
    }

    const r = seededRng(this.seed);
    const isDry = this.def.grupo === 'ornamentais' && this.def.subgrupo === 'secos';
    const stemMat = isDry ? this.factory.dryStemMat : this.factory.stemMat;

    // Cabeça floral
    this.headGroup = this.factory.buildHead(this.id, {
      color: this.color,
      stage: this.stage,
      seed: this.seed,
      scale: this.scale * (0.92 + r() * 0.16),
    });
    this.group.add(this.headGroup);

    // Folhas e espinhos da haste
    this.foliageGroup = new THREE.Group();
    if (!this.leavesStripped && this.def.grupo === 'flores') {
      for (let i = 0; i < 2; i++) {
        const lf = this.factory.buildStemLeaf(this.id, 0.05 + r() * 0.015);
        lf.userData.stemT = 0.45 + i * 0.2;
        lf.rotation.y = i * Math.PI + r() * 0.6;
        lf.rotation.x = 0.85;
        this.foliageGroup.add(lf);
      }
    }
    if (!this.thornsRemoved && this.def.hasThorns) {
      for (let i = 0; i < 3; i++) {
        const th = this.factory.buildThorn();
        th.userData.stemT = 0.28 + i * 0.18;
        th.rotation.y = i * 2.1;
        this.foliageGroup.add(th);
      }
    }
    this.group.add(this.foliageGroup);

    // Indicador visual de seleção (aro dourado sutil)
    const ringGeo = new THREE.RingGeometry(0.038, 0.046, 20);
    const ringMat = new THREE.MeshBasicMaterial({ color: '#d4ad55', side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
    this.selectionRing = new THREE.Mesh(ringGeo, ringMat);
    this.selectionRing.rotation.x = -Math.PI / 2;
    this.selectionRing.visible = this.selected;
    this.group.add(this.selectionRing);

    // Inicializa cadeia de partículas
    this.initPhysicsNodes(8);
    this.rebuildStemMesh();
  }

  initPhysicsNodes(count = 8) {
    const base = new THREE.Vector3(...this.position);
    const dir = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(...this.rotation));
    const segLen = this.stemLength / (count - 1);

    this.nodes = [];
    this.prevNodes = [];
    this.restDirs = [];

    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const bend = Math.sin(t * Math.PI) * this.curvature * 0.12;
      const p = base.clone().addScaledVector(dir, i * segLen);
      p.x += bend;
      this.nodes.push(p);
      this.prevNodes.push(p.clone());
      this.restDirs.push(dir.clone());
    }
  }

  rebuildHead() {
    if (this.headGroup) {
      this.group.remove(this.headGroup);
    }
    const r = seededRng(this.seed);
    this.headGroup = this.factory.buildHead(this.id, {
      color: this.color,
      stage: this.stage,
      seed: this.seed,
      scale: this.scale * (0.92 + r() * 0.16),
    });
    this.group.add(this.headGroup);
    this.syncMeshesFromNodes();
  }

  rebuildStemMesh() {
    if (this.stemMesh) {
      this.stemMesh.geometry.dispose();
      this.group.remove(this.stemMesh);
    }
    if (this.nodes.length < 2) return;
    const curve = new THREE.CatmullRomCurve3(this.nodes);
    const rad = this.def.stemRadius * this.thickness;
    const geo = new THREE.TubeGeometry(curve, Math.max(6, this.nodes.length * 2), rad, 6, false);
    const isDry = this.def.grupo === 'ornamentais' && this.def.subgrupo === 'secos';
    const mat = isDry ? this.factory.dryStemMat : this.factory.stemMat;
    this.stemMesh = new THREE.Mesh(geo, mat);
    this.stemMesh.castShadow = true;
    this.stemMesh.userData.entityUid = this.uid;
    this.group.add(this.stemMesh);
    this.syncMeshesFromNodes();
  }

  syncMeshesFromNodes() {
    if (this.nodes.length < 2) return;
    const top = this.nodes[this.nodes.length - 1];
    const prev = this.nodes[this.nodes.length - 2];
    const dir = new THREE.Vector3().subVectors(top, prev).normalize();

    if (this.headGroup) {
      this.headGroup.position.copy(top);
      this.headGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      // Murchamento visual discreto apenas quando hidratação < 0.5
      if (this.hydration < 0.5) {
        this.headGroup.rotateX((0.5 - this.hydration) * 0.9);
      }
    }

    if (this.selectionRing) {
      this.selectionRing.position.copy(top).add(new THREE.Vector3(0, 0.015, 0));
      this.selectionRing.visible = this.selected;
    }

    for (const ch of this.foliageGroup.children) {
      const t = ch.userData.stemT || 0.5;
      const idx = Math.min(this.nodes.length - 1, Math.max(0, Math.round(t * (this.nodes.length - 1))));
      ch.position.copy(this.nodes[idx]);
    }
  }

  setSelected(on) {
    this.selected = Boolean(on);
    if (this.selectionRing) this.selectionRing.visible = this.selected;
  }

  // Corta a haste em fração `fraction` (0..1 a partir da base) e retorna o comprimento removido
  trimAt(fraction = 0.15) {
    const cutLen = Math.max(0.03, Math.min(this.stemLength - 0.26, this.stemLength * fraction));
    this.stemLength = Math.max(0.26, this.stemLength - cutLen);
    this.cut = true;
    this.initPhysicsNodes(this.nodes.length || 8);
    this.rebuildStemMesh();
    return cutLen;
  }

  toJSON() {
    return {
      uid: this.uid,
      id: this.id,
      seed: this.seed,
      color: this.color,
      variety: this.variety,
      stemLength: Number(this.stemLength.toFixed(4)),
      thickness: Number(this.thickness.toFixed(3)),
      curvature: Number(this.curvature.toFixed(3)),
      stage: this.stage,
      scale: Number(this.scale.toFixed(3)),
      position: this.position.map((v) => Number(v.toFixed(4))),
      rotation: this.rotation.map((v) => Number(v.toFixed(4))),
      cut: this.cut,
      hydration: Number(this.hydration.toFixed(3)),
      groupTag: this.groupTag,
      leavesStripped: this.leavesStripped,
      thornsRemoved: this.thornsRemoved,
    };
  }

  dispose() {
    if (this.stemMesh) this.stemMesh.geometry.dispose();
    if (this.selectionRing) {
      this.selectionRing.geometry.dispose();
      this.selectionRing.material.dispose();
    }
  }
}
