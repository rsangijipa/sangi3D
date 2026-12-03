// Geradores geométricos de folhagem de alta fidelidade, flores e frutos por espécie
import * as THREE from 'three';

const geoCache = new Map();

function curveLeafGeometry(geo, { arch = 0.006, cup = 0.0025, twist = 0.003, length = 0.036 } = {}) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, y / length));
    const z = Math.sin(t * Math.PI) * arch - t * t * arch * 0.55 - Math.abs(x) * cup + x * t * twist;
    pos.setZ(i, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function buildPinePairGeometry() {
  // Fascículo de 2 agulhas em V
  const pos = [];
  const norm = [];
  const addNeedle = (tilt) => {
    const w = 0.0022;
    const h = 0.048;
    const dx = Math.sin(tilt) * h;
    const dy = Math.cos(tilt) * h;
    pos.push(
      -w, 0, 0,  w, 0, 0,  dx, dy, 0,
      0, 0, -w,  0, 0, w,  dx, dy, 0
    );
    for (let i = 0; i < 6; i++) norm.push(0, 0.3, 0.95);
  };
  addNeedle(-0.14);
  addNeedle(0.14);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  g.computeVertexNormals();
  return g;
}

function buildPalmateLeafGeometry() {
  // Folha palmada de 5 lóbulos (Acer palmatum) com leve curvatura
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  const lobes = [
    [-0.018, 0.008], [-0.024, 0.016], [-0.010, 0.014],
    [-0.016, 0.032], [-0.004, 0.022], [0, 0.042],
    [0.004, 0.022], [0.016, 0.032], [0.010, 0.014],
    [0.024, 0.016], [0.018, 0.008]
  ];
  for (const [x, y] of lobes) shape.lineTo(x, y);
  shape.closePath();
  const g = new THREE.ShapeGeometry(shape, 3);
  curveLeafGeometry(g, { arch: 0.007, cup: 0.08, twist: 0.14, length: 0.042 });
  g.rotateX(-Math.PI * 0.42);
  return g;
}

function buildScaleFoliageGeometry() {
  // Tufo escamiforme composto de Junípero (3 escamas em leque orgânico)
  const pos = [];
  const addFrond = (ox, oz, tiltX, tiltZ, h, w) => {
    const cx = Math.sin(tiltZ) * h;
    const cy = Math.cos(tiltX) * h;
    const cz = Math.sin(tiltX) * h;
    pos.push(
      ox - w, 0, oz,  ox + w, 0, oz,  ox + cx, cy, oz + cz,
      ox, 0, oz - w,  ox, 0, oz + w,  ox + cx, cy, oz + cz
    );
  };
  addFrond(0, 0, 0.12, 0, 0.028, 0.007);
  addFrond(-0.006, 0.004, 0.35, -0.32, 0.024, 0.006);
  addFrond(0.006, -0.003, -0.25, 0.30, 0.023, 0.006);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function buildOvalLeafGeometry(aspect = 1.0) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.014 * aspect, 0.015, 0, 0.034);
  shape.quadraticCurveTo(-0.014 * aspect, 0.015, 0, 0);
  const g = new THREE.ShapeGeometry(shape, 4);
  curveLeafGeometry(g, { arch: 0.0055, cup: 0.12, twist: 0.12, length: 0.034 });
  g.rotateX(-Math.PI * 0.44);
  return g;
}

function buildGinkgoFanGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(-0.018, 0.026);
  shape.quadraticCurveTo(-0.010, 0.036, -0.001, 0.024);
  shape.lineTo(0.001, 0.024);
  shape.quadraticCurveTo(0.010, 0.036, 0.018, 0.026);
  shape.closePath();
  const g = new THREE.ShapeGeometry(shape, 4);
  curveLeafGeometry(g, { arch: 0.004, cup: 0.09, twist: 0.10, length: 0.036 });
  g.rotateX(-Math.PI * 0.42);
  return g;
}

function buildFlowerBlossomGeometry() {
  // Flor de 5 pétalas com concavidade orgânica (Azaleia / Bougainvillea)
  const shape = new THREE.Shape();
  for (let i = 0; i < 5; i++) {
    const a0 = (i / 5) * Math.PI * 2;
    const a1 = ((i + 0.5) / 5) * Math.PI * 2;
    const a2 = ((i + 1) / 5) * Math.PI * 2;
    if (i === 0) shape.moveTo(Math.cos(a0) * 0.004, Math.sin(a0) * 0.004);
    shape.quadraticCurveTo(
      Math.cos(a1) * 0.024, Math.sin(a1) * 0.024,
      Math.cos(a2) * 0.004, Math.sin(a2) * 0.004
    );
  }
  const g = new THREE.ShapeGeometry(shape, 3);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getY(i));
    pos.setZ(i, (r / 0.024) * 0.005);
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  g.rotateX(-Math.PI * 0.35);
  return g;
}

function buildRacemeGeometry() {
  // Cacho pendente de Glicínia
  const g = new THREE.ConeGeometry(0.018, 0.11, 6);
  g.rotateX(Math.PI);
  g.translate(0, -0.055, 0);
  return g;
}

function buildFruitGeometry() {
  return new THREE.SphereGeometry(0.013, 8, 6);
}

export function getFoliageGeometry(type) {
  if (geoCache.has(type)) return geoCache.get(type);
  let g;
  switch (type) {
    case 'pine_paired': g = buildPinePairGeometry(); break;
    case 'palmate': g = buildPalmateLeafGeometry(); break;
    case 'scale': g = buildScaleFoliageGeometry(); break;
    case 'fan_bilobed': g = buildGinkgoFanGeometry(); break;
    case 'lance_glossy':
    case 'lance_silver': g = buildOvalLeafGeometry(0.68); break;
    case 'flower': g = buildFlowerBlossomGeometry(); break;
    case 'raceme': g = buildRacemeGeometry(); break;
    case 'fruit': g = buildFruitGeometry(); break;
    default: g = buildOvalLeafGeometry(1.0); break;
  }
  geoCache.set(type, g);
  return g;
}

export function disposeFoliageCache() {
  for (const g of geoCache.values()) g.dispose();
  geoCache.clear();
}
