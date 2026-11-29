import * as THREE from 'three';

export class WorkshopEffects {
  readonly group = new THREE.Group();

  private readonly dustPoints: THREE.Points;
  private readonly dustGeo: THREE.BufferGeometry;
  private readonly dustMat: THREE.PointsMaterial;
  private readonly dustBasePos: Float32Array;

  private readonly heatWisps: THREE.Points;
  private readonly heatGeo: THREE.BufferGeometry;
  private readonly heatMat: THREE.PointsMaterial;
  private readonly heatPhases: Float32Array;

  private readonly coolMist: THREE.Points;
  private readonly coolGeo: THREE.BufferGeometry;
  private readonly coolMat: THREE.PointsMaterial;
  private readonly coolPhases: Float32Array;

  private readonly lightBeam: THREE.Mesh;
  private readonly beamMat: THREE.ShaderMaterial;

  private readonly maxDust = 90;
  private readonly maxHeat = 36;
  private readonly maxCool = 48;

  constructor() {
    // 1. Volumetric Window Beam Prism (fades with distance & near camera)
    const beamGeo = new THREE.ConeGeometry(0.95, 3.8, 20, 1, true);
    this.beamMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color('#ffd6a0') },
        uOpacity: { value: 0.12 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPos.xyz;
          vec4 mvPos = viewMatrix * worldPos;
          vNormalView = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          float edgeFade = pow(abs(dot(vNormalView, vViewDir)), 1.6);
          float lengthFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
          float camDist = length(cameraPosition - vWorldPos);
          float nearCamFade = smoothstep(0.65, 1.55, camDist);
          float alpha = uOpacity * edgeFade * lengthFade * nearCamFade;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.lightBeam = new THREE.Mesh(beamGeo, this.beamMat);
    this.lightBeam.position.set(-0.95, 0.72, -0.35);
    this.lightBeam.rotation.set(0.45, 0.0, -0.62);
    this.lightBeam.userData.noAO = true;
    this.lightBeam.castShadow = false;
    this.group.add(this.lightBeam);

    // 2. Floating dust motes inside the warm beam
    this.dustGeo = new THREE.BufferGeometry();
    const dustPos = new Float32Array(this.maxDust * 3);
    this.dustBasePos = new Float32Array(this.maxDust * 3);
    for (let i = 0; i < this.maxDust; i += 1) {
      const x = -1.7 + Math.random() * 2.5;
      const y = 0.1 + Math.random() * 1.1;
      const z = -0.6 + Math.random() * 1.2;
      dustPos[i * 3] = x;
      dustPos[i * 3 + 1] = y;
      dustPos[i * 3 + 2] = z;
      this.dustBasePos[i * 3] = x;
      this.dustBasePos[i * 3 + 1] = y;
      this.dustBasePos[i * 3 + 2] = z;
    }
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    this.dustMat = new THREE.PointsMaterial({
      color: 0xffe4bd,
      size: 0.013,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustPoints = new THREE.Points(this.dustGeo, this.dustMat);
    this.dustPoints.userData.noAO = true;
    this.group.add(this.dustPoints);

    // 3. Subtle heat wisps rising from molten crucible
    this.heatGeo = new THREE.BufferGeometry();
    const heatPos = new Float32Array(this.maxHeat * 3);
    this.heatPhases = new Float32Array(this.maxHeat);
    for (let i = 0; i < this.maxHeat; i += 1) {
      this.heatPhases[i] = Math.random();
      heatPos[i * 3] = -1.05 + (Math.random() - 0.5) * 0.14;
      heatPos[i * 3 + 1] = 0.3 + Math.random() * 0.25;
      heatPos[i * 3 + 2] = 0.05 + (Math.random() - 0.5) * 0.14;
    }
    this.heatGeo.setAttribute('position', new THREE.BufferAttribute(heatPos, 3));
    this.heatMat = new THREE.PointsMaterial({
      color: 0xffd5a6,
      size: 0.018,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.heatWisps = new THREE.Points(this.heatGeo, this.heatMat);
    this.heatWisps.userData.noAO = true;
    this.group.add(this.heatWisps);

    // 4. Cool cryo-mist around Resfriador Virtual
    this.coolGeo = new THREE.BufferGeometry();
    const coolPos = new Float32Array(this.maxCool * 3);
    this.coolPhases = new Float32Array(this.maxCool);
    for (let i = 0; i < this.maxCool; i += 1) {
      this.coolPhases[i] = Math.random();
      coolPos[i * 3] = 1.05 + (Math.random() - 0.5) * 0.24;
      coolPos[i * 3 + 1] = 0.12 + Math.random() * 0.28;
      coolPos[i * 3 + 2] = 0.05 + (Math.random() - 0.5) * 0.24;
    }
    this.coolGeo.setAttribute('position', new THREE.BufferAttribute(coolPos, 3));
    this.coolMat = new THREE.PointsMaterial({
      color: 0xbde5f2,
      size: 0.02,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.coolMist = new THREE.Points(this.coolGeo, this.coolMat);
    this.coolMist.userData.noAO = true;
    this.group.add(this.coolMist);
  }

  update(
    elapsed: number,
    dt: number,
    params: {
      crucibleTempC: number;
      coolerActive: boolean;
      coolerPower: number;
      beamOpacity: number;
      beamColor: THREE.Color;
      particleScale: number;
      reducedMotion: boolean;
    },
  ): void {
    this.beamMat.uniforms.uColor.value.copy(params.beamColor);
    this.beamMat.uniforms.uOpacity.value = params.beamOpacity;
    this.lightBeam.visible = params.beamOpacity > 0.01;

    const showParticles = params.particleScale > 0.05;
    this.dustPoints.visible = showParticles;

    const motionScale = params.reducedMotion ? 0.15 : 1.0;

    // Dust drift
    if (showParticles) {
      const dustAttr = this.dustGeo.attributes.position as THREE.BufferAttribute;
      const arr = dustAttr.array as Float32Array;
      const activeDust = Math.floor(this.maxDust * params.particleScale);
      this.dustGeo.setDrawRange(0, activeDust);
      for (let i = 0; i < activeDust; i += 1) {
        const bx = this.dustBasePos[i * 3];
        const by = this.dustBasePos[i * 3 + 1];
        const bz = this.dustBasePos[i * 3 + 2];
        arr[i * 3] = bx + Math.sin(elapsed * 0.35 * motionScale + i) * 0.04;
        arr[i * 3 + 1] = by + Math.cos(elapsed * 0.28 * motionScale + i * 0.7) * 0.03;
        arr[i * 3 + 2] = bz + Math.sin(elapsed * 0.31 * motionScale + i * 1.3) * 0.03;
      }
      dustAttr.needsUpdate = true;
    }

    // Heat wisps rising when molten (> 52C)
    const heatFactor = THREE.MathUtils.clamp((params.crucibleTempC - 48) / 55, 0, 1);
    this.heatWisps.visible = showParticles && heatFactor > 0.02;
    this.heatMat.opacity = heatFactor * 0.28;
    if (this.heatWisps.visible) {
      const heatAttr = this.heatGeo.attributes.position as THREE.BufferAttribute;
      const arr = heatAttr.array as Float32Array;
      const count = Math.floor(this.maxHeat * params.particleScale);
      this.heatGeo.setDrawRange(0, count);
      for (let i = 0; i < count; i += 1) {
        this.heatPhases[i] = (this.heatPhases[i] + dt * 0.45 * motionScale) % 1;
        const p = this.heatPhases[i];
        const angle = i * 2.1 + elapsed * 1.1;
        const r = 0.03 + p * 0.05;
        arr[i * 3] = -1.05 + Math.cos(angle) * r;
        arr[i * 3 + 1] = 0.28 + p * 0.32;
        arr[i * 3 + 2] = 0.05 + Math.sin(angle) * r;
      }
      heatAttr.needsUpdate = true;
    }

    // Cool mist descending from cooler nozzle
    this.coolMist.visible = showParticles && params.coolerActive;
    this.coolMat.opacity = params.coolerActive ? params.coolerPower * 0.32 : 0;
    if (this.coolMist.visible) {
      const coolAttr = this.coolGeo.attributes.position as THREE.BufferAttribute;
      const arr = coolAttr.array as Float32Array;
      const count = Math.floor(this.maxCool * params.particleScale);
      this.coolGeo.setDrawRange(0, count);
      for (let i = 0; i < count; i += 1) {
        this.coolPhases[i] = (this.coolPhases[i] + dt * 0.65 * motionScale) % 1;
        const p = this.coolPhases[i];
        const angle = i * 1.7 + elapsed * 1.4;
        const r = 0.02 + p * 0.14;
        arr[i * 3] = 1.05 + Math.cos(angle) * r;
        arr[i * 3 + 1] = 0.38 - p * 0.29;
        arr[i * 3 + 2] = 0.05 + Math.sin(angle) * r;
      }
      coolAttr.needsUpdate = true;
    }
  }

  dispose(): void {
    this.lightBeam.geometry.dispose();
    this.beamMat.dispose();
    this.dustGeo.dispose();
    this.dustMat.dispose();
    this.heatGeo.dispose();
    this.heatMat.dispose();
    this.coolGeo.dispose();
    this.coolMat.dispose();
  }
}
