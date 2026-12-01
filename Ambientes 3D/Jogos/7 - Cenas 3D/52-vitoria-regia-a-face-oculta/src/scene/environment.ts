import * as THREE from 'three';
import { createRng } from './prng';
import { LightPresetConfig, QualityTier, SCENE_SEED } from '../data/botanicalData';

export interface EnvironmentController {
  group: THREE.Group;
  skyMesh: THREE.Mesh;
  applyLighting: (
    skyTop: THREE.Color,
    skyHorizon: THREE.Color,
    skyGlow: THREE.Color,
    sunDir: THREE.Vector3
  ) => void;
  generatePmrem: (renderer: THREE.WebGLRenderer) => THREE.Texture;
  update: (elapsed: number, reducedMotion: boolean) => void;
  dispose: () => void;
}

/**
 * Builds the layered várzea/igapó atmospheric backdrop:
 * - Procedural sky dome with horizon glow and submerged dark-water reflection below y = 0
 * - Distant silhouetted igapó tree trunks & canopy clusters (InstancedMesh)
 * - Subtle GPU drifting pollen/mist motes (userData.noAO = true)
 * - PMREM environment map generated directly from the scene's own sky/canopy dome
 */
export function buildVarzeaEnvironment(quality: QualityTier): EnvironmentController {
  const rng = createRng(SCENE_SEED + 2026);
  const group = new THREE.Group();
  group.name = 'varzea_environment';

  // 1. Procedural Sky + Submerged Depth Sphere
  const skyGeo = new THREE.SphereGeometry(28, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uSkyTop: { value: new THREE.Color('#24352f') },
      uSkyHorizon: { value: new THREE.Color('#42554c') },
      uSkyGlow: { value: new THREE.Color('#78897e') },
      uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSkyTop;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSkyGlow;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        if (dir.y >= -0.02) {
          float h = smoothstep(-0.02, 0.58, dir.y);
          vec3 col = mix(uSkyHorizon, uSkyTop, h);
          float sunAmt = max(dot(dir, uSunDir), 0.0);
          col += uSkyGlow * pow(sunAmt, 5.0) * 0.42;
          col += uSkyGlow * pow(sunAmt, 42.0) * 0.55;
          gl_FragColor = vec4(col, 1.0);
        } else {
          // Deep tannin underwater background gradient
          float depthT = smoothstep(-0.02, -0.55, dir.y);
          vec3 shallow = uSkyHorizon * 0.14;
          vec3 deep = vec3(0.015, 0.028, 0.022);
          gl_FragColor = vec4(mix(shallow, deep, depthT), 1.0);
        }
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.userData.noAO = true;
  group.add(skyMesh);

  // 2. Distant Layered Igapó Forest Silhouettes (out at r = 7.5..14m so they never compete)
  const trunkGeo = new THREE.CylinderGeometry(0.11, 0.24, 5.2, 7);
  trunkGeo.translate(0, 1.5, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#19241e'),
    roughness: 0.94,
    metalness: 0.0,
  });

  const trunkCount = quality === 'baixa' ? 14 : 26;
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trunkCount);
  trunks.userData.noAO = true;

  const canopyGeo = new THREE.IcosahedronGeometry(1.15, 1);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#203126'),
    roughness: 0.95,
    metalness: 0.0,
  });
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, trunkCount);
  canopies.userData.noAO = true;

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();

  for (let i = 0; i < trunkCount; i++) {
    // Keep foreground camera sector mostly open for clean museum framing
    const angle = (i / trunkCount) * Math.PI * 2 + (rng() - 0.5) * 0.18;
    const dist = 7.6 + rng() * 5.2;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const hScale = 0.75 + rng() * 0.9;
    const rScale = 0.65 + rng() * 0.85;

    dummy.position.set(x, -0.5, z);
    dummy.rotation.set((rng() - 0.5) * 0.08, rng() * Math.PI * 2, (rng() - 0.5) * 0.08);
    dummy.scale.set(rScale, hScale, rScale);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, 3.3 * hScale, z);
    dummy.scale.set(1.2 + rng() * 1.1, 0.75 + rng() * 0.55, 1.2 + rng() * 1.1);
    dummy.updateMatrix();
    canopies.setMatrixAt(i, dummy.matrix);

    cTmp.setHSL(0.36 + (rng() - 0.5) * 0.06, 0.22, 0.14 + rng() * 0.08);
    canopies.setColorAt(i, cTmp);
  }
  trunks.instanceMatrix.needsUpdate = true;
  trunks.computeBoundingSphere();
  canopies.instanceMatrix.needsUpdate = true;
  if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
  canopies.computeBoundingSphere();
  group.add(trunks);
  group.add(canopies);

  // 3. Subtle GPU Atmospheric Motes / Submerged Suspended Silt (✦)
  const moteCount = quality === 'alta' ? 120 : quality === 'media' ? 75 : 36;
  const motePositions = new Float32Array(moteCount * 3);
  const motePhases = new Float32Array(moteCount);

  for (let i = 0; i < moteCount; i++) {
    const rad = 0.3 + rng() * 2.4;
    const ang = rng() * Math.PI * 2;
    motePositions[i * 3] = Math.cos(ang) * rad;
    // Half above water (air mist/pollen), half below water (suspended organic particles)
    motePositions[i * 3 + 1] = i % 2 === 0 ? 0.08 + rng() * 0.85 : -0.08 - rng() * 1.1;
    motePositions[i * 3 + 2] = Math.sin(ang) * rad;
    motePhases[i] = rng() * Math.PI * 2;
  }

  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  moteGeo.setAttribute('aPhase', new THREE.BufferAttribute(motePhases, 1));

  const moteMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uReducedMotion: { value: 0 },
      uColor: { value: new THREE.Color('#d8d4b8') },
    },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      uniform float uTime;
      uniform float uReducedMotion;
      varying float vAlpha;

      void main() {
        vec3 pos = position;
        float t = uTime * (1.0 - uReducedMotion * 0.9);
        pos.x += sin(t * 0.35 + aPhase) * 0.04;
        pos.y += cos(t * 0.25 + aPhase * 1.7) * 0.025;
        pos.z += sin(t * 0.3 + aPhase * 2.3) * 0.04;

        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        float distFade = smoothstep(4.5, 1.2, -mv.z);
        float nearFade = smoothstep(0.18, 0.5, -mv.z);
        vAlpha = distFade * nearFade * (0.28 + 0.16 * sin(t * 1.1 + aPhase));

        gl_PointSize = clamp(24.0 / max(-mv.z, 0.2), 1.5, 6.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        float soft = smoothstep(0.5, 0.05, d);
        gl_FragColor = vec4(uColor, soft * vAlpha);
      }
    `,
  });

  const motes = new THREE.Points(moteGeo, moteMat);
  motes.userData.noAO = true;
  group.add(motes);

  // PMREM Scene constructed directly from our sky + subtle canopy bounce
  const pmremScene = new THREE.Scene();
  const pmremSkyGeo = new THREE.SphereGeometry(10, 24, 16);
  const pmremSkyMesh = new THREE.Mesh(pmremSkyGeo, skyMat);
  pmremScene.add(pmremSkyMesh);

  const applyLighting = (
    skyTop: THREE.Color,
    skyHorizon: THREE.Color,
    skyGlow: THREE.Color,
    sunDir: THREE.Vector3
  ) => {
    skyMat.uniforms.uSkyTop.value.copy(skyTop);
    skyMat.uniforms.uSkyHorizon.value.copy(skyHorizon);
    skyMat.uniforms.uSkyGlow.value.copy(skyGlow);
    skyMat.uniforms.uSunDir.value.copy(sunDir).normalize();
    moteMat.uniforms.uColor.value.copy(skyGlow).lerp(new THREE.Color('#ffffff'), 0.45);
  };

  const generatePmrem = (renderer: THREE.WebGLRenderer): THREE.Texture => {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileCubemapShader();
    const rt = pmrem.fromScene(pmremScene, 0.04);
    pmrem.dispose();
    return rt.texture;
  };

  const update = (elapsed: number, reducedMotion: boolean) => {
    moteMat.uniforms.uTime.value = elapsed;
    moteMat.uniforms.uReducedMotion.value = reducedMotion ? 1.0 : 0.0;
  };

  const dispose = () => {
    skyGeo.dispose();
    skyMat.dispose();
    trunkGeo.dispose();
    trunkMat.dispose();
    canopyGeo.dispose();
    canopyMat.dispose();
    moteGeo.dispose();
    moteMat.dispose();
    pmremSkyGeo.dispose();
  };

  return {
    group,
    skyMesh,
    applyLighting,
    generatePmrem,
    update,
    dispose,
  };
}

export function getPresetColorSet(preset: LightPresetConfig) {
  return {
    sunDir: new THREE.Vector3(...preset.sunDirection).normalize(),
    sunColor: new THREE.Color(preset.sunColor),
    hemiSky: new THREE.Color(preset.hemiSky),
    hemiGround: new THREE.Color(preset.hemiGround),
    rimColor: new THREE.Color(preset.rimColor),
    skyTop: new THREE.Color(preset.skyTop),
    skyHorizon: new THREE.Color(preset.skyHorizon),
    skyGlow: new THREE.Color(preset.skyGlow),
    fogColor: new THREE.Color(preset.fogColor),
    waterTint: new THREE.Color(preset.waterSurfaceTint),
  };
}
