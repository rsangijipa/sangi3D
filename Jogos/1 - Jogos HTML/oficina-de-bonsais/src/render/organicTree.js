// Modelagem orgânica da árvore, raízes aéreas, madeira morta (Jin/Shari), vaso e sistema radicular
import * as THREE from 'three';
import { SPECIES } from '../data/species.js';
import { POTS, SUBSTRATES } from '../data/potsAndSubstrates.js';
import { STYLES } from '../data/styles.js';
import { rng, clamp, TAU } from '../sim/rng.js';
import { graph } from '../sim/graph.js';
import { WIRE_GAUGES } from '../sim/wiring.js';
import { getProceduralTexture } from './textures.js';
import { getFoliageGeometry } from './foliage.js';

export class OrganicTreeRenderer {
  constructor(scene) {
    this.scene = scene;
    this.treeGroup = new THREE.Group();
    this.potGroup = new THREE.Group();
    this.rootGroup = new THREE.Group();
    this.guideGroup = new THREE.Group();
    scene.add(this.potGroup, this.treeGroup, this.rootGroup, this.guideGroup);

    this.picks = [];
    this.nodeMeshes = new Map();
    this.nodeWires = new Map();
    this.leafInstancedMesh = null;
    this.flowerInstancedMesh = null;
    this.fruitInstancedMesh = null;
    this.lastPotKey = '';
    this.lastBarkKey = '';
    this.cutawayPot = false;

    this.barkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.90 });
    this.deadwoodMat = new THREE.MeshStandardMaterial({
      color: 0xd9d2c5,
      roughness: 0.94,
      map: getProceduralTexture('deadwood', '#cfc7b8', 77)
    });
    this.selectedMat = new THREE.MeshStandardMaterial({
      color: 0xe2a857,
      roughness: 0.62,
      emissive: 0x331c00
    });
    this.wireMat = new THREE.MeshStandardMaterial({
      color: 0xb87d40,
      roughness: 0.38,
      metalness: 0.78
    });
    this.leafMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.76,
      side: THREE.DoubleSide
    });
    this.flowerMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.55,
      side: THREE.DoubleSide
    });
    this.fruitMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.25,
      metalness: 0.05
    });
    this.potMaterial = null;
    this.dummy = new THREE.Object3D();
  }

  setCutaway(enabled) {
    if (this.cutawayPot !== enabled) {
      this.cutawayPot = enabled;
      this.lastPotKey = '';
    }
  }

  _clearGroup(g) {
    for (const o of [...g.children]) {
      g.remove(o);
      if (o.geometry && o.userData?.sharedGeo !== true) o.geometry.dispose?.();
      if (o.isInstancedMesh) o.dispose?.();
    }
  }

  _curvedOrganicTube(curve, r0, r1, seed, isTrunk = false, hasScar = false) {
    const tubularSegments = isTrunk ? 12 : 8;
    const radialSegments = isTrunk ? 10 : 7;
    const g = new THREE.TubeGeometry(curve, tubularSegments, r0, radialSegments, false);
    const p = g.attributes.position;
    const r = rng(seed);
    const phase = r() * TAU;

    for (let i = 0; i <= tubularSegments; i++) {
      const t = i / tubularSegments;
      const center = curve.getPointAt(t);
      // Alargamento basal (nebari) e afilamento natural
      const flare = isTrunk && t < 0.28 ? 1 + (0.28 - t) * 1.15 : 1.0;
      const taper = (1 - (1 - r1 / r0) * t) * flare;
      const scarBump = hasScar && t > 0.45 && t < 0.65 ? 1.12 : 1.0;

      for (let j = 0; j <= radialSegments; j++) {
        const k = i * (radialSegments + 1) + j;
        const angle = (j / radialSegments) * TAU;
        // Seção transversal irregular orgânica
        const flute = 1 + (isTrunk ? 0.08 : 0.03) * Math.sin(angle * 3 + phase + t * 4.0);
        const s = taper * scarBump * flute;
        p.setXYZ(
          k,
          center.x + (p.getX(k) - center.x) * s,
          center.y + (p.getY(k) - center.y) * s,
          center.z + (p.getZ(k) - center.z) * s
        );
      }
    }
    g.computeVertexNormals();
    return g;
  }

  buildPotIfNeeded(state) {
    const potKey = `${state.pot}:${state.style}:${this.cutawayPot}:${state.water > 0.55 ? 'wet' : 'dry'}:${JSON.stringify(state.substrateMix)}`;
    if (this.lastPotKey === potKey) return;
    this.lastPotKey = potKey;

    this._clearGroup(this.potGroup);
    this.potMaterial?.dispose();

    const p = POTS[state.pot] || POTS[0];
    this.potMaterial = new THREE.MeshPhysicalMaterial({
      color: p.color,
      roughness: p.glaze === 'celadon' ? 0.26 : p.glaze === 'rough' ? 0.88 : 0.46,
      clearcoat: p.glaze === 'celadon' ? 0.6 : 0.0,
      clearcoatRoughness: 0.16,
      transparent: this.cutawayPot,
      opacity: this.cutawayPot ? 0.28 : 1.0,
      depthWrite: !this.cutawayPot
    });

    const topY = 1.37;
    const baseY = topY - p.depth;
    const hw = p.width * 0.5;

    const addMesh = (geo, mat, pos = [0, 0, 0], shadow = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(...pos);
      m.castShadow = shadow && !this.cutawayPot;
      m.receiveShadow = true;
      this.potGroup.add(m);
      return m;
    };

    // Cor do substrato baseada na mistura e umidade
    const mainSub = SUBSTRATES.find(s => s.id === state.substrateMix?.[0]?.id) || SUBSTRATES[0];
    const soilColor = new THREE.Color(mainSub.color).multiplyScalar(state.water > 0.5 ? 0.68 : 1.0);
    const soilMat = new THREE.MeshStandardMaterial({ color: soilColor, roughness: state.water > 0.5 ? 0.65 : 0.96 });

    if (p.shape === 'round' || p.shape === 'cascade') {
      const profile = [
        [hw * 0.62, baseY + 0.03], [hw * 0.68, baseY + 0.05],
        [hw * 0.88, baseY + p.depth * 0.55], [hw, topY - 0.02],
        [hw, topY], [hw * 0.90, topY],
        [hw * 0.88, topY - 0.04], [hw * 0.72, baseY + 0.08], [hw * 0.60, baseY + 0.06]
      ];
      addMesh(new THREE.LatheGeometry(profile.map(v => new THREE.Vector2(...v)), 48), this.potMaterial);
      addMesh(new THREE.CylinderGeometry(hw * 0.89, hw * 0.86, 0.05, 40), soilMat, [0, topY - 0.032, 0]);
      for (const a of [0, 2.1, 4.2]) {
        addMesh(new THREE.BoxGeometry(0.12, 0.04, 0.11), this.potMaterial, [Math.cos(a) * hw * 0.55, baseY + 0.015, Math.sin(a) * hw * 0.55]);
      }
    } else if (p.shape === 'hex') {
      addMesh(new THREE.CylinderGeometry(hw, hw * 0.75, p.depth - 0.03, 6), this.potMaterial, [0, baseY + p.depth * 0.52, 0]);
      addMesh(new THREE.CylinderGeometry(hw * 0.88, hw * 0.85, 0.045, 6), soilMat, [0, topY - 0.028, 0]);
    } else if (p.shape === 'oval' || p.shape === 'asym') {
      const geo = new THREE.CylinderGeometry(hw, hw * 0.82, p.depth - 0.03, 36);
      geo.scale(1.18, 1, 0.76);
      addMesh(geo, this.potMaterial, [0, baseY + p.depth * 0.52, 0]);
      const sGeo = new THREE.CylinderGeometry(hw * 0.90, hw * 0.86, 0.045, 32);
      sGeo.scale(1.16, 1, 0.74);
      addMesh(sGeo, soilMat, [0, topY - 0.028, 0]);
    } else if (p.shape === 'slab') {
      const slabGeo = new THREE.CylinderGeometry(hw, hw * 0.96, 0.08, 12);
      slabGeo.scale(1.15, 1, 0.75);
      addMesh(slabGeo, this.potMaterial, [0, 1.31, 0]);
      const moundGeo = new THREE.CylinderGeometry(hw * 0.88, hw * 0.92, 0.04, 12);
      moundGeo.scale(1.1, 1, 0.7);
      addMesh(moundGeo, soilMat, [0, 1.35, 0]);
    } else {
      // Retangular clássico
      addMesh(new THREE.BoxGeometry(p.width * 0.92, p.depth - 0.03, p.width * 0.62), this.potMaterial, [0, baseY + p.depth * 0.52, 0]);
      addMesh(new THREE.BoxGeometry(p.width * 0.86, 0.045, p.width * 0.56), soilMat, [0, topY - 0.025, 0]);
      for (const x of [-hw * 0.72, hw * 0.72]) {
        for (const z of [-hw * 0.44, hw * 0.44]) {
          addMesh(new THREE.BoxGeometry(0.14, 0.045, 0.12), this.potMaterial, [x, baseY + 0.015, z]);
        }
      }
    }

    // Almofadas de musgo zen sobre o substrato
    const rM = rng(881);
    const mossMat = new THREE.MeshStandardMaterial({ color: state.water > 0.5 ? 0x456333 : 0x5c7344, roughness: 0.92 });
    const moss = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), mossMat, 90);
    for (let i = 0; i < 90; i++) {
      const a = rM() * TAU;
      const rad = 0.08 + rM() * (hw * 0.56);
      this.dummy.position.set(Math.cos(a) * rad, topY - 0.008, Math.sin(a) * rad * 0.8);
      this.dummy.scale.set(0.02 + rM() * 0.032, 0.008 + rM() * 0.012, 0.02 + rM() * 0.032);
      this.dummy.rotation.set(0, rM() * TAU, 0);
      this.dummy.updateMatrix();
      moss.setMatrixAt(i, this.dummy.matrix);
    }
    this.potGroup.add(moss);

    // Rocha natural para o estilo Sekijoju (Raízes sobre rocha)
    if (STYLES[state.style]?.id === 'sekijoju') {
      const rockMat = new THREE.MeshStandardMaterial({
        color: 0x5f625c,
        roughness: 0.95,
        map: getProceduralTexture('stone', '#6c6e66', 404)
      });
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 1), rockMat);
      rock.scale.set(1.2, 0.82, 0.95);
      rock.position.set(0, 1.39, 0);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.potGroup.add(rock);
    }
  }

  sync(state, selectedId, activeTool, quality = 'Equilibrado', showRoots = false) {
    this.buildPotIfNeeded(state);

    const sp = SPECIES[state.species] || SPECIES[0];
    const barkKey = `${sp.id}:${sp.barkType}`;
    if (this.lastBarkKey !== barkKey) {
      this.lastBarkKey = barkKey;
      this.barkMat.map = getProceduralTexture(sp.barkType, `#${sp.barkColor.toString(16).padStart(6, '0')}`, sp.seed);
      this.barkMat.color.setHex(0xffffff);
      this.barkMat.needsUpdate = true;
    }

    this._clearGroup(this.treeGroup);
    this._clearGroup(this.rootGroup);
    this.picks.length = 0;
    this.nodeMeshes.clear();
    this.nodeWires.clear();
    this.leafInstancedMesh = null;
    this.flowerInstancedMesh = null;
    this.fruitInstancedMesh = null;

    const r = rng(sp.seed);
    const gMap = graph(state);
    const parents = new Set(state.nodes.map(n => n.parent));

    const leavesData = [];
    const flowersData = [];
    const fruitsData = [];

    const seasonKeys = ['spring', 'summer', 'autumn', 'winter'];
    const sKey = seasonKeys[state.season] || 'summer';
    const palette = sp.foliageColors[sKey] || sp.foliageColors.summer;
    const isWinterDormantDrop = sp.deciduous && state.season === 3;

    for (const { n, a, mid, end } of gMap.values()) {
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(...a),
        new THREE.Vector3(...mid),
        new THREE.Vector3(...end)
      );
      const isSel = selectedId === n.id && ['prune', 'wire', 'jin', 'shari', 'defoliate'].includes(activeTool);
      const mat = isSel ? this.selectedMat : n.deadwood === 'jin' ? this.deadwoodMat : this.barkMat;

      const geo = this._curvedOrganicTube(curve, n.radius, n.radius * 0.62, n.seed || n.id + 1, n.order === 0, n.scar > 0.2);
      const branchMesh = new THREE.Mesh(geo, mat);
      branchMesh.castShadow = n.radius > 0.0055;
      branchMesh.receiveShadow = true;
      branchMesh.userData.id = n.id;
      branchMesh.userData.curve = curve;
      this.treeGroup.add(branchMesh);
      this.picks.push(branchMesh);
      this.nodeMeshes.set(n.id, branchMesh);

      // Faixa localizada de Shari sem alterar toda a cor do tronco
      if (n.deadwood === 'shari') {
        const shariGeo = this._curvedOrganicTube(curve, n.radius * 0.56, n.radius * 0.38, (n.seed || 1) + 7, false, false);
        const shariMesh = new THREE.Mesh(shariGeo, this.deadwoodMat);
        shariMesh.position.set(0.004, 0, 0.004);
        this.treeGroup.add(shariMesh);
      }

      // Espiral de arame acoplada ao calibre e curvatura
      if (n.wire) {
        const gauge = WIRE_GAUGES[n.wireGauge ?? 1] || WIRE_GAUGES[1];
        const frames = curve.computeFrenetFrames(22, false);
        const ps = [];
        const turns = n.wireTurns || 4.5;
        for (let j = 0; j <= 22; j++) {
          const t = j / 22;
          const ang = t * TAU * turns;
          const pt = curve.getPointAt(t);
          const rr = n.radius * (1 - 0.35 * t) + gauge.thickness * 1.4;
          pt.addScaledVector(frames.normals[j], Math.cos(ang) * rr);
          pt.addScaledVector(frames.binormals[j], Math.sin(ang) * rr);
          ps.push(pt);
        }
        const wireMesh = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ps), 36, gauge.thickness, 5, false),
          this.wireMat
        );
        this.treeGroup.add(wireMesh);
        this.nodeWires.set(n.id, wireMesh);
      }

      // Raízes aéreas para Ficus
      if (sp.aerialRoots && n.order === 1 && n.parent >= 0 && r() < 0.55) {
        const dropLen = Math.max(0.08, end[1] - 1.36);
        const arCurve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(mid[0], mid[1], mid[2]),
          new THREE.Vector3(mid[0] * 0.96, 1.36 + dropLen * 0.5, mid[2] * 0.96),
          new THREE.Vector3(mid[0] * 0.92, 1.36, mid[2] * 0.92)
        );
        const arMesh = new THREE.Mesh(this._curvedOrganicTube(arCurve, 0.0045, 0.0032, n.id * 17, false, false), this.barkMat);
        arMesh.castShadow = quality !== 'Leve';
        this.treeGroup.add(arMesh);
      }

      // Frutos caulifloros da Jabuticabeira diretamente sobre tronco e galhos primários
      if (sp.fruitSeason === state.season && sp.fruitType === 'cauliflory' && n.order <= 1 && n.deadwood !== 'jin') {
        const fCount = n.order === 0 ? 7 : 4;
        for (let f = 0; f < fCount; f++) {
          const t = 0.2 + r() * 0.65;
          const pt = curve.getPointAt(t);
          const ang = r() * TAU;
          fruitsData.push({
            pos: [pt.x + Math.cos(ang) * (n.radius + 0.008), pt.y, pt.z + Math.sin(ang) * (n.radius + 0.008)],
            scale: 0.8 + r() * 0.5,
            color: sp.fruitColor || 0x24132b
          });
        }
      }

      // Folhagem e floração em brotos e ramos terminais
      const isTip = !parents.has(n.id);
      if ((isTip || n.order >= 2) && !n.defoliated && n.deadwood !== 'jin' && !isWinterDormantDrop) {
        const lodMult = quality === 'Leve' ? 0.45 : quality === 'Cinema' ? 1.2 : 0.85;
        let baseCount = sp.foliageType === 'pine_paired' ? 56 : sp.foliageType === 'scale' ? 48 : 34;
        if (!isTip) baseCount = Math.round(baseCount * 0.35);
        if (state.season === 3) baseCount = Math.round(baseCount * 0.65);
        const count = Math.max(4, Math.round(baseCount * lodMult));

        for (let i = 0; i < count; i++) {
          const tOnBranch = isTip ? 0.55 + r() * 0.48 : 0.3 + r() * 0.6;
          const pt = curve.getPointAt(clamp(tOnBranch, 0, 1));
          const ang = r() * TAU;
          const spread = (sp.foliageType === 'pine_paired' ? 0.11 : 0.095) * Math.sqrt(r());
          const dy = (r() - 0.45) * 0.06;
          leavesData.push({
            basePos: [pt.x + Math.cos(ang) * spread, pt.y + dy, pt.z + Math.sin(ang) * spread],
            rot: [(r() - 0.5) * 1.1, r() * TAU, (r() - 0.5) * 1.1],
            scale: 0.8 + r() * 0.55,
            color: palette[i % palette.length],
            phase: r() * TAU
          });
        }

        // Flores sazonais (Azaleia, Glicínia, Bougainvillea, Jabuticabeira)
        if (sp.flowerSeason === state.season && sp.flowerColors) {
          const flCount = sp.flowerType === 'raceme' ? 4 : 10;
          for (let i = 0; i < flCount; i++) {
            const pt = curve.getPointAt(0.4 + r() * 0.6);
            const ang = r() * TAU;
            const spread = 0.08 * Math.sqrt(r());
            flowersData.push({
              basePos: [pt.x + Math.cos(ang) * spread, pt.y + (r() - 0.5) * 0.04, pt.z + Math.sin(ang) * spread],
              rot: [(r() - 0.5) * 0.7, r() * TAU, (r() - 0.5) * 0.7],
              scale: 0.85 + r() * 0.45,
              color: sp.flowerColors[i % sp.flowerColors.length],
              phase: r() * TAU
            });
          }
        }
      }
    }

    // InstancedMesh de folhas (corrigido quando leavesData.length === 0)
    if (leavesData.length > 0) {
      const geo = getFoliageGeometry(sp.foliageType);
      this.leafInstancedMesh = new THREE.InstancedMesh(geo, this.leafMat, leavesData.length);
      this.leafInstancedMesh.userData.sharedGeo = true;
      this.leafInstancedMesh.userData.leavesData = leavesData;
      for (let i = 0; i < leavesData.length; i++) {
        const l = leavesData[i];
        this.dummy.position.set(...l.basePos);
        this.dummy.rotation.set(...l.rot);
        this.dummy.scale.setScalar(l.scale);
        this.dummy.updateMatrix();
        this.leafInstancedMesh.setMatrixAt(i, this.dummy.matrix);
        this.leafInstancedMesh.setColorAt(i, new THREE.Color(l.color).multiplyScalar(0.86 + r() * 0.28));
      }
      this.leafInstancedMesh.castShadow = quality !== 'Leve';
      this.leafInstancedMesh.receiveShadow = true;
      this.treeGroup.add(this.leafInstancedMesh);
    }

    if (flowersData.length > 0) {
      const fGeo = getFoliageGeometry(sp.flowerType === 'raceme' ? 'raceme' : 'flower');
      this.flowerInstancedMesh = new THREE.InstancedMesh(fGeo, this.flowerMat, flowersData.length);
      this.flowerInstancedMesh.userData.sharedGeo = true;
      this.flowerInstancedMesh.userData.leavesData = flowersData;
      for (let i = 0; i < flowersData.length; i++) {
        const fl = flowersData[i];
        this.dummy.position.set(...fl.basePos);
        this.dummy.rotation.set(...fl.rot);
        this.dummy.scale.setScalar(fl.scale);
        this.dummy.updateMatrix();
        this.flowerInstancedMesh.setMatrixAt(i, this.dummy.matrix);
        this.flowerInstancedMesh.setColorAt(i, new THREE.Color(fl.color));
      }
      this.treeGroup.add(this.flowerInstancedMesh);
    }

    if (fruitsData.length > 0) {
      const frGeo = getFoliageGeometry('fruit');
      this.fruitInstancedMesh = new THREE.InstancedMesh(frGeo, this.fruitMat, fruitsData.length);
      this.fruitInstancedMesh.userData.sharedGeo = true;
      for (let i = 0; i < fruitsData.length; i++) {
        const fr = fruitsData[i];
        this.dummy.position.set(...fr.pos);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.setScalar(fr.scale);
        this.dummy.updateMatrix();
        this.fruitInstancedMesh.setMatrixAt(i, this.dummy.matrix);
        this.fruitInstancedMesh.setColorAt(i, new THREE.Color(fr.color));
      }
      this.treeGroup.add(this.fruitInstancedMesh);
    }

    // Nebari superficial e sistema radicular subterrâneo (visível no modo corte/transplante)
    this._renderRoots(state, showRoots);
  }

  _renderRoots(state, showUnderground) {
    const roots = state.roots || [];
    const posMap = new Map();
    const rootMat = this.barkMat;
    const fineMat = new THREE.MeshStandardMaterial({ color: 0x9b8468, roughness: 0.9 });

    for (const rt of roots) {
      const start = rt.parent === -1 ? [0, 1.38, 0] : (posMap.get(rt.parent) || [0, 1.34, 0]);
      const end = [
        start[0] + Math.cos(rt.az) * rt.len,
        start[1] - rt.drop,
        start[2] + Math.sin(rt.az) * rt.len
      ];
      posMap.set(rt.id, end);

      if (rt.surface || showUnderground) {
        const mid = [
          (start[0] + end[0]) * 0.5 + (rt.tangled ? 0.025 : 0),
          (start[1] + end[1]) * 0.5,
          (start[2] + end[2]) * 0.5
        ];
        const curve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(...start),
          new THREE.Vector3(...mid),
          new THREE.Vector3(...end)
        );
        const geo = this._curvedOrganicTube(curve, rt.radius, rt.radius * 0.55, rt.id + 50, false, false);
        const m = new THREE.Mesh(geo, rt.type === 'feeder' ? fineMat : rootMat);
        m.castShadow = rt.surface;
        this.rootGroup.add(m);
      }
    }
  }

  animateWind(timeSec, windStrength = 0.005) {
    const animateSet = (mesh, amp) => {
      if (!mesh || !mesh.userData.leavesData) return;
      const data = mesh.userData.leavesData;
      for (let i = 0; i < data.length; i += 2) {
        const l = data[i];
        const sway = Math.sin(timeSec * 2.2 + l.phase) * amp;
        this.dummy.position.set(l.basePos[0] + sway, l.basePos[1], l.basePos[2] + sway * 0.5);
        this.dummy.rotation.set(l.rot[0] + sway * 2.4, l.rot[1], l.rot[2]);
        this.dummy.scale.setScalar(l.scale);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(i, this.dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
    animateSet(this.leafInstancedMesh, windStrength);
    animateSet(this.flowerInstancedMesh, windStrength * 1.4);
  }
}
