import * as THREE from 'three';

/**
 * Applies subtle wind sway to foliage materials AND creates a matching customDepthMaterial
 * so shadows sway in sync with the leaves.
 */
export function attachWindToLeafMaterial(
  material: THREE.MeshStandardMaterial,
  windUniforms: { uTime: { value: number }; uStrength: { value: number } },
): THREE.MeshDepthMaterial {
  const patchShader = (shader: THREE.WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uWindTime = windUniforms.uTime;
    shader.uniforms.uWindStrength = windUniforms.uStrength;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;
        uniform float uWindStrength;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float leafTip = clamp(uv.y, 0.0, 1.0);
        vec3 instOffset = vec3(0.0);
        #ifdef USE_INSTANCING
          instOffset = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #endif
        float phase = uWindTime * 1.45 + instOffset.x * 2.1 + instOffset.z * 1.7;
        float gust = sin(phase) * 0.65 + sin(phase * 2.3 + 1.1) * 0.35;
        transformed.x += gust * 0.028 * leafTip * leafTip * uWindStrength;
        transformed.z += cos(phase * 0.9) * 0.022 * leafTip * leafTip * uWindStrength;`,
      );
  };

  material.onBeforeCompile = patchShader;
  material.customProgramCacheKey = () => 'tropical-leaf-wind-v1';

  const depthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    alphaMap: material.alphaMap,
    alphaTest: material.alphaTest,
  });
  depthMat.onBeforeCompile = patchShader;
  depthMat.customProgramCacheKey = () => 'tropical-leaf-wind-depth-v1';

  return depthMat;
}

/**
 * Volumetric sun shafts streaming through the veranda pergola slats.
 * Fades softly with distance AND fades near the camera so entering a shaft never creates a white veil.
 */
export class VolumetricLightShafts {
  readonly group = new THREE.Group();
  private materials: THREE.ShaderMaterial[] = [];
  private geometries: THREE.BufferGeometry[] = [];

  constructor() {
    const shaftSpecs = [
      { pos: [0.35, 0.72, -0.35], rot: [0.42, -0.32, 0.48], width: 0.46, length: 2.35 },
      { pos: [-0.28, 0.78, -0.15], rot: [0.44, -0.28, 0.46], width: 0.38, length: 2.2 },
      { pos: [0.78, 0.68, 0.05], rot: [0.4, -0.35, 0.5], width: 0.34, length: 2.1 },
    ];

    for (let i = 0; i < shaftSpecs.length; i++) {
      const spec = shaftSpecs[i];
      const geo = new THREE.CylinderGeometry(spec.width * 0.45, spec.width * 1.05, spec.length, 14, 1, true);
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uColor: { value: new THREE.Color(0xffcf82) },
          uOpacity: { value: 0.14 },
          uTime: { value: 0 },
          uSeed: { value: i * 1.93 },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewPos;
          void main() {
            vUv = uv;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vViewPos = -mvPos.xyz;
            vNormalView = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          uniform float uOpacity;
          uniform float uTime;
          uniform float uSeed;
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewPos;

          void main() {
            vec3 V = normalize(vViewPos);
            float camDist = length(vViewPos);

            // Fade near camera (prevents white veil when camera moves inside shaft)
            float nearFade = smoothstep(0.42, 1.15, camDist);

            // Soft cylindrical edge falloff
            float edge = pow(abs(dot(normalize(vNormalView), V)), 1.6);

            // Longitudinal distance falloff (stronger near pergola, fades gently downward)
            float along = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.12, vUv.y);

            // Subtle drifting dappled noise rays
            float rays = 0.72 + 0.28 * sin(vUv.x * 18.0 + uSeed + uTime * 0.25)
                             * cos(vUv.y * 6.0 - uTime * 0.18);

            float alpha = edge * along * nearFade * rays * uOpacity;
            gl_FragColor = vec4(uColor, alpha);
          }
        `,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      mesh.rotation.set(spec.rot[0], spec.rot[1], spec.rot[2]);
      mesh.userData.noAO = true;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.group.add(mesh);
      this.geometries.push(geo);
      this.materials.push(mat);
    }
  }

  update(time: number, color: THREE.Color, opacity: number, sunPos: THREE.Vector3): void {
    const dirX = Math.max(-0.55, Math.min(0.55, sunPos.x * 0.15));
    for (let i = 0; i < this.materials.length; i++) {
      this.materials[i].uniforms.uTime.value = time;
      this.materials[i].uniforms.uColor.value.copy(color);
      this.materials[i].uniforms.uOpacity.value = opacity;
    }
    this.group.rotation.z = dirX * 0.22;
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}

/**
 * GPU pollen & sunlit veranda dust motes that glint brightest inside the golden light shafts,
 * plus a nectar-sip pollen burst emitter triggered when the hummingbird feeds.
 */
export class PollenAndDustSystem {
  readonly group = new THREE.Group();
  private ambientPoints: THREE.Points;
  private ambientMat: THREE.ShaderMaterial;
  private burstPoints: THREE.Points;
  private burstMat: THREE.ShaderMaterial;
  private burstGeo: THREE.BufferGeometry;

  private readonly burstCount = 48;
  private burstPos: Float32Array;
  private burstVel: Float32Array;
  private burstLife: Float32Array;

  constructor(maxAmbientCount: number) {
    // 1. Ambient sunlit pollen motes (100% GPU drift)
    const count = Math.max(40, maxAmbientCount);
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      // Deterministic pseudo-random distribution around veranda flight volume
      const s1 = Math.sin(i * 12.9898 + 1.2) * 43758.5453;
      const s2 = Math.sin(i * 78.233 + 3.7) * 43758.5453;
      const s3 = Math.sin(i * 45.164 + 7.1) * 43758.5453;
      const r1 = s1 - Math.floor(s1);
      const r2 = s2 - Math.floor(s2);
      const r3 = s3 - Math.floor(s3);

      positions[i * 3] = (r1 - 0.5) * 2.2;
      positions[i * 3 + 1] = 0.05 + r2 * 1.15;
      positions[i * 3 + 2] = (r3 - 0.5) * 1.5;
      phases[i] = r1 * Math.PI * 2;
      sizes[i] = 4.0 + r2 * 7.5;
    }

    const ambGeo = new THREE.BufferGeometry();
    ambGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    ambGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    ambGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    this.ambientMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(0xffe19c) },
        uMotionScale: { value: 1.0 },
        uPixelRatio: { value: 1.0 },
      },
      vertexShader: /* glsl */ `
        attribute float aPhase;
        attribute float aSize;
        uniform float uTime;
        uniform float uMotionScale;
        uniform float uPixelRatio;
        varying float vGlow;

        void main() {
          vec3 p = position;
          float t = uTime * 0.45 * uMotionScale;
          p.x += sin(t + aPhase * 2.1) * 0.06;
          p.y += cos(t * 0.8 + aPhase * 1.7) * 0.04;
          p.z += sin(t * 0.65 + aPhase * 3.3) * 0.05;

          // Brighter when passing through central sun-shaft diagonal
          float shaftDist = abs((p.x - 0.15) - (p.y - 0.55) * 0.55);
          float inShaft = smoothstep(0.65, 0.08, shaftDist);
          float twinkle = 0.55 + 0.45 * sin(uTime * 1.8 + aPhase * 5.0);
          vGlow = (0.18 + inShaft * 0.82) * twinkle;

          vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(aSize * uPixelRatio / max(0.35, -mvPos.z), 1.5, 16.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vGlow;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          float soft = smoothstep(0.5, 0.06, d);
          gl_FragColor = vec4(uColor, soft * vGlow * 0.62);
        }
      `,
    });

    this.ambientPoints = new THREE.Points(ambGeo, this.ambientMat);
    this.ambientPoints.userData.noAO = true;
    this.ambientPoints.frustumCulled = false;
    this.group.add(this.ambientPoints);

    // 2. Nectar-sip golden pollen burst particles
    this.burstPos = new Float32Array(this.burstCount * 3);
    this.burstVel = new Float32Array(this.burstCount * 3);
    this.burstLife = new Float32Array(this.burstCount);

    this.burstGeo = new THREE.BufferGeometry();
    this.burstGeo.setAttribute('position', new THREE.BufferAttribute(this.burstPos, 3));
    this.burstGeo.setAttribute('aLife', new THREE.BufferAttribute(this.burstLife, 1));

    this.burstMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color(0xffda6b) },
        uPixelRatio: { value: 1.0 },
      },
      vertexShader: /* glsl */ `
        attribute float aLife;
        uniform float uPixelRatio;
        varying float vLife;
        void main() {
          vLife = aLife;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp((7.5 * aLife) * uPixelRatio / max(0.25, -mvPos.z), 0.0, 14.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vLife;
        void main() {
          if (vLife <= 0.01) discard;
          float d = length(gl_PointCoord - vec2(0.5));
          float soft = smoothstep(0.5, 0.05, d);
          gl_FragColor = vec4(uColor, soft * vLife * 0.85);
        }
      `,
    });

    this.burstPoints = new THREE.Points(this.burstGeo, this.burstMat);
    this.burstPoints.userData.noAO = true;
    this.burstPoints.frustumCulled = false;
    this.group.add(this.burstPoints);
  }

  emitPollenBurst(origin: THREE.Vector3, count = 10): void {
    let spawned = 0;
    for (let i = 0; i < this.burstCount && spawned < count; i++) {
      if (this.burstLife[i] <= 0.02) {
        const theta = (spawned / count) * Math.PI * 2 + Math.random() * 0.5;
        const speed = 0.08 + Math.random() * 0.14;
        this.burstPos[i * 3] = origin.x + (Math.random() - 0.5) * 0.025;
        this.burstPos[i * 3 + 1] = origin.y + (Math.random() - 0.5) * 0.025;
        this.burstPos[i * 3 + 2] = origin.z + (Math.random() - 0.5) * 0.025;
        this.burstVel[i * 3] = Math.cos(theta) * speed;
        this.burstVel[i * 3 + 1] = 0.04 + Math.random() * 0.1;
        this.burstVel[i * 3 + 2] = Math.sin(theta) * speed;
        this.burstLife[i] = 0.85 + Math.random() * 0.35;
        spawned++;
      }
    }
  }

  update(
    simTime: number,
    simDt: number,
    pixelRatio: number,
    beamColor: THREE.Color,
    reducedMotion: boolean,
  ): void {
    this.ambientMat.uniforms.uTime.value = simTime;
    this.ambientMat.uniforms.uColor.value.copy(beamColor);
    this.ambientMat.uniforms.uMotionScale.value = reducedMotion ? 0.15 : 1.0;
    this.ambientMat.uniforms.uPixelRatio.value = pixelRatio;
    this.burstMat.uniforms.uPixelRatio.value = pixelRatio;

    let anyAlive = false;
    for (let i = 0; i < this.burstCount; i++) {
      if (this.burstLife[i] > 0) {
        anyAlive = true;
        this.burstLife[i] = Math.max(0, this.burstLife[i] - simDt * 0.85);
        this.burstVel[i * 3 + 1] -= 0.06 * simDt; // gentle pollen float
        this.burstPos[i * 3] += this.burstVel[i * 3] * simDt;
        this.burstPos[i * 3 + 1] += this.burstVel[i * 3 + 1] * simDt;
        this.burstPos[i * 3 + 2] += this.burstVel[i * 3 + 2] * simDt;
      }
    }
    if (anyAlive) {
      this.burstGeo.attributes.position.needsUpdate = true;
      this.burstGeo.attributes.aLife.needsUpdate = true;
    }
  }

  dispose(): void {
    this.ambientPoints.geometry.dispose();
    this.ambientMat.dispose();
    this.burstGeo.dispose();
    this.burstMat.dispose();
  }
}
