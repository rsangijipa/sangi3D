import * as THREE from 'three';
import { createRoundedBoxGeometry } from './textures.js';
import { fbm2D } from '../core/prng.js';

export function jarInnerRadius(shape, y) {
  if (shape === 'garrafa') {
    if (y < 0.06) return 0.85;
    if (y < 1.55) return 0.96 - Math.pow((y - 0.75) / 1.8, 2) * 0.06;
    if (y < 2.25) {
      const t = (y - 1.55) / 0.7;
      return 0.94 * (1 - t) + 0.36 * t + Math.sin(t * Math.PI) * 0.06;
    }
    return 0.36;
  }
  if (shape === 'cupula') {
    if (y < 0.14) return 1.12;
    if (y < 1.55) return 1.12;
    const t = Math.min(1, (y - 1.55) / 1.1);
    return Math.max(0.06, Math.cos(t * Math.PI * 0.5) * 1.12);
  }
  if (shape === 'cilindro') {
    return 0.98;
  }
  if (shape === 'esfera') {
    const cy = 1.18;
    const r = 1.18;
    const dy = y - cy;
    return Math.max(0.32, Math.sqrt(Math.max(0.04, r * r - dy * dy)));
  }
  if (shape === 'aquario') {
    return 1.05;
  }
  // 'gota'
  if (y < 0.08) return 0.96;
  if (y < 1.05) {
    const t = (y - 0.08) / 0.97;
    return 0.96 + Math.sin(t * Math.PI * 0.75) * 0.28;
  }
  if (y < 2.48) {
    const t = (y - 1.05) / 1.43;
    return 1.16 * (1 - t) + 0.44 * t + Math.sin(t * Math.PI) * 0.1;
  }
  return 0.46;
}

export function jarMouthY(shape) {
  if (shape === 'garrafa') return 2.72;
  if (shape === 'cupula') return 2.66;
  if (shape === 'cilindro') return 2.35;
  if (shape === 'esfera') return 2.15;
  if (shape === 'aquario') return 1.85;
  return 2.6;
}

export function jarMouthRadius(shape) {
  if (shape === 'garrafa') return 0.36;
  if (shape === 'cupula') return 1.14;
  if (shape === 'cilindro') return 0.98;
  if (shape === 'esfera') return 0.68;
  if (shape === 'aquario') return 1.05;
  return 0.46;
}

export function buildJarGeometry(shape, cutaway = false) {
  const wall = 0.042;
  const maxY = jarMouthY(shape);

  if (shape === 'aquario') {
    const w = 2.1;
    const d = 1.45;
    const h = maxY;
    const box = new THREE.BoxGeometry(w, h, d, 2, 2, 2);
    box.translate(0, h * 0.5 + 0.04, 0);
    return box;
  }

  const pts = [];
  const steps = 36;
  const phiLength = cutaway ? Math.PI * 1.28 : Math.PI * 2;
  const phiStart = cutaway ? Math.PI * 0.36 : 0;

  if (shape === 'cupula') {
    for (let i = 0; i <= steps; i++) {
      const y = 0.12 + (i / steps) * (maxY - 0.12);
      const r = jarInnerRadius('cupula', y) + wall;
      pts.push(new THREE.Vector2(Math.max(0.01, r), y));
    }
    pts.push(new THREE.Vector2(0.11, maxY + 0.03));
    pts.push(new THREE.Vector2(0.16, maxY + 0.13));
    pts.push(new THREE.Vector2(0.12, maxY + 0.23));
    pts.push(new THREE.Vector2(0.001, maxY + 0.26));
    return new THREE.LatheGeometry(pts, 44, phiStart, phiLength);
  }

  pts.push(new THREE.Vector2(0.001, 0.008));
  pts.push(new THREE.Vector2(Math.max(0.1, jarInnerRadius(shape, 0.02) - 0.05), 0.008));
  for (let i = 0; i <= steps; i++) {
    const y = 0.04 + (i / steps) * (maxY - 0.04);
    const r = jarInnerRadius(shape, y) + wall;
    pts.push(new THREE.Vector2(r, y));
  }
  const lipR = jarInnerRadius(shape, maxY);
  pts.push(new THREE.Vector2(lipR + wall + 0.03, maxY + 0.03));
  pts.push(new THREE.Vector2(lipR + wall * 0.5, maxY + 0.065));
  pts.push(new THREE.Vector2(lipR, maxY + 0.03));
  for (let i = steps; i >= 0; i--) {
    const y = 0.09 + (i / steps) * (maxY - 0.09);
    const r = jarInnerRadius(shape, y);
    pts.push(new THREE.Vector2(r, y));
  }
  pts.push(new THREE.Vector2(0.001, 0.085));
  return new THREE.LatheGeometry(pts, 44, phiStart, phiLength);
}

export function buildCondensationGeometry(shape, cutaway = false) {
  const maxY = jarMouthY(shape) - 0.14;
  if (shape === 'aquario') {
    const box = new THREE.BoxGeometry(2.02, maxY - 0.45, 1.38);
    box.translate(0, (maxY + 0.45) * 0.5, 0);
    return box;
  }
  const pts = [];
  const startY = 0.55;
  const steps = 20;
  for (let i = 0; i <= steps; i++) {
    const y = startY + (i / steps) * (maxY - startY);
    const r = Math.max(0.08, jarInnerRadius(shape, y) - 0.018);
    pts.push(new THREE.Vector2(r, y));
  }
  const phiLength = cutaway ? Math.PI * 1.28 : Math.PI * 2;
  const phiStart = cutaway ? Math.PI * 0.36 : 0;
  return new THREE.LatheGeometry(pts, 36, phiStart, phiLength);
}

export function createDecorMesh(type, materials) {
  const g = new THREE.Group();
  if (type === 'cogumelo') {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.052, 0.16, 16), materials.ceramicStemMat);
    stem.position.y = 0.08;
    stem.castShadow = true;
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
      materials.ceramicCapMat
    );
    cap.position.y = 0.135;
    cap.scale.set(1, 0.85, 1);
    cap.castShadow = true;
    g.add(stem, cap);
  } else if (type === 'tronco') {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.18, 0.04, 0),
      new THREE.Vector3(0, 0.07, 0.03),
      new THREE.Vector3(0.18, 0.05, -0.02)
    ]);
    const log = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.048, 8, false), materials.barkMat);
    log.castShadow = true;
    g.add(log);
  } else if (type === 'casca') {
    const bark = new THREE.Mesh(createRoundedBoxGeometry(0.26, 0.04, 0.16, 0.012, 2), materials.barkMat);
    bark.position.y = 0.025;
    bark.rotation.z = 0.12;
    bark.castShadow = true;
    g.add(bark);
  } else if (type === 'folha_seca') {
    const leafMat = new THREE.MeshStandardMaterial({ color: '#9E6E3B', roughness: 0.82, side: THREE.DoubleSide });
    for (let i = 0; i < 3; i++) {
      const leaf = new THREE.Mesh(new THREE.CircleGeometry(0.075, 7), leafMat);
      leaf.rotation.set(-Math.PI * 0.45 + i * 0.12, i * 1.9, 0);
      leaf.position.set((i - 1) * 0.05, 0.018 + i * 0.005, (i % 2) * 0.04);
      g.add(leaf);
    }
  } else if (type === 'ponte') {
    for (let i = -3; i <= 3; i++) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.022, 0.22), materials.woodPropMat);
      plank.position.set(i * 0.065, 0.05 + Math.cos(i * 0.35) * 0.045, 0);
      plank.rotation.z = -i * 0.07;
      plank.castShadow = true;
      g.add(plank);
    }
  } else if (type === 'quartzo') {
    const matQ = new THREE.MeshPhysicalMaterial({
      color: '#F4F1EC',
      roughness: 0.18,
      transmission: 0.35,
      ior: 1.54,
      clearcoat: 0.6
    });
    for (let i = 0; i < 3; i++) {
      const crystal = new THREE.Mesh(new THREE.ConeGeometry(0.036 - i * 0.006, 0.18 - i * 0.03, 6), matQ);
      crystal.position.set((i - 1) * 0.035, 0.08, (i % 2) * 0.025);
      crystal.rotation.set((i - 1) * 0.22, i * 0.9, (i - 1) * 0.25);
      crystal.castShadow = true;
      g.add(crystal);
    }
  } else if (type === 'pedra_vulcanica') {
    const geo = new THREE.IcosahedronGeometry(0.11, 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      const n = fbm2D(vx * 8 + 3, vz * 8 + 7, 3);
      p.setXYZ(i, vx * (0.85 + n * 0.45), vy * (0.65 + n * 0.35), vz * (0.85 + n * 0.45));
    }
    geo.computeVertexNormals();
    const rock = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#3E3535', roughness: 0.95 }));
    rock.position.y = 0.055;
    rock.castShadow = true;
    g.add(rock);
  } else {
    // Sculpted organic river stone with subtle mineral variation
    const geo = new THREE.DodecahedronGeometry(0.115, 2);
    const p = geo.attributes.position;
    const colors = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      const n = fbm2D(vx * 7 + 1.4, vz * 7 + 4.2, 3);
      p.setXYZ(i, vx * (1.18 + n * 0.18), vy * (0.54 + n * 0.14), vz * (0.92 + n * 0.16));
      c.setRGB(0.54 + n * 0.1, 0.52 + n * 0.1, 0.48 + n * 0.08);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const stone = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.03 })
    );
    stone.position.y = 0.045;
    stone.castShadow = true;
    stone.receiveShadow = true;
    g.add(stone);
  }
  return g;
}

/**
 * Builds the botanical atelier backdrop: wooden wall shelf, potted plants,
 * spare vessels, and workbench props.
 */
export function buildAtelierBackgroundProps(scene, materials) {
  const shelfGroup = new THREE.Group();
  shelfGroup.name = 'prateleira_atelie';
  shelfGroup.position.set(-2.6, 2.65, -3.42);

  const plank = new THREE.Mesh(createRoundedBoxGeometry(3.4, 0.1, 0.55, 0.02, 2), materials.woodPropMat);
  plank.castShadow = true;
  plank.receiveShadow = true;
  shelfGroup.add(plank);

  // Small terracotta pots on shelf
  const potMat = new THREE.MeshStandardMaterial({ color: '#B8683E', roughness: 0.82 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#4A7C44', roughness: 0.65 });
  [-1.1, 0.2, 1.15].forEach((px, idx) => {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.1, 0.22, 16), potMat);
    pot.position.set(px, 0.16, 0);
    pot.castShadow = true;
    shelfGroup.add(pot);

    const foliage = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16 + idx * 0.02, 1), leafMat);
    foliage.position.set(px, 0.34, 0);
    foliage.castShadow = true;
    shelfGroup.add(foliage);
  });

  scene.add(shelfGroup);
}
