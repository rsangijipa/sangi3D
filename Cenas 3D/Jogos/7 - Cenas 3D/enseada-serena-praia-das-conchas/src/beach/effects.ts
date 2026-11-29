import * as THREE from 'three';
import { LightPresetConfig } from './lighting';

/**
 * Dynamic procedural coastal sky dome with horizon warmth, sun/moon halo,
 * drifting soft stylized clouds, and subtle night stars in moonlight mode.
 */
export class SkySystem {
  public readonly mesh: THREE.Mesh;
  public readonly material: THREE.ShaderMaterial;

  constructor() {
    const geo = new THREE.SphereGeometry(85, 36, 22);
    this.material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uSkyTop: { value: new THREE.Color('#5ea8d6') },
        uSkyHorizon: { value: new THREE.Color('#d9eff7') },
        uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
        uSunGlow: { value: new THREE.Color('#fff7df') },
        uCloudTint: { value: new THREE.Color('#ffffff') },
        uStarIntensity: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uSkyTop;
        uniform vec3 uSkyHorizon;
        uniform vec3 uSunDir;
        uniform vec3 uSunGlow;
        uniform vec3 uCloudTint;
        uniform float uStarIntensity;

        varying vec3 vDir;

        float hash2(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float vNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash2(i), hash2(i + vec2(1.0, 0.0)), u.x),
            mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float fbm(vec2 p) {
          float s = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            s += vNoise(p) * a;
            p *= 2.04;
            a *= 0.5;
          }
          return s;
        }

        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);

          // Soft atmospheric gradient
          vec3 col = mix(uSkyHorizon, uSkyTop, pow(h, 0.52));

          // Sun / moon glow & gentle disc
          vec3 sDir = normalize(uSunDir);
          float sd = max(0.0, dot(d, sDir));
          float halo = pow(sd, 10.0) * 0.34 + pow(sd, 96.0) * 0.65;
          float disc = smoothstep(0.9985, 0.9994, sd) * 1.15;
          col += uSunGlow * (halo + disc);

          // Soft painterly coastal clouds drifting slowly
          if (d.y > 0.03) {
            vec2 cUv = d.xz / (d.y + 0.22) * 0.65 + vec2(uTime * 0.008, uTime * 0.004);
            float n = fbm(cUv * 1.8);
            float cloudMask = smoothstep(0.52, 0.78, n) * smoothstep(0.03, 0.24, d.y) * smoothstep(0.95, 0.35, d.y);
            vec3 cloudCol = mix(uCloudTint, uSunGlow, pow(sd, 4.0) * 0.35);
            col = mix(col, cloudCol, cloudMask * 0.58);
          }

          // Twinkling soft stars in Luar Calmo mode
          if (uStarIntensity > 0.01 && d.y > 0.08) {
            vec2 starGrid = floor(d.xz / (d.y + 0.15) * 95.0);
            float rnd = hash2(starGrid);
            if (rnd > 0.992) {
              float twinkle = 0.65 + 0.35 * sin(uTime * 2.2 + rnd * 120.0);
              float starAlpha = smoothstep(0.08, 0.32, d.y) * uStarIntensity * twinkle;
              col += vec3(0.9, 0.95, 1.0) * starAlpha * 0.85;
            }
          }

          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.userData.noAO = true;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.renderOrder = -10;
    this.mesh.name = 'beach-sky-dome';
  }

  public syncPreset(preset: LightPresetConfig, time: number, motionScale: number): void {
    const u = this.material.uniforms;
    u.uTime.value = time * motionScale;
    u.uSkyTop.value.copy(preset.skyTop);
    u.uSkyHorizon.value.copy(preset.skyHorizon);
    u.uSunDir.value.copy(preset.sunDir);
    u.uSunGlow.value.copy(preset.sunGlowColor);
    u.uCloudTint.value.copy(preset.cloudTint);
    u.uStarIntensity.value = preset.starIntensity;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

/**
 * GPU-driven atmospheric sea-spray motes & twilight/moonlight fireflies.
 * Always marked userData.noAO = true, respects reduceParticles & reduceMotion.
 */
export class CoastalParticles {
  public readonly group = new THREE.Group();
  private readonly sprayPoints: THREE.Points;
  private readonly sprayMat: THREE.ShaderMaterial;
  private readonly fireflyPoints: THREE.Points;
  private readonly fireflyMat: THREE.ShaderMaterial;

  constructor() {
    // 1. Subtle sunlit sea-mist / spray sparkles hovering gently over the shoreline
    const sprayCount = 110;
    const sprayPos = new Float32Array(sprayCount * 3);
    const spraySeeds = new Float32Array(sprayCount);
    for (let i = 0; i < sprayCount; i++) {
      sprayPos[i * 3] = (Math.random() - 0.5) * 20;
      sprayPos[i * 3 + 1] = 0.2 + Math.random() * 2.2;
      sprayPos[i * 3 + 2] = -3.0 + Math.random() * 9.0;
      spraySeeds[i] = Math.random() * Math.PI * 2;
    }
    const sprayGeo = new THREE.BufferGeometry();
    sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
    sprayGeo.setAttribute('aSeed', new THREE.BufferAttribute(spraySeeds, 1));

    this.sprayMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0.36 },
        uColor: { value: new THREE.Color('#fffaf0') },
      },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uTime;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * 0.35 + aSeed) * 0.65;
          p.y += sin(uTime * 0.55 + aSeed * 1.7) * 0.28;
          p.z += cos(uTime * 0.28 + aSeed * 1.3) * 0.45;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float camFade = smoothstep(1.2, 4.0, -mv.z);
          vAlpha = (0.35 + 0.65 * (sin(uTime * 1.2 + aSeed * 3.0) * 0.5 + 0.5)) * camFade;
          gl_PointSize = clamp(24.0 / -mv.z, 2.0, 9.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float soft = pow(1.0 - d * 2.0, 2.0);
          gl_FragColor = vec4(uColor, soft * vAlpha * uOpacity);
        }
      `,
    });

    this.sprayPoints = new THREE.Points(sprayGeo, this.sprayMat);
    this.sprayPoints.userData.noAO = true;
    this.sprayPoints.castShadow = false;
    this.group.add(this.sprayPoints);

    // 2. Warm gentle coastal fireflies (visible at Sunset & Moonlight)
    const ffCount = 48;
    const ffPos = new Float32Array(ffCount * 3);
    const ffSeeds = new Float32Array(ffCount);
    for (let i = 0; i < ffCount; i++) {
      ffPos[i * 3] = (Math.random() - 0.5) * 18;
      ffPos[i * 3 + 1] = 0.45 + Math.random() * 2.5;
      ffPos[i * 3 + 2] = 2.0 + Math.random() * 8.5;
      ffSeeds[i] = Math.random() * 20;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
    ffGeo.setAttribute('aSeed', new THREE.BufferAttribute(ffSeeds, 1));

    this.fireflyMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uTime;
        varying float vGlow;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * 0.45 + aSeed) * 0.7;
          p.y += sin(uTime * 0.8 + aSeed * 1.9) * 0.35;
          p.z += cos(uTime * 0.4 + aSeed * 1.4) * 0.6;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vGlow = pow(sin(uTime * 1.4 + aSeed * 4.0) * 0.5 + 0.5, 1.6);
          gl_PointSize = clamp(42.0 / -mv.z, 3.0, 14.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uIntensity;
        varying float vGlow;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float soft = pow(1.0 - d * 2.0, 2.2);
          gl_FragColor = vec4(1.0, 0.9, 0.55, soft * vGlow * uIntensity * 0.9);
        }
      `,
    });

    this.fireflyPoints = new THREE.Points(ffGeo, this.fireflyMat);
    this.fireflyPoints.userData.noAO = true;
    this.fireflyPoints.castShadow = false;
    this.group.add(this.fireflyPoints);
  }

  public update(
    time: number,
    motionScale: number,
    reduceParticles: boolean,
    preset: LightPresetConfig
  ): void {
    const t = time * motionScale;
    this.sprayPoints.visible = !reduceParticles;
    this.fireflyPoints.visible = !reduceParticles && preset.fireflyIntensity > 0.02;

    if (!reduceParticles) {
      this.sprayMat.uniforms.uTime.value = t;
      this.sprayMat.uniforms.uColor.value.copy(preset.sunGlowColor);
      this.sprayMat.uniforms.uOpacity.value = preset.id === 'luar' ? 0.18 : 0.32;

      this.fireflyMat.uniforms.uTime.value = t;
      this.fireflyMat.uniforms.uIntensity.value = preset.fireflyIntensity;
    }
  }

  public dispose(): void {
    this.sprayPoints.geometry.dispose();
    this.sprayMat.dispose();
    this.fireflyPoints.geometry.dispose();
    this.fireflyMat.dispose();
  }
}

/**
 * Soft visual ring resting on the sand to highlight hovered/selected specimens
 * or preview the sand drawing/sculpting brush footprint.
 */
export class SandIndicatorRing {
  public readonly mesh: THREE.Mesh;
  private readonly mat: THREE.MeshBasicMaterial;

  constructor(color = '#0f8c94', innerR = 0.82, outerR = 1.0) {
    const geo = new THREE.RingGeometry(innerR, outerR, 40);
    geo.rotateX(-Math.PI / 2);
    this.mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.visible = false;
    this.mesh.userData.noAO = true;
    this.mesh.renderOrder = 4;
  }

  public showAt(x: number, y: number, z: number, radius: number, colorHex?: string): void {
    this.mesh.visible = true;
    this.mesh.position.set(x, y + 0.025, z);
    this.mesh.scale.setScalar(radius);
    if (colorHex) this.mat.color.set(colorHex);
  }

  public hide(): void {
    this.mesh.visible = false;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
