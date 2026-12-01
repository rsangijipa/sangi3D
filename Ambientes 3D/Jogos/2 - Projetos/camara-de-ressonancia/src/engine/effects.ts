import * as THREE from 'three';

export interface StudioEffectsRig {
  group: THREE.Group;
  lightShaftMesh: THREE.Mesh;
  dustPoints: THREE.Points;
  fieldDisc: THREE.Mesh;
  update: (time: number, energy: number, freq: number, reducedMotion: boolean, showField: boolean) => void;
  setMood: (mood: 'warm-amber' | 'neutral-day' | 'nocturne') => void;
  dispose: () => void;
}

export function createStudioEffects(particleCount = 280): StudioEffectsRig {
  const group = new THREE.Group();
  group.name = 'StudioEffects';

  // 1. Volumetric light shaft from upper-left acoustic studio window
  const shaftGeo = new THREE.CylinderGeometry(0.45, 1.85, 5.2, 24, 1, true);
  const shaftMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0xffd7a3) },
      uIntensity: { value: 0.085 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormalView;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormalView;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        // Fade at top & bottom ends of beam
        float verticalFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
        // Grazing edge fade so cylinder silhouette disappears softly
        float viewDot = abs(vNormalView.z);
        float edgeFade = pow(viewDot, 1.6);
        // Camera-proximity fade so camera never hits a white veil
        float camDist = distance(cameraPosition, vWorldPos);
        float nearFade = smoothstep(0.75, 2.3, camDist);

        float n = noise(vec2(vUv.x * 7.0 + uTime * 0.04, vUv.y * 2.0 - uTime * 0.02));
        float alpha = verticalFade * edgeFade * nearFade * (0.65 + 0.35 * n) * uIntensity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  const lightShaftMesh = new THREE.Mesh(shaftGeo, shaftMat);
  lightShaftMesh.position.set(-1.35, 1.85, -0.65);
  lightShaftMesh.rotation.z = -0.46;
  lightShaftMesh.rotation.x = 0.22;
  lightShaftMesh.userData.noAO = true;
  lightShaftMesh.castShadow = false;
  lightShaftMesh.receiveShadow = false;
  lightShaftMesh.renderOrder = 5;
  group.add(lightShaftMesh);

  // 2. GPU Dust motes shimmering inside the beam & reacting subtly to resonance
  const dustGeo = new THREE.BufferGeometry();
  const positions = new Float32Array(particleCount * 3);
  const seeds = new Float32Array(particleCount);
  const sizes = new Float32Array(particleCount);
  for (let i = 0; i < particleCount; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 3.4 - 0.3;
    positions[i * 3 + 1] = 0.12 + Math.random() * 2.2;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 2.8;
    seeds[i] = Math.random() * 100.0;
    sizes[i] = 0.6 + Math.random() * 1.4;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  dustGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const dustMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uEnergy: { value: 0 },
      uReducedMotion: { value: 0 },
      uColor: { value: new THREE.Color(0xffe1b5) },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: `
      attribute float aSeed;
      attribute float aSize;
      uniform float uTime;
      uniform float uEnergy;
      uniform float uReducedMotion;
      uniform float uPixelRatio;
      varying float vAlpha;

      void main() {
        vec3 p = position;
        float motionScale = 1.0 - uReducedMotion * 0.85;
        p.x += sin(uTime * 0.28 + aSeed) * 0.08 * motionScale;
        p.y += cos(uTime * 0.22 + aSeed * 1.3) * 0.06 * motionScale + sin(uTime * 18.0 + aSeed) * uEnergy * 0.015 * motionScale;
        p.z += sin(uTime * 0.19 + aSeed * 0.7) * 0.08 * motionScale;

        // Beam illumination envelope centered around (-0.4, 1.0, -0.1)
        float beamDist = length(p.xz - vec2(-0.45 + p.y * 0.25, -0.25 + p.y * 0.12));
        float inBeam = smoothstep(1.65, 0.25, beamDist);
        vAlpha = inBeam * (0.22 + 0.48 * uEnergy) * (0.65 + 0.35 * sin(uTime * 0.9 + aSeed * 3.1));

        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * uPixelRatio * (18.0 / max(0.8, -mvPos.z));
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float soft = smoothstep(0.5, 0.08, d);
        gl_FragColor = vec4(uColor, soft * vAlpha);
      }
    `,
  });

  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.userData.noAO = true;
  dustPoints.castShadow = false;
  dustPoints.renderOrder = 6;
  group.add(dustPoints);

  // 3. Illustrative spatial acoustic field disc hovering subtly above workbench surface
  const fieldGeo = new THREE.PlaneGeometry(2.6, 2.6, 1, 1);
  fieldGeo.rotateX(-Math.PI / 2);
  const fieldMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uEnergy: { value: 0 },
      uFreq: { value: 260 },
      uColor: { value: new THREE.Color(0xe6a856) },
      uVisible: { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uEnergy;
      uniform float uFreq;
      uniform vec3 uColor;
      uniform float uVisible;
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        float k = clamp(uFreq / 80.0, 2.5, 14.0);
        float wave = sin(r * k * 3.14159 - uTime * 7.5);
        float ring = smoothstep(0.55, 0.98, wave) * (1.0 - smoothstep(0.2, 1.0, r));
        float fade = smoothstep(0.05, 0.25, r) * (1.0 - r);
        float alpha = ring * fade * (0.04 + uEnergy * 0.24) * uVisible;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  const fieldDisc = new THREE.Mesh(fieldGeo, fieldMat);
  fieldDisc.position.set(0, 0.014, 0);
  fieldDisc.userData.noAO = true;
  fieldDisc.renderOrder = 4;
  group.add(fieldDisc);

  return {
    group,
    lightShaftMesh,
    dustPoints,
    fieldDisc,
    update(time, energy, freq, reducedMotion, showField) {
      shaftMat.uniforms.uTime.value = time;
      dustMat.uniforms.uTime.value = time;
      dustMat.uniforms.uEnergy.value = energy;
      dustMat.uniforms.uReducedMotion.value = reducedMotion ? 1.0 : 0.0;

      fieldMat.uniforms.uTime.value = reducedMotion ? 0 : time;
      fieldMat.uniforms.uEnergy.value = energy;
      fieldMat.uniforms.uFreq.value = freq;
      fieldMat.uniforms.uVisible.value = showField ? 1.0 : 0.0;
    },
    setMood(mood) {
      if (mood === 'warm-amber') {
        shaftMat.uniforms.uColor.value.setHex(0xffd7a3);
        shaftMat.uniforms.uIntensity.value = 0.085;
        dustMat.uniforms.uColor.value.setHex(0xffe1b5);
        fieldMat.uniforms.uColor.value.setHex(0xe6a856);
      } else if (mood === 'neutral-day') {
        shaftMat.uniforms.uColor.value.setHex(0xdce9f7);
        shaftMat.uniforms.uIntensity.value = 0.075;
        dustMat.uniforms.uColor.value.setHex(0xe5effa);
        fieldMat.uniforms.uColor.value.setHex(0x7fb5d9);
      } else {
        shaftMat.uniforms.uColor.value.setHex(0x88a9d6);
        shaftMat.uniforms.uIntensity.value = 0.055;
        dustMat.uniforms.uColor.value.setHex(0xa8c3e8);
        fieldMat.uniforms.uColor.value.setHex(0x7ca7de);
      }
    },
    dispose() {
      shaftGeo.dispose();
      shaftMat.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      fieldGeo.dispose();
      fieldMat.dispose();
    },
  };
}
