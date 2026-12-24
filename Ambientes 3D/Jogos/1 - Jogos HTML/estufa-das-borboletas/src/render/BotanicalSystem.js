/**
 * Modelagem botânica procedural avançada por espécie:
 * Ramificação determinística, folhas com nervuras e curvatura 3D, recortes específicos,
 * flores individualizadas com pétalas, estames e botões, marcas de herbivoria,
 * gotas de orvalho, reação ao vento e pontos de pouso/alimentação.
 */

import * as THREE from 'three';
import { PLANT_SPECIES, BED_COORDS } from '../data/species.js';
import { createRng } from '../sim/EcosystemSimulation.js';

const NIVEL = (typeof window !== 'undefined' && window.S3D && window.S3D.nivel) || 'alto';
const detail = (leve, medio, alto, ultra) => ({ leve, medio, ultra }[NIVEL] ?? alto);

function createLeafGeometry(shape = 'lanceolate') {
  const pos = [];
  const uvs = [];
  const ind = [];
  const segs = detail(5, 7, 10, 20);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    let w = Math.pow(Math.sin(Math.PI * t), 0.8) * 0.28;
    if (shape === 'broad') w = Math.pow(Math.sin(Math.PI * t), 0.55) * 0.44;
    else if (shape === 'cordate') w = Math.sin(Math.PI * Math.pow(t, 0.65)) * 0.40;
    else if (shape === 'lobed') w = (Math.sin(Math.PI * t) * 0.32) * (1 + 0.35 * Math.sin(t * Math.PI * 3));

    const arch = Math.sin(Math.PI * t) * 0.08 - t * t * 0.06;
    for (let j = 0; j < 3; j++) {
      const f = j - 1;
      const veinFold = (1 - Math.abs(f)) * 0.045 * Math.sin(Math.PI * t);
      pos.push(f * w, arch + veinFold, t);
      uvs.push((f + 1) * 0.5, t);
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < 2; j++) {
      const a = i * 3 + j;
      ind.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(ind);
  g.computeVertexNormals();
  return g;
}

export class BotanicalSystem {
  constructor(worldBuilder, texLib) {
    this.world = worldBuilder;
    this.plantViews = new Map();
    this.habViews = new Map();
    this.flowerAnchors = [];

    this.geos = {
      lanceolate: createLeafGeometry('lanceolate'),
      broad: createLeafGeometry('broad'),
      cordate: createLeafGeometry('cordate'),
      lobed: createLeafGeometry('lobed'),
      stem: new THREE.CylinderGeometry(1, 1.15, 1, detail(4, 5, 7, 12)),
      petal: new THREE.SphereGeometry(1, detail(5, 6, 8, 16), detail(3, 4, 6, 10)),
      bud: new THREE.ConeGeometry(0.02, 0.045, detail(4, 5, 6, 12)),
      stamen: new THREE.CylinderGeometry(0.004, 0.004, 0.04, detail(3, 4, 5, 8)),
      dew: new THREE.SphereGeometry(0.011, detail(4, 5, 6, 12), detail(3, 4, 6, 10)),
      box: new THREE.BoxGeometry(1, 1, 1)
    };

    const leafTex = texLib.getLeafTexture();
    this.mats = {
      leaf: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: leafTex,
        roughness: 0.58,
        side: THREE.DoubleSide
      }),
      stem: new THREE.MeshStandardMaterial({ color: 0x5c7d45, roughness: 0.84 }),
      petal: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.52,
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide
      }),
      stamen: new THREE.MeshStandardMaterial({ color: 0xf1ca5a, roughness: 0.65 }),
      dew: new THREE.MeshPhysicalMaterial({ color: 0xeaf8fa, roughness: 0.06, metalness: 0.1, clearcoat: 1.0 }),
      wood: worldBuilder.materials.wood,
      stone: worldBuilder.materials.stone,
      shadeNet: new THREE.MeshStandardMaterial({ color: 0x4b6844, roughness: 0.92 }),
      waterDish: new THREE.MeshPhysicalMaterial({ color: 0x7ab8bd, roughness: 0.1, clearcoat: 1.0 }),
      sunStone: new THREE.MeshStandardMaterial({ color: 0xd9b36c, roughness: 0.72 })
    };
  }

  batch(parent, geo, mat, items, shadow = true) {
    if (!items.length) return null;
    const inst = new THREE.InstancedMesh(geo, mat, items.length);
    const dummy = new THREE.Object3D();
    items.forEach((q, i) => {
      dummy.position.set(...q.p);
      dummy.scale.set(...q.s);
      dummy.rotation.set(...(q.r || [0, 0, 0]));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      if (q.c !== undefined) inst.setColorAt(i, q.c);
    });
    inst.castShadow = shadow;
    inst.receiveShadow = true;
    parent.add(inst);
    return inst;
  }

  buildPlant(bedIndex, plantState) {
    const plot = this.world.plotGroups[bedIndex];
    const bedCoord = BED_COORDS[bedIndex];
    const sp = PLANT_SPECIES[plantState.type] || PLANT_SPECIES.milk;
    const r = createRng(plantState.seed || 930 + bedIndex * 41);

    const g = new THREE.Group();
    g.position.y = 0.69;
    plot.add(g);

    const stems = [];
    const leaves = [];
    const petals = [];
    const stamens = [];
    const buds = [];
    const dews = [];
    const localAnchors = [];

    const herb = plantState.herbivory || 0;
    const leafGeo =
      sp.id === 'heliconia'
        ? this.geos.broad
        : sp.id === 'piper'
          ? this.geos.cordate
          : sp.id === 'pass'
            ? this.geos.lobed
            : this.geos.lanceolate;

    // Treliça de apoio para maracujazeiro
    if (sp.id === 'pass') {
      stems.push({ p: [0, 0.62, 0], s: [0.022, 1.24, 0.022], r: [0, 0, 0] });
      stems.push({ p: [0, 0.95, 0], s: [0.016, 0.72, 0.016], r: [Math.PI / 2, 0, 0] });
    }

    const stemCount = sp.id === 'heliconia' ? 4 : sp.id === 'verb' ? 7 : 5;
    for (let k = 0; k < stemCount; k++) {
      const px = (r() - 0.5) * 0.64;
      const pz = (r() - 0.5) * 1.48;
      const h = sp.height * (0.62 + r() * 0.45);
      const tiltX = (r() - 0.5) * 0.24;
      const tiltZ = (r() - 0.5) * 0.24;
      stems.push({ p: [px, h * 0.5, pz], s: [0.016, h, 0.016], r: [tiltX, 0, tiltZ] });

      // Ramificação secundária
      if (sp.id === 'lant' || sp.id === 'cestrum' || sp.id === 'inga') {
        const bh = h * 0.45;
        stems.push({
          p: [px + 0.08, h * 0.65, pz],
          s: [0.011, bh, 0.011],
          r: [tiltX + 0.35, r() * 3, tiltZ + 0.35]
        });
      }

      // Folhas com variação jovem/envelhecida e redução por herbivoria
      const leafCount = sp.id === 'heliconia' ? 5 : 8;
      for (let j = 0; j < leafCount; j++) {
        const frac = (j + 1) / (leafCount + 1);
        const angle = j * 2.399 + r() * 0.35;
        const sizeBase = (sp.id === 'heliconia' ? 0.56 : sp.id === 'piper' ? 0.44 : 0.34) + r() * 0.14;
        const biteScale = herb > 0.15 && (j + k) % 3 === 0 ? 1 - herb * 0.55 : 1.0;
        const col = new THREE.Color(sp.leaf);
        // Folhas jovens no topo são mais claras; basais mais escuras
        col.multiplyScalar(0.76 + frac * 0.35 + (r() - 0.5) * 0.12);
        const lx = px + Math.sin(tiltZ) * h * frac * 0.4;
        const ly = h * (0.14 + frac * 0.72);
        const lz = pz + Math.sin(tiltX) * h * frac * 0.4;
        leaves.push({
          p: [lx, ly, lz],
          s: [sizeBase * biteScale, sizeBase, sizeBase * biteScale],
          r: [-0.28 - r() * 0.65, angle, (r() - 0.5) * 0.22],
          c: col
        });
        if (j % 3 === 0) {
          dews.push({ p: [lx + Math.cos(angle) * 0.08, ly + 0.03, lz + Math.sin(angle) * 0.08], s: [1, 0.8, 1] });
        }
      }

      // Flores e botões florais
      const clusters = sp.id === 'heliconia' ? 1 : sp.id === 'pass' ? 2 : 3;
      for (let f = 0; f < clusters; f++) {
        const ang = f * 2.1 + r() * 0.5;
        const fx = px + Math.cos(ang) * 0.09;
        const fz = pz + Math.sin(ang) * 0.09;
        const fy = h + 0.03 + r() * 0.06;

        if (f === clusters - 1 && r() > 0.55) {
          // Botão floral
          buds.push({ p: [fx, fy, fz], s: [1, 1, 1], r: [0.1, ang, 0] });
          continue;
        }

        const pCount = sp.id === 'pass' ? 10 : sp.id === 'lant' ? 8 : 5;
        for (let p = 0; p < pCount; p++) {
          const a = (p * Math.PI * 2) / pCount;
          const pCol = new THREE.Color(p % 2 === 0 ? sp.color : sp.secondaryColor || sp.color);
          pCol.multiplyScalar(0.88 + r() * 0.2);
          petals.push({
            p: [fx + Math.cos(a) * 0.048, fy, fz + Math.sin(a) * 0.048],
            s: [0.056, 0.016, 0.032],
            r: [0.15, -a, 0],
            c: pCol
          });
        }
        stamens.push({ p: [fx, fy + 0.022, fz], s: [1, 1, 1] });

        // Ponto de pouso e alimentação em coordenadas globais (calculado com escala madura)
        localAnchors.push({
          key: `fl_${bedIndex}_${k}_${f}`,
          kind: 'flower',
          bedIndex,
          localX: fx,
          localY: fy + 0.03,
          localZ: fz,
          x: bedCoord.x + fx,
          y: 0.69 + fy + 0.03,
          z: bedCoord.z + fz,
          bendImpulse: 0
        });
      }
    }

    this.batch(g, this.geos.stem, this.mats.stem, stems);
    this.batch(g, leafGeo, this.mats.leaf, leaves);
    this.batch(g, this.geos.petal, this.mats.petal, petals);
    this.batch(g, this.geos.stamen, this.mats.stamen, stamens, false);
    this.batch(g, this.geos.bud, this.mats.petal, buds, false);
    const dewMesh = this.batch(g, this.geos.dew, this.mats.dew, NIVEL === 'leve' ? [] : dews, false);

    const scale = 0.25 + 0.75 * Math.min(1, plantState.age / 10);
    g.scale.setScalar(scale);

    return {
      type: plantState.type,
      herbivoryBucket: Math.floor(herb * 4),
      g,
      dewMesh,
      anchors: localAnchors,
      bedCoord
    };
  }

  buildHabitat(bedIndex, habType) {
    const g = new THREE.Group();
    this.world.plotGroups[bedIndex].add(g);
    if (habType === 'shade') {
      for (const x of [-0.44, 0.44]) {
        for (const z of [-0.84, 0.84]) {
          const post = new THREE.Mesh(this.geos.stem, this.mats.wood);
          post.position.set(x, 1.22, z);
          post.scale.set(0.025, 1.1, 0.025);
          post.castShadow = true;
          g.add(post);
        }
      }
      const roof = new THREE.Mesh(this.geos.box, this.mats.shadeNet);
      roof.position.set(0, 1.78, 0);
      roof.scale.set(1.06, 0.04, 1.95);
      roof.castShadow = true;
      g.add(roof);
    } else if (habType === 'water') {
      const basin = new THREE.Mesh(this.geos.stem, this.mats.stone);
      basin.position.set(0.28, 0.76, 0.72);
      basin.scale.set(0.22, 0.14, 0.22);
      basin.castShadow = true;
      const water = new THREE.Mesh(this.geos.stem, this.mats.waterDish);
      water.position.set(0.28, 0.835, 0.72);
      water.scale.set(0.18, 0.015, 0.18);
      g.add(basin, water);
    } else if (habType === 'sun') {
      const stone = new THREE.Mesh(this.geos.petal, this.mats.sunStone);
      stone.position.set(0.28, 0.78, 0.72);
      stone.scale.set(0.16, 0.065, 0.14);
      stone.castShadow = true;
      g.add(stone);
    }
    return g;
  }

  disposeGroup(g) {
    g.removeFromParent();
    g.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
    });
  }

  sync(simState) {
    this.flowerAnchors = [...this.world.fruitAnchors];

    for (let i = 0; i < 12; i++) {
      const p = simState.plants[i];
      const old = this.plantViews.get(i);
      const herbBucket = p ? Math.floor((p.herbivory || 0) * 4) : 0;

      if (old && (!p || old.type !== p.type || old.herbivoryBucket !== herbBucket)) {
        this.disposeGroup(old.g);
        this.plantViews.delete(i);
      }
      if (p && !this.plantViews.has(i)) {
        this.plantViews.set(i, this.buildPlant(i, p));
      }

      const view = this.plantViews.get(i);
      if (p && view) {
        const s = 0.25 + 0.75 * Math.min(1, p.age / 10);
        view.g.scale.setScalar(s);
        if (view.dewMesh) {
          view.dewMesh.visible = simState.env.humidity > 0.68;
        }
        // Atualiza posições globais dos pontos de pouso conforme crescimento
        if (p.age >= 2.2) {
          for (const a of view.anchors) {
            a.x = view.bedCoord.x + a.localX * s;
            a.y = 0.69 + a.localY * s;
            a.z = view.bedCoord.z + a.localZ * s;
            this.flowerAnchors.push(a);
          }
        }
      }

      const hv = this.habViews.get(i);
      if (hv?.type !== simState.habitats[i]) {
        if (hv) this.disposeGroup(hv.g);
        this.habViews.set(i, { type: simState.habitats[i], g: this.buildHabitat(i, simState.habitats[i]) });
      }
    }
  }

  update(time, dt, env) {
    const windAmp = 0.015 + env.wind * 0.055;
    for (const [i, view] of this.plantViews) {
      // Balanço suave provocado pelo vento + reação ao contato de pouso
      let contactSway = 0;
      for (const a of view.anchors) {
        if (a.bendImpulse > 0.0005) {
          contactSway += a.bendImpulse;
          a.bendImpulse *= Math.exp(-dt * 4);
        }
      }
      view.g.rotation.z = Math.sin(time * (1.4 + env.wind) + i * 0.9) * windAmp + contactSway;
      view.g.rotation.x = Math.cos(time * 1.1 + i * 1.3) * windAmp * 0.7;
    }
  }

  dispose() {
    for (const v of this.plantViews.values()) this.disposeGroup(v.g);
    for (const h of this.habViews.values()) this.disposeGroup(h.g);
    for (const g of Object.values(this.geos)) g.dispose();
    for (const m of Object.values(this.mats)) m.dispose();
  }
}
