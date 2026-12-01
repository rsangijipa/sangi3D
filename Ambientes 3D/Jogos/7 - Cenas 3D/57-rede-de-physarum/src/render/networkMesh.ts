import * as THREE from 'three';
import type { QualityProfile } from '../core/quality';
import type { GEdge, PhysarumNetwork } from '../sim/network';

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const SMOOTH = (t: number) => t * t * (3 - 2 * t);

/** Curva do vaso: quadrática de Bézier com desvio lateral (a veia serpenteia). */
function curvePoint(edge: GEdge, u: number, out: THREE.Vector3): THREE.Vector3 {
  const mx = (edge.startX + edge.endX) * 0.5;
  const mz = (edge.startZ + edge.endZ) * 0.5;
  const ctrlX = mx + -edge.dirZ * edge.arc * edge.length;
  const ctrlZ = mz + edge.dirX * edge.arc * edge.length;
  const inv = 1 - u;
  out.set(
    inv * inv * edge.startX + 2 * inv * u * ctrlX + u * u * edge.endX,
    0.0035,
    inv * inv * edge.startZ + 2 * inv * u * ctrlZ + u * u * edge.endZ,
  );
  return out;
}

/**
 * Injeta no material a pulsação lenta, o brilho da mucilagem e as bandas de
 * fluxo interno que correm ao longo do vaso na direção do transporte.
 */
function patchSlimeMaterial(material: THREE.Material, uniforms: Record<string, THREE.IUniform>): void {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aGlow;
        attribute float aFlow;
        attribute float aParam;
        uniform float uTime;
        varying float vGlow;
        varying float vFlow;
        varying float vParam;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vGlow = aGlow;
        vFlow = aFlow;
        vParam = aParam;
        float wobble = sin(uTime * 1.05 + aParam * 6.5) * 0.0011 * (0.35 + aGlow);
        transformed += objectNormal * wobble;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uFlowStrength;
        uniform float uGlowGain;
        uniform float uBandFreq;
        uniform float uFlowSpeed;
        uniform vec3 uFlowColor;
        uniform vec3 uBaseGlow;
        varying float vGlow;
        varying float vFlow;
        varying float vParam;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float strength = clamp(vGlow, 0.0, 1.0);
        totalEmissiveRadiance += uBaseGlow * strength * uGlowGain;
        float dir = vFlow >= 0.0 ? 1.0 : -1.0;
        float bandCoord = vParam * uBandFreq - uTime * uFlowSpeed * dir;
        float band = fract(bandCoord);
        float pulse = smoothstep(0.0, 0.16, band) * smoothstep(0.58, 0.2, band);
        totalEmissiveRadiance += uFlowColor * pulse * strength * uFlowStrength * step(0.001, abs(vFlow));`,
      );
  };
  material.customProgramCacheKey = () => 'physarum-slime';
}

export interface NetworkMeshBuild {
  group: THREE.Group;
  tubes: THREE.Mesh;
  blobs: THREE.InstancedMesh;
  rebuild(network: PhysarumNetwork): void;
  update(time: number, flowVisible: boolean, pulse: number): void;
  dispose(): void;
}

/**
 * Representação visual da rede: tubos de geometria mesclada (um draw call)
 * mais blobs de junção instanciados. O raio de cada tubo acompanha o fluxo
 * da simulação, e as cores variam entre o âmbar carregado e o oliva opaco.
 */
export function buildNetworkMesh(profile: QualityProfile): NetworkMeshBuild {
  const group = new THREE.Group();
  const maxVerts = profile.maxEdges * (profile.tubeSamples + 1) * profile.tubeRing;
  const positions = new Float32Array(maxVerts * 3);
  const normals = new Float32Array(maxVerts * 3);
  const uvs = new Float32Array(maxVerts * 2);
  const colors = new Float32Array(maxVerts * 3);
  const glow = new Float32Array(maxVerts);
  const flow = new Float32Array(maxVerts);
  const param = new Float32Array(maxVerts);
  const indices = new Uint32Array(maxVerts * 6);

  const geometry = new THREE.BufferGeometry();
  const aPosition = new THREE.BufferAttribute(positions, 3);
  const aNormal = new THREE.BufferAttribute(normals, 3);
  const aUv = new THREE.BufferAttribute(uvs, 2);
  const aColor = new THREE.BufferAttribute(colors, 3);
  const aGlow = new THREE.BufferAttribute(glow, 1);
  const aFlow = new THREE.BufferAttribute(flow, 1);
  const aParam = new THREE.BufferAttribute(param, 1);
  aPosition.setUsage(THREE.DynamicDrawUsage);
  aNormal.setUsage(THREE.DynamicDrawUsage);
  aUv.setUsage(THREE.DynamicDrawUsage);
  aColor.setUsage(THREE.DynamicDrawUsage);
  aGlow.setUsage(THREE.DynamicDrawUsage);
  aFlow.setUsage(THREE.DynamicDrawUsage);
  aParam.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', aPosition);
  geometry.setAttribute('normal', aNormal);
  geometry.setAttribute('uv', aUv);
  geometry.setAttribute('color', aColor);
  geometry.setAttribute('aGlow', aGlow);
  geometry.setAttribute('aFlow', aFlow);
  geometry.setAttribute('aParam', aParam);
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.setDrawRange(0, 0);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 2.2);

  const uniforms: Record<string, THREE.IUniform> = {
    uTime: { value: 0 },
    uFlowStrength: { value: 0.35 },
    uGlowGain: { value: 0.55 },
    uBandFreq: { value: 2.1 },
    uFlowSpeed: { value: 0.42 },
    uFlowColor: { value: new THREE.Color(0xffd27a) },
    uBaseGlow: { value: new THREE.Color(0x8a5f16) },
  };

  const tubeMaterial = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.36,
    metalness: 0,
    clearcoat: 0.45,
    clearcoatRoughness: 0.35,
    envMapIntensity: 0.75,
  });
  patchSlimeMaterial(tubeMaterial, uniforms);

  const tubes = new THREE.Mesh(geometry, tubeMaterial);
  tubes.castShadow = true;
  tubes.receiveShadow = true;
  tubes.frustumCulled = false;
  group.add(tubes);

  // --- blobs de junção ---------------------------------------------------
  const blobGeometry = new THREE.SphereGeometry(1, profile.name === 'desktop' ? 12 : 8, profile.name === 'desktop' ? 9 : 6);
  const blobColors = new Float32Array(blobGeometry.attributes.position.count * 3).fill(1);
  blobGeometry.setAttribute('color', new THREE.BufferAttribute(blobColors, 3));
  const blobGlow = new THREE.InstancedBufferAttribute(new Float32Array(profile.maxNodes), 1);
  blobGlow.setUsage(THREE.DynamicDrawUsage);
  blobGeometry.setAttribute('aGlow', blobGlow);

  const blobMaterial = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    color: 0xd8b45c,
    roughness: 0.34,
    metalness: 0,
    clearcoat: 0.5,
    clearcoatRoughness: 0.3,
    envMapIntensity: 0.8,
  });
  patchSlimeMaterial(blobMaterial, uniforms);

  const blobs = new THREE.InstancedMesh(blobGeometry, blobMaterial, profile.maxNodes);
  blobs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  blobs.castShadow = true;
  blobs.receiveShadow = true;
  blobs.frustumCulled = false;
  blobs.count = 0;
  group.add(blobs);

  const dummy = new THREE.Object3D();
  const p = new THREE.Vector3();
  const pNext = new THREE.Vector3();
  const pPrev = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const up2 = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const normalVec = new THREE.Vector3();
  const warm = new THREE.Color(0xe8bd52);
  const dull = new THREE.Color(0x3b3a22);
  const hot = new THREE.Color(0xfbe6a4);
  const tmpColor = new THREE.Color();

  const rebuild = (network: PhysarumNetwork) => {
    let vertex = 0;
    let index = 0;
    const ring = profile.tubeRing;
    const samples = profile.tubeSamples;

    for (const edge of network.edges) {
      if (edge.radius <= 0.0009) continue;
      const uEnd = edge.state === 'growing' ? clamp(edge.progress / edge.length, 0.04, 1) : 1;
      const baseVertex = vertex;
      const flux = clamp(Math.abs(edge.flux) / 0.32, 0, 1);
      const thickness = clamp((edge.radius - 0.004) / 0.02, 0, 1);
      const heat = clamp(flux * 0.75 + thickness * 0.45, 0, 1);
      let arcLength = 0;
      let prevX = 0;
      let prevZ = 0;

      for (let s = 0; s <= samples; s++) {
        const t = s / samples;
        const u = uEnd * t;
        curvePoint(edge, u, p);
        curvePoint(edge, Math.min(1, u + 0.02), pNext);
        curvePoint(edge, Math.max(0, u - 0.02), pPrev);
        tangent.subVectors(pNext, pPrev);
        if (tangent.lengthSq() < 1e-9) tangent.set(1, 0, 0);
        tangent.normalize();
        side.crossVectors(tangent, up);
        if (side.lengthSq() < 1e-9) side.set(0, 0, 1);
        side.normalize();
        up2.crossVectors(side, tangent).normalize();

        // perfil do vaso: mais grosso no meio, afilado na ponta em crescimento
        let radius = edge.radius * (0.82 + 0.18 * Math.sin(Math.PI * Math.min(1, uEnd * t)));
        if (edge.state === 'growing') {
          const tipFactor = 1 - 0.72 * SMOOTH(clamp((t - 0.68) / 0.32, 0, 1));
          radius *= tipFactor;
        }
        if (s > 0) arcLength += Math.hypot(p.x - prevX, p.z - prevZ);
        prevX = p.x;
        prevZ = p.z;

        tmpColor.copy(dull).lerp(warm, heat);
        if (heat > 0.72) tmpColor.lerp(hot, (heat - 0.72) / 0.28 * 0.55);

        for (let r = 0; r < ring; r++) {
          const angle = (r / ring) * Math.PI * 2;
          const cos = Math.cos(angle);
          const sin = Math.sin(angle);
          offset.copy(side).multiplyScalar(cos).addScaledVector(up2, sin);
          normalVec.copy(offset).normalize();
          const vi = vertex * 3;
          positions[vi] = p.x + offset.x * radius;
          positions[vi + 1] = p.y + offset.y * radius;
          positions[vi + 2] = p.z + offset.z * radius;
          normals[vi] = normalVec.x;
          normals[vi + 1] = normalVec.y;
          normals[vi + 2] = normalVec.z;
          const ui = vertex * 2;
          uvs[ui] = r / ring;
          uvs[ui + 1] = arcLength;
          colors[vi] = tmpColor.r;
          colors[vi + 1] = tmpColor.g;
          colors[vi + 2] = tmpColor.b;
          glow[vertex] = heat * 0.85 + 0.12;
          flow[vertex] = edge.flowDir * (edge.state === 'growing' ? 0.4 : 1);
          param[vertex] = arcLength;
          vertex++;
        }
      }

      for (let s = 0; s < samples; s++) {
        for (let r = 0; r < ring; r++) {
          const rNext = (r + 1) % ring;
          const a = baseVertex + s * ring + r;
          const b = baseVertex + s * ring + rNext;
          const c = baseVertex + (s + 1) * ring + r;
          const d = baseVertex + (s + 1) * ring + rNext;
          indices[index++] = a;
          indices[index++] = c;
          indices[index++] = b;
          indices[index++] = b;
          indices[index++] = c;
          indices[index++] = d;
        }
      }
    }

    geometry.setDrawRange(0, index);
    const range = vertex;
    for (const attribute of [aPosition, aNormal, aUv, aColor, aGlow, aFlow, aParam]) {
      attribute.clearUpdateRanges();
    }
    aPosition.addUpdateRange(0, range * 3);
    aNormal.addUpdateRange(0, range * 3);
    aUv.addUpdateRange(0, range * 2);
    aColor.addUpdateRange(0, range * 3);
    aGlow.addUpdateRange(0, range);
    aFlow.addUpdateRange(0, range);
    aParam.addUpdateRange(0, range);
    aPosition.needsUpdate = true;
    aNormal.needsUpdate = true;
    aUv.needsUpdate = true;
    aColor.needsUpdate = true;
    aGlow.needsUpdate = true;
    aFlow.needsUpdate = true;
    aParam.needsUpdate = true;
    geometry.index!.needsUpdate = true;

    // blobs das junções
    let count = 0;
    const glowArray = blobGlow.array as Float32Array;
    for (const node of network.nodes) {
      if (!node.alive || node.food || count >= profile.maxNodes) continue;
      const radius = Math.max(0.004, node.radius);
      dummy.position.set(node.x, 0.0035 + radius * 0.35, node.z);
      dummy.scale.set(radius, radius * 0.62, radius);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      blobs.setMatrixAt(count, dummy.matrix);
      glowArray[count] = clamp(node.p * 0.9 + 0.08, 0, 1);
      count++;
    }
    blobs.count = count;
    blobs.instanceMatrix.needsUpdate = true;
    blobGlow.needsUpdate = true;
  };

  const update = (time: number, flowVisible: boolean, pulse: number) => {
    uniforms.uTime.value = time;
    uniforms.uGlowGain.value = 0.44 + pulse * 0.22;
    uniforms.uFlowStrength.value += ((flowVisible ? 1.15 : 0.22) - uniforms.uFlowStrength.value) * 0.08;
  };

  const dispose = () => {
    geometry.dispose();
    tubeMaterial.dispose();
    blobGeometry.dispose();
    blobMaterial.dispose();
  };

  return { group, tubes, blobs, rebuild, update, dispose };
}
