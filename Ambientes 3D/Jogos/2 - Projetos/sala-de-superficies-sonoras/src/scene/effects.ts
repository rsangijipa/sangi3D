import * as THREE from 'three';

export interface VolumetricBeamHandle {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  update: (elapsed: number, cameraPos: THREE.Vector3, opacity: number, color: THREE.Color) => void;
}

/**
 * Creates a soft volumetric window light shaft that fades with distance AND near the camera
 * so it never turns into a white veil when orbiting close.
 */
export function createVolumetricSunbeam(): VolumetricBeamHandle {
  const geo = new THREE.CylinderGeometry(0.62, 1.45, 4.4, 24, 1, true);
  // Pivot around window origin
  geo.translate(0, -2.2, 0);

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.16 },
      uColor: { value: new THREE.Color('#ffd39c') },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        // Grazing edge fade so cylinder walls stay soft
        float fresnel = pow(abs(dot(vWorldNormal, viewDir)), 1.6);
        // Longitudinal fade from window top (vUv.y = 1) to floor (vUv.y = 0)
        float distFade = smoothstep(0.02, 0.35, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
        // Subtle animated lattice shimmer
        float streaks = 0.78 + 0.22 * sin(vUv.x * 25.13 + uTime * 0.25);
        // Camera-proximity fade so beam never obscures close-up camera
        float camDist = length(cameraPosition - vWorldPos);
        float camFade = smoothstep(0.65, 1.9, camDist);

        float alpha = uOpacity * fresnel * distFade * streaks * camFade;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(-3.75, 2.72, -0.45);
  mesh.rotation.z = -1.04;
  mesh.rotation.y = 0.24;
  mesh.userData.noAO = true;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 5;

  return {
    mesh,
    material,
    update(elapsed, _cameraPos, opacity, color) {
      material.uniforms.uTime.value = elapsed;
      material.uniforms.uOpacity.value = opacity;
      material.uniforms.uColor.value.copy(color);
    },
  };
}

export interface DustMotesHandle {
  points: THREE.Points;
  material: THREE.ShaderMaterial;
  setDensityFactor: (factor: number, reduced: boolean) => void;
  update: (elapsed: number, color: THREE.Color, opacity: number) => void;
}

export function createDustMotes(maxCount = 160): DustMotesHandle {
  const positions = new Float32Array(maxCount * 3);
  const seeds = new Float32Array(maxCount);

  for (let i = 0; i < maxCount; i++) {
    positions[i * 3] = -2.8 + Math.random() * 4.4;
    positions[i * 3 + 1] = 0.95 + Math.random() * 1.9;
    positions[i * 3 + 2] = -1.4 + Math.random() * 2.2;
    seeds[i] = Math.random() * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#ffe2b8') },
      uOpacity: { value: 0.45 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: `
      attribute float aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.y += sin(uTime * 0.35 + aSeed) * 0.08;
        p.x += cos(uTime * 0.22 + aSeed * 1.3) * 0.06;
        // Glow stronger inside the left-to-center sunbeam corridor
        float inBeam = smoothstep(2.2, -2.5, p.x) * smoothstep(0.85, 1.35, p.y);
        vAlpha = (0.3 + 0.7 * sin(uTime * 0.9 + aSeed * 3.0) * 0.5 + 0.5) * inBeam;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (14.0 * uPixelRatio) / max(0.8, -mvPosition.z);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float soft = smoothstep(0.5, 0.08, d);
        gl_FragColor = vec4(uColor, soft * vAlpha * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geo, material);
  points.userData.noAO = true;
  points.castShadow = false;
  points.frustumCulled = false;

  return {
    points,
    material,
    setDensityFactor(factor, reduced) {
      if (reduced) {
        points.visible = false;
        return;
      }
      points.visible = true;
      geo.setDrawRange(0, Math.max(12, Math.floor(maxCount * factor)));
    },
    update(elapsed, color, opacity) {
      material.uniforms.uTime.value = elapsed;
      material.uniforms.uColor.value.copy(color);
      material.uniforms.uOpacity.value = opacity;
    },
  };
}

interface PooledRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  maxAge: number;
  maxScale: number;
}

export class AcousticRingPool {
  readonly group = new THREE.Group();
  private rings: PooledRing[] = [];
  private sharedGeo: THREE.RingGeometry;

  constructor(poolSize = 14) {
    this.sharedGeo = new THREE.RingGeometry(0.08, 0.105, 36);
    this.sharedGeo.rotateX(-Math.PI / 2);

    for (let i = 0; i < poolSize; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color('#d49b54'),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.sharedGeo, mat);
      mesh.visible = false;
      mesh.userData.noAO = true;
      mesh.renderOrder = 4;
      this.group.add(mesh);
      this.rings.push({
        mesh,
        mat,
        active: false,
        age: 0,
        maxAge: 0.7,
        maxScale: 2.4,
      });
    }
  }

  spawn(
    worldPos: THREE.Vector3,
    colorHex: string,
    force: number,
    dampingSec: number
  ): void {
    const slot =
      this.rings.find((r) => !r.active) ??
      this.rings.reduce((oldest, curr) =>
        curr.age > oldest.age ? curr : oldest
      );

    slot.active = true;
    slot.age = 0;
    slot.maxAge = 0.38 + dampingSec * 0.65;
    slot.maxScale = 1.4 + force * 1.9;
    slot.mat.color.set(colorHex);
    slot.mat.opacity = 0.78 * Math.min(1, 0.35 + force * 0.65);
    slot.mesh.position.copy(worldPos);
    slot.mesh.position.y += 0.015;
    slot.mesh.scale.setScalar(0.35);
    slot.mesh.visible = true;
  }

  update(dt: number): void {
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      r.age += dt;
      const t = r.age / r.maxAge;
      if (t >= 1) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const easeOut = 1 - Math.pow(1 - t, 3);
      r.mesh.scale.setScalar(0.35 + easeOut * r.maxScale);
      r.mat.opacity = (1 - t) * (1 - t) * 0.65;
    }
  }

  dispose(): void {
    this.sharedGeo.dispose();
    for (const r of this.rings) {
      r.mat.dispose();
    }
  }
}
