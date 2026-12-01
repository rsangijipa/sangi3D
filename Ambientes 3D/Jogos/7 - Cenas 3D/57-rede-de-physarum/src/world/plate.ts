import * as THREE from 'three';
import type { QualityProfile } from '../core/quality';
import { createPlateTextures, ValueNoise } from '../core/textures';
import { PLATE } from '../sim/network';

function roundedRectShape(width: number, depth: number, radius: number): THREE.Shape {
  const w = width / 2;
  const d = depth / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-w + radius, -d);
  shape.lineTo(w - radius, -d);
  shape.quadraticCurveTo(w, -d, w, -d + radius);
  shape.lineTo(w, d - radius);
  shape.quadraticCurveTo(w, d, w - radius, d);
  shape.lineTo(-w + radius, d);
  shape.quadraticCurveTo(-w, d, -w, d - radius);
  shape.lineTo(-w, -d + radius);
  shape.quadraticCurveTo(-w, -d, -w + radius, -d);
  return shape;
}

/** Geometria irregular (grão achatado) com deslocamento por ruído. */
function grainGeometry(detail: number, seed: number): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(1, detail);
  const noise = new ValueNoise(seed);
  const position = geometry.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    const n = noise.fbm(v.x * 2.4 + seed, v.z * 2.4 - seed, 3) - 0.5;
    const n2 = noise.fbm(v.y * 4.1 - seed, v.x * 4.1 + seed, 2) - 0.5;
    v.multiplyScalar(1 + n * 0.42 + n2 * 0.18);
    v.y *= 0.62;
    position.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export interface PlateBuild {
  group: THREE.Group;
  slab: THREE.Mesh;
  update(time: number): void;
}

/**
 * A placa: laje de rocha escura e úmida, com borda chanfrada, película de água,
 * gotas de condensação e detritos organ Spread sobre a superfície.
 */
export function buildPlate(profile: QualityProfile): PlateBuild {
  const group = new THREE.Group();
  const textures = createPlateTextures(profile.name === 'desktop' ? 512 : 256, 7);
  for (const tex of [textures.color, textures.roughness, textures.normal]) {
    tex.repeat.set(1.7, 1.2);
  }

  const shape = roundedRectShape(PLATE.halfX * 2, PLATE.halfZ * 2, 0.085);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: PLATE.thickness,
    bevelEnabled: true,
    bevelThickness: 0.009,
    bevelSize: 0.011,
    bevelOffset: 0,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, -PLATE.thickness, 0);
  geometry.computeVertexNormals();

  const material = new THREE.MeshPhysicalMaterial({
    map: textures.color,
    roughnessMap: textures.roughness,
    normalMap: textures.normal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 1,
    metalness: 0,
    clearcoat: 0.62,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.85,
  });

  const slab = new THREE.Mesh(geometry, material);
  slab.receiveShadow = true;
  slab.castShadow = true;
  group.add(slab);

  // --- mesa / fundo ------------------------------------------------------
  const tableGeometry = new THREE.CircleGeometry(7, 48);
  const tableMaterial = new THREE.MeshStandardMaterial({
    color: 0x080a09,
    roughness: 0.92,
    metalness: 0,
    envMapIntensity: 0.35,
  });
  const table = new THREE.Mesh(tableGeometry, tableMaterial);
  table.rotation.x = -Math.PI / 2;
  table.position.y = -PLATE.thickness - 0.035;
  table.receiveShadow = true;
  group.add(table);

  // --- gotas de condensação ---------------------------------------------
  const noise = new ValueNoise(31);
  const dropletGeometry = new THREE.SphereGeometry(1, 10, 7);
  const dropletMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xa9c0ae,
    roughness: 0.04,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    transparent: true,
    opacity: 0.42,
    envMapIntensity: 2.1,
    depthWrite: false,
  });
  const droplets = new THREE.InstancedMesh(dropletGeometry, dropletMaterial, profile.droplets);
  droplets.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const dummy = new THREE.Object3D();
  const dropletData: { x: number; z: number; s: number; h: number }[] = [];
  for (let i = 0; i < profile.droplets; i++) {
    // distribuição enviesada para o primeiro plano (borda inferior do quadro)
    const bias = Math.pow(noise.fbm(i * 0.37, 4.2, 2), 1.6);
    const x = (noise.fbm(i * 1.13, 9.7, 2) - 0.5) * PLATE.halfX * 2.05;
    const z = (noise.fbm(i * 0.91, 21.4, 2) - 0.5) * PLATE.halfZ * 2.05;
    const s = 0.0035 + bias * 0.012;
    dropletData.push({ x, z, s, h: 0.6 });
    dummy.position.set(x, s * 0.36, z);
    dummy.scale.set(s, s * 0.42, s * (0.85 + 0.3 * noise.at(i, 3)));
    dummy.rotation.set(0, noise.at(i, 7) * Math.PI, 0);
    dummy.updateMatrix();
    droplets.setMatrixAt(i, dummy.matrix);
  }
  droplets.instanceMatrix.needsUpdate = true;
  droplets.renderOrder = 2;
  group.add(droplets);

  // --- detritos orgânicos (flocos de aveia, cacos de casca) ---------------
  const flakeGeometry = grainGeometry(0, 91);
  const flakeMaterial = new THREE.MeshStandardMaterial({
    color: 0x6a5b41,
    roughness: 0.86,
    metalness: 0,
    envMapIntensity: 0.6,
  });
  const flakes = new THREE.InstancedMesh(flakeGeometry, flakeMaterial, profile.flakes);
  for (let i = 0; i < profile.flakes; i++) {
    const x = (noise.fbm(i * 2.11, 13.3, 2) - 0.5) * PLATE.halfX * 1.94;
    const z = (noise.fbm(i * 1.77, 31.8, 2) - 0.5) * PLATE.halfZ * 1.9;
    const s = 0.006 + noise.at(i * 3.3, 5.5) * 0.011;
    dummy.position.set(x, s * 0.32, z);
    dummy.scale.set(s, s * 0.45, s * (0.7 + 0.5 * noise.at(i, 11)));
    dummy.rotation.set(noise.at(i, 2) * 0.4, noise.at(i, 6) * Math.PI * 2, noise.at(i, 8) * 0.4);
    dummy.updateMatrix();
    flakes.setMatrixAt(i, dummy.matrix);
  }
  flakes.instanceMatrix.needsUpdate = true;
  flakes.castShadow = true;
  flakes.receiveShadow = true;
  group.add(flakes);

  // --- pontos de musgo / biofilme ---------------------------------------
  const mossGeometry = new THREE.SphereGeometry(1, 6, 4);
  const mossMaterial = new THREE.MeshStandardMaterial({
    color: 0x35422a,
    roughness: 0.95,
    metalness: 0,
  });
  const mossCount = Math.round(profile.flakes * 0.9);
  const moss = new THREE.InstancedMesh(mossGeometry, mossMaterial, mossCount);
  for (let i = 0; i < mossCount; i++) {
    const x = (noise.fbm(i * 3.31, 41.2, 2) - 0.5) * PLATE.halfX * 1.96;
    const z = (noise.fbm(i * 2.71, 51.9, 2) - 0.5) * PLATE.halfZ * 1.92;
    const s = 0.004 + noise.at(i * 5.1, 17.2) * 0.009;
    dummy.position.set(x, s * 0.3, z);
    dummy.scale.set(s, s * 0.42, s);
    dummy.rotation.set(0, noise.at(i, 9) * Math.PI, 0);
    dummy.updateMatrix();
    moss.setMatrixAt(i, dummy.matrix);
  }
  moss.instanceMatrix.needsUpdate = true;
  moss.castShadow = true;
  group.add(moss);

  const update = (time: number) => {
    // respiração lenta da película de água: as gotas pulsam quase imperceptivelmente
    const breath = 1 + Math.sin(time * 0.6) * 0.012;
    for (let i = 0; i < dropletData.length; i++) {
      const d = dropletData[i];
      dummy.position.set(d.x, d.s * 0.36 * breath, d.z);
      dummy.scale.set(d.s * breath, d.s * 0.42 * breath, d.s * 0.95);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      droplets.setMatrixAt(i, dummy.matrix);
    }
    droplets.instanceMatrix.needsUpdate = true;
  };

  return { group, slab, update };
}
