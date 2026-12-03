// Complexo botânico 3D integrado: Oficina, Viveiro, Estufa, Lago, Bambuzal, Tokonoma, Cerâmica e Casa de Chá
import * as THREE from 'three';
import { rng, TAU } from '../sim/rng.js';
import { getProceduralTexture, getProceduralBumpTexture } from './textures.js';

export const CAMERA_PRESETS = {
  orbit: { label: 'Geral', pos: [3.0, 2.7, 5.6], target: [0, 1.85, 0] },
  close: { label: 'Close', pos: [1.45, 2.35, 2.6], target: [0, 1.95, 0] },
  macro: { label: 'Macro', pos: [0.65, 2.05, 1.25], target: [0, 1.85, 0] },
  trunk: { label: 'Tronco/Nebari', pos: [0.85, 1.65, 1.45], target: [0, 1.50, 0] },
  roots: { label: 'Raízes', pos: [0.95, 1.42, 1.55], target: [0, 1.25, 0] },
  top: { label: 'Superior', pos: [0.05, 4.1, 0.45], target: [0, 1.65, 0] },
  nursery: { label: 'Viveiro', pos: [-2.8, 2.6, 4.2], target: [-4.2, 1.5, -0.5] },
  greenhouse: { label: 'Estufa', pos: [-3.2, 2.8, 3.0], target: [-6.0, 1.6, -2.5] },
  pond: { label: 'Lago & Jardim', pos: [1.5, 2.7, 3.8], target: [4.2, 0.5, -1.2] },
  tokonoma: { label: 'Tokonoma', pos: [3.2, 2.3, 2.8], target: [5.4, 1.6, -2.2] },
  ceramics: { label: 'Ateliê Cerâmica', pos: [-1.8, 2.5, 4.5], target: [-4.5, 1.3, 2.2] },
  teahouse: { label: 'Casa de Chá', pos: [0.5, 3.2, 6.2], target: [3.5, 1.8, -5.8] }
};

export function buildBotanicalComplex(scene) {
  const env = new THREE.Group();
  scene.add(env);

  const woodTex = getProceduralTexture('wood', '#a47c54', 12);
  const darkWoodTex = getProceduralTexture('wood', '#69553f', 7);
  const stoneTex = getProceduralTexture('stone', '#9fa198', 88);
  const microBump = getProceduralBumpTexture(31);

  const wood = new THREE.MeshStandardMaterial({ color: 0xe5c59f, roughness: 0.78, map: woodTex, bumpMap: microBump, bumpScale: 0.008 });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x8e775c, roughness: 0.86, map: darkWoodTex, bumpMap: microBump, bumpScale: 0.008 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x9b9d90, roughness: 0.94, map: stoneTex, bumpMap: microBump, bumpScale: 0.015 });
  const gravelMat = new THREE.MeshStandardMaterial({ color: 0xbdb7a8, roughness: 0.98, map: stoneTex });
  gravelMat.map.repeat.set(36, 36);
  const bambooMat = new THREE.MeshStandardMaterial({ color: 0x76894f, roughness: 0.72 });
  const plasterMat = new THREE.MeshStandardMaterial({ color: 0xd8ceb8, roughness: 0.96, map: stoneTex });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff0e8, roughness: 0.12, transmission: 0.65, transparent: true, opacity: 0.42
  });
  const tileMat = new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.85 });

  function add(geo, mat, pos, parent = env, shadow = true) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    m.castShadow = shadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  const box = (p, x, y, z, a, b, c, m, sh = true) => add(new THREE.BoxGeometry(a, b, c), m, [x, y, z], p, sh);
  const cyl = (p, x, y, z, rt, rb, h, m, seg = 18) => add(new THREE.CylinderGeometry(rt, rb, h, seg), m, [x, y, z], p);

  // Chão do complexo
  const ground = add(new THREE.PlaneGeometry(52, 52), gravelMat, [0, 0, 0], env, false);
  ground.rotation.x = -Math.PI / 2;

  // 1. Oficina Principal: Bancada e Mesa Giratória
  const bench = new THREE.Group();
  env.add(bench);
  for (let i = 0; i < 5; i++) box(bench, 0, 1.0, -0.48 + i * 0.24, 3.25, 0.11, 0.233, wood);
  for (const x of [-1.36, 1.36]) {
    for (const z of [-0.48, 0.48]) box(bench, x, 0.5, z, 0.13, 1, 0.13, darkWood);
  }
  for (const z of [-0.5, 0.5]) box(bench, 0, 0.78, z, 2.9, 0.10, 0.12, darkWood);
  for (const x of [-1.36, 1.36]) box(bench, x, 0.33, 0, 0.10, 0.09, 1.05, darkWood);

  // Mesa giratória sob o vaso
  const turntable = cyl(env, 0, 1.062, 0, 0.56, 0.58, 0.024, darkWood, 36);

  // Painel Shoji ao fundo da bancada
  box(env, 0, 0.16, -3.1, 11.5, 0.32, 0.55, stone);
  box(env, 0, 1.35, -3.2, 11.5, 2.1, 0.16, plasterMat, false);
  for (let x = -5; x <= 5; x += 1) {
    box(env, x, 1.43, -3.08, 0.075, 2.22, 0.12, darkWood);
  }
  for (const y of [0.45, 1.03, 1.73, 2.43]) box(env, 0, y, -3.04, 11.5, 0.075, 0.13, darkWood);
  box(env, 0, 2.55, -3.18, 11.5, 0.12, 0.54, darkWood);

  // 2. Viveiro Principal (bancadas laterais com bonsais e prateleira de vasos)
  const nursery = new THREE.Group();
  nursery.position.set(-4.4, 0, -0.4);
  env.add(nursery);
  box(nursery, 0, 0.85, 0, 2.6, 0.09, 0.9, wood);
  for (const x of [-1.1, 1.1]) for (const z of [-0.35, 0.35]) box(nursery, x, 0.42, z, 0.1, 0.84, 0.1, darkWood);
  const potColors = [0x6e8a77, 0x9e6249, 0x3d3933, 0x344c63];
  const padTones = [0x3b5d2b, 0x4b7034, 0x2f4d22, 0x527739];
  const padGeo = new THREE.DodecahedronGeometry(0.11, 1);
  for (let i = 0; i < 4; i++) {
    const bx = -0.9 + i * 0.6;
    const potMat = new THREE.MeshPhysicalMaterial({ color: potColors[i], roughness: 0.42, clearcoat: 0.35, bumpMap: microBump, bumpScale: 0.006 });
    cyl(nursery, bx, 0.97, 0, 0.18, 0.14, 0.14, potMat, 20);
    const trunk = cyl(nursery, bx, 1.16, 0, 0.018, 0.036, 0.28, darkWood, 10);
    trunk.rotation.z = (i % 2 ? 1 : -1) * 0.14;
    const leafMat = new THREE.MeshStandardMaterial({ color: padTones[i], roughness: 0.86, bumpMap: microBump, bumpScale: 0.012 });
    for (let p = 0; p < 3; p++) {
      const pad = add(padGeo, leafMat, [bx + (p - 1) * 0.10, 1.28 + p * 0.06, (p % 2 ? 0.04 : -0.04)], nursery);
      pad.scale.set(1.25 - p * 0.15, 0.48, 1.15 - p * 0.12);
      pad.rotation.set(0.08 * (p - 1), p * 1.1, 0.1 * (i % 2 ? 1 : -1));
    }
  }

  // 3. Estufa de Propagação (esquerda-fundo)
  const greenhouse = new THREE.Group();
  greenhouse.position.set(-6.0, 0, -3.4);
  env.add(greenhouse);
  box(greenhouse, 0, 0.18, 0, 3.2, 0.36, 2.4, stone);
  for (const x of [-1.5, 0, 1.5]) for (const z of [-1.1, 1.1]) box(greenhouse, x, 1.2, z, 0.09, 2.0, 0.09, darkWood);
  box(greenhouse, 0, 1.3, 0, 3.05, 1.9, 2.25, glassMat, false);
  const ghRoof = add(new THREE.ConeGeometry(2.3, 0.85, 4), glassMat, [0, 2.65, 0], greenhouse, false);
  ghRoof.rotation.y = Math.PI / 4;
  // Bandejas de mudas dentro da estufa
  box(greenhouse, 0, 0.85, 0, 2.2, 0.08, 1.0, wood);
  for (let i = 0; i < 6; i++) {
    cyl(greenhouse, -0.8 + i * 0.32, 0.96, 0, 0.04, 0.03, 0.10, new THREE.MeshStandardMaterial({ color: 0x8b5a3c }), 8);
    add(new THREE.ConeGeometry(0.05, 0.12, 5), new THREE.MeshStandardMaterial({ color: 0x5c8a3e }), [-0.8 + i * 0.32, 1.07, 0], greenhouse);
  }

  // 4. Jardim Japonês, Lago Ornamental e Lanterna de Pedra
  const pond = new THREE.Group();
  pond.position.set(4.3, 0.02, -1.1);
  env.add(pond);
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x355c5e, roughness: 0.08, metalness: 0.1, clearcoat: 0.9, clearcoatRoughness: 0.08, transparent: true, opacity: 0.86
  });
  const pondWater = add(new THREE.CircleGeometry(1.75, 40), waterMat, [0, 0.015, 0], pond, false);
  pondWater.rotation.x = -Math.PI / 2;
  const rS = rng(303);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU;
    const rad = 1.72 + (rS() - 0.5) * 0.18;
    const rock = add(new THREE.DodecahedronGeometry(0.18 + rS() * 0.14, 1), stone, [Math.cos(a) * rad, 0.06, Math.sin(a) * rad], pond);
    rock.scale.set(1.2, 0.65, 1.0);
  }
  // Caminho de pedras
  for (let i = 0; i < 9; i++) {
    const st = add(new THREE.CylinderGeometry(0.28, 0.30, 0.06, 8), stone, [-2.4 + Math.sin(i * 0.7) * 0.25, 0.03, -1.6 + i * 0.62], env);
    st.scale.set(1.2, 1, 0.85);
  }

  // Lanterna de pedra com luz noturna
  const lx = 2.35, lz = -1.25;
  cyl(env, lx, 0.12, lz, 0.27, 0.30, 0.24, stone, 8);
  cyl(env, lx, 0.43, lz, 0.095, 0.13, 0.45, stone, 8);
  box(env, lx, 0.71, lz, 0.38, 0.12, 0.38, stone);
  for (const x of [-0.12, 0.12]) for (const z of [-0.12, 0.12]) box(env, lx + x, 0.88, lz + z, 0.065, 0.25, 0.065, stone);
  const roof = cyl(env, lx, 1.08, lz, 0.03, 0.32, 0.19, stone, 4);
  roof.rotation.y = Math.PI / 4;
  add(new THREE.IcosahedronGeometry(0.07, 1), stone, [lx, 1.22, lz], env);
  const lanternLight = new THREE.PointLight(0xffb454, 0, 5.5);
  lanternLight.position.set(lx, 0.88, lz);
  env.add(lanternLight);

  // 5. Galeria Tokonoma (direita)
  const tokonoma = new THREE.Group();
  tokonoma.position.set(5.6, 0, -2.6);
  env.add(tokonoma);
  box(tokonoma, 0, 0.25, 0, 2.4, 0.5, 1.4, darkWood);
  box(tokonoma, 0, 1.45, -0.65, 2.4, 2.4, 0.12, plasterMat, false);
  box(tokonoma, 0, 1.65, -0.57, 0.55, 1.35, 0.02, new THREE.MeshStandardMaterial({ color: 0xf4efe2, roughness: 0.9 }), false);
  box(tokonoma, 0, 2.68, 0, 2.6, 0.12, 1.6, tileMat);

  // 6. Ateliê de Cerâmica (esquerda frente)
  const ceramics = new THREE.Group();
  ceramics.position.set(-4.6, 0, 2.3);
  env.add(ceramics);
  box(ceramics, 0, 0.75, 0, 1.6, 0.08, 0.85, wood);
  for (const x of [-0.65, 0.65]) for (const z of [-0.32, 0.32]) box(ceramics, x, 0.37, z, 0.09, 0.74, 0.09, darkWood);
  cyl(ceramics, -0.35, 0.82, 0, 0.22, 0.22, 0.04, stone, 24);
  cyl(ceramics, 0.35, 0.87, 0.1, 0.14, 0.10, 0.14, new THREE.MeshStandardMaterial({ color: 0x9e6249 }), 16);

  // 7. Casa de Chá ao fundo
  const teahouse = new THREE.Group();
  teahouse.position.set(3.4, 0, -6.2);
  env.add(teahouse);
  box(teahouse, 0, 0.2, 0, 3.8, 0.4, 2.8, darkWood);
  for (const x of [-1.7, 1.7]) for (const z of [-1.2, 1.2]) box(teahouse, x, 1.4, z, 0.14, 2.2, 0.14, darkWood);
  box(teahouse, 0, 1.3, -1.25, 3.6, 2.0, 0.12, plasterMat, false);
  const thRoof = add(new THREE.ConeGeometry(2.9, 1.1, 4), tileMat, [0, 2.95, 0], teahouse);
  thRoof.rotation.y = Math.PI / 4;

  // 8. Bambuzal e Seixos
  const rPebbles = rng(92);
  const pebbles = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), stone, 900);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 900; i++) {
    dummy.position.set((rPebbles() - 0.5) * 14, 0.012, (rPebbles() - 0.5) * 10);
    dummy.scale.set(0.02 + rPebbles() * 0.035, 0.009 + rPebbles() * 0.01, 0.02 + rPebbles() * 0.035);
    dummy.rotation.set(0, rPebbles() * TAU, 0);
    dummy.updateMatrix();
    pebbles.setMatrixAt(i, dummy.matrix);
    pebbles.setColorAt(i, new THREE.Color().setHSL(0.12, 0.08, 0.40 + rPebbles() * 0.28));
  }
  pebbles.receiveShadow = true;
  env.add(pebbles);

  const bambooLeaves = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), new THREE.MeshStandardMaterial({ color: 0x768f56 }), 500);
  let bi = 0;
  const rB = rng(105);
  for (let i = 0; i < 16; i++) {
    const x = (i < 8 ? -3.4 : 3.5) + (rB() - 0.5) * 1.1;
    const z = -2.3 + rB() * 0.5;
    const h = 2.3 + rB() * 1.4;
    cyl(env, x, h / 2, z, 0.018, 0.028, h, bambooMat, 8);
    for (let j = 0; j < 6; j++) {
      cyl(env, x, (j + 1) * h / 7, z, 0.03, 0.03, 0.015, darkWood, 8);
      for (let k = 0; k < 4; k++) {
        dummy.position.set(x + (rB() - 0.5) * 0.75, (j + 1) * h / 7 + 0.1 + rB() * 0.2, z + (rB() - 0.5) * 0.65);
        dummy.scale.set(0.07 + rB() * 0.10, 0.012, 0.025);
        dummy.rotation.set(rB(), rB() * TAU, rB());
        dummy.updateMatrix();
        bambooLeaves.setMatrixAt(bi++, dummy.matrix);
      }
    }
  }
  bambooLeaves.count = bi;
  env.add(bambooLeaves);

  return {
    env,
    turntable,
    lanternLight,
    pondWater,
    update(timeSec) {
      // Ondulação sutil no lago ornamental
      pondWater.position.y = 0.015 + Math.sin(timeSec * 1.4) * 0.002;
    }
  };
}
