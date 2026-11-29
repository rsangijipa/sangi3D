import * as THREE from 'three';
import { ParticleDensity } from './types';

export interface AtmosphericEffectsRig {
  setDensity: (density: ParticleDensity) => void;
  emitVaporBurst: (worldPos: THREE.Vector3, count: number, colorHex?: string, spread?: number) => void;
  update: (elapsed: number, dt: number, reducedMotion: boolean, isNight: number) => void;
  dispose: () => void;
}

/**
 * GPU floating dust/dewdrop/firefly motes + interactive cloud vapor puff bursts.
 * All particles carry userData.noAO = true and never cast shadows.
 */
export function createAtmosphericEffects(
  scene: THREE.Scene,
  vaporTexture: THREE.Texture
): AtmosphericEffectsRig {
  const disposables: { dispose: () => void }[] = [];

  // --- 1. GPU SUNLIT DUST MOTES & FIREFLIES ---
  const maxMotes = 220;
  const motePositions = new Float32Array(maxMotes * 3);
  const moteSeeds = new Float32Array(maxMotes * 3);

  for (let i = 0; i < maxMotes; i++) {
    const r = 1.5 + Math.random() * 14.5;
    const a = Math.random() * Math.PI * 2;
    motePositions[i * 3] = Math.cos(a) * r;
    motePositions[i * 3 + 1] = 0.6 + Math.random() * 7.8;
    motePositions[i * 3 + 2] = Math.sin(a) * r - 1.5;

    moteSeeds[i * 3] = Math.random() * Math.PI * 2;
    moteSeeds[i * 3 + 1] = 0.4 + Math.random() * 0.9; // size
    moteSeeds[i * 3 + 2] = 0.25 + Math.random() * 0.75; // speed
  }

  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeeds, 3));

  const moteMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uMotion: { value: 1 },
      uNight: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
    },
    vertexShader: `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uMotion;
      uniform float uPixelRatio;
      varying float vAlpha;
      varying float vWarmth;

      void main() {
        vec3 p = position;
        float t = uTime * aSeed.z * uMotion;
        p.x += sin(t * 0.45 + aSeed.x) * 0.65;
        p.y += sin(t * 0.35 + aSeed.x * 1.7) * 0.45;
        p.z += cos(t * 0.4 + aSeed.x * 0.8) * 0.55;

        // Subtle gleam inside central sunbeam region
        float inShaft = exp(-dot(p.xz - vec2(0.0, -2.5), p.xz - vec2(0.0, -2.5)) / 48.0);
        float pulse = 0.55 + 0.45 * sin(uTime * 1.3 * aSeed.z + aSeed.x * 3.0);
        vAlpha = (0.18 + 0.55 * inShaft) * pulse;
        vWarmth = fract(aSeed.x * 1.37);

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((24.0 * aSeed.y * uPixelRatio) / max(-mv.z, 1.0), 2.0, 14.0);
      }
    `,
    fragmentShader: `
      uniform float uNight;
      varying float vAlpha;
      varying float vWarmth;

      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float r = length(c);
        if (r > 0.5) discard;
        float soft = pow(1.0 - r * 2.0, 2.2);

        vec3 dayCol = mix(vec3(1.0, 0.98, 0.92), vec3(0.92, 0.96, 1.0), vWarmth);
        vec3 nightCol = mix(vec3(1.0, 0.84, 0.46), vec3(0.76, 0.90, 1.0), vWarmth);
        vec3 col = mix(dayCol, nightCol, uNight);

        gl_FragColor = vec4(col, soft * vAlpha * (0.55 + uNight * 0.45));
      }
    `,
  });

  const motePoints = new THREE.Points(moteGeo, moteMat);
  motePoints.frustumCulled = false;
  motePoints.userData.noAO = true;
  scene.add(motePoints);
  disposables.push(moteGeo, moteMat);

  // --- 2. INTERACTIVE CLOUD VAPOR PUFF POOL ---
  const maxVapor = 140;
  const vPositions = new Float32Array(maxVapor * 3);
  const vVelocities = new Float32Array(maxVapor * 3);
  const vColors = new Float32Array(maxVapor * 3);
  const vLife = new Float32Array(maxVapor); // 0 = dead, 0..1 active
  const vMaxLife = new Float32Array(maxVapor);
  const vSizes = new Float32Array(maxVapor);
  const vAlpha = new Float32Array(maxVapor);

  for (let i = 0; i < maxVapor; i++) {
    vPositions[i * 3 + 1] = -999;
    vSizes[i] = 1;
    vAlpha[i] = 0;
  }

  const vaporGeo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(vPositions, 3);
  const colAttr = new THREE.BufferAttribute(vColors, 3);
  const sizeAttr = new THREE.BufferAttribute(vSizes, 1);
  const alphaAttr = new THREE.BufferAttribute(vAlpha, 1);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  sizeAttr.setUsage(THREE.DynamicDrawUsage);
  alphaAttr.setUsage(THREE.DynamicDrawUsage);

  vaporGeo.setAttribute('position', posAttr);
  vaporGeo.setAttribute('aColor', colAttr);
  vaporGeo.setAttribute('aSize', sizeAttr);
  vaporGeo.setAttribute('aAlpha', alphaAttr);

  const vaporMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uMap: { value: vaporTexture },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
    },
    vertexShader: `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aAlpha;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vColor = aColor;
        vAlpha = aAlpha;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((130.0 * aSize * uPixelRatio) / max(-mv.z, 1.0), 4.0, 96.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        if (vAlpha <= 0.004) discard;
        vec4 tex = texture2D(uMap, gl_PointCoord);
        gl_FragColor = vec4(vColor, tex.a * vAlpha);
      }
    `,
  });

  const vaporPoints = new THREE.Points(vaporGeo, vaporMat);
  vaporPoints.frustumCulled = false;
  vaporPoints.userData.noAO = true;
  vaporPoints.renderOrder = 4;
  scene.add(vaporPoints);
  disposables.push(vaporGeo, vaporMat);

  let vaporCursor = 0;
  let densityScale = 1.0;
  const tempCol = new THREE.Color();

  const setDensity = (density: ParticleDensity) => {
    if (density === 'normal') {
      densityScale = 1.0;
      moteGeo.setDrawRange(0, maxMotes);
    } else if (density === 'reduzidas') {
      densityScale = 0.5;
      moteGeo.setDrawRange(0, Math.floor(maxMotes * 0.45));
    } else {
      densityScale = 0.25;
      moteGeo.setDrawRange(0, Math.floor(maxMotes * 0.14));
    }
  };

  const emitVaporBurst = (
    worldPos: THREE.Vector3,
    count: number,
    colorHex = '#ffffff',
    spread = 0.85
  ) => {
    const actualCount = Math.max(1, Math.round(count * densityScale));
    tempCol.set(colorHex);

    for (let i = 0; i < actualCount; i++) {
      const idx = vaporCursor;
      vaporCursor = (vaporCursor + 1) % maxVapor;

      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.35) * Math.PI;
      const r = Math.random() * spread * 0.5;

      vPositions[idx * 3] = worldPos.x + Math.cos(theta) * Math.cos(phi) * r;
      vPositions[idx * 3 + 1] = worldPos.y + Math.sin(phi) * r * 0.65;
      vPositions[idx * 3 + 2] = worldPos.z + Math.sin(theta) * Math.cos(phi) * r;

      const spd = 0.35 + Math.random() * 0.75;
      vVelocities[idx * 3] = Math.cos(theta) * spd * spread;
      vVelocities[idx * 3 + 1] = (0.28 + Math.random() * 0.5) * spread;
      vVelocities[idx * 3 + 2] = Math.sin(theta) * spd * spread;

      vColors[idx * 3] = tempCol.r;
      vColors[idx * 3 + 1] = tempCol.g;
      vColors[idx * 3 + 2] = tempCol.b;

      vMaxLife[idx] = 0.85 + Math.random() * 0.65;
      vLife[idx] = vMaxLife[idx];
      vSizes[idx] = 0.65 + Math.random() * 0.75;
      vAlpha[idx] = 0.0;
    }
  };

  const update = (elapsed: number, dt: number, reducedMotion: boolean, isNight: number) => {
    moteMat.uniforms.uTime.value = elapsed;
    moteMat.uniforms.uMotion.value = reducedMotion ? 0.12 : 1.0;
    moteMat.uniforms.uNight.value = isNight;

    let anyAlive = false;
    const damp = Math.exp(-2.2 * dt);

    for (let i = 0; i < maxVapor; i++) {
      if (vLife[i] > 0) {
        anyAlive = true;
        vLife[i] -= dt;
        if (vLife[i] <= 0) {
          vLife[i] = 0;
          vAlpha[i] = 0;
          vPositions[i * 3 + 1] = -999;
        } else {
          const progress = 1 - vLife[i] / vMaxLife[i];
          vVelocities[i * 3] *= damp;
          vVelocities[i * 3 + 1] = vVelocities[i * 3 + 1] * damp + 0.08 * dt;
          vVelocities[i * 3 + 2] *= damp;

          vPositions[i * 3] += vVelocities[i * 3] * dt;
          vPositions[i * 3 + 1] += vVelocities[i * 3 + 1] * dt;
          vPositions[i * 3 + 2] += vVelocities[i * 3 + 2] * dt;

          // Smooth fade in and gentle dissolve out
          const fadeIn = Math.min(1, progress * 4.5);
          const fadeOut = 1 - progress;
          vAlpha[i] = fadeIn * fadeOut * fadeOut * 0.58;
          vSizes[i] += dt * 0.48;
        }
      }
    }

    if (anyAlive) {
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      sizeAttr.needsUpdate = true;
      alphaAttr.needsUpdate = true;
    }
  };

  const dispose = () => {
    disposables.forEach((d) => d.dispose());
  };

  return {
    setDensity,
    emitVaporBurst,
    update,
    dispose,
  };
}
