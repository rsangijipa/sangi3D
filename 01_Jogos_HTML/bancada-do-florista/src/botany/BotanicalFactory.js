import * as THREE from 'three';
import { CATALOG } from '../data/catalog.js';

export function seededRng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fábrica botânica procedural com 3 estágios de abertura estruturais, pétalas 3D curvadas,
// sépalas, estames, pistilos, folhas com nervuras, espinhos e cache de geometrias.
export class BotanicalFactory {
  constructor(materials) {
    this.materials = materials;
    this.geoCache = new Map();
    this.stemMat = new THREE.MeshStandardMaterial({ color: '#3f6639', roughness: 0.68, metalness: 0.02 });
    this.dryStemMat = new THREE.MeshStandardMaterial({ color: '#7a5f46', roughness: 0.88 });
    this.sepalMat = new THREE.MeshStandardMaterial({ color: '#3b6136', roughness: 0.62, side: THREE.DoubleSide });
    this.antherMat = new THREE.MeshStandardMaterial({ color: '#d8a53c', roughness: 0.55 });
    this.darkCenterMat = new THREE.MeshStandardMaterial({ color: '#3b281c', roughness: 0.9 });
    this.thornMat = new THREE.MeshStandardMaterial({ color: '#584b36', roughness: 0.72 });
  }

  // Cria uma pétala 3D paramétrica com curvatura orgânica, borda irregular/serrilhada e espessura aparente
  getPetalGeo(width = 0.03, length = 0.055, cup = 0.012, curl = 0.014, jagged = 0) {
    const key = `petal:${width.toFixed(3)}:${length.toFixed(3)}:${cup.toFixed(3)}:${curl.toFixed(3)}:${jagged}`;
    if (this.geoCache.has(key)) return this.geoCache.get(key);

    const segU = 5;
    const segV = 6;
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const profileW = Math.sin(Math.pow(v, 0.72) * Math.PI) * width * (0.65 + 0.35 * v);
      const wave = jagged > 0 && v > 0.75 ? Math.sin(v * 35) * jagged * 0.004 : 0;
      const y = v * length;
      const zCurve = Math.sin(v * Math.PI) * cup - Math.pow(v, 2.2) * curl;

      for (let iu = 0; iu <= segU; iu++) {
        const u = (iu / segU) * 2 - 1;
        const x = u * (profileW * 0.5 + wave);
        const z = zCurve + (1 - u * u) * cup * 0.45 * Math.sin(v * Math.PI);
        positions.push(x, y, z);
        uvs.push(iu / segU, v);
      }
    }

    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * (segU + 1) + iu;
        const b = a + 1;
        const c = a + (segU + 1);
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    this.geoCache.set(key, geo);
    return geo;
  }

  getLeafGeo(width = 0.028, length = 0.075, arch = 0.015, serrate = false) {
    const key = `leaf:${width.toFixed(3)}:${length.toFixed(3)}:${arch.toFixed(3)}:${serrate}`;
    if (this.geoCache.has(key)) return this.geoCache.get(key);

    const segU = 4;
    const segV = 6;
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const wFactor = Math.sin(Math.pow(v, 0.8) * Math.PI);
      const ser = serrate && v > 0.15 && v < 0.9 ? (iv % 2 === 0 ? 1.08 : 0.92) : 1.0;
      const y = v * length;
      const zArch = -Math.pow(v, 1.8) * arch;

      for (let iu = 0; iu <= segU; iu++) {
        const u = (iu / segU) * 2 - 1;
        const x = u * width * 0.5 * wFactor * ser;
        // V-fold central simulando nervura principal
        const z = zArch + Math.abs(u) * 0.0035 * wFactor;
        positions.push(x, y, z);
        uvs.push(iu / segU, v);
      }
    }

    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * (segU + 1) + iu;
        const b = a + 1;
        const c = a + (segU + 1);
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    this.geoCache.set(key, geo);
    return geo;
  }

  // Constrói a cabeça floral ou ramo ornamental na origem (0,0,0) apontando para +Y
  buildHead(speciesId, { color, stage = 'bloom', seed = 1, scale = 1 } = {}) {
    const def = CATALOG.find((c) => c.id === speciesId) || CATALOG[0];
    const r = seededRng(seed);
    const hex = color || def.cor;
    const isFoliage = def.grupo === 'folhas' || def.grupo === 'ornamentais';
    const petalMat = this.materials.getPetalMaterial(hex, def.versoCor, isFoliage);
    const group = new THREE.Group();
    group.name = `Head_${speciesId}`;

    // Fator estrutural de abertura (não é apenas escala — altera ângulos e camadas expostas)
    const openAngle = stage === 'bud' ? 0.22 : stage === 'semi' ? 0.58 : 1.0;
    const anatomy = def.anatomy || 'rose';

    // Sépalas na base para flores verdadeiras
    if (def.grupo === 'flores') {
      const sepalGeo = this.getLeafGeo(0.012, 0.026, 0.008);
      const sCount = anatomy === 'tulip' || anatomy === 'lily' ? 0 : 5;
      for (let i = 0; i < sCount; i++) {
        const s = new THREE.Mesh(sepalGeo, this.sepalMat);
        const a = (i / sCount) * Math.PI * 2;
        s.rotation.y = a;
        s.rotation.x = stage === 'bud' ? 0.35 : 1.25;
        s.castShadow = true;
        group.add(s);
      }
    }

    switch (anatomy) {
      case 'rose':
      case 'peony':
      case 'camellia':
      case 'ranunculus':
      case 'carnation': {
        const layers = anatomy === 'ranunculus' || anatomy === 'peony' ? 4 : 3;
        const basePetals = anatomy === 'carnation' ? 8 : 6;
        const jagged = anatomy === 'carnation' ? 1 : 0;
        for (let l = 0; l < layers; l++) {
          const count = basePetals + l * 2;
          const pGeo = this.getPetalGeo(
            0.028 + l * 0.005,
            0.044 + l * 0.007,
            0.014 - l * 0.002,
            0.008 + l * 0.005 * openAngle,
            jagged
          );
          const tilt = (0.18 + l * 0.26) * openAngle;
          for (let i = 0; i < count; i++) {
            const p = new THREE.Mesh(pGeo, petalMat);
            const ang = (i / count) * Math.PI * 2 + l * 0.45 + (r() - 0.5) * 0.14;
            p.rotation.y = ang;
            p.rotation.x = tilt + (r() - 0.5) * 0.08;
            p.position.y = 0.004 * l;
            p.castShadow = true;
            group.add(p);
          }
        }
        // Miolo central / estames visíveis no estágio maduro
        if (stage === 'bloom' && anatomy !== 'ranunculus') {
          const core = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), this.antherMat);
          core.position.y = 0.018;
          group.add(core);
        }
        break;
      }

      case 'sunflower':
      case 'gerbera':
      case 'daisy':
      case 'dahlia':
      case 'chrysanthemum':
      case 'anemone': {
        const isDahlia = anatomy === 'dahlia' || anatomy === 'chrysanthemum';
        const discR = anatomy === 'sunflower' ? 0.038 : anatomy === 'daisy' ? 0.013 : 0.019;
        const discMat = anatomy === 'daisy' ? this.antherMat : this.darkCenterMat;
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(discR, discR * 0.85, 0.014, 16), discMat);
        disc.position.y = 0.007;
        disc.rotation.x = 0.25;
        group.add(disc);

        const rings = isDahlia ? 3 : anatomy === 'gerbera' ? 2 : 1;
        for (let l = 0; l < rings; l++) {
          const n = isDahlia ? 14 + l * 4 : anatomy === 'sunflower' ? 20 : 16;
          const pLen = (anatomy === 'sunflower' ? 0.056 : anatomy === 'daisy' ? 0.032 : 0.044) * (1 - l * 0.15);
          const pW = anatomy === 'anemone' ? 0.026 : 0.015;
          const pGeo = this.getPetalGeo(pW, pLen, 0.005, 0.006 * openAngle);
          for (let i = 0; i < n; i++) {
            const p = new THREE.Mesh(pGeo, petalMat);
            const ang = (i / n) * Math.PI * 2 + l * 0.22;
            p.position.set(Math.sin(ang) * discR * 0.72, 0.008 + l * 0.004, Math.cos(ang) * discR * 0.72);
            p.rotation.y = ang;
            p.rotation.x = (1.35 - l * 0.35) * openAngle + 0.15;
            p.castShadow = true;
            group.add(p);
          }
        }
        break;
      }

      case 'tulip':
      case 'magnolia':
      case 'lisianthus': {
        const count = anatomy === 'magnolia' ? 7 : 6;
        const pGeo = this.getPetalGeo(0.034, anatomy === 'magnolia' ? 0.072 : 0.056, 0.018, 0.004 * openAngle);
        for (let i = 0; i < count; i++) {
          const p = new THREE.Mesh(pGeo, petalMat);
          const ang = (i / count) * Math.PI * 2 + (i % 2) * 0.15;
          p.rotation.y = ang;
          p.rotation.x = (i % 2 === 0 ? 0.32 : 0.48) * openAngle;
          p.castShadow = true;
          group.add(p);
        }
        if (stage !== 'bud') {
          const pistil = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.028, 6), this.antherMat);
          pistil.position.y = 0.018;
          group.add(pistil);
        }
        break;
      }

      case 'lily':
      case 'ipe': {
        const count = anatomy === 'lily' ? 6 : 5;
        const pGeo = this.getPetalGeo(0.028, anatomy === 'lily' ? 0.075 : 0.042, 0.008, 0.024 * openAngle);
        const cluster = anatomy === 'ipe' ? 3 : 1;
        for (let c = 0; c < cluster; c++) {
          const sub = new THREE.Group();
          if (cluster > 1) {
            const ca = (c / cluster) * Math.PI * 2;
            sub.position.set(Math.cos(ca) * 0.022, c * 0.01, Math.sin(ca) * 0.022);
            sub.rotation.z = Math.cos(ca) * 0.35;
          }
          for (let i = 0; i < count; i++) {
            const p = new THREE.Mesh(pGeo, petalMat);
            p.rotation.y = (i / count) * Math.PI * 2;
            p.rotation.x = 0.85 * openAngle;
            p.castShadow = true;
            sub.add(p);
          }
          // Estames longos com anteras
          if (stage !== 'bud') {
            for (let s = 0; s < 5; s++) {
              const st = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.036, 5), this.sepalMat);
              st.position.y = 0.02;
              st.rotation.z = (s - 2) * 0.14;
              const ant = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.007, 0.003), this.antherMat);
              ant.position.y = 0.018;
              st.add(ant);
              sub.add(st);
            }
          }
          group.add(sub);
        }
        break;
      }

      case 'orchid': {
        // Haste arqueada com 3 flores de orquídea Phalaenopsis
        const pGeo = this.getPetalGeo(0.026, 0.034, 0.006, 0.008);
        for (let f = 0; f < 3; f++) {
          const fg = new THREE.Group();
          fg.position.set(0.018 * (f % 2 ? 1 : -1), -0.05 * f, 0.02 * f);
          fg.rotation.x = 0.55;
          for (let i = 0; i < 5; i++) {
            const p = new THREE.Mesh(pGeo, petalMat);
            p.rotation.y = (i / 5) * Math.PI * 2;
            p.rotation.x = 1.15 * openAngle;
            fg.add(p);
          }
          const lip = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), this.antherMat);
          lip.position.y = 0.008;
          fg.add(lip);
          group.add(fg);
        }
        break;
      }

      case 'calla':
      case 'anthurium': {
        // Espata envolvente + espádice central
        const spatheGeo = this.getPetalGeo(0.055, 0.085, 0.026, -0.012);
        const spathe = new THREE.Mesh(spatheGeo, petalMat);
        spathe.rotation.x = anatomy === 'anthurium' ? 1.1 : 0.25;
        spathe.castShadow = true;
        const spadix = new THREE.Mesh(
          new THREE.CylinderGeometry(0.006, 0.008, 0.055, 10),
          this.antherMat
        );
        spadix.position.set(0, 0.032, 0.008);
        if (anatomy === 'anthurium') spadix.rotation.x = 0.65;
        group.add(spathe, spadix);
        break;
      }

      case 'hydrangea':
      case 'gypsophila':
      case 'statice':
      case 'solidago':
      case 'alstroemeria':
      case 'wildflower':
      case 'berries':
      case 'dried': {
        const count = anatomy === 'hydrangea' ? 22 : anatomy === 'gypsophila' ? 26 : 12;
        const spread = anatomy === 'hydrangea' ? 0.052 : 0.068;
        const rSize = anatomy === 'hydrangea' ? 0.015 : anatomy === 'berries' ? 0.009 : 0.007;
        const floretGeo = anatomy === 'hydrangea' || anatomy === 'alstroemeria'
          ? this.getPetalGeo(rSize * 1.4, rSize * 1.8, 0.003, 0.002)
          : new THREE.IcosahedronGeometry(rSize, 1);

        for (let i = 0; i < count; i++) {
          const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
          const theta = Math.PI * (1 + Math.sqrt(5)) * i;
          const rad = spread * (0.45 + 0.55 * r());
          const m = new THREE.Mesh(floretGeo, petalMat);
          m.position.set(
            Math.sin(phi) * Math.cos(theta) * rad,
            Math.cos(phi) * rad * 0.7 + 0.015,
            Math.sin(phi) * Math.sin(theta) * rad
          );
          m.rotation.set(r() * 2, r() * 2, r() * 2);
          m.castShadow = true;
          group.add(m);
        }
        break;
      }

      case 'lavender':
      case 'wheat':
      case 'pampas': {
        const tiers = anatomy === 'pampas' ? 28 : 16;
        const height = anatomy === 'pampas' ? 0.19 : 0.11;
        const radius = anatomy === 'pampas' ? 0.028 : 0.011;
        const segGeo = anatomy === 'pampas'
          ? this.getLeafGeo(0.014, 0.055, 0.018)
          : new THREE.SphereGeometry(radius, 6, 5);
        for (let i = 0; i < tiers; i++) {
          const t = i / tiers;
          const m = new THREE.Mesh(segGeo, petalMat);
          const ang = i * 2.399;
          m.position.set(Math.cos(ang) * radius * 0.45, t * height - height * 0.4, Math.sin(ang) * radius * 0.45);
          m.rotation.y = ang;
          m.rotation.x = anatomy === 'pampas' ? 0.45 : 0.2;
          group.add(m);
        }
        break;
      }

      case 'monstera':
      case 'palm': {
        const lGeo = this.getLeafGeo(anatomy === 'monstera' ? 0.14 : 0.09, 0.18, 0.035, anatomy === 'palm');
        const blade = new THREE.Mesh(lGeo, petalMat);
        blade.rotation.x = 0.65;
        blade.castShadow = true;
        group.add(blade);
        break;
      }

      default: {
        // Folhagens (eucalipto, samambaia, ruscus, hera, oliveira, murta) e ramos/galhos
        const pairs = anatomy === 'fern' ? 12 : anatomy === 'eucalyptus' ? 8 : 6;
        const lGeo = this.getLeafGeo(
          anatomy === 'eucalyptus' ? 0.026 : 0.018,
          anatomy === 'olive' ? 0.048 : 0.038,
          0.012
        );
        for (let i = 0; i < pairs; i++) {
          const t = i / pairs;
          for (const side of [-1, 1]) {
            const lf = new THREE.Mesh(lGeo, petalMat);
            lf.position.set(side * 0.008, -0.02 - t * 0.18, 0);
            lf.rotation.z = side * 0.95;
            lf.rotation.y = (i % 2) * 0.4 + (r() - 0.5) * 0.2;
            lf.castShadow = true;
            group.add(lf);
          }
        }
        break;
      }
    }

    group.scale.setScalar(scale);
    return group;
  }

  // Folha lateral de haste + espinhos opcionais
  buildStemLeaf(speciesId, length = 0.055) {
    const def = CATALOG.find((c) => c.id === speciesId) || CATALOG[0];
    const geo = this.getLeafGeo(0.022, length, 0.012, def.id === 'rosa');
    const mat = this.materials.getPetalMaterial('#436b3e', '#355630', true);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    return mesh;
  }

  buildThorn() {
    const mesh = new THREE.Mesh(new THREE.ConeGeometry(0.0028, 0.009, 5), this.thornMat);
    mesh.rotation.z = -Math.PI / 2.4;
    return mesh;
  }

  dispose() {
    for (const g of this.geoCache.values()) g.dispose();
    this.geoCache.clear();
    this.stemMat.dispose();
    this.dryStemMat.dispose();
    this.sepalMat.dispose();
    this.antherMat.dispose();
    this.darkCenterMat.dispose();
    this.thornMat.dispose();
  }
}
