import * as THREE from 'three';
import { ResolvedQuality, SCENE_SEED } from '../data/nestData';
import { createRng } from './seed';

export interface SceneEffectsHandle {
  group: THREE.Group;
  update: (
    time: number,
    beamOpacity: number,
    beamDir: THREE.Vector3,
    reducedMotion: boolean,
  ) => void;
  dispose: () => void;
}

export function createSceneEffects(quality: ResolvedQuality): SceneEffectsHandle {
  const group = new THREE.Group();
  group.name = 'effects';
  group.userData.noAO = true;

  // 1. Volumetric light shaft cone with near-camera & distance attenuation
  const beamGeo = new THREE.CylinderGeometry(3.5, 13.5, 42, 28, 1, true);
  beamGeo.translate(0, -18, 0);

  const beamMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uColor: { value: new THREE.Color('#ffd38a') },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        if (uOpacity <= 0.002) discard;
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        // Edge softness (dot product fades silhouettes)
        float edge = pow(abs(dot(normalize(vNormalW), viewDir)), 1.65);
        // Distance fade along cone length
        float along = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
        // Fade near camera so entering the shaft never causes a white veil
        float camDist = length(cameraPosition - vWorldPos);
        float nearFade = smoothstep(3.5, 11.5, camDist);
        // Subtle animated atmospheric streaks
        float streak = 0.72 + 0.28 * noise(vec2(vUv.x * 10.0 + uTime * 0.06, vUv.y * 2.5));
        float alpha = uOpacity * edge * along * nearFade * streak * 0.42;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.position.set(10, 22, 6);
  beamMesh.userData.noAO = true;
  beamMesh.castShadow = false;
  beamMesh.receiveShadow = false;
  group.add(beamMesh);

  // 2. Floating pollen / forest dust motes (GPU animated)
  const moteCount = quality === 'baixa' ? 45 : quality === 'media' ? 95 : 140;
  const rng = createRng(SCENE_SEED + 3100);
  const positions = new Float32Array(moteCount * 3);
  const seeds = new Float32Array(moteCount);

  for (let i = 0; i < moteCount; i++) {
    positions[i * 3] = (rng() - 0.5) * 26;
    positions[i * 3 + 1] = 2.0 + rng() * 22;
    positions[i * 3 + 2] = (rng() - 0.5) * 26;
    seeds[i] = rng() * Math.PI * 2;
  }

  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

  const moteMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0.35 },
      uPixelRatio: { value: 1.0 },
    },
    vertexShader: `
      attribute float aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vec3 pos = position;
        pos.x += sin(uTime * 0.25 + aSeed) * 0.45;
        pos.y += cos(uTime * 0.18 + aSeed * 1.3) * 0.35;
        pos.z += sin(uTime * 0.22 + aSeed * 0.7) * 0.45;
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        float camDist = length(mvPos.xyz);
        vAlpha = smoothstep(2.0, 6.0, camDist) * smoothstep(38.0, 14.0, camDist);
        gl_PointSize = clamp((18.0 * uPixelRatio) / max(1.0, -mvPos.z), 1.5, 6.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uIntensity;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float r = length(c);
        if (r > 0.5) discard;
        float soft = smoothstep(0.5, 0.05, r);
        gl_FragColor = vec4(1.0, 0.88, 0.62, soft * vAlpha * uIntensity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const motes = new THREE.Points(moteGeo, moteMat);
  motes.userData.noAO = true;
  group.add(motes);

  const _up = new THREE.Vector3(0, 1, 0);
  const _dir = new THREE.Vector3();
  const _quat = new THREE.Quaternion();

  return {
    group,
    update: (time, beamOpacity, beamDir, reducedMotion) => {
      const t = reducedMotion ? 0 : time;
      beamMat.uniforms.uTime.value = t;
      beamMat.uniforms.uOpacity.value = beamOpacity;
      beamMesh.visible = beamOpacity > 0.005;

      _dir.copy(beamDir).normalize();
      _quat.setFromUnitVectors(_up, _dir);
      beamMesh.quaternion.copy(_quat);
      beamMesh.position.copy(_dir).multiplyScalar(22).add(new THREE.Vector3(0, 11, 0));

      moteMat.uniforms.uTime.value = t;
      moteMat.uniforms.uIntensity.value = 0.12 + beamOpacity * 1.4;
    },
    dispose: () => {
      beamGeo.dispose();
      beamMat.dispose();
      moteGeo.dispose();
      moteMat.dispose();
    },
  };
}
