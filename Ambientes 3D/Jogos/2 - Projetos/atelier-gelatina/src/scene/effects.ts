import * as THREE from 'three';

interface DropletParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  life: number;
  scale: number;
  color: THREE.Color;
}

export class AtelierEffects {
  public readonly group = new THREE.Group();
  private beamMat: THREE.ShaderMaterial;
  private beamMeshes: THREE.Mesh[] = [];
  private dustPoints: THREE.Points;
  private dustMat: THREE.ShaderMaterial;
  private dropletMesh: THREE.InstancedMesh;
  private droplets: DropletParticle[] = [];
  private sliceLine: THREE.Line;
  private sliceLinePosAttr: THREE.BufferAttribute;
  private sliceMat: THREE.LineBasicMaterial;

  private reducedParticles = false;
  private reducedMotion = false;
  private dummy = new THREE.Object3D();
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(dustTexture: THREE.Texture) {
    // --- 1. Volumetric Sunbeams streaming from the studio window (left) ---
    this.beamMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color('#FFE4B3') },
        uOpacity: { value: 0.14 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;

        void main() {
          // Soft longitudinal and lateral beam falloff
          float along = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
          float across = sin(vUv.x * 3.14159265);
          across = pow(clamp(across, 0.0, 1.0), 1.6);

          // Gentle noise-like animated shimmer ribbons
          float ribbon = 0.72 + 0.28 * sin(vUv.x * 16.0 + uTime * 0.25) * cos(vUv.y * 8.0 - uTime * 0.18);

          // Fade smoothly when camera approaches beam so it never becomes a white veil
          float camDist = length(cameraPosition - vWorldPos);
          float nearCamFade = smoothstep(1.1, 2.8, camDist);

          // Soft grazing fade
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float angleFade = abs(dot(normalize(vWorldNormal), viewDir));
          angleFade = smoothstep(0.05, 0.55, angleFade);

          float alpha = along * across * ribbon * nearCamFade * angleFade * uOpacity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.disposables.push(this.beamMat);

    const beamGeo = new THREE.PlaneGeometry(1.75, 5.8);
    this.disposables.push(beamGeo);

    const beamSpecs = [
      { pos: [-2.15, 1.48, -0.55], rotZ: -0.96, rotY: 0.14 },
      { pos: [-1.85, 1.32, 0.35], rotZ: -0.98, rotY: -0.08 },
    ];

    for (const spec of beamSpecs) {
      const m = new THREE.Mesh(beamGeo, this.beamMat);
      m.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      m.rotation.set(0.18, spec.rotY, spec.rotZ);
      m.userData.noAO = true;
      m.castShadow = false;
      m.receiveShadow = false;
      m.renderOrder = 5;
      this.beamMeshes.push(m);
      this.group.add(m);
    }

    // --- 2. Floating Sunlit Dust Motes inside the Window Beams ---
    const dustCount = 95;
    const dustPositions = new Float32Array(dustCount * 3);
    const dustSeeds = new Float32Array(dustCount * 3);

    for (let i = 0; i < dustCount; i++) {
      dustPositions[i * 3] = -3.6 + Math.random() * 5.6;
      dustPositions[i * 3 + 1] = 0.25 + Math.random() * 2.35;
      dustPositions[i * 3 + 2] = -1.6 + Math.random() * 3.1;

      dustSeeds[i * 3] = Math.random() * Math.PI * 2;
      dustSeeds[i * 3 + 1] = 0.4 + Math.random() * 0.9;
      dustSeeds[i * 3 + 2] = 0.03 + Math.random() * 0.045;
    }

    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dustSeeds, 3));
    this.disposables.push(dustGeo);

    this.dustMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uMotionScale: { value: 1 },
        uOpacity: { value: 0.55 },
        uColor: { value: new THREE.Color('#FFF4D6') },
        uMap: { value: dustTexture },
      },
      vertexShader: `
        attribute vec3 aSeed;
        uniform float uTime;
        uniform float uMotionScale;
        varying float vBeamMask;
        varying float vTwinkle;
        void main() {
          vec3 p = position;
          float t = uTime * aSeed.y * 0.35 * uMotionScale;
          p.x += sin(t + aSeed.x) * 0.16;
          p.y += cos(t * 0.8 + aSeed.x * 1.3) * 0.12;
          p.z += sin(t * 0.65 + aSeed.x * 0.7) * 0.14;

          // Brightest inside the diagonal sunlit beam corridor from (-4.2, 2.3) toward (0.8, 0.2)
          float beamDist = abs((p.y - 0.5) + (p.x + 1.4) * 0.52);
          vBeamMask = smoothstep(1.85, 0.25, beamDist) * smoothstep(2.1, 0.5, abs(p.z));
          vTwinkle = 0.55 + 0.45 * sin(uTime * 1.4 * uMotionScale + aSeed.x * 3.0);

          vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp((aSeed.z * 520.0) / max(0.8, -mvPos.z), 2.0, 14.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vBeamMask;
        varying float vTwinkle;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          float a = tex.a * vBeamMask * vTwinkle * uOpacity;
          if (a < 0.01) discard;
          gl_FragColor = vec4(uColor, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.disposables.push(this.dustMat);

    this.dustPoints = new THREE.Points(dustGeo, this.dustMat);
    this.dustPoints.userData.noAO = true;
    this.dustPoints.renderOrder = 6;
    this.group.add(this.dustPoints);

    // --- 3. Interactive Glossy Jelly Mist / Splash Droplets (InstancedMesh Pool) ---
    const maxDroplets = 72;
    const dropGeo = new THREE.SphereGeometry(0.036, 10, 8);
    const dropMat = new THREE.MeshPhysicalMaterial({
      color: '#FFFFFF',
      roughness: 0.08,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.85,
    });
    this.disposables.push(dropGeo, dropMat);

    this.dropletMesh = new THREE.InstancedMesh(dropGeo, dropMat, maxDroplets);
    this.dropletMesh.frustumCulled = false;
    this.dropletMesh.userData.noAO = true;
    this.dropletMesh.castShadow = false;
    this.dropletMesh.renderOrder = 4;

    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color('#FFFFFF');
    for (let i = 0; i < maxDroplets; i++) {
      this.droplets.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        life: 0.6,
        scale: 1,
        color: new THREE.Color('#FFFFFF'),
      });
      this.dropletMesh.setMatrixAt(i, zeroMat);
      this.dropletMesh.setColorAt(i, white);
    }
    this.dropletMesh.instanceMatrix.needsUpdate = true;
    if (this.dropletMesh.instanceColor) this.dropletMesh.instanceColor.needsUpdate = true;
    this.group.add(this.dropletMesh);

    // --- 4. Glowing Brass Slice Wire Preview ---
    const lineGeo = new THREE.BufferGeometry();
    const linePts = new Float32Array(2 * 3);
    this.sliceLinePosAttr = new THREE.BufferAttribute(linePts, 3);
    lineGeo.setAttribute('position', this.sliceLinePosAttr);
    this.disposables.push(lineGeo);

    this.sliceMat = new THREE.LineBasicMaterial({
      color: '#FFE6A8',
      transparent: true,
      opacity: 0.92,
      depthTest: false,
    });
    this.disposables.push(this.sliceMat);

    this.sliceLine = new THREE.Line(lineGeo, this.sliceMat);
    this.sliceLine.visible = false;
    this.sliceLine.userData.noAO = true;
    this.sliceLine.renderOrder = 20;
    this.group.add(this.sliceLine);
  }

  public setSensoryOptions(reducedParticles: boolean, reducedMotion: boolean): void {
    this.reducedParticles = reducedParticles;
    this.reducedMotion = reducedMotion;
    this.dustPoints.visible = !reducedParticles;
    this.dustMat.uniforms.uMotionScale.value = reducedMotion ? 0.15 : 1.0;
  }

  public setLightAppearance(sunColor: THREE.Color, beamOpacity: number, dustOpacity: number): void {
    this.beamMat.uniforms.uColor.value.copy(sunColor);
    this.beamMat.uniforms.uOpacity.value = beamOpacity;
    this.dustMat.uniforms.uColor.value.copy(sunColor).lerp(new THREE.Color('#FFFFFF'), 0.35);
    this.dustMat.uniforms.uOpacity.value = this.reducedParticles ? 0 : dustOpacity;
  }

  public showSliceLine(start: THREE.Vector3, end: THREE.Vector3): void {
    this.sliceLinePosAttr.setXYZ(0, start.x, start.y, start.z);
    this.sliceLinePosAttr.setXYZ(1, end.x, end.y, end.z);
    this.sliceLinePosAttr.needsUpdate = true;
    this.sliceLine.visible = true;
  }

  public hideSliceLine(): void {
    this.sliceLine.visible = false;
  }

  public emitDroplets(origin: THREE.Vector3, colorHex: string, count: number, speed = 1.4): void {
    if (this.reducedParticles) return;
    const actualCount = this.reducedMotion ? Math.ceil(count * 0.4) : count;
    let spawned = 0;
    for (let i = 0; i < this.droplets.length && spawned < actualCount; i++) {
      const p = this.droplets[i];
      if (!p.active) {
        p.active = true;
        p.age = 0;
        p.life = 0.48 + Math.random() * 0.36;
        p.scale = 0.55 + Math.random() * 0.85;
        p.pos.copy(origin).addScaledVector(
          new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.4, Math.random() - 0.5),
          0.16,
        );
        const angle = Math.random() * Math.PI * 2;
        const radial = (0.4 + Math.random() * 0.9) * speed;
        p.vel.set(Math.cos(angle) * radial, (0.9 + Math.random() * 1.1) * speed, Math.sin(angle) * radial);
        p.color.set(colorHex).offsetHSL(0, 0.05, 0.14);
        this.dropletMesh.setColorAt(i, p.color);
        spawned++;
      }
    }
    if (spawned > 0 && this.dropletMesh.instanceColor) {
      this.dropletMesh.instanceColor.needsUpdate = true;
    }
  }

  public update(dt: number, elapsed: number): void {
    this.beamMat.uniforms.uTime.value = this.reducedMotion ? elapsed * 0.2 : elapsed;
    this.dustMat.uniforms.uTime.value = elapsed;

    let anyUpdated = false;
    for (let i = 0; i < this.droplets.length; i++) {
      const p = this.droplets[i];
      if (!p.active) continue;
      anyUpdated = true;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.dropletMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      p.vel.y -= 5.8 * dt;
      p.pos.addScaledVector(p.vel, dt);
      if (p.pos.y < 0.06) {
        p.pos.y = 0.06;
        p.vel.y *= -0.35;
        p.vel.x *= 0.7;
        p.vel.z *= 0.7;
      }

      const lifeT = p.age / p.life;
      const s = p.scale * Math.sin(lifeT * Math.PI) * (1 - lifeT * 0.35);
      this.dummy.position.copy(p.pos);
      this.dummy.scale.set(s, s * 0.9, s);
      this.dummy.updateMatrix();
      this.dropletMesh.setMatrixAt(i, this.dummy.matrix);
    }

    if (anyUpdated) {
      this.dropletMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
