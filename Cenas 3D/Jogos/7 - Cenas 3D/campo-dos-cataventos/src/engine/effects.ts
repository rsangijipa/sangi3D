import * as THREE from 'three';
import { createSoftGlowTexture, groundHeightAt } from './pbr';

export interface SkyStyleConfig {
  zenith: THREE.Color;
  horizon: THREE.Color;
  groundTint: THREE.Color;
  sunColor: THREE.Color;
  cloudColor: THREE.Color;
  sunDirection: THREE.Vector3;
  starVisibility: number;
  sunbeamOpacity: number;
  fireflyBlend: number;
}

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uGroundTint;
  uniform vec3 uSunColor;
  uniform vec3 uCloudColor;
  uniform vec3 uSunDir;
  uniform float uTime;
  uniform float uStars;
  varying vec3 vWorldDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; i++) {
      v += amp * noise(p);
      p *= 2.04;
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, 0.0, 1.0);
    float below = clamp(-dir.y * 4.0, 0.0, 1.0);

    vec3 col = mix(uHorizon, uZenith, pow(h, 0.58));
    col = mix(col, uGroundTint, below);

    // Sun glow & warm atmospheric scattering near sun
    float sunDot = max(0.0, dot(dir, normalize(uSunDir)));
    float halo = pow(sunDot, 7.0) * 0.36 + pow(sunDot, 42.0) * 0.52;
    float disc = smoothstep(0.9985, 0.9996, sunDot) * 1.4;
    col += uSunColor * (halo + disc) * smoothstep(-0.08, 0.12, dir.y);

    // Soft cozy stylized clouds drifting gently
    if (dir.y > 0.02) {
      vec2 cloudUv = dir.xz / (dir.y + 0.18) * 1.15 + vec2(uTime * 0.012, uTime * 0.005);
      float c = fbm(cloudUv);
      float cloudMask = smoothstep(0.49, 0.78, c) * smoothstep(0.02, 0.22, dir.y) * smoothstep(0.95, 0.35, dir.y);
      float cloudLit = 0.75 + 0.25 * pow(sunDot, 2.0);
      col = mix(col, uCloudColor * cloudLit, cloudMask * 0.62);
    }

    // Subtle twilight stars
    if (uStars > 0.01 && dir.y > 0.08) {
      vec2 starGrid = floor(dir.xz / (dir.y + 0.25) * 95.0);
      float s = hash(starGrid);
      float twinkle = 0.65 + 0.35 * sin(uTime * 2.1 + s * 60.0);
      float starDot = step(0.994, s) * twinkle * smoothstep(0.08, 0.4, dir.y) * uStars;
      col += vec3(0.95, 0.96, 1.0) * starDot * 0.95;
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

interface RibbonData {
  mesh: THREE.Mesh;
  geo: THREE.PlaneGeometry;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed: number;
}

interface ButterflyData {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  centerX: number;
  centerZ: number;
  orbitR: number;
  phase: number;
  flapSpeed: number;
}

export class MeadowAtmosphereEffects {
  public readonly skyMesh: THREE.Mesh;
  private readonly skyMat: THREE.ShaderMaterial;

  private readonly sunbeamsGroup: THREE.Group;
  private readonly sunbeamMat: THREE.ShaderMaterial;

  private readonly particlesPoints: THREE.Points;
  private readonly particlesGeo: THREE.BufferGeometry;
  private readonly particlesMat: THREE.ShaderMaterial;
  private readonly particleCount = 240;
  private readonly particleSeed: Float32Array;

  private readonly ribbons: RibbonData[] = [];
  private readonly ribbonMat: THREE.MeshBasicMaterial;
  private readonly ribbonGroup: THREE.Group;

  private readonly butterflies: ButterflyData[] = [];
  private readonly butterflyGroup: THREE.Group;

  private readonly glowTex: THREE.CanvasTexture;
  private readonly disposables: { dispose: () => void }[] = [];

  constructor(scene: THREE.Scene) {
    this.glowTex = createSoftGlowTexture(64);
    this.disposables.push(this.glowTex);

    // 1. Dynamic Procedural Sky Dome
    const skyGeo = new THREE.SphereGeometry(140, 32, 20);
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uZenith: { value: new THREE.Color(0x5d9be0) },
        uHorizon: { value: new THREE.Color(0xe6f1ea) },
        uGroundTint: { value: new THREE.Color(0x9fb589) },
        uSunColor: { value: new THREE.Color(0xffe9b5) },
        uCloudColor: { value: new THREE.Color(0xfffdf8) },
        uSunDir: { value: new THREE.Vector3(0.5, 0.55, -0.6).normalize() },
        uTime: { value: 0 },
        uStars: { value: 0 },
      },
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.skyMesh.userData.noAO = true;
    this.skyMesh.renderOrder = -10;
    scene.add(this.skyMesh);
    this.disposables.push(skyGeo, this.skyMat);

    // 2. Soft Volumetric Sunbeams (fade near camera so they never create a white veil)
    this.sunbeamsGroup = new THREE.Group();
    this.sunbeamsGroup.userData.noAO = true;
    this.sunbeamMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xffe8b0) },
        uOpacity: { value: 0.085 },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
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
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform float uTime;
        varying vec2 vUv;
        varying float vCamDist;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          float vertFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.2, vUv.y);
          float edgeFade = pow(abs(dot(vNormalView, vViewDir)), 1.6);
          // Fade out smoothly when camera approaches or enters the beam
          float nearFade = smoothstep(3.5, 11.0, vCamDist);
          float farFade = smoothstep(55.0, 22.0, vCamDist);
          float shimmer = 0.85 + 0.15 * sin(vUv.x * 12.0 + uTime * 0.45);
          float alpha = uOpacity * vertFade * edgeFade * nearFade * farFade * shimmer;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const beamGeo = new THREE.CylinderGeometry(1.1, 3.4, 24, 14, 1, true);
    const beamCoords: [number, number][] = [
      [-5, -6],
      [4, -3],
      [-2, 5],
      [7, 4],
    ];
    for (const [bx, bz] of beamCoords) {
      const m = new THREE.Mesh(beamGeo, this.sunbeamMat);
      m.position.set(bx, 9.5, bz);
      m.userData.noAO = true;
      this.sunbeamsGroup.add(m);
    }
    scene.add(this.sunbeamsGroup);
    this.disposables.push(beamGeo, this.sunbeamMat);

    // 3. GPU Drifting Petals / Pollen / Twilight Fireflies
    this.particlesGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(this.particleCount * 3);
    const colors = new Float32Array(this.particleCount * 3);
    const sizes = new Float32Array(this.particleCount);
    this.particleSeed = new Float32Array(this.particleCount * 4);

    const petalPalette = [
      new THREE.Color(0xfff6e5),
      new THREE.Color(0xf7b2c4),
      new THREE.Color(0xfbe28c),
      new THREE.Color(0xd5c4f0),
      new THREE.Color(0xffffff),
    ];

    for (let i = 0; i < this.particleCount; i++) {
      const px = (Math.random() - 0.5) * 34;
      const py = 0.4 + Math.random() * 6.5;
      const pz = (Math.random() - 0.5) * 34;
      positions[i * 3] = px;
      positions[i * 3 + 1] = py;
      positions[i * 3 + 2] = pz;

      const c = petalPalette[i % petalPalette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;

      sizes[i] = 10 + Math.random() * 14;
      this.particleSeed[i * 4] = px;
      this.particleSeed[i * 4 + 1] = py;
      this.particleSeed[i * 4 + 2] = pz;
      this.particleSeed[i * 4 + 3] = Math.random() * Math.PI * 2;
    }

    this.particlesGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.particlesGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    this.particlesGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    this.particlesMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.glowTex },
        uTime: { value: 0 },
        uPixelRatio: { value: 1 },
        uFireflyBlend: { value: 0 },
        uOpacity: { value: 0.78 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aSize;
        uniform float uPixelRatio;
        uniform float uTime;
        uniform float uFireflyBlend;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          float pulse = mix(1.0, 0.45 + 0.55 * sin(uTime * 2.8 + position.x * 1.7 + position.z), uFireflyBlend);
          vColor = mix(aColor, vec3(1.15, 1.02, 0.48), uFireflyBlend);
          vAlpha = pulse * smoothstep(32.0, 12.0, -mvPos.z);
          gl_PointSize = aSize * uPixelRatio * (10.0 / max(2.0, -mvPos.z));
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform float uOpacity;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          if (tex.a < 0.04) discard;
          gl_FragColor = vec4(vColor, tex.a * vAlpha * uOpacity);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.particlesPoints = new THREE.Points(this.particlesGeo, this.particlesMat);
    this.particlesPoints.userData.noAO = true;
    this.particlesPoints.frustumCulled = false;
    scene.add(this.particlesPoints);
    this.disposables.push(this.particlesGeo, this.particlesMat);

    // 4. Silky Translucent Wind-Stream Ribbons (visual cue for wind direction & strength!)
    this.ribbonGroup = new THREE.Group();
    this.ribbonGroup.userData.noAO = true;
    this.ribbonMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.disposables.push(this.ribbonMat);

    for (let i = 0; i < 12; i++) {
      const geo = new THREE.PlaneGeometry(3.8, 0.055, 18, 1);
      const mesh = new THREE.Mesh(geo, this.ribbonMat);
      mesh.userData.noAO = true;
      this.ribbonGroup.add(mesh);
      this.disposables.push(geo);
      this.ribbons.push({
        mesh,
        geo,
        baseX: (Math.random() - 0.5) * 24,
        baseY: 1.0 + Math.random() * 2.6,
        baseZ: (Math.random() - 0.5) * 24,
        phase: Math.random() * Math.PI * 2,
        speed: 0.75 + Math.random() * 0.55,
      });
    }
    scene.add(this.ribbonGroup);

    // 5. Cozy Meadow Butterflies (sculpted 2-wing organic shapes)
    this.butterflyGroup = new THREE.Group();
    this.butterflyGroup.userData.noAO = true;

    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.quadraticCurveTo(0.075, 0.085, 0.11, 0.03);
    wingShape.quadraticCurveTo(0.095, -0.025, 0.045, -0.025);
    wingShape.quadraticCurveTo(0.08, -0.065, 0.04, -0.09);
    wingShape.quadraticCurveTo(0.0, -0.06, 0, 0);
    const wingGeo = new THREE.ShapeGeometry(wingShape, 6);
    this.disposables.push(wingGeo);

    const bfColors = [0xf6c25b, 0xf29cb8, 0x91cde2, 0xfbf0d1, 0xbfa3e8, 0xf08c68];
    for (let i = 0; i < 6; i++) {
      const bMat = new THREE.MeshStandardMaterial({
        color: bfColors[i % bfColors.length],
        roughness: 0.65,
        side: THREE.DoubleSide,
      });
      this.disposables.push(bMat);

      const g = new THREE.Group();
      const leftWing = new THREE.Mesh(wingGeo, bMat);
      leftWing.rotation.x = Math.PI / 2;
      leftWing.scale.x = -1;
      const rightWing = new THREE.Mesh(wingGeo, bMat);
      rightWing.rotation.x = Math.PI / 2;
      g.add(leftWing, rightWing);
      g.userData.noAO = true;

      this.butterflyGroup.add(g);
      const a = (i / 6) * Math.PI * 2;
      this.butterflies.push({
        group: g,
        leftWing,
        rightWing,
        centerX: Math.cos(a) * (3.5 + (i % 3) * 2.5),
        centerZ: Math.sin(a) * (3.5 + (i % 3) * 2.5),
        orbitR: 1.4 + (i % 3) * 0.75,
        phase: i * 1.4,
        flapSpeed: 8.5 + (i % 3) * 1.6,
      });
    }
    scene.add(this.butterflyGroup);
  }

  /** Build a lightweight procedural sky-only PMREM environment matching current lighting preset */
  public bakeEnvironmentMap(
    renderer: THREE.WebGLRenderer,
    sky: SkyStyleConfig,
  ): THREE.Texture {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();

    const envGeo = new THREE.SphereGeometry(20, 20, 12);
    const envMat = new THREE.ShaderMaterial({
      uniforms: {
        uZenith: { value: sky.zenith.clone() },
        uHorizon: { value: sky.horizon.clone() },
        uGroundTint: { value: sky.groundTint.clone() },
        uSunColor: { value: sky.sunColor.clone() },
        uCloudColor: { value: sky.cloudColor.clone() },
        uSunDir: { value: sky.sunDirection.clone().normalize() },
        uTime: { value: 0 },
        uStars: { value: 0 },
      },
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      side: THREE.BackSide,
    });
    const envDome = new THREE.Mesh(envGeo, envMat);
    envScene.add(envDome);

    const rt = pmrem.fromScene(envScene, 0.04);
    envGeo.dispose();
    envMat.dispose();
    pmrem.dispose();
    return rt.texture;
  }

  public applySky(sky: SkyStyleConfig, time: number, showSunbeams: boolean): void {
    const u = this.skyMat.uniforms;
    u.uZenith.value.copy(sky.zenith);
    u.uHorizon.value.copy(sky.horizon);
    u.uGroundTint.value.copy(sky.groundTint);
    u.uSunColor.value.copy(sky.sunColor);
    u.uCloudColor.value.copy(sky.cloudColor);
    u.uSunDir.value.copy(sky.sunDirection).normalize();
    u.uTime.value = time;
    u.uStars.value = sky.starVisibility;

    this.sunbeamsGroup.visible = showSunbeams && sky.sunbeamOpacity > 0.005;
    if (this.sunbeamsGroup.visible) {
      this.sunbeamMat.uniforms.uColor.value.copy(sky.sunColor);
      this.sunbeamMat.uniforms.uOpacity.value = sky.sunbeamOpacity;
      this.sunbeamMat.uniforms.uTime.value = time;
      // Tilt sunbeams to align softly with the sun angle
      const sd = sky.sunDirection;
      this.sunbeamsGroup.rotation.z = -sd.x * 0.42;
      this.sunbeamsGroup.rotation.x = sd.z * 0.42;
    }

    this.particlesMat.uniforms.uFireflyBlend.value = sky.fireflyBlend;
  }

  public update(
    dt: number,
    time: number,
    windDirection: number,
    windSpeed: number,
    pixelRatio: number,
    reduceParticles: boolean,
    reduceMotion: boolean,
  ): void {
    const cosD = Math.cos(windDirection);
    const sinD = Math.sin(windDirection);
    const motionMult = reduceMotion ? 0.35 : 1.0;

    // 1. Update drifting petals / fireflies
    this.particlesMat.uniforms.uTime.value = time;
    this.particlesMat.uniforms.uPixelRatio.value = Math.min(2, pixelRatio);
    this.particlesMat.uniforms.uOpacity.value = reduceParticles ? 0.25 : 0.78;
    const activeCount = reduceParticles ? Math.floor(this.particleCount * 0.3) : this.particleCount;
    this.particlesGeo.setDrawRange(0, activeCount);

    const posAttr = this.particlesGeo.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const driftSpeed = (0.35 + windSpeed * 0.32) * motionMult;

    for (let i = 0; i < activeCount; i++) {
      const idx = i * 3;
      const ph = this.particleSeed[i * 4 + 3];
      let x = arr[idx] + cosD * driftSpeed * dt + Math.sin(time * 0.9 + ph) * 0.16 * dt;
      let z = arr[idx + 2] + sinD * driftSpeed * dt + Math.cos(time * 0.8 + ph) * 0.16 * dt;
      let y = arr[idx + 1] + Math.sin(time * 1.4 + ph * 1.7) * 0.22 * dt;

      if (x > 17) x -= 34;
      if (x < -17) x += 34;
      if (z > 17) z -= 34;
      if (z < -17) z += 34;
      const groundY = groundHeightAt(x, z);
      if (y < groundY + 0.35) y = groundY + 4.8;
      if (y > groundY + 7.2) y = groundY + 0.6;

      arr[idx] = x;
      arr[idx + 1] = y;
      arr[idx + 2] = z;
    }
    posAttr.needsUpdate = true;

    // 2. Update silky wind stream ribbons (opacity rises gently with wind speed)
    const showRibbons = !reduceParticles && windSpeed > 1.2;
    this.ribbonGroup.visible = showRibbons;
    if (showRibbons) {
      const ribbonOpacity = Math.min(0.24, Math.max(0, (windSpeed - 1.2) / 14) * 0.24);
      this.ribbonMat.opacity = ribbonOpacity;

      for (let i = 0; i < this.ribbons.length; i++) {
        const rb = this.ribbons[i];
        const travel = ((time * (1.6 + windSpeed * 0.42) * rb.speed * motionMult + rb.phase * 4) % 28) - 14;
        const perp = (i - 5.5) * 2.1 + Math.sin(time * 0.4 + rb.phase) * 0.8;
        const cx = cosD * travel - sinD * perp;
        const cz = sinD * travel + cosD * perp;
        const cy = groundHeightAt(cx, cz) + rb.baseY;

        rb.mesh.position.set(cx, cy, cz);
        rb.mesh.rotation.y = -windDirection;

        // Undulate ribbon vertices smoothly like silk in the breeze
        const rPos = rb.geo.attributes.position as THREE.BufferAttribute;
        for (let v = 0; v < rPos.count; v++) {
          const lx = rPos.getX(v);
          const waveY = Math.sin(lx * 1.4 - time * 5.2 + rb.phase) * 0.14;
          const waveZ = Math.cos(lx * 1.1 - time * 3.8 + rb.phase) * 0.08;
          rPos.setZ(v, waveZ);
          // Preserve ribbon thickness (+0.0275 / -0.0275)
          const halfW = v < rPos.count / 2 ? 0.028 : -0.028;
          const taper = 1 - Math.abs(lx / 1.9);
          rPos.setY(v, waveY + halfW * Math.max(0.05, taper));
        }
        rPos.needsUpdate = true;
      }
    }

    // 3. Update cozy butterflies
    this.butterflyGroup.visible = !reduceParticles;
    if (!reduceParticles) {
      const windCalm = Math.max(0.25, 1 - windSpeed / 22);
      for (let i = 0; i < this.butterflies.length; i++) {
        const bf = this.butterflies[i];
        const t = time * 0.55 * windCalm * motionMult + bf.phase;
        const x = bf.centerX + Math.cos(t) * bf.orbitR + Math.sin(t * 2.1) * 0.45;
        const z = bf.centerZ + Math.sin(t) * bf.orbitR;
        const y = groundHeightAt(x, z) + 0.85 + Math.sin(t * 3.2) * 0.28;

        const dx = -Math.sin(t) * bf.orbitR + Math.cos(t * 2.1) * 0.94;
        const dz = Math.cos(t) * bf.orbitR;
        bf.group.position.set(x, y, z);
        bf.group.rotation.y = Math.atan2(dx, dz);

        const flap = Math.sin(time * bf.flapSpeed * motionMult + bf.phase) * 0.85;
        bf.leftWing.rotation.z = flap;
        bf.rightWing.rotation.z = -flap;
      }
    }
  }

  public dispose(scene: THREE.Scene): void {
    scene.remove(this.skyMesh);
    scene.remove(this.sunbeamsGroup);
    scene.remove(this.particlesPoints);
    scene.remove(this.ribbonGroup);
    scene.remove(this.butterflyGroup);
    this.disposables.forEach((d) => d.dispose());
  }
}
