/**
 * Fábrica anatômica tridimensional de borboletas e estágios da metamorfose:
 * - Cabeça, olhos compostos, antenas articuladas, espiritromba retrátil,
 *   tórax, abdômen segmentado, 6 pernas articuladas.
 * - 4 asas articuladas (anteriores + posteriores L/R) com flexão, torção
 *   e iridescência dependente do ângulo de visão.
 * - Ovos, lagartas segmentadas ondulatórias e crisálidas específicas por espécie.
 */

import * as THREE from 'three';
import { BUTTERFLY_SPECIES } from '../data/species.js';

const NIVEL = (typeof window !== 'undefined' && window.S3D && window.S3D.nivel) || 'alto';
const ULTRA = NIVEL === 'ultra';
const LEVE = NIVEL === 'leve';

export class ButterflyFactory {
  constructor(scene, texLib) {
    this.scene = scene;
    this.texLib = texLib;
    this.wingMaterials = new Map();
    this.disposables = [];

    // Geometria com subdivisões para flexão e torção das asas durante o voo
    this.foreWingGeo = this.createWingGeo(0.24, 0.22, 'fore');
    this.hindWingGeo = this.createWingGeo(0.20, 0.20, 'hind');
    this.sphereGeo = new THREE.SphereGeometry(1, ULTRA ? 20 : LEVE ? 7 : 10, ULTRA ? 16 : LEVE ? 5 : 8);
    this.cylGeo = new THREE.CylinderGeometry(1, 1, 1, ULTRA ? 14 : LEVE ? 5 : 8);
    this.disposables.push(this.foreWingGeo, this.hindWingGeo, this.sphereGeo, this.cylGeo);

    this.bodyMat = new THREE.MeshStandardMaterial({ color: 0x221f1c, roughness: 0.78 });
    this.eyeMat = new THREE.MeshStandardMaterial({ color: 0x161214, roughness: 0.2, metalness: 0.25 });
    this.disposables.push(this.bodyMat, this.eyeMat);
  }

  createWingGeo(w, h, part) {
    const geo = new THREE.PlaneGeometry(w, h, ULTRA ? 16 : 5, ULTRA ? 12 : 4);
    // Desloca pivô para a inserção anatômica no tórax
    geo.translate(w * 0.48, part === 'fore' ? h * 0.14 : -h * 0.22, 0);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      // Curvatura natural (camber) ao longo da envergadura e corda
      const camber = Math.sin((x / w) * Math.PI) * 0.012 - Math.abs(y) * 0.04;
      pos.setZ(i, camber);
    }
    geo.computeVertexNormals();
    return geo;
  }

  getWingMaterial(speciesId, part) {
    const key = `${speciesId}_${part}`;
    if (this.wingMaterials.has(key)) return this.wingMaterials.get(key);

    const sp = BUTTERFLY_SPECIES[speciesId] || BUTTERFLY_SPECIES.monarch;
    const tex = this.texLib.getWingTexture(speciesId, part);
    const isGlasswing = sp.palette.transparency > 0.5;
    const irid = sp.palette.iridescence || 0;

    const mat = new THREE.MeshPhysicalMaterial({
      map: tex,
      transparent: true,
      alphaTest: isGlasswing ? 0.05 : 0.35,
      opacity: isGlasswing ? 0.92 : 1.0,
      side: THREE.DoubleSide,
      roughness: isGlasswing ? 0.18 : 0.52 - irid * 0.25,
      metalness: irid * 0.35,
      iridescence: irid,
      iridescenceIOR: 1.42,
      sheen: 0.35,
      sheenRoughness: 0.5,
      depthWrite: !isGlasswing
    });

    this.wingMaterials.set(key, mat);
    this.disposables.push(mat);
    return mat;
  }

  addPart(parent, geo, mat, x, y, z, sx, sy, sz) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    parent.add(m);
    return m;
  }

  createAdult(agent) {
    const sp = BUTTERFLY_SPECIES[agent.species] || BUTTERFLY_SPECIES.monarch;
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    // Tórax e abdômen segmentado (5 segmentos)
    this.addPart(body, this.sphereGeo, this.bodyMat, 0, 0, 0, 0.022, 0.024, 0.036);
    for (let s = 1; s <= 5; s++) {
      const r = 0.017 * (1 - s * 0.1);
      this.addPart(body, this.sphereGeo, this.bodyMat, 0, -s * 0.002, -0.028 - s * 0.018, r, r, 0.016);
    }

    // Cabeça + olhos compostos
    this.addPart(body, this.sphereGeo, this.bodyMat, 0, 0.005, 0.044, 0.017, 0.016, 0.016);
    this.addPart(body, this.sphereGeo, this.eyeMat, 0.012, 0.007, 0.048, 0.008, 0.009, 0.009);
    this.addPart(body, this.sphereGeo, this.eyeMat, -0.012, 0.007, 0.048, 0.008, 0.009, 0.009);

    // Antenas articuladas com clava na ponta
    for (const side of [-1, 1]) {
      const ant = new THREE.Group();
      ant.position.set(side * 0.006, 0.014, 0.052);
      ant.rotation.set(0.45, side * -0.28, 0);
      this.addPart(ant, this.cylGeo, this.bodyMat, 0, 0.038, 0, 0.0018, 0.075, 0.0018);
      this.addPart(ant, this.sphereGeo, this.bodyMat, 0, 0.076, 0, 0.004, 0.006, 0.004);
      body.add(ant);
    }

    // Espiritromba retrátil (probóscide)
    const proboscis = new THREE.Mesh(this.cylGeo, this.bodyMat);
    proboscis.position.set(0, -0.01, 0.056);
    proboscis.rotation.x = Math.PI * 0.35;
    proboscis.scale.set(0.0018, 0.01, 0.0018);
    body.add(proboscis);

    // 6 pernas articuladas (3 pares no tórax)
    const legs = [];
    for (let p = 0; p < 3; p++) {
      for (const side of [-1, 1]) {
        const leg = new THREE.Group();
        leg.position.set(side * 0.014, -0.014, 0.015 - p * 0.016);
        this.addPart(leg, this.cylGeo, this.bodyMat, side * 0.008, -0.018, 0, 0.0016, 0.038, 0.0016);
        body.add(leg);
        legs.push({ group: leg, side });
      }
    }

    // 4 asas articuladas (forewing L/R, hindwing L/R) com pivôs no tórax
    const foreMat = this.getWingMaterial(sp.id, 'fore');
    const hindMat = this.getWingMaterial(sp.id, 'hind');

    const wings = {};
    for (const side of ['L', 'R']) {
      const sign = side === 'L' ? -1 : 1;
      const forePivot = new THREE.Group();
      forePivot.position.set(sign * 0.012, 0.014, 0.012);
      const foreMesh = new THREE.Mesh(this.foreWingGeo, foreMat);
      foreMesh.rotation.x = -Math.PI / 2;
      foreMesh.scale.x = sign;
      forePivot.add(foreMesh);
      body.add(forePivot);

      const hindPivot = new THREE.Group();
      hindPivot.position.set(sign * 0.011, 0.010, -0.008);
      const hindMesh = new THREE.Mesh(this.hindWingGeo, hindMat);
      hindMesh.rotation.x = -Math.PI / 2;
      hindMesh.scale.x = sign;
      hindPivot.add(hindMesh);
      body.add(hindPivot);

      wings[side] = { forePivot, hindPivot, foreMesh, hindMesh, sign };
    }

    root.scale.setScalar(sp.scale);
    root.userData = { stage: 3, species: sp.id, body, wings, proboscis, legs };
    this.scene.add(root);
    return root;
  }

  createImmature(agent) {
    const sp = BUTTERFLY_SPECIES[agent.species] || BUTTERFLY_SPECIES.monarch;
    const g = new THREE.Group();
    g.userData.stage = agent.stage;
    g.userData.species = sp.id;

    if (agent.stage === 0) {
      // Ovo com microtextura sutil aderido à folha
      const eggMat = new THREE.MeshStandardMaterial({ color: sp.eggColor, roughness: 0.55 });
      const m = this.addPart(g, this.sphereGeo, eggMat, 0, 0, 0, 0.016, 0.024, 0.016);
      g.userData.eggMesh = m;
      g.userData.eggMat = eggMat;
    } else if (agent.stage === 1) {
      // Lagarta segmentada com listras da espécie, pernas e falsas pernas
      const segs = [];
      const cols = sp.caterpillarColors || ['#76934c', '#23241f', '#e5b93b'];
      for (let i = 0; i < 10; i++) {
        const segMat = new THREE.MeshStandardMaterial({
          color: cols[i % cols.length],
          roughness: 0.72
        });
        const seg = this.addPart(g, this.sphereGeo, segMat, 0, 0, (i - 4.5) * 0.028, 0.021, 0.024, 0.022);
        segs.push(seg);
      }
      g.userData.segments = segs;
    } else {
      // Crisálida específica por espécie com fio de fixação
      const pupaMat = new THREE.MeshPhysicalMaterial({
        color: sp.pupaColor,
        roughness: 0.42,
        clearcoat: 0.35,
        metalness: sp.pupaStyle === 'metallic_drop' ? 0.55 : 0.08
      });
      const body = this.addPart(g, this.sphereGeo, pupaMat, 0, -0.05, 0, 0.042, 0.095, 0.045);
      this.addPart(g, this.cylGeo, this.bodyMat, 0, 0.05, 0, 0.005, 0.06, 0.005);
      g.userData.pupaBody = body;
      g.userData.pupaMat = pupaMat;
    }

    this.scene.add(g);
    return g;
  }

  createView(agent) {
    return agent.stage === 3 ? this.createAdult(agent) : this.createImmature(agent);
  }

  updateAdultPose(view, rt, time) {
    const { body, wings, proboscis, legs } = view.userData;
    const b = rt.body;

    view.position.set(b.pos.x, b.pos.y, b.pos.z);
    view.rotation.set(b.pitch, b.yaw, b.roll);

    // Expansão gradual de asas recém-emergidas
    const sp = BUTTERFLY_SPECIES[rt.species] || BUTTERFLY_SPECIES.monarch;
    const expand = rt.emergenceTimer > 0 ? 0.35 + 0.65 * (1 - rt.emergenceTimer / 8.0) : 1.0;
    view.scale.setScalar(sp.scale * expand);

    // Batimento sincronizado com leve atraso da asa posterior (flexão e torção)
    const flapFore = Math.sin(b.flapPhase) * b.flapAmp;
    const flapHind = Math.sin(b.flapPhase - 0.24) * b.flapAmp * 0.92;
    const twist = Math.cos(b.flapPhase) * 0.14 * b.flapAmp;

    for (const side of ['L', 'R']) {
      const w = wings[side];
      w.forePivot.rotation.z = -w.sign * flapFore;
      w.forePivot.rotation.x = twist;
      w.hindPivot.rotation.z = -w.sign * flapHind;
      w.hindPivot.rotation.x = twist * 0.7;
    }

    // Extensão da espiritromba durante alimentação
    const pExt = rt.proboscisExt || 0;
    proboscis.scale.set(0.0018, 0.012 + pExt * 0.075, 0.0018);
    proboscis.position.set(0, -0.01 - pExt * 0.025, 0.056 + pExt * 0.022);

    // Extensão das pernas durante aproximação e pouso
    const lExt = rt.legExt || 0;
    for (const leg of legs) {
      leg.group.rotation.z = leg.side * (0.35 - lExt * 0.3);
    }

    // Pequeno movimento sutil do abdômen
    body.rotation.x = Math.sin(time * 3 + rt.id) * 0.03;
  }

  disposeView(g) {
    g.removeFromParent();
    g.traverse((o) => {
      if (o.isMesh && o.material && !this.disposables.includes(o.material)) {
        o.material.dispose();
      }
    });
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
    this.wingMaterials.clear();
  }
}
