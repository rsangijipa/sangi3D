import * as THREE from 'three';
import type { ClothGarment } from './cloth';

/**
 * Dynamic Sky Dome with sunlit gradient, glowing sun disc, and soft drifting clouds.
 * Also reused in a lightweight scene probe to build the scene-derived PMREM environment!
 */
export class DynamicSkyDome {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;

  constructor() {
    const geo = new THREE.SphereGeometry(62, 32, 20);
    this.material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color('#4a8fd4') },
        uHorizonColor: { value: new THREE.Color('#e9dec6') },
        uGroundColor: { value: new THREE.Color('#8da36a') },
        uSunColor: { value: new THREE.Color('#fff4d4') },
        uSunDir: { value: new THREE.Vector3(0.55, 0.62, -0.56).normalize() },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uGroundColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform float uTime;
        varying vec3 vWorldDir;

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
        float fbm(vec2 p) {
          float s = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            s += noise(p) * a;
            p *= 2.02;
            a *= 0.5;
          }
          return s;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = dir.y;

          vec3 sky = mix(uHorizonColor, uTopColor, pow(clamp(h, 0.0, 1.0), 0.58));
          if (h < 0.0) {
            sky = mix(uHorizonColor, uGroundColor, clamp(-h * 4.5, 0.0, 1.0));
          }

          // Soft cumulus clouds drifting high above
          if (h > 0.04) {
            vec2 cloudUv = dir.xz / (h + 0.24) * 1.15 + vec2(uTime * 0.008, uTime * 0.004);
            float c = fbm(cloudUv);
            float cloudMask = smoothstep(0.54, 0.78, c) * smoothstep(0.04, 0.25, h) * 0.42;
            vec3 cloudCol = mix(uHorizonColor, vec3(1.0, 0.99, 0.96), 0.72);
            sky = mix(sky, cloudCol, cloudMask);
          }

          // Warm sun halo + crisp solar disc
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float halo = pow(sunDot, 12.0) * 0.35 + pow(sunDot, 64.0) * 0.45;
          float disc = smoothstep(0.9975, 0.9992, sunDot) * 1.4;
          sky += uSunColor * (halo + disc);

          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.userData.noAO = true;
    this.mesh.frustumCulled = false;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

/**
 * Volumetric sunbeams filtering through the orange tree canopy.
 * Fades softly with distance AND near the camera so it never turns into a white veil!
 */
export class SunShaftEffect {
  readonly group: THREE.Group;
  private readonly material: THREE.ShaderMaterial;

  constructor() {
    this.group = new THREE.Group();
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color('#ffe5ad') },
        uIntensity: { value: 0.14 },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying float vCamDist;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vCamDist = length(mvPos.xyz);
          vNormalView = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uIntensity;
        uniform float uTime;
        varying vec2 vUv;
        varying float vCamDist;
        varying vec3 vNormalView;
        varying vec3 vViewDir;

        void main() {
          // Vertical fade from top canopy to ground
          float vFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
          // Soft edges across beam width
          float hFade = sin(vUv.x * 3.14159);
          // Grazing angle fade so cylinder edges dissolve cleanly
          float rim = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.35);
          // CRITICAL: fade near camera so entering the shaft never blinds the screen
          float nearFade = smoothstep(2.2, 5.2, vCamDist);
          float shimmer = 0.82 + 0.18 * sin(vUv.x * 12.0 + uTime * 0.45);
          float alpha = vFade * hFade * rim * nearFade * shimmer * uIntensity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });

    const shafts = [
      { pos: [3.2, 2.7, -1.9], rot: [0.22, 0.1, 0.42], rTop: 0.45, rBot: 1.55, h: 6.2 },
      { pos: [1.6, 2.6, -1.2], rot: [0.2, 0.05, 0.42], rTop: 0.38, rBot: 1.35, h: 5.8 },
      { pos: [4.2, 2.8, -0.3], rot: [0.18, -0.08, 0.44], rTop: 0.35, rBot: 1.25, h: 5.6 },
    ];

    for (const s of shafts) {
      const geo = new THREE.CylinderGeometry(s.rTop, s.rBot, s.h, 14, 1, true);
      const m = new THREE.Mesh(geo, this.material);
      m.position.set(s.pos[0], s.pos[1], s.pos[2]);
      m.rotation.set(s.rot[0], s.rot[1], s.rot[2]);
      m.userData.noAO = true;
      m.castShadow = false;
      m.receiveShadow = false;
      this.group.add(m);
    }
  }

  update(elapsed: number, color: THREE.Color, intensity: number) {
    this.material.uniforms.uTime.value = elapsed;
    this.material.uniforms.uColor.value.copy(color);
    this.material.uniforms.uIntensity.value = intensity;
    this.group.visible = intensity > 0.01;
  }

  dispose() {
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry.dispose();
      }
    });
    this.material.dispose();
  }
}

/**
 * GPU-rendered evaporating droplets + rising sunlit vapor wisps spawned continuously
 * from damp hanging garments, fading away naturally as clothes dry!
 */
export class EvaporationParticleSystem {
  readonly dropletsPoints: THREE.Points;
  readonly vaporPoints: THREE.Points;

  private readonly maxDrops: number;
  private readonly dropPos: Float32Array;
  private readonly dropVel: Float32Array;
  private readonly dropLife: Float32Array;
  private readonly dropGeo: THREE.BufferGeometry;
  private readonly dropMat: THREE.ShaderMaterial;

  private readonly maxVapor: number;
  private readonly vaporPos: Float32Array;
  private readonly vaporVel: Float32Array;
  private readonly vaporLife: Float32Array;
  private readonly vaporGeo: THREE.BufferGeometry;
  private readonly vaporMat: THREE.ShaderMaterial;

  private spawnTimer = 0;
  private nextDrop = 0;
  private nextVapor = 0;
  private readonly _spawnPt = new THREE.Vector3();

  constructor(particleFactor = 1.0) {
    this.maxDrops = Math.max(48, Math.round(140 * particleFactor));
    this.maxVapor = Math.max(40, Math.round(120 * particleFactor));

    this.dropPos = new Float32Array(this.maxDrops * 3);
    this.dropVel = new Float32Array(this.maxDrops * 3);
    this.dropLife = new Float32Array(this.maxDrops);
    this.dropPos.fill(-999);

    this.dropGeo = new THREE.BufferGeometry();
    this.dropGeo.setAttribute('position', new THREE.BufferAttribute(this.dropPos, 3));
    this.dropGeo.setAttribute('aLife', new THREE.BufferAttribute(this.dropLife, 1));

    this.dropMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: `
        attribute float aLife;
        uniform float uPixelRatio;
        varying float vLife;
        void main() {
          vLife = aLife;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float sz = mix(11.0, 22.0, sin(clamp(aLife, 0.0, 1.0) * 3.14159));
          gl_PointSize = clamp(sz * uPixelRatio / max(-mv.z, 1.0), 2.0, 14.0);
        }
      `,
      fragmentShader: `
        varying float vLife;
        void main() {
          if (vLife <= 0.01) discard;
          vec2 c = gl_PointCoord - 0.5;
          // Subtle teardrop shape
          c.x *= 1.25;
          float d = length(c);
          if (d > 0.48) discard;
          float core = smoothstep(0.48, 0.08, d);
          float spec = smoothstep(0.18, 0.0, length(c - vec2(-0.1, -0.14)));
          vec3 col = mix(vec3(0.76, 0.91, 1.0), vec3(1.0), spec * 0.85);
          float alpha = core * smoothstep(0.0, 0.25, vLife) * smoothstep(1.0, 0.72, vLife) * 0.82;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    this.dropletsPoints = new THREE.Points(this.dropGeo, this.dropMat);
    this.dropletsPoints.userData.noAO = true;
    this.dropletsPoints.frustumCulled = false;

    // Warm sunlit rising evaporation vapor wisps
    this.vaporPos = new Float32Array(this.maxVapor * 3);
    this.vaporVel = new Float32Array(this.maxVapor * 3);
    this.vaporLife = new Float32Array(this.maxVapor);
    this.vaporPos.fill(-999);

    this.vaporGeo = new THREE.BufferGeometry();
    this.vaporGeo.setAttribute('position', new THREE.BufferAttribute(this.vaporPos, 3));
    this.vaporGeo.setAttribute('aLife', new THREE.BufferAttribute(this.vaporLife, 1));

    this.vaporMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: `
        attribute float aLife;
        uniform float uPixelRatio;
        varying float vLife;
        void main() {
          vLife = aLife;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float grow = mix(38.0, 82.0, 1.0 - clamp(aLife, 0.0, 1.0));
          gl_PointSize = clamp(grow * uPixelRatio / max(-mv.z, 1.0), 4.0, 42.0);
        }
      `,
      fragmentShader: `
        varying float vLife;
        void main() {
          if (vLife <= 0.01) discard;
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float soft = pow(smoothstep(0.5, 0.0, d), 1.8);
          float env = sin(clamp(vLife, 0.0, 1.0) * 3.14159);
          gl_FragColor = vec4(vec3(0.98, 0.97, 0.94), soft * env * 0.24);
        }
      `,
    });

    this.vaporPoints = new THREE.Points(this.vaporGeo, this.vaporMat);
    this.vaporPoints.userData.noAO = true;
    this.vaporPoints.frustumCulled = false;
  }

  update(
    dt: number,
    windBase: number,
    hangingGarments: ClothGarment[],
    reducedParticles: boolean,
    reducedMotion: boolean
  ) {
    const rateMul = reducedParticles ? 0.35 : 1.0;
    const stepDt = Math.min(0.05, dt) * (reducedMotion ? 0.5 : 1.0);

    // Spawn evaporating droplets & rising sunlit mist from wet clothes
    this.spawnTimer += stepDt * rateMul;
    const spawnInterval = 0.055;
    while (this.spawnTimer >= spawnInterval) {
      this.spawnTimer -= spawnInterval;
      for (let g = 0; g < hangingGarments.length; g++) {
        const garment = hangingGarments[g];
        if (garment.wetness <= 0.05) continue;

        // Higher wetness => more droplets dripping from lower hem
        if (Math.random() < garment.wetness * 0.42) {
          garment.sampleRandomSurfacePoint(this._spawnPt, true);
          const idx = this.nextDrop;
          this.nextDrop = (this.nextDrop + 1) % this.maxDrops;
          this.dropPos[idx * 3 + 0] = this._spawnPt.x;
          this.dropPos[idx * 3 + 1] = this._spawnPt.y;
          this.dropPos[idx * 3 + 2] = this._spawnPt.z;
          this.dropVel[idx * 3 + 0] = (Math.random() - 0.3) * 0.14 * windBase;
          this.dropVel[idx * 3 + 1] = -0.18 - Math.random() * 0.25;
          this.dropVel[idx * 3 + 2] = 0.12 * windBase + (Math.random() - 0.5) * 0.08;
          this.dropLife[idx] = 1.0;
        }

        // Warm evaporating vapor drifting gently upward from sunlit fabric
        if (Math.random() < garment.wetness * 0.36) {
          garment.sampleRandomSurfacePoint(this._spawnPt, false);
          const idx = this.nextVapor;
          this.nextVapor = (this.nextVapor + 1) % this.maxVapor;
          this.vaporPos[idx * 3 + 0] = this._spawnPt.x;
          this.vaporPos[idx * 3 + 1] = this._spawnPt.y;
          this.vaporPos[idx * 3 + 2] = this._spawnPt.z + 0.04;
          this.vaporVel[idx * 3 + 0] = (0.14 + Math.random() * 0.12) * windBase;
          this.vaporVel[idx * 3 + 1] = 0.22 + Math.random() * 0.18;
          this.vaporVel[idx * 3 + 2] = 0.16 * windBase + (Math.random() - 0.5) * 0.08;
          this.vaporLife[idx] = 1.0;
        }
      }
    }

    // Integrate droplets (falling and evaporating before hitting grass)
    for (let i = 0; i < this.maxDrops; i++) {
      if (this.dropLife[i] <= 0) continue;
      this.dropLife[i] -= stepDt * 0.92;
      if (this.dropLife[i] <= 0) {
        this.dropLife[i] = 0;
        this.dropPos[i * 3 + 1] = -999;
        continue;
      }
      this.dropVel[i * 3 + 1] -= 1.65 * stepDt;
      this.dropPos[i * 3 + 0] += this.dropVel[i * 3 + 0] * stepDt;
      this.dropPos[i * 3 + 1] += this.dropVel[i * 3 + 1] * stepDt;
      this.dropPos[i * 3 + 2] += this.dropVel[i * 3 + 2] * stepDt;
      if (this.dropPos[i * 3 + 1] < 0.05) {
        this.dropLife[i] = 0;
        this.dropPos[i * 3 + 1] = -999;
      }
    }

    // Integrate rising sunlit evaporation vapor
    for (let i = 0; i < this.maxVapor; i++) {
      if (this.vaporLife[i] <= 0) continue;
      this.vaporLife[i] -= stepDt * 0.45;
      if (this.vaporLife[i] <= 0) {
        this.vaporLife[i] = 0;
        this.vaporPos[i * 3 + 1] = -999;
        continue;
      }
      this.vaporPos[i * 3 + 0] += this.vaporVel[i * 3 + 0] * stepDt;
      this.vaporPos[i * 3 + 1] += this.vaporVel[i * 3 + 1] * stepDt;
      this.vaporPos[i * 3 + 2] += this.vaporVel[i * 3 + 2] * stepDt;
    }

    this.dropGeo.attributes.position.needsUpdate = true;
    this.dropGeo.attributes.aLife.needsUpdate = true;
    this.vaporGeo.attributes.position.needsUpdate = true;
    this.vaporGeo.attributes.aLife.needsUpdate = true;
  }

  dispose() {
    this.dropGeo.dispose();
    this.dropMat.dispose();
    this.vaporGeo.dispose();
    this.vaporMat.dispose();
  }
}

/**
 * Floating sunlit pollen/dust motes & gentle drifting garden blossom petals (GPU shader).
 */
export class BackyardAmbientParticles {
  readonly dustPoints: THREE.Points;
  readonly petalMesh: THREE.InstancedMesh;

  private readonly dustGeo: THREE.BufferGeometry;
  private readonly dustMat: THREE.ShaderMaterial;
  private readonly petalCount: number;
  private readonly petalSeeds: Float32Array;
  private readonly dummy = new THREE.Object3D();

  constructor(particleFactor = 1.0) {
    const dustCount = Math.max(40, Math.round(120 * particleFactor));
    const positions = new Float32Array(dustCount * 3);
    const phases = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i++) {
      positions[i * 3 + 0] = (Math.random() - 0.5) * 11.5;
      positions[i * 3 + 1] = 0.55 + Math.random() * 3.8;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 8.5;
      phases[i] = Math.random() * Math.PI * 2;
    }

    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.dustMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0.55 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: `
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vTwinkle;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * 0.35 + aPhase) * 0.42;
          p.y += cos(uTime * 0.28 + aPhase * 1.4) * 0.22;
          p.z += sin(uTime * 0.31 + aPhase * 0.8) * 0.35;
          // Brighter inside the right-side sunbeam region
          float inBeam = exp(-length(p.xz - vec2(2.6, -1.2)) * 0.26);
          vTwinkle = (0.35 + 0.65 * inBeam) * (0.65 + 0.35 * sin(uTime * 1.7 + aPhase * 3.0));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(18.0 * uPixelRatio / max(-mv.z, 1.0), 1.5, 9.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying float vTwinkle;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float glow = pow(smoothstep(0.5, 0.0, d), 2.0);
          gl_FragColor = vec4(1.0, 0.95, 0.8, glow * vTwinkle * uOpacity);
        }
      `,
    });

    this.dustPoints = new THREE.Points(this.dustGeo, this.dustMat);
    this.dustPoints.userData.noAO = true;
    this.dustPoints.frustumCulled = false;

    // Gentle drifting flower petals
    this.petalCount = Math.max(8, Math.round(22 * particleFactor));
    const petalGeo = new THREE.CircleGeometry(0.036, 5);
    const petalMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    this.petalMesh = new THREE.InstancedMesh(petalGeo, petalMat, this.petalCount);
    this.petalMesh.userData.noAO = true;
    this.petalMesh.frustumCulled = false;
    this.petalSeeds = new Float32Array(this.petalCount * 4);
    const palette = ['#fff7e6', '#ffd6c4', '#ffe89c', '#f7d4de'];
    for (let i = 0; i < this.petalCount; i++) {
      this.petalSeeds[i * 4 + 0] = (Math.random() - 0.5) * 10;
      this.petalSeeds[i * 4 + 1] = Math.random() * 4.5;
      this.petalSeeds[i * 4 + 2] = (Math.random() - 0.5) * 8;
      this.petalSeeds[i * 4 + 3] = Math.random() * Math.PI * 2;
      this.petalMesh.setColorAt(i, new THREE.Color(palette[i % palette.length]));
    }
  }

  update(elapsed: number, windBase: number, reducedParticles: boolean, reducedMotion: boolean) {
    this.dustMat.uniforms.uTime.value = reducedMotion ? elapsed * 0.25 : elapsed;
    this.dustMat.uniforms.uOpacity.value = reducedParticles ? 0.2 : 0.55;
    this.petalMesh.visible = !reducedParticles;
    if (reducedParticles) return;

    const t = reducedMotion ? elapsed * 0.25 : elapsed;
    for (let i = 0; i < this.petalCount; i++) {
      const bx = this.petalSeeds[i * 4 + 0];
      const by = this.petalSeeds[i * 4 + 1];
      const bz = this.petalSeeds[i * 4 + 2];
      const ph = this.petalSeeds[i * 4 + 3];

      const fallCycle = ((by - t * (0.22 + windBase * 0.14)) % 4.6 + 4.6) % 4.6;
      const x = ((bx + t * (0.28 + windBase * 0.35) + Math.sin(t * 1.4 + ph) * 0.5 + 6) % 12) - 6;
      const y = 0.25 + fallCycle;
      const z = bz + Math.cos(t * 1.1 + ph) * 0.45;

      this.dummy.position.set(x, y, z);
      this.dummy.rotation.set(t * 1.2 + ph, t * 0.9 + ph, Math.sin(t + ph));
      this.dummy.scale.set(1.0, 0.72, 1.0);
      this.dummy.updateMatrix();
      this.petalMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.petalMesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.dustGeo.dispose();
    this.dustMat.dispose();
    this.petalMesh.geometry.dispose();
    (this.petalMesh.material as THREE.Material).dispose();
  }
}
