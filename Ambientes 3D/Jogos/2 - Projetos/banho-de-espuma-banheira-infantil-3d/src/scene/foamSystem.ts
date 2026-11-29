import * as THREE from 'three';
import type { WaterSimulation } from './waterSim';

interface FoamPuff {
  active: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  baseRadius: number;
  scale: number;
  targetScale: number;
  phase: number;
  heightOffset: number;
}

interface AirBubble {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  life: number;
  maxLife: number;
  wobblePhase: number;
}

interface SplashDrop {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  life: number;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

/**
 * GPU-friendly InstancedMesh system for:
 *  1) Floating fluffy 3D soap foam islands riding the real water waves
 *  2) Rising iridescent translucent soap bubbles (poppable on tap!)
 *  3) Soft water splash droplets (from faucet & whale toy)
 */
export class FoamAndBubblesSystem {
  public readonly group = new THREE.Group();
  public readonly foamMesh: THREE.InstancedMesh;
  public readonly bubbleMesh: THREE.InstancedMesh;
  public readonly dropletMesh: THREE.InstancedMesh;

  private readonly maxFoam = 320;
  private readonly maxBubbles = 68;
  private readonly maxDroplets = 48;

  private readonly puffs: FoamPuff[] = [];
  private readonly bubbles: AirBubble[] = [];
  private readonly droplets: SplashDrop[] = [];

  private readonly bubbleMat: THREE.ShaderMaterial;
  private readonly foamMat: THREE.MeshPhysicalMaterial;
  private readonly dropletMat: THREE.MeshStandardMaterial;

  private reducedParticles = false;
  private motionFactor = 1.0;
  private bubbleSpawnTimer = 0;
  private activeFoamCount = 0;

  constructor() {
    // 1. Creamy soft bath foam puffs (subdivided smooth spheres with slight organic variation)
    const foamGeo = new THREE.IcosahedronGeometry(1, 2);
    this.foamMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#fffdf9'),
      roughness: 0.42,
      metalness: 0.0,
      clearcoat: 0.35,
      clearcoatRoughness: 0.32,
      sheen: 0.65,
      sheenColor: new THREE.Color('#e6f8fb'),
      sheenRoughness: 0.5,
      envMapIntensity: 0.9,
    });

    this.foamMesh = new THREE.InstancedMesh(foamGeo, this.foamMat, this.maxFoam);
    this.foamMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.foamMesh.frustumCulled = false;
    this.foamMesh.castShadow = false;
    this.foamMesh.receiveShadow = true;
    this.foamMesh.userData.noAO = true;

    for (let i = 0; i < this.maxFoam; i++) {
      this.puffs.push({
        active: false,
        x: 0,
        z: 0,
        vx: 0,
        vz: 0,
        baseRadius: 0.04,
        scale: 0,
        targetScale: 0,
        phase: Math.random() * Math.PI * 2,
        heightOffset: 0.008 + Math.random() * 0.018,
      });
      // Subtle pearlescent cream / pastel aqua tint per puff
      const t = Math.random();
      _color.setRGB(
        0.97 + t * 0.03,
        0.985 + (1 - t) * 0.015,
        0.99 + Math.random() * 0.01,
      );
      this.foamMesh.setColorAt(i, _color);
    }
    if (this.foamMesh.instanceColor) this.foamMesh.instanceColor.needsUpdate = true;

    // 2. Iridescent translucent floating soap bubbles (custom GLSL Fresnel rainbow shader)
    const bubbleGeo = new THREE.SphereGeometry(1, 18, 14);
    this.bubbleMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uLightDir: { value: new THREE.Vector3(0.5, 0.8, 0.3).normalize() },
      },
      vertexShader: `
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vWorldPos = worldPos.xyz;
          mat3 instNormalMat = mat3(modelMatrix * instanceMatrix);
          vNormalW = normalize(instNormalMat * normal);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uLightDir;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;

        void main() {
          vec3 N = normalize(vNormalW);
          vec3 V = normalize(cameraPosition - vWorldPos);
          float ndotv = clamp(dot(N, V), 0.0, 1.0);
          float fresnel = pow(1.0 - ndotv, 2.3);

          // Thin-film soap iridescence rainbow spectrum
          float phase = fresnel * 5.2 + vWorldPos.y * 2.2 + uTime * 0.8;
          vec3 rainbow = 0.55 + 0.45 * cos(phase + vec3(0.0, 2.094, 4.188));

          // Crisp sunlit specular highlight
          vec3 H = normalize(uLightDir + V);
          float spec = pow(max(dot(N, H), 0.0), 48.0);

          vec3 col = mix(vec3(0.85, 0.96, 1.0), rainbow, 0.65) * 0.95 + vec3(1.0) * spec * 1.35;
          float alpha = clamp(0.14 + fresnel * 0.66 + spec * 0.6, 0.1, 0.9);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });

    this.bubbleMesh = new THREE.InstancedMesh(bubbleGeo, this.bubbleMat, this.maxBubbles);
    this.bubbleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bubbleMesh.frustumCulled = false;
    this.bubbleMesh.renderOrder = 8;
    this.bubbleMesh.userData.noAO = true;

    for (let i = 0; i < this.maxBubbles; i++) {
      this.bubbles.push({
        active: false,
        x: 0,
        y: -5,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        radius: 0.03,
        life: 0,
        maxLife: 1,
        wobblePhase: Math.random() * Math.PI * 2,
      });
    }

    // 3. Soft shimmering water splash droplets
    const dropGeo = new THREE.SphereGeometry(1, 10, 8);
    this.dropletMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#dcf8ff'),
      roughness: 0.1,
      metalness: 0.05,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.dropletMesh = new THREE.InstancedMesh(dropGeo, this.dropletMat, this.maxDroplets);
    this.dropletMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.dropletMesh.frustumCulled = false;
    this.dropletMesh.renderOrder = 7;
    this.dropletMesh.userData.noAO = true;

    for (let i = 0; i < this.maxDroplets; i++) {
      this.droplets.push({
        active: false,
        x: 0,
        y: -5,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        radius: 0.012,
        life: 0,
      });
    }

    this.group.add(this.foamMesh, this.bubbleMesh, this.dropletMesh);
  }

  public setSensoryOptions(reducedParticles: boolean, reducedMotion: boolean): void {
    this.reducedParticles = reducedParticles;
    this.motionFactor = reducedMotion ? 0.35 : 1.0;
  }

  public getActiveFoamCount(): number {
    return this.activeFoamCount;
  }

  public getFoamDensity(): number {
    return this.activeFoamCount / this.maxFoam;
  }

  /**
   * Seeds cozy initial patches of fluffy soap foam around the edges of the tub.
   */
  public seedInitialFoam(density = 0.34, rx = 1.05, rz = 0.64): void {
    this.clearFoam();
    const clusters = Math.max(2, Math.round(density * 14));
    for (let c = 0; c < clusters; c++) {
      const angle = (c / clusters) * Math.PI * 2 + Math.random() * 0.5;
      const dist = 0.42 + Math.random() * 0.36;
      const cx = Math.cos(angle) * rx * dist;
      const cz = Math.sin(angle) * rz * dist;
      this.spawnFoamCluster(cx, cz, 7 + Math.floor(Math.random() * 6), 0.16);
    }
  }

  public clearFoam(): void {
    for (const p of this.puffs) {
      p.active = false;
      p.scale = 0;
      p.targetScale = 0;
    }
    this.activeFoamCount = 0;
  }

  /**
   * Spawns a soft cluster of foam puffs at world (wx, wz).
   */
  public spawnFoamCluster(wx: number, wz: number, count = 8, spread = 0.14): number {
    const limit = this.reducedParticles ? Math.floor(this.maxFoam * 0.55) : this.maxFoam;
    let spawned = 0;

    for (let k = 0; k < count; k++) {
      let slot = this.puffs.find((p, idx) => idx < limit && !p.active);
      if (!slot) {
        // Gently recycle the smallest/oldest puff so children can keep painting foam endlessly
        slot = this.puffs[Math.floor(Math.random() * limit)];
      }
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.sqrt(Math.random()) * spread;
      const isCenter = dist < spread * 0.45;

      slot.active = true;
      slot.x = wx + Math.cos(angle) * dist;
      slot.z = wz + Math.sin(angle) * dist;
      slot.vx = Math.cos(angle) * (0.04 + Math.random() * 0.05);
      slot.vz = Math.sin(angle) * (0.04 + Math.random() * 0.05);
      slot.baseRadius = isCenter
        ? 0.042 + Math.random() * 0.028
        : 0.024 + Math.random() * 0.024;
      slot.scale = 0.08;
      slot.targetScale = 1.0;
      slot.heightOffset = isCenter ? 0.018 + Math.random() * 0.016 : 0.006 + Math.random() * 0.01;
      spawned++;
    }

    // Spawn 1-2 rising iridescent bubbles from the new foam
    const bubbleChance = this.reducedParticles ? 0.35 : 0.9;
    if (Math.random() < bubbleChance) {
      this.spawnAirBubble(wx, 0.55, wz);
    }

    return spawned;
  }

  public spawnAirBubble(wx: number, wy: number, wz: number, big = false): void {
    const limit = this.reducedParticles ? Math.floor(this.maxBubbles * 0.45) : this.maxBubbles;
    const slot = this.bubbles.find((b, idx) => idx < limit && !b.active);
    if (!slot) return;

    slot.active = true;
    slot.x = wx + (Math.random() - 0.5) * 0.14;
    slot.y = wy + 0.04;
    slot.z = wz + (Math.random() - 0.5) * 0.14;
    slot.vx = (Math.random() - 0.5) * 0.06;
    slot.vy = 0.16 + Math.random() * 0.14;
    slot.vz = (Math.random() - 0.5) * 0.06;
    slot.radius = big ? 0.052 + Math.random() * 0.028 : 0.024 + Math.random() * 0.034;
    slot.life = 0;
    slot.maxLife = 4.2 + Math.random() * 3.4;
    slot.wobblePhase = Math.random() * Math.PI * 2;
  }

  public spawnSplash(wx: number, wy: number, wz: number, count = 6, upward = 0.85): void {
    const actualCount = this.reducedParticles ? Math.max(2, Math.floor(count * 0.5)) : count;
    let made = 0;
    for (const d of this.droplets) {
      if (d.active) continue;
      const a = Math.random() * Math.PI * 2;
      const spd = 0.16 + Math.random() * 0.32;
      d.active = true;
      d.x = wx + (Math.random() - 0.5) * 0.04;
      d.y = wy + 0.02;
      d.z = wz + (Math.random() - 0.5) * 0.04;
      d.vx = Math.cos(a) * spd;
      d.vy = upward * (0.65 + Math.random() * 0.65);
      d.vz = Math.sin(a) * spd;
      d.radius = 0.008 + Math.random() * 0.009;
      d.life = 0.45 + Math.random() * 0.25;
      made++;
      if (made >= actualCount) break;
    }
  }

  /**
   * Pushes nearby foam puffs gently away from a touch, wave, or moving toy.
   */
  public pushFoam(wx: number, wz: number, radius = 0.24, force = 0.6): void {
    const r2 = radius * radius;
    for (const p of this.puffs) {
      if (!p.active) continue;
      const dx = p.x - wx;
      const dz = p.z - wz;
      const d2 = dx * dx + dz * dz;
      if (d2 > r2 || d2 < 0.0001) continue;
      const dist = Math.sqrt(d2);
      const push = (1 - dist / radius) * force;
      p.vx += (dx / dist) * push;
      p.vz += (dz / dist) * push;
    }
  }

  /**
   * Checks if a world-space ray passes close to an active rising soap bubble and pops it!
   */
  public tryPopBubbleByRay(ray: THREE.Ray): { x: number; y: number; z: number } | null {
    const closest = new THREE.Vector3();
    for (const b of this.bubbles) {
      if (!b.active) continue;
      closest.set(b.x, b.y, b.z);
      const distSq = ray.distanceSqToPoint(closest);
      const hitR = b.radius * 2.2 + 0.045;
      if (distSq <= hitR * hitR) {
        b.active = false;
        this.spawnSplash(b.x, b.y, b.z, 5, 0.35);
        return { x: b.x, y: b.y, z: b.z };
      }
    }
    return null;
  }

  public update(dt: number, elapsed: number, water: WaterSimulation, faucetOn: boolean): void {
    const safeDt = Math.min(dt, 0.05);
    const { rx, rz } = water.getRadii();
    const waterY = water.getWaterY();

    this.bubbleMat.uniforms.uTime.value = elapsed;

    // Gentle passive floating bubbles rising from foam patches
    this.bubbleSpawnTimer += safeDt * this.motionFactor;
    const spawnInterval = this.reducedParticles ? 1.8 : faucetOn ? 0.45 : 0.85;
    if (this.bubbleSpawnTimer >= spawnInterval && this.activeFoamCount > 8) {
      this.bubbleSpawnTimer = 0;
      const activePuffs = this.puffs.filter((p) => p.active);
      if (activePuffs.length > 0) {
        const pick = activePuffs[Math.floor(Math.random() * activePuffs.length)];
        this.spawnAirBubble(pick.x, waterY + 0.02, pick.z);
      }
    }

    // Update floating foam puffs
    let activeCount = 0;
    const maxRx = rx - 0.065;
    const maxRz = rz - 0.065;

    for (let i = 0; i < this.maxFoam; i++) {
      const p = this.puffs[i];
      if (!p.active) {
        _dummy.position.set(0, -10, 0);
        _dummy.scale.setScalar(0.0001);
        _dummy.updateMatrix();
        this.foamMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      activeCount++;
      p.scale = THREE.MathUtils.damp(p.scale, p.targetScale, 5.5, safeDt);

      // Gentle drift guided by water surface slope
      const sample = water.sampleWave(p.x, p.z);
      p.vx += sample.nx * 0.28 * safeDt * this.motionFactor;
      p.vz += sample.nz * 0.28 * safeDt * this.motionFactor;

      // Damping
      const damp = Math.exp(-3.4 * safeDt);
      p.vx *= damp;
      p.vz *= damp;

      p.x += p.vx * safeDt * this.motionFactor;
      p.z += p.vz * safeDt * this.motionFactor;

      // Keep inside oval tub boundary smoothly
      const ex = p.x / Math.max(0.15, maxRx);
      const ez = p.z / Math.max(0.15, maxRz);
      const ed = Math.hypot(ex, ez);
      if (ed > 0.96) {
        const inv = 0.96 / ed;
        p.x *= inv;
        p.z *= inv;
        p.vx *= -0.25;
        p.vz *= -0.25;
      }

      const breathe = 1 + Math.sin(elapsed * 1.9 + p.phase) * 0.04 * this.motionFactor;
      const r = p.baseRadius * p.scale * breathe;

      _dummy.position.set(p.x, sample.height + p.heightOffset * p.scale, p.z);
      _dummy.rotation.set(0, p.phase, 0);
      // Soft pillow-like flattened foam puff silhouette
      _dummy.scale.set(r * 1.15, r * 0.68, r * 1.12);
      _dummy.updateMatrix();
      this.foamMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.activeFoamCount = activeCount;
    this.foamMesh.instanceMatrix.needsUpdate = true;

    // Update rising iridescent soap bubbles
    for (let i = 0; i < this.maxBubbles; i++) {
      const b = this.bubbles[i];
      if (!b.active) {
        _dummy.position.set(0, -10, 0);
        _dummy.scale.setScalar(0.0001);
        _dummy.updateMatrix();
        this.bubbleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      b.life += safeDt;
      if (b.life >= b.maxLife || b.y > 2.45) {
        b.active = false;
        _dummy.position.set(0, -10, 0);
        _dummy.scale.setScalar(0.0001);
        _dummy.updateMatrix();
        this.bubbleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      const sway = Math.sin(elapsed * 2.1 + b.wobblePhase) * 0.08 * this.motionFactor;
      const swayZ = Math.cos(elapsed * 1.7 + b.wobblePhase) * 0.08 * this.motionFactor;
      b.x += (b.vx + sway) * safeDt * this.motionFactor;
      b.y += b.vy * safeDt * this.motionFactor;
      b.z += (b.vz + swayZ) * safeDt * this.motionFactor;

      const fadeIn = Math.min(1, b.life / 0.25);
      const fadeOut = Math.min(1, (b.maxLife - b.life) / 0.35);
      const wobble = 1 + Math.sin(elapsed * 6 + b.wobblePhase) * 0.05;
      const rad = b.radius * fadeIn * fadeOut;

      _dummy.position.set(b.x, b.y, b.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(rad * wobble, rad / wobble, rad * wobble);
      _dummy.updateMatrix();
      this.bubbleMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.bubbleMesh.instanceMatrix.needsUpdate = true;

    // Update water splash droplets
    for (let i = 0; i < this.maxDroplets; i++) {
      const d = this.droplets[i];
      if (!d.active) {
        _dummy.position.set(0, -10, 0);
        _dummy.scale.setScalar(0.0001);
        _dummy.updateMatrix();
        this.dropletMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      d.life -= safeDt;
      d.vy -= 3.6 * safeDt;
      d.x += d.vx * safeDt;
      d.y += d.vy * safeDt;
      d.z += d.vz * safeDt;

      if (d.life <= 0 || d.y < waterY - 0.02) {
        d.active = false;
        _dummy.position.set(0, -10, 0);
        _dummy.scale.setScalar(0.0001);
        _dummy.updateMatrix();
        this.dropletMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      _dummy.position.set(d.x, d.y, d.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(d.radius, d.radius * 1.25, d.radius);
      _dummy.updateMatrix();
      this.dropletMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.dropletMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.foamMesh.geometry.dispose();
    this.foamMat.dispose();
    this.bubbleMesh.geometry.dispose();
    this.bubbleMat.dispose();
    this.dropletMesh.geometry.dispose();
    this.dropletMat.dispose();
  }
}
