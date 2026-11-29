import * as THREE from 'three';

export interface SkyUniforms {
  uTopColor: { value: THREE.Color };
  uMidColor: { value: THREE.Color };
  uHorizonColor: { value: THREE.Color };
  uSunColor: { value: THREE.Color };
  uSunDir: { value: THREE.Vector3 };
  uStarStrength: { value: number };
  uTime: { value: number };
}

export class SceneEffects {
  public group = new THREE.Group();
  public skyUniforms: SkyUniforms;
  private shaftMaterial: THREE.ShaderMaterial;
  private shaftMesh: THREE.Mesh;
  private dustMaterial: THREE.ShaderMaterial;
  private dustPoints: THREE.Points;
  private rainMaterial: THREE.ShaderMaterial;
  private rainLines: THREE.LineSegments;
  private selectionRing: THREE.Mesh;
  private selectionRingMat: THREE.ShaderMaterial;

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  constructor(highDetail: boolean) {
    this.group.name = 'SceneEffects';

    // 1. Dynamic Sky Backdrop outside the window
    this.skyUniforms = {
      uTopColor: { value: new THREE.Color('#2b325c') },
      uMidColor: { value: new THREE.Color('#9a5d73') },
      uHorizonColor: { value: new THREE.Color('#ffad69') },
      uSunColor: { value: new THREE.Color('#ffe0a8') },
      uSunDir: { value: new THREE.Vector3(-0.85, 0.32, -0.2).normalize() },
      uStarStrength: { value: 0.15 },
      uTime: { value: 0 },
    };

    const skyGeom = new THREE.SphereGeometry(28, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms as unknown as Record<string, THREE.IUniform>,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform float uStarStrength;
        uniform float uTime;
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

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
          float elev = clamp(dir.y, 0.0, 1.0);

          vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.32, elev));
          col = mix(col, uTopColor, smoothstep(0.24, 0.85, elev));

          // Soft sun/moon halo
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float glow = pow(sunDot, 10.0) * 0.45 + pow(sunDot, 120.0) * 0.9;
          col += uSunColor * glow;

          // Drifting gentle clouds
          vec2 cloudUv = dir.zy / (max(dir.y, 0.08) + 0.35) * 2.2;
          cloudUv.x += uTime * 0.012;
          float c = noise(cloudUv) * 0.6 + noise(cloudUv * 2.1 + 3.1) * 0.4;
          float cloudMask = smoothstep(0.52, 0.84, c) * smoothstep(0.02, 0.25, elev) * (1.0 - smoothstep(0.6, 0.95, elev));
          col = mix(col, mix(uHorizonColor, uSunColor, 0.45), cloudMask * 0.28);

          // Gentle stars at night (slow breathing, never strobing)
          if (uStarStrength > 0.01 && elev > 0.06) {
            vec2 starCell = floor(dir.zy * 95.0);
            float rnd = hash(starCell);
            if (rnd > 0.986) {
              float twinkle = 0.65 + 0.35 * sin(uTime * 1.1 + rnd * 40.0);
              col += vec3(0.92, 0.95, 1.0) * uStarStrength * twinkle * smoothstep(0.06, 0.3, elev);
            }
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyMesh = new THREE.Mesh(skyGeom, skyMat);
    skyMesh.userData.noAO = true;
    skyMesh.renderOrder = -10;
    this.group.add(skyMesh);
    this.geometries.push(skyGeom);
    this.materials.push(skyMat);

    // 2. Volumetric Window Light Shafts (distance fade + camera proximity fade!)
    const shaftGeom = new THREE.CylinderGeometry(0.68, 1.38, 4.6, 20, 1, true);
    shaftGeom.translate(0, -2.3, 0);
    this.shaftMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color('#ffc27e') },
        uOpacity: { value: 0.24 },
        uTime: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vNormalW;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vNormalW;

        void main() {
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(abs(dot(normalize(vNormalW), viewDir)), 1.65);

          // Soft longitudinal fade from window to floor
          float along = smoothstep(0.0, 0.18, 1.0 - vUv.y) * smoothstep(0.0, 0.65, vUv.y);

          // Subtle window mullion striations
          float stripe = 0.78 + 0.22 * sin(vUv.x * 18.84 + uTime * 0.08);

          // Camera proximity fade so entering the beam never turns into a white veil
          float camDist = length(cameraPosition - vWorldPos);
          float camFade = smoothstep(0.65, 2.25, camDist);

          float alpha = fresnel * along * stripe * camFade * uOpacity;
          if (alpha < 0.002) discard;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });
    this.shaftMesh = new THREE.Mesh(shaftGeom, this.shaftMaterial);
    this.shaftMesh.position.set(-3.02, 2.38, -0.35);
    this.shaftMesh.rotation.z = 0.92;
    this.shaftMesh.rotation.x = 0.14;
    this.shaftMesh.userData.noAO = true;
    this.shaftMesh.castShadow = false;
    this.shaftMesh.receiveShadow = false;
    this.shaftMesh.renderOrder = 3;
    this.group.add(this.shaftMesh);
    this.geometries.push(shaftGeom);
    this.materials.push(this.shaftMaterial);

    // 3. GPU Dust Motes glowing in window beam & around lamps
    const moteCount = highDetail ? 160 : 90;
    const positions = new Float32Array(moteCount * 3);
    const seeds = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      // Cluster slightly more near window shaft & room center
      positions[i * 3] = -2.6 + Math.random() * 4.8;
      positions[i * 3 + 1] = 0.35 + Math.random() * 2.55;
      positions[i * 3 + 2] = -2.2 + Math.random() * 4.2;
      seeds[i * 3] = Math.random() * 6.283;
      seeds[i * 3 + 1] = 0.4 + Math.random() * 0.9;
      seeds[i * 3 + 2] = 0.7 + Math.random() * 1.1;
    }
    const dustGeom = new THREE.BufferGeometry();
    dustGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    dustGeom.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

    this.dustMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color('#ffdca8') },
        uOpacity: { value: 0.65 },
        uMotionScale: { value: 1.0 },
        uPixelRatio: { value: 1.0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aSeed;
        uniform float uTime;
        uniform float uMotionScale;
        uniform float uPixelRatio;
        varying float vAlpha;

        void main() {
          vec3 p = position;
          float t = uTime * 0.28 * uMotionScale + aSeed.x;
          p.x += sin(t * aSeed.y) * 0.12;
          p.y += cos(t * 0.72 + aSeed.x) * 0.08;
          p.z += sin(t * 0.61 + aSeed.z) * 0.11;

          vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPos;

          // Brighter inside the left-window sunbeam and center room
          float beamZone = 1.0 - smoothstep(0.4, 3.6, length(p - vec3(-1.3, 1.5, -0.35)));
          float softPulse = 0.55 + 0.45 * sin(uTime * 0.85 * uMotionScale + aSeed.x * 3.0);
          float camFade = smoothstep(0.35, 1.2, -mvPos.z);
          vAlpha = (0.28 + 0.72 * beamZone) * softPulse * camFade;

          gl_PointSize = clamp((13.0 * aSeed.z * uPixelRatio) / max(-mvPos.z, 0.5), 1.5, 14.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vAlpha;

        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c);
          if (d > 0.5) discard;
          float soft = pow(1.0 - d * 2.0, 2.2);
          gl_FragColor = vec4(uColor, soft * vAlpha * uOpacity);
        }
      `,
    });

    this.dustPoints = new THREE.Points(dustGeom, this.dustMaterial);
    this.dustPoints.userData.noAO = true;
    this.dustPoints.frustumCulled = false;
    this.dustPoints.renderOrder = 4;
    this.group.add(this.dustPoints);
    this.geometries.push(dustGeom);
    this.materials.push(this.dustMaterial);

    // 4. Gentle Rain Streaks outside the window (only visible in calmRain preset)
    const dropCount = highDetail ? 140 : 75;
    const rainPos = new Float32Array(dropCount * 6);
    const rainPhase = new Float32Array(dropCount * 2);
    for (let i = 0; i < dropCount; i++) {
      const rx = -3.75 - Math.random() * 2.4;
      const ry = Math.random() * 4.5;
      const rz = -2.2 + Math.random() * 4.0;
      const len = 0.22 + Math.random() * 0.16;
      const ph = Math.random() * 10.0;

      rainPos[i * 6] = rx;
      rainPos[i * 6 + 1] = ry;
      rainPos[i * 6 + 2] = rz;
      rainPos[i * 6 + 3] = rx;
      rainPos[i * 6 + 4] = ry - len;
      rainPos[i * 6 + 5] = rz + 0.04;

      rainPhase[i * 2] = ph;
      rainPhase[i * 2 + 1] = ph;
    }
    const rainGeom = new THREE.BufferGeometry();
    rainGeom.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    rainGeom.setAttribute('aPhase', new THREE.BufferAttribute(rainPhase, 1));

    this.rainMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uStrength: { value: 0 },
        uMotionScale: { value: 1.0 },
      },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute float aPhase;
        uniform float uTime;
        uniform float uMotionScale;
        void main() {
          vec3 p = position;
          float fall = mod(uTime * 2.6 * uMotionScale + aPhase, 4.6);
          p.y = 4.2 - fall + (position.y - floor(position.y));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uStrength;
        void main() {
          if (uStrength < 0.01) discard;
          gl_FragColor = vec4(0.78, 0.86, 0.95, 0.34 * uStrength);
        }
      `,
    });
    this.rainLines = new THREE.LineSegments(rainGeom, this.rainMaterial);
    this.rainLines.userData.noAO = true;
    this.rainLines.frustumCulled = false;
    this.group.add(this.rainLines);
    this.geometries.push(rainGeom);
    this.materials.push(this.rainMaterial);

    // 5. Soft Golden Selection Halo Ring for hovered/selected interactive objects
    const ringGeom = new THREE.PlaneGeometry(1, 1);
    ringGeom.rotateX(-Math.PI / 2);
    this.selectionRingMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color('#ffd996') },
        uOpacity: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float d = length(vUv - 0.5) * 2.0;
          float ring = smoothstep(0.68, 0.86, d) * (1.0 - smoothstep(0.86, 1.0, d));
          float inner = (1.0 - smoothstep(0.0, 0.88, d)) * 0.16;
          float a = (ring * 0.85 + inner) * uOpacity;
          if (a < 0.004) discard;
          gl_FragColor = vec4(uColor, a);
        }
      `,
    });
    this.selectionRing = new THREE.Mesh(ringGeom, this.selectionRingMat);
    this.selectionRing.userData.noAO = true;
    this.selectionRing.visible = false;
    this.selectionRing.renderOrder = 5;
    this.group.add(this.selectionRing);
    this.geometries.push(ringGeom);
    this.materials.push(this.selectionRingMat);
  }

  public setHighlight(
    visible: boolean,
    pos?: THREE.Vector3,
    radius = 0.45,
    colorHex?: string,
  ): void {
    this.selectionRing.visible = visible;
    if (visible && pos) {
      this.selectionRing.position.set(pos.x, pos.y + 0.018, pos.z);
      this.selectionRing.scale.set(radius * 2.2, 1, radius * 2.2);
      if (colorHex) {
        this.selectionRingMat.uniforms.uColor.value.set(colorHex);
      }
      this.selectionRingMat.uniforms.uOpacity.value = 0.85;
    } else {
      this.selectionRingMat.uniforms.uOpacity.value = 0;
    }
  }

  public update(
    elapsed: number,
    shaftOpacity: number,
    shaftColor: THREE.Color,
    rainStrength: number,
    reduceParticles: boolean,
    reduceMotion: boolean,
    pixelRatio: number,
  ): void {
    const motionScale = reduceMotion ? 0.15 : 1.0;

    this.skyUniforms.uTime.value = elapsed * motionScale;

    this.shaftMaterial.uniforms.uTime.value = elapsed * motionScale;
    this.shaftMaterial.uniforms.uColor.value.copy(shaftColor);
    this.shaftMaterial.uniforms.uOpacity.value = shaftOpacity;
    this.shaftMesh.visible = shaftOpacity > 0.01;

    this.dustPoints.visible = !reduceParticles;
    this.dustMaterial.uniforms.uTime.value = elapsed;
    this.dustMaterial.uniforms.uMotionScale.value = motionScale;
    this.dustMaterial.uniforms.uPixelRatio.value = pixelRatio;
    this.dustMaterial.uniforms.uColor.value.copy(shaftColor).lerp(new THREE.Color('#ffdfa6'), 0.45);
    this.dustMaterial.uniforms.uOpacity.value = reduceParticles ? 0 : 0.62;

    const effectiveRain = reduceParticles ? rainStrength * 0.35 : rainStrength;
    this.rainLines.visible = effectiveRain > 0.02;
    this.rainMaterial.uniforms.uTime.value = elapsed;
    this.rainMaterial.uniforms.uStrength.value = effectiveRain;
    this.rainMaterial.uniforms.uMotionScale.value = motionScale;
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
