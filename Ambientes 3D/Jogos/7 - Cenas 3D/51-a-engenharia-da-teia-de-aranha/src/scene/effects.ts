import * as THREE from 'three';

export interface AtmosphereEffectsHandle {
  group: THREE.Group;
  skyMesh: THREE.Mesh;
  update: (
    elapsedTime: number,
    dt: number,
    windStrength: number,
    reducedMotion: boolean
  ) => void;
  setPalette: (params: {
    zenith: THREE.Color;
    horizon: THREE.Color;
    ground: THREE.Color;
    sunColor: THREE.Color;
    sunDir: THREE.Vector3;
    shaftOpacity: number;
  }) => void;
  setQuality: (tier: 'cinema' | 'equilibrada' | 'leve') => void;
  dispose: () => void;
}

/**
 * Creates GPU atmospheric dawn effects:
 * 1. Dynamic Dawn Sky Dome (zenith -> apricot horizon -> low sun glow + drifting mist wisps)
 * 2. Volumetric Dawn Light Shafts that fade smoothly with distance AND near the camera
 * 3. Subtle GPU dawn pollen/mist motes illuminated primarily inside the warm sun cone
 * Every effect is marked userData.noAO = true and casts zero shadows.
 */
export function createAtmosphereEffects(): AtmosphereEffectsHandle {
  const group = new THREE.Group();

  // =========================================================================
  // 1. DYNAMIC DAWN SKY DOME
  // =========================================================================
  const skyGeo = new THREE.SphereGeometry(28, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenithColor: { value: new THREE.Color('#182a3a') },
      uHorizonColor: { value: new THREE.Color('#c98e5b') },
      uGroundColor: { value: new THREE.Color('#131c15') },
      uSunColor: { value: new THREE.Color('#ffdca4') },
      uSunDir: { value: new THREE.Vector3(-0.45, 0.32, -0.83).normalize() },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uTime;

      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = dir.y;

        // Smooth atmospheric gradient: cool forest floor -> warm dawn horizon -> indigo zenith
        vec3 sky = h >= 0.0
          ? mix(uHorizonColor, uZenithColor, pow(clamp(h, 0.0, 1.0), 0.56))
          : mix(uHorizonColor * 0.72, uGroundColor, pow(clamp(-h, 0.0, 1.0), 0.45));

        // Soft drifting morning mist / high cirrus streaks
        if (h > -0.05) {
          vec2 cloudUv = dir.xz / (abs(h) + 0.35) * 1.4 + vec2(uTime * 0.008, -uTime * 0.004);
          float c = vnoise(cloudUv * 2.2) * 0.6 + vnoise(cloudUv * 4.8 + 3.1) * 0.4;
          float mistBand = smoothstep(0.42, 0.85, c) * smoothstep(-0.04, 0.22, h) * smoothstep(0.75, 0.15, h);
          sky = mix(sky, mix(uHorizonColor, uSunColor, 0.45), mistBand * 0.24);
        }

        // Low dawn sun disc + warm Mie scattering aureole
        float sunDot = max(0.0, dot(dir, normalize(uSunDir)));
        float mieGlow = pow(sunDot, 5.5) * 0.48 + pow(sunDot, 28.0) * 0.65;
        float sunDisc = smoothstep(0.9965, 0.9992, sunDot) * 1.65;
        sky += uSunColor * (mieGlow + sunDisc);

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.userData.noAO = true;
  skyMesh.frustumCulled = false;
  group.add(skyMesh);

  // =========================================================================
  // 2. VOLUMETRIC DAWN LIGHT SHAFTS (Fade with distance AND near camera!)
  // =========================================================================
  const shaftGroup = new THREE.Group();
  const shaftGeo = new THREE.PlaneGeometry(1.85, 6.2, 1, 1);
  const shaftMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color('#ffd394') },
      uOpacity: { value: 0.095 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vCamDist;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vCamDist = length(cameraPosition - wp.xyz);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;

      varying vec2 vUv;
      varying float vCamDist;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;

      void main() {
        // Horizontal Gaussian falloff across beam width
        float xFade = exp(-pow((vUv.x - 0.5) * 3.1, 2.0));
        // Longitudinal falloff from sunlit canopy downward
        float yFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.18, vUv.y);
        // Subtle drifting mist streak inside beam
        float streak = 0.78 + 0.22 * sin(vUv.x * 16.0 + vUv.y * 3.0 + uTime * 0.35);

        // Soft grazing angle fade so crossing planes never show hard edges
        float viewFade = pow(abs(dot(normalize(vWorldNormal), normalize(vViewDir))), 0.85);
        // CRITICAL: fade near camera so entering a shaft never creates a white veil!
        float nearCamFade = smoothstep(1.1, 2.6, vCamDist);
        float farFade = smoothstep(11.0, 3.8, vCamDist);

        float alpha = xFade * yFade * streak * viewFade * nearCamFade * farFade * uOpacity;
        if (alpha < 0.002) discard;

        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  const shaftSpecs = [
    { pos: [-1.1, 0.85, -1.55], rot: [0.22, 0.25, -0.44], scale: [1.0, 1.0, 1] },
    { pos: [-0.25, 1.05, -2.05], rot: [0.18, -0.1, -0.46], scale: [1.25, 1.1, 1] },
    { pos: [0.85, 0.75, -1.85], rot: [0.2, 0.35, -0.42], scale: [0.9, 0.95, 1] },
  ];
  for (const s of shaftSpecs) {
    const m = new THREE.Mesh(shaftGeo, shaftMat);
    m.position.set(s.pos[0], s.pos[1], s.pos[2]);
    m.rotation.set(s.rot[0], s.rot[1], s.rot[2]);
    m.scale.set(s.scale[0], s.scale[1], s.scale[2]);
    m.userData.noAO = true;
    m.renderOrder = 2;
    shaftGroup.add(m);
  }
  group.add(shaftGroup);

  // =========================================================================
  // 3. GPU DAWN POLLEN / MIST MOTES (Glow gently only in the sunlit volume)
  // =========================================================================
  const moteCount = 160;
  const moteGeo = new THREE.BufferGeometry();
  const motePos = new Float32Array(moteCount * 3);
  const moteSeed = new Float32Array(moteCount * 3); // phase, speed, size

  let s = 7719;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3 + 0] = (rand() - 0.5) * 4.4;
    motePos[i * 3 + 1] = -0.8 + rand() * 2.5;
    motePos[i * 3 + 2] = -2.2 + rand() * 3.4;

    moteSeed[i * 3 + 0] = rand() * Math.PI * 2;
    moteSeed[i * 3 + 1] = 0.35 + rand() * 0.75;
    moteSeed[i * 3 + 2] = 0.65 + rand() * 1.35;
  }

  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeed, 3));

  const moteMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uWind: { value: 0.25 },
      uMotionScale: { value: 1.0 },
      uSunColor: { value: new THREE.Color('#ffdca4') },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uWind;
      uniform float uMotionScale;
      uniform float uPixelRatio;

      varying float vAlpha;

      void main() {
        float phase = aSeed.x;
        float speed = aSeed.y;
        float size = aSeed.z;
        float t = uTime * speed * uMotionScale;

        vec3 p = position;
        // Slow organic drift with horizontal wrap inside the dawn clearing
        p.x = mod(p.x + t * (0.045 + uWind * 0.14) + 2.2, 4.4) - 2.2;
        p.y += sin(t * 0.65 + phase) * 0.11;
        p.z += cos(t * 0.5 + phase * 1.3) * 0.09;

        // Only catch bright light inside the diagonal dawn sun shaft corridor
        float shaftAxis = p.x * 0.45 - p.y * 0.35 + 0.25;
        float inBeam = exp(-shaftAxis * shaftAxis * 1.15);
        float twinkle = 0.55 + 0.45 * sin(uTime * 1.2 + phase * 3.0);

        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        float camDist = max(0.4, -mvPos.z);
        float nearFade = smoothstep(0.45, 1.15, camDist);

        vAlpha = inBeam * twinkle * nearFade * 0.46;
        gl_PointSize = clamp((13.0 * size * uPixelRatio) / camDist, 1.5, 10.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunColor;
      varying float vAlpha;

      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        float soft = smoothstep(0.5, 0.08, d);
        float alpha = soft * vAlpha;
        if (alpha < 0.005) discard;
        gl_FragColor = vec4(uSunColor * 1.15, alpha);
      }
    `,
  });

  const motes = new THREE.Points(moteGeo, moteMat);
  motes.userData.noAO = true;
  motes.renderOrder = 5;
  group.add(motes);

  const update = (
    elapsedTime: number,
    _dt: number,
    windStrength: number,
    reducedMotion: boolean
  ) => {
    skyMat.uniforms.uTime.value = elapsedTime;
    shaftMat.uniforms.uTime.value = elapsedTime;
    moteMat.uniforms.uTime.value = elapsedTime;
    moteMat.uniforms.uWind.value = windStrength;
    moteMat.uniforms.uMotionScale.value = reducedMotion ? 0.18 : 1.0;
  };

  const setPalette = (params: {
    zenith: THREE.Color;
    horizon: THREE.Color;
    ground: THREE.Color;
    sunColor: THREE.Color;
    sunDir: THREE.Vector3;
    shaftOpacity: number;
  }) => {
    skyMat.uniforms.uZenithColor.value.copy(params.zenith);
    skyMat.uniforms.uHorizonColor.value.copy(params.horizon);
    skyMat.uniforms.uGroundColor.value.copy(params.ground);
    skyMat.uniforms.uSunColor.value.copy(params.sunColor);
    skyMat.uniforms.uSunDir.value.copy(params.sunDir).normalize();

    shaftMat.uniforms.uColor.value.copy(params.sunColor);
    shaftMat.uniforms.uOpacity.value = params.shaftOpacity;
    moteMat.uniforms.uSunColor.value.copy(params.sunColor);
  };

  const setQuality = (tier: 'cinema' | 'equilibrada' | 'leve') => {
    shaftGroup.visible = tier !== 'leve';
    motes.geometry.setDrawRange(0, tier === 'cinema' ? moteCount : tier === 'equilibrada' ? 95 : 42);
  };

  const dispose = () => {
    skyGeo.dispose();
    skyMat.dispose();
    shaftGeo.dispose();
    shaftMat.dispose();
    moteGeo.dispose();
    moteMat.dispose();
  };

  return {
    group,
    skyMesh,
    update,
    setPalette,
    setQuality,
    dispose,
  };
}
