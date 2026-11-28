import { CONFIG, DECOR_CATEGORIES } from '../core/Config.js';
import { clamp } from '../core/Utils.js';

export const DECOR_DEFAULTS = {
  Morango: { color: '#c43145', size: 0.16, adhesion: 0.85 },
  Framboesa: { color: '#a82248', size: 0.11, adhesion: 0.9 },
  Mirtilo: { color: '#39466e', size: 0.09, adhesion: 0.9 },
  Amora: { color: '#2b1e2e', size: 0.10, adhesion: 0.9 },
  Cereja: { color: '#8f192b', size: 0.12, adhesion: 0.82 },
  Uva: { color: '#78964b', size: 0.11, adhesion: 0.84 },
  Limão: { color: '#e6d453', size: 0.18, adhesion: 0.8 },
  Kiwi: { color: '#7da842', size: 0.18, adhesion: 0.82 },
  Pêssego: { color: '#f09c67', size: 0.17, adhesion: 0.82 },
  Manga: { color: '#f2b238', size: 0.17, adhesion: 0.82 },
  Macaron: { color: '#e6a5ac', size: 0.16, adhesion: 0.78 },
  Bombom: { color: '#4c2b21', size: 0.14, adhesion: 0.85 },
  Suspiro: { color: '#faf4ea', size: 0.13, adhesion: 0.88 },
  'Pérola de açúcar': { color: '#f5efe6', size: 0.06, adhesion: 0.95 },
  Confeito: { color: '#a43f57', size: 0.036, adhesion: 0.95 },
  'Placa de chocolate': { color: '#4a2920', size: 0.18, adhesion: 0.8 },
  'Raspas de chocolate': { color: '#593326', size: 0.12, adhesion: 0.92 },
  'Folha dourada': { color: '#e0b853', size: 0.14, adhesion: 0.98 },
  'Flor comestível': { color: '#d97b93', size: 0.15, adhesion: 0.9 },
  'Folha de hortelã': { color: '#5c8a47', size: 0.15, adhesion: 0.9 },
  Vela: { color: '#f2d9b6', size: 0.18, adhesion: 0.95 },
  Laço: { color: '#9c3d4e', size: 0.20, adhesion: 0.88 },
  Mensagem: { color: '#5c3324', size: 0.22, adhesion: 0.92 },
};

export function createDecorMeshFactory(THREE, foodGeometry, mats) {
  const geoCache = new Map();

  function getGeometry(kind) {
    if (geoCache.has(kind)) return geoCache.get(kind);
    let geo;

    if (DECOR_CATEGORIES.Frutas.includes(kind)) {
      geo = foodGeometry.makeFruitGeometry(kind, false);
    } else if (kind === 'Macaron') {
      const pts = [
        [0, 0],
        [0.72, 0.02],
        [0.82, 0.18],
        [0.78, 0.34],
        [0.84, 0.44],
        [0.78, 0.56],
        [0.82, 0.72],
        [0.68, 0.86],
        [0, 0.9],
      ];
      geo = new THREE.LatheGeometry(
        pts.map(([x, y]) => new THREE.Vector2(x, y)),
        20,
      );
    } else if (kind === 'Bombom') {
      geo = new THREE.CylinderGeometry(0.45, 0.56, 0.62, 16);
      geo.translate(0, 0.31, 0);
    } else if (kind === 'Suspiro') {
      const pts = [
        [0, 0],
        [0.6, 0],
        [0.64, 0.2],
        [0.45, 0.55],
        [0.2, 0.95],
        [0.04, 1.3],
        [0, 1.38],
      ];
      geo = new THREE.LatheGeometry(
        pts.map(([x, y]) => new THREE.Vector2(x, y)),
        18,
      );
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i),
          y = pos.getY(i),
          z = pos.getZ(i);
        const a = Math.atan2(z, x);
        const twist = 1 + 0.16 * Math.sin(a * 6 + y * 3.5);
        pos.setX(i, x * twist);
        pos.setZ(i, z * twist);
      }
      geo.computeVertexNormals();
    } else if (kind === 'Pérola de açúcar' || kind === 'Pérola') {
      geo = new THREE.SphereGeometry(0.68, 16, 12);
      geo.scale(1, 0.86, 1);
      geo.translate(0, 0.56, 0);
    } else if (kind === 'Confeito') {
      geo = new THREE.CapsuleGeometry(0.32, 1.15, 3, 6);
      geo.rotateX(Math.PI / 2);
      geo.translate(0, 0.3, 0);
    } else if (kind === 'Placa de chocolate' || kind === 'Mensagem') {
      geo = new THREE.BoxGeometry(1.5, 0.95, 0.14);
      geo.translate(0, 0.48, 0);
    } else if (kind === 'Raspas de chocolate') {
      geo = new THREE.CylinderGeometry(0.32, 0.32, 1.1, 10, 1, true, 0, Math.PI * 1.4);
      geo.rotateZ(Math.PI / 2);
      geo.translate(0, 0.32, 0);
    } else if (kind === 'Folha dourada') {
      geo = new THREE.PlaneGeometry(1.0, 0.85, 4, 4);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        pos.setZ(i, Math.sin(pos.getX(i) * 5) * 0.12 + Math.cos(pos.getY(i) * 4) * 0.08);
      }
      geo.computeVertexNormals();
      geo.rotateX(-Math.PI / 2.6);
      geo.translate(0, 0.28, 0);
    } else if (kind === 'Flor comestível') {
      geo = new THREE.ConeGeometry(0.75, 0.5, 7, 1, true);
      geo.rotateX(Math.PI);
      geo.translate(0, 0.35, 0);
    } else if (kind === 'Folha de hortelã') {
      geo = new THREE.SphereGeometry(0.65, 10, 8);
      geo.scale(0.55, 0.14, 1.15);
      geo.translate(0, 0.12, 0);
    } else if (kind === 'Vela') {
      geo = new THREE.CylinderGeometry(0.14, 0.15, 2.2, 12);
      geo.translate(0, 1.1, 0);
    } else if (kind === 'Laço') {
      geo = new THREE.TorusKnotGeometry(0.45, 0.14, 24, 6, 2, 3);
      geo.scale(1.2, 0.7, 0.5);
      geo.translate(0, 0.35, 0);
    } else if (kind === 'Estrela' || kind === 'Estrela aberta' || kind === 'Estrela fechada') {
      const curve = [
        [0, 0],
        [0.74, 0],
        [0.87, 0.16],
        [0.77, 0.49],
        [0.58, 0.72],
        [0.35, 0.88],
        [0.16, 1.15],
        [0, 1.41],
      ];
      geo = new THREE.LatheGeometry(
        curve.map(([r, y]) => new THREE.Vector2(r, y)),
        28,
      );
      const pos = geo.attributes.position;
      const teeth = kind === 'Estrela aberta' ? 6 : 8;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i),
          z = pos.getZ(i),
          y = pos.getY(i);
        const f = 0.84 + 0.19 * Math.cos(Math.atan2(z, x) * teeth + y * 0.7);
        pos.setX(i, x * f);
        pos.setZ(i, z * f);
      }
      geo.computeVertexNormals();
    } else {
      // Roseta / Pitanga / Perlê / default swirl tip
      const path = [];
      for (let i = 0; i <= 28; i++) {
        const t = i / 28;
        const angle = t * Math.PI * 4.4;
        const radius = (1 - Math.pow(t, 1.22)) * (0.72 + 0.1 * Math.cos(angle * 5));
        path.push(new THREE.Vector3(Math.cos(angle) * radius, 0.2 + t * 1.15, Math.sin(angle) * radius));
      }
      const centerline = new THREE.CatmullRomCurve3(path);
      geo = new THREE.TubeGeometry(centerline, 28, 0.29, 7, false);
    }

    geoCache.set(kind, geo);
    return geo;
  }

  function getMaterial(kind) {
    if (kind === 'Folha dourada') return mats.mat('#e5be53', 0.22, 0.92);
    if (DECOR_CATEGORIES.Frutas.includes(kind)) return mats.mat('#ffffff', 0.34, 0, 'fruit');
    if (kind === 'Confeito' || kind === 'Pérola de açúcar') return mats.mat('#ffffff', 0.32, 0.05);
    if (kind === 'Placa de chocolate' || kind === 'Bombom' || kind === 'Raspas de chocolate') {
      return mats.mat('#ffffff', 0.25, 0.02);
    }
    return mats.mat('#ffffff', 0.48, 0, 'cream');
  }

  function addDecorationItem(cake, settings, point) {
    if (!cake.layers.length || cake.decor.length >= CONFIG.maxDecor) return false;
    cake.decor.push({
      id: cake.nextID++,
      x: clamp(point.x, -1.25, 1.25),
      z: clamp(point.z, -1.25, 1.25),
      u: clamp(point.u ?? 1, 0, 1),
      side: Boolean(point.side),
      rotY: point.rotY ?? 0,
      kind: settings.kind,
      color: settings.color,
      size: clamp(settings.size ?? 0.12, 0.02, 0.26),
    });
    return true;
  }

  function dispose() {
    for (const g of geoCache.values()) g.dispose();
    geoCache.clear();
  }

  return { getGeometry, getMaterial, addDecorationItem, dispose };
}
