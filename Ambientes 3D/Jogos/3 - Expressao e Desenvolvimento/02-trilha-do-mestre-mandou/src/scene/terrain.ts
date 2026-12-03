/** Deterministic forest floor, river basin and undergrowth for the trail. */
import * as THREE from 'three';

const SEED = 0x5a17c9;
function hash(x: number, z: number, salt = 0): number {
  let n = (Math.imul(Math.floor(x * 127.1 + salt), 374761393) ^ Math.imul(Math.floor(z * 311.7 - salt), 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function noise(x: number, z: number): number {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  return THREE.MathUtils.lerp(
    THREE.MathUtils.lerp(hash(ix, iz, SEED), hash(ix + 1, iz, SEED), sx),
    THREE.MathUtils.lerp(hash(ix, iz + 1, SEED), hash(ix + 1, iz + 1, SEED), sx), sz
  ) * 2 - 1;
}
function fbm(x: number, z: number): number {
  return noise(x * 0.11, z * 0.11) * 0.58 + noise(x * 0.29 + 7, z * 0.29 - 3) * 0.28 + noise(x * 0.72 - 4, z * 0.72 + 9) * 0.14;
}
function smoothMask(distance: number, radius: number): number {
  const t = THREE.MathUtils.clamp(1 - distance / radius, 0, 1);
  return t * t * (3 - 2 * t);
}
export function getRiverCenter(z: number): number { return Math.sin(z * 0.12) * 5 - 2; }

/** Shared analytic terrain height; visual mesh and avatar use the same profile. */
export function getTerrainHeightAt(x: number, z: number): number {
  const riverDist = Math.abs(x - getRiverCenter(z));
  const hills = Math.max(0, Math.sin(x * 0.08) * Math.cos(z * 0.08) * 1.55 + Math.cos(x * 0.15 + 1) * Math.sin(z * 0.12) * 0.78);
  const base = hills + fbm(x, z) * 0.3;
  const bell = smoothMask(Math.hypot(x - 14, z + 6), 7) * 3.2;
  const cabin = smoothMask(Math.hypot(x + 14, z - 10), 8) * 3.8;
  const bankBlend = THREE.MathUtils.clamp((riverDist - 3.8) / 3.7, 0, 1);
  const smoothBank = bankBlend * bankBlend * (3 - 2 * bankBlend);
  const basin = -1.2 + Math.min(1, riverDist / 5) ** 2 * 1.2;
  return THREE.MathUtils.lerp(basin, base + bell + cabin, smoothBank);
}

function makeFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#555842'; ctx.fillRect(0, 0, 512, 512);
  let seed = SEED;
  const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 4200; i++) {
    const x = rand() * 512, y = rand() * 512;
    const r = 0.5 + rand() * 3.6;
    const colors = ['rgba(182,151,103,.20)', 'rgba(37,66,43,.24)', 'rgba(211,190,140,.12)', 'rgba(104,119,73,.20)'];
    ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
    ctx.beginPath(); ctx.ellipse(x, y, r * 1.7, r * 0.7, rand() * Math.PI, 0, Math.PI * 2); ctx.fill();
  }
  for (let i = 0; i < 120; i++) {
    const x = rand() * 512, y = rand() * 512;
    ctx.strokeStyle = `rgba(75,48,31,${0.08 + rand() * 0.13})`;
    ctx.lineWidth = 1 + rand() * 2;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + rand() * 10, y + 4, x + rand() * 24, y + rand() * 9); ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(7, 7);
  texture.anisotropy = 4;
  return texture;
}

export function createForestTerrain() {
  const group = new THREE.Group();
  group.name = 'terreno_florestal';
  const width = 64, depth = 64, segments = 144;
  const geo = new THREE.PlaneGeometry(width, depth, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const grass = new THREE.Color(0x657448), dry = new THREE.Color(0x8c704d), wet = new THREE.Color(0x46574c), path = new THREE.Color(0x866342), moss = new THREE.Color(0x526a42);
  const color = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const y = getTerrainHeightAt(x, z);
    pos.setY(i, y);
    const riverDist = Math.abs(x - getRiverCenter(z));
    const pathDist = Math.abs(x - (Math.sin(z * 0.075) * 8 + 4));
    const wetness = 1 - THREE.MathUtils.clamp((riverDist - 4) / 9, 0, 1);
    const pathMask = 1 - THREE.MathUtils.clamp(pathDist / 2.5, 0, 1);
    const shade = noise(x * 0.38, z * 0.38) * 0.07;
    color.copy(grass).lerp(dry, THREE.MathUtils.clamp((y - 1.4) * 0.1 + 0.18, 0, 0.5));
    color.lerp(moss, wetness * 0.52).lerp(wet, wetness * 0.45).lerp(path, pathMask * 0.76);
    color.multiplyScalar(0.92 + shade);
    colors[i * 3] = color.r; colors[i * 3 + 1] = color.g; colors[i * 3 + 2] = color.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const groundMat = new THREE.MeshStandardMaterial({ map: makeFloorTexture(), vertexColors: true, roughness: 0.96, metalness: 0 });
  const terrainMesh = new THREE.Mesh(geo, groundMat);
  terrainMesh.name = 'chao_floresta';
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Rounded, partly buried river stones with stable, non-circular placement.
  const pebbleGeo = new THREE.DodecahedronGeometry(0.32, 1);
  pebbleGeo.scale(1.3, 0.62, 0.92);
  const stoneMats = [0x777a6f, 0x8b8574, 0x656d66].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.82 }));
  const pebbleBatches = stoneMats.map((mat, index) => {
    const mesh = new THREE.InstancedMesh(pebbleGeo, mat, 42);
    mesh.name = index === 0 ? 'seixos_riacho' : `seixos_riacho_${index}`;
    mesh.receiveShadow = true; mesh.castShadow = true;
    return mesh;
  });
  const dummy = new THREE.Object3D();
  let placed = 0;
  for (let i = 0; i < 126; i++) {
    const z = -30 + hash(i, 3, SEED) * 60;
    const x = getRiverCenter(z) + (hash(i, 9, SEED) - 0.5) * 9.8;
    const scale = 0.45 + hash(i, 7, SEED) * 1.25;
    dummy.position.set(x, -0.86 + hash(i, 1, SEED) * 0.17, z);
    dummy.rotation.set(hash(i, 2, SEED) * 0.35, hash(i, 5, SEED) * Math.PI, hash(i, 6, SEED) * 0.25);
    dummy.scale.set(scale, scale * (0.56 + hash(i, 8, SEED) * 0.35), scale * (0.78 + hash(i, 4, SEED) * 0.45));
    dummy.updateMatrix();
    pebbleBatches[i % pebbleBatches.length].setMatrixAt(Math.floor(i / pebbleBatches.length), dummy.matrix);
    placed++;
  }
  for (const batch of pebbleBatches) { batch.count = Math.ceil(placed / pebbleBatches.length); batch.instanceMatrix.needsUpdate = true; group.add(batch); }

  // Low fern/grass clusters add a close scale layer without individual draw calls.
  const bladeGeo = new THREE.BufferGeometry();
  const verts: number[] = [], indices: number[] = [];
  for (let b = 0; b < 3; b++) {
    const start = verts.length / 3;
    const lean = (b - 1) * 0.13;
    verts.push(0, 0, 0, lean - 0.045, 0.18 + (b % 2) * 0.05, 0, lean + 0.045, 0.2 + (b % 2) * 0.05, 0);
    indices.push(start, start + 1, start + 2);
  }
  bladeGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  bladeGeo.setIndex(indices); bladeGeo.computeVertexNormals();
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x829454, roughness: 0.9, side: THREE.DoubleSide, vertexColors: false });
  const undergrowth = new THREE.InstancedMesh(bladeGeo, leafMat, 480);
  undergrowth.name = 'vegetacao_sub-bosque';
  undergrowth.castShadow = false;
  let plantCount = 0;
  for (let i = 0; i < 480; i++) {
    const x = -30 + hash(i, 11, SEED) * 60;
    const z = -30 + hash(i, 13, SEED) * 60;
    const riverDist = Math.abs(x - getRiverCenter(z));
    const pathDist = Math.abs(x - (Math.sin(z * 0.075) * 8 + 4));
    if (riverDist < 5.5 || pathDist < 1.8 || Math.hypot(x - 14, z + 6) < 3.4 || Math.hypot(x + 14, z - 10) < 3.7) continue;
    const y = getTerrainHeightAt(x, z);
    dummy.position.set(x, y + 0.015, z);
    dummy.rotation.set(0, hash(i, 17, SEED) * Math.PI * 2, (hash(i, 19, SEED) - 0.5) * 0.18);
    const s = 0.55 + hash(i, 23, SEED) * 1.25;
    dummy.scale.set(s, s * (0.65 + hash(i, 29, SEED) * 0.6), s);
    dummy.updateMatrix(); undergrowth.setMatrixAt(plantCount++, dummy.matrix);
  }
  undergrowth.count = plantCount; undergrowth.instanceMatrix.needsUpdate = true;
  group.add(undergrowth);
  return { group, terrainMesh };
}
