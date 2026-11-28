import { clamp, rng } from '../core/Utils.js';

export function createFoodGeometry(THREE) {
  const geoCache = new Map();

  function getShapeBounds(shape, tierIndex = 0) {
    const scale = tierIndex > 0 ? Math.max(0.45, 1 - tierIndex * 0.22) : 1;
    switch (shape) {
      case 'Cupcake':
        return { rx: 0.42 * scale, rz: 0.42 * scale, isRound: true };
      case 'Minibolo':
        return { rx: 0.56 * scale, rz: 0.56 * scale, isRound: true };
      case 'Torta':
        return { rx: 1.08 * scale, rz: 1.08 * scale, isRound: true };
      case 'Quadrado':
        return { rx: 0.92 * scale, rz: 0.92 * scale, isRound: false };
      case 'Retangular':
        return { rx: 1.15 * scale, rz: 0.78 * scale, isRound: false };
      case 'Coração':
        return { rx: 0.98 * scale, rz: 0.96 * scale, isRound: false };
      default:
        return { rx: 1.04 * scale, rz: 1.04 * scale, isRound: true };
    }
  }

  function makeHeartShape(scale = 1) {
    const s = new THREE.Shape();
    s.moveTo(0, 0.35 * scale);
    s.bezierCurveTo(0, 0.35 * scale, -0.1 * scale, 0.78 * scale, -0.52 * scale, 0.78 * scale);
    s.bezierCurveTo(-1.05 * scale, 0.78 * scale, -1.05 * scale, 0.12 * scale, -1.05 * scale, 0.12 * scale);
    s.bezierCurveTo(-1.05 * scale, -0.35 * scale, -0.55 * scale, -0.78 * scale, 0, -1.02 * scale);
    s.bezierCurveTo(0.55 * scale, -0.78 * scale, 1.05 * scale, -0.35 * scale, 1.05 * scale, 0.12 * scale);
    s.bezierCurveTo(1.05 * scale, 0.12 * scale, 1.05 * scale, 0.78 * scale, 0.52 * scale, 0.78 * scale);
    s.bezierCurveTo(0.1 * scale, 0.78 * scale, 0, 0.35 * scale, 0, 0.35 * scale);
    return s;
  }

  function applyCrumbJitter(geometry, amount = 0.005, seed = 17) {
    const pos = geometry.attributes.position;
    const random = rng(seed);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      if (r < 0.2) continue;
      const angle = Math.atan2(z, x);
      const n =
        amount * Math.cos(angle * 17 + y * 22) +
        amount * 0.6 * Math.sin(angle * 29 - y * 14) +
        (random() - 0.5) * amount * 0.35;
      pos.setX(i, x * (1 + n));
      pos.setZ(i, z * (1 + n));
    }
    geometry.computeVertexNormals();
    return geometry;
  }

  function makeCakeLayerGeometry(shape, radius, h, crumb = true, dome = 0, cutAngle = 0) {
    if (shape === 'Quadrado' || shape === 'Retangular') {
      const w = shape === 'Retangular' ? radius * 2.15 : radius * 1.76;
      const d = shape === 'Retangular' ? radius * 1.48 : radius * 1.76;
      const geo = new THREE.BoxGeometry(w, h, d, 14, 4, 14);
      geo.translate(0, h / 2, 0);
      if (crumb) applyCrumbJitter(geo, 0.0035, 31);
      return geo;
    }
    if (shape === 'Coração') {
      const heart = makeHeartShape(radius * 0.92);
      const geo = new THREE.ExtrudeGeometry(heart, {
        depth: h,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.015,
        bevelSegments: 2,
        curveSegments: 24,
      });
      geo.rotateX(-Math.PI / 2);
      return geo;
    }

    const rBot = shape === 'Cupcake' ? radius * 0.78 : radius;
    const rTop = shape === 'Torta' ? radius * 1.04 : radius;
    const profile = [
      [0, 0],
      [rBot * 0.95, 0],
      [rBot * 0.99, 0.014],
      [rBot, 0.038],
      [rTop, h - 0.028],
      [rTop * 0.98, h - 0.008],
      [rTop * 0.94, h + dome * 0.45],
      [rTop * 0.5, h + dome * 0.88],
      [0, h + dome],
    ];
    const thetaLength = cutAngle > 0 ? Math.PI * 2 - cutAngle : Math.PI * 2;
    const geo = new THREE.LatheGeometry(
      profile.map(([a, b]) => new THREE.Vector2(a, b)),
      64,
      0,
      thetaLength,
    );
    if (crumb) applyCrumbJitter(geo, 0.004, 43);
    return geo;
  }

  function makeFruitGeometry(kind, halved = false) {
    const key = `fruit:${kind}:${halved}`;
    if (geoCache.has(key)) return geoCache.get(key);

    let geo;
    if (kind === 'Morango') {
      const pts = [
        [0, 0],
        [0.42, 0.08],
        [0.64, 0.35],
        [0.58, 0.72],
        [0.34, 1.02],
        [0.12, 1.18],
        [0, 1.22],
      ];
      geo = new THREE.LatheGeometry(
        pts.map(([x, y]) => new THREE.Vector2(x, y)),
        18,
        0,
        halved ? Math.PI : Math.PI * 2,
      );
      applyCrumbJitter(geo, 0.025, 101);
      geo.rotateX(Math.PI);
      geo.translate(0, 1.22, 0);
    } else if (kind === 'Framboesa' || kind === 'Amora') {
      geo = new THREE.SphereGeometry(0.55, 14, 12, 0, halved ? Math.PI : Math.PI * 2);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i),
          y = pos.getY(i),
          z = pos.getZ(i);
        const bump = 1 + 0.14 * Math.sin(x * 16) * Math.cos(y * 16) * Math.sin(z * 16);
        pos.setXYZ(i, x * bump, y * 1.15 * bump, z * bump);
      }
      geo.computeVertexNormals();
      geo.translate(0, 0.58, 0);
    } else if (kind === 'Mirtilo' || kind === 'Cereja' || kind === 'Uva') {
      const sy = kind === 'Uva' ? 1.22 : 0.88;
      geo = new THREE.SphereGeometry(0.48, 16, 12, 0, halved ? Math.PI : Math.PI * 2);
      geo.scale(1, sy, 1);
      geo.translate(0, 0.48 * sy, 0);
    } else if (kind === 'Limão' || kind === 'Kiwi') {
      geo = new THREE.CylinderGeometry(0.75, 0.75, 0.16, 20, 1, false, 0, halved ? Math.PI : Math.PI * 2);
      geo.translate(0, 0.08, 0);
    } else if (kind === 'Pêssego' || kind === 'Manga') {
      geo = new THREE.SphereGeometry(0.65, 16, 12, 0, Math.PI);
      geo.scale(1.1, 0.65, 0.85);
      geo.translate(0, 0.25, 0);
    } else {
      geo = new THREE.SphereGeometry(0.5, 12, 10);
      geo.translate(0, 0.5, 0);
    }

    geoCache.set(key, geo);
    return geo;
  }

  function dispose() {
    for (const g of geoCache.values()) g.dispose();
    geoCache.clear();
  }

  return { getShapeBounds, makeCakeLayerGeometry, makeFruitGeometry, dispose };
}
