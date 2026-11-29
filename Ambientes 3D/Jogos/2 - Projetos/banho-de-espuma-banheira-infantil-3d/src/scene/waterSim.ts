import * as THREE from 'three';
import { getTubInnerRadiiAtY, TUB_SPEC, waterLevelToY } from './model';

export interface WaveSample {
  height: number;
  nx: number;
  nz: number;
}

/**
 * Interactive 2D wave-equation water heightfield shaped to the oval interior of the bathtub.
 * Updates only interior cells and computes finite-difference normals with zero GC allocations.
 */
export class WaterSimulation {
  public readonly cols = 58;
  public readonly rows = 38;
  public readonly mesh: THREE.Mesh;
  public readonly causticsMesh: THREE.Mesh;
  public readonly hitPlane: THREE.Mesh;

  private curr: Float32Array;
  private prev: Float32Array;
  private next: Float32Array;
  private mask: Uint8Array;

  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.MeshPhysicalMaterial;
  private readonly causticsMat: THREE.ShaderMaterial;

  private currentLevel = 0.68;
  private targetLevel = 0.68;
  private waterY: number;
  private rx: number;
  private rz: number;
  private time = 0;
  private accumDt = 0;
  private waveScale = 1.0;

  // Reusable output object to avoid per-frame allocations
  private readonly _sample: WaveSample = { height: 0, nx: 0, nz: 0 };

  constructor() {
    this.waterY = waterLevelToY(this.currentLevel);
    const radii = getTubInnerRadiiAtY(this.waterY);
    this.rx = radii.rx;
    this.rz = radii.rz;

    const count = this.cols * this.rows;
    this.curr = new Float32Array(count);
    this.prev = new Float32Array(count);
    this.next = new Float32Array(count);
    this.mask = new Uint8Array(count);

    // Build custom oval-conforming grid geometry (normalized [-1, 1] x [-1, 1] mapped onto oval)
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const uvs = new Float32Array(count * 2);
    const radialDist = new Float32Array(count);
    const indices: number[] = [];

    for (let r = 0; r < this.rows; r++) {
      const v = r / (this.rows - 1);
      const nz = v * 2 - 1;
      for (let c = 0; c < this.cols; c++) {
        const u = c / (this.cols - 1);
        const nx = u * 2 - 1;
        const idx = r * this.cols + c;

        // Square-to-disc conformal mapping so the oval perimeter is silky smooth with zero jagged steps
        const sx = nx * Math.sqrt(Math.max(0, 1 - 0.5 * nz * nz));
        const sz = nz * Math.sqrt(Math.max(0, 1 - 0.5 * nx * nx));
        const d = Math.hypot(sx, sz);

        radialDist[idx] = d;
        this.mask[idx] = d < 0.96 ? 1 : 0;

        positions[idx * 3] = sx * this.rx;
        positions[idx * 3 + 1] = 0;
        positions[idx * 3 + 2] = sz * this.rz;

        normals[idx * 3] = 0;
        normals[idx * 3 + 1] = 1;
        normals[idx * 3 + 2] = 0;

        uvs[idx * 2] = sx * 0.5 + 0.5;
        uvs[idx * 2 + 1] = sz * 0.5 + 0.5;
      }
    }

    for (let r = 0; r < this.rows - 1; r++) {
      for (let c = 0; c < this.cols - 1; c++) {
        const a = r * this.cols + c;
        const b = a + 1;
        const d = (r + 1) * this.cols + c;
        const e = d + 1;
        indices.push(a, d, b);
        indices.push(b, d, e);
      }
    }

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.geo.setAttribute('aRadial', new THREE.BufferAttribute(radialDist, 1));
    this.geo.setIndex(indices);

    // Crystal-clear cozy turquoise bathwater (transparent + clearcoat + Fresnel shader extension, no expensive transmission pass)
    this.mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#66d4dc'),
      roughness: 0.055,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      ior: 1.333,
      reflectivity: 0.92,
      envMapIntensity: 1.55,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.FrontSide,
    });

    this.mat.userData.uTime = { value: 0 };
    this.mat.userData.uShallowColor = { value: new THREE.Color('#9be8ee') };
    this.mat.userData.uDeepColor = { value: new THREE.Color('#2fa6b8') };
    this.mat.userData.uWaterDepth = { value: this.currentLevel };

    this.mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.mat.userData.uTime;
      shader.uniforms.uShallowColor = this.mat.userData.uShallowColor;
      shader.uniforms.uDeepColor = this.mat.userData.uDeepColor;
      shader.uniforms.uWaterDepth = this.mat.userData.uWaterDepth;

      shader.vertexShader =
        `attribute float aRadial;\nvarying float vRadial;\nvarying vec3 vWaterWorldPos;\nvarying float vWaveH;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          vRadial = aRadial;
          vWaveH = position.y;
          vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          `,
        );

      shader.fragmentShader =
        `uniform float uTime;\nuniform vec3 uShallowColor;\nuniform vec3 uDeepColor;\nuniform float uWaterDepth;\nvarying float vRadial;\nvarying vec3 vWaterWorldPos;\nvarying float vWaveH;\n` +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
          #include <color_fragment>
          // Subtle depth & meniscus shading plus gentle shimmering surface caustics
          float centerDepth = smoothstep(1.0, 0.15, vRadial) * (0.45 + uWaterDepth * 0.55);
          vec3 waterTint = mix(uShallowColor, uDeepColor, centerDepth);

          // Shimmering micro-caustic highlights on wave crests
          float c1 = sin(vWaterWorldPos.x * 13.0 + uTime * 1.4 + sin(vWaterWorldPos.z * 9.0 - uTime * 1.1));
          float c2 = cos(vWaterWorldPos.z * 14.0 - uTime * 1.2 + cos(vWaterWorldPos.x * 10.0 + uTime * 0.9));
          float caustic = pow(max(0.0, (c1 * c2) * 0.5 + 0.5), 4.0);
          float crest = smoothstep(0.002, 0.025, vWaveH);

          // Soft porcelain-edge meniscus highlight where water meets the tub wall
          float meniscus = smoothstep(0.90, 0.995, vRadial);

          diffuseColor.rgb = waterTint + vec3(0.16, 0.22, 0.24) * caustic * 0.45 + vec3(0.22, 0.24, 0.25) * crest + vec3(0.28) * meniscus * 0.6;

          // Physical Fresnel transparency: clearer when looking straight down into the tub, more reflective at grazing angles
          vec3 viewDirW = normalize(cameraPosition - vWaterWorldPos);
          float ndotv = clamp(abs(viewDirW.y), 0.0, 1.0);
          float fresnel = pow(1.0 - ndotv, 2.8);
          diffuseColor.a = clamp(0.42 + centerDepth * 0.22 + fresnel * 0.34 + meniscus * 0.22, 0.38, 0.92);
          `,
        );
    };

    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.position.y = this.waterY;
    this.mesh.renderOrder = 4;
    this.mesh.userData.noAO = true;

    // Underwater dancing sunlight caustics projected onto the inner ceramic bottom
    const causticsGeo = new THREE.CircleGeometry(1, 56);
    causticsGeo.rotateX(-Math.PI / 2);
    this.causticsMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0.34 },
        uColor: { value: new THREE.Color('#d8fbff') },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vPos;
        void main() {
          vUv = uv;
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        uniform vec3 uColor;
        varying vec2 vUv;
        varying vec3 vPos;

        float causticPattern(vec2 p, float t) {
          vec2 i = p;
          float c = 0.0;
          float inten = 0.06;
          for (int n = 0; n < 3; n++) {
            float time = t * (1.0 - (3.2 / float(n + 1)));
            i = p + vec2(
              cos(time - i.x) + sin(time + i.y),
              sin(time - i.y) + cos(time + i.x)
            );
            c += 1.0 / length(vec2(
              p.x / (sin(i.x + time) / inten),
              p.y / (cos(i.y + time) / inten)
            ));
          }
          c /= 3.0;
          c = 1.18 - pow(c, 1.35);
          return clamp(pow(abs(c), 7.0), 0.0, 1.0);
        }

        void main() {
          float r = length(vPos.xz);
          float edgeFade = smoothstep(1.0, 0.62, r);
          vec2 p = vPos.xz * 4.4;
          float ca = causticPattern(p, uTime * 0.65);
          float alpha = ca * edgeFade * uOpacity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    this.causticsMesh = new THREE.Mesh(causticsGeo, this.causticsMat);
    this.causticsMesh.position.y = TUB_SPEC.innerBottomY + 0.008;
    this.causticsMesh.scale.set(TUB_SPEC.bottomRx * 0.96, 1, TUB_SPEC.bottomRz * 0.96);
    this.causticsMesh.renderOrder = 2;
    this.causticsMesh.userData.noAO = true;

    // Invisible oval hit-plane synced to current waterY for crisp fast raycasting
    const hitGeo = new THREE.CircleGeometry(1, 32);
    hitGeo.rotateX(-Math.PI / 2);
    this.hitPlane = new THREE.Mesh(
      hitGeo,
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.hitPlane.position.y = this.waterY;
    this.hitPlane.scale.set(this.rx, 1, this.rz);
    this.hitPlane.name = 'water-hit-plane';
  }

  public getWaterY(): number {
    return this.waterY;
  }

  public getWaterLevel(): number {
    return this.currentLevel;
  }

  public getTargetWaterLevel(): number {
    return this.targetLevel;
  }

  public getRadii(): { rx: number; rz: number } {
    return { rx: this.rx, rz: this.rz };
  }

  public setTargetWaterLevel(level: number): void {
    this.targetLevel = THREE.MathUtils.clamp(level, 0.14, 0.94);
  }

  public setImmediateWaterLevel(level: number): void {
    this.targetLevel = THREE.MathUtils.clamp(level, 0.14, 0.94);
    this.currentLevel = this.targetLevel;
    this.syncGeometryRadii();
  }

  public setWaveScale(scale: number): void {
    this.waveScale = scale;
  }

  public setCausticsMood(colorHex: string, opacity: number): void {
    this.causticsMat.uniforms.uColor.value.set(colorHex);
    this.causticsMat.uniforms.uOpacity.value = opacity;
  }

  /**
   * Injects a smooth circular ripple impulse into the 2D wave heightfield at world (wx, wz).
   */
  public addRipple(wx: number, wz: number, strength = 0.022, radiusWorld = 0.14): void {
    const sx = wx / Math.max(0.1, this.rx);
    const sz = wz / Math.max(0.1, this.rz);
    if (sx * sx + sz * sz > 0.94) return;

    // Approximate inverse of square-to-disc mapping to grid coords
    const cCenter = (sx * 0.5 + 0.5) * (this.cols - 1);
    const rCenter = (sz * 0.5 + 0.5) * (this.rows - 1);
    const radCols = Math.max(1.5, (radiusWorld / this.rx) * (this.cols * 0.5));
    const radRows = Math.max(1.5, (radiusWorld / this.rz) * (this.rows * 0.5));

    const rMin = Math.max(1, Math.floor(rCenter - radRows));
    const rMax = Math.min(this.rows - 2, Math.ceil(rCenter + radRows));
    const cMin = Math.max(1, Math.floor(cCenter - radCols));
    const cMax = Math.min(this.cols - 2, Math.ceil(cCenter + radCols));

    const amp = strength * this.waveScale;
    for (let r = rMin; r <= rMax; r++) {
      const dr = (r - rCenter) / radRows;
      for (let c = cMin; c <= cMax; c++) {
        const dc = (c - cCenter) / radCols;
        const d2 = dr * dr + dc * dc;
        if (d2 >= 1) continue;
        const idx = r * this.cols + c;
        if (!this.mask[idx]) continue;
        const falloff = Math.cos(Math.sqrt(d2) * Math.PI * 0.5);
        this.curr[idx] = THREE.MathUtils.clamp(this.curr[idx] + amp * falloff * falloff, -0.055, 0.055);
      }
    }
  }

  /**
   * Samples exact water surface height (world Y) and surface slope (nx, nz) at world (wx, wz).
   */
  public sampleWave(wx: number, wz: number): WaveSample {
    const sx = THREE.MathUtils.clamp(wx / Math.max(0.1, this.rx), -0.95, 0.95);
    const sz = THREE.MathUtils.clamp(wz / Math.max(0.1, this.rz), -0.95, 0.95);

    const fc = (sx * 0.5 + 0.5) * (this.cols - 1);
    const fr = (sz * 0.5 + 0.5) * (this.rows - 1);

    const c0 = Math.max(1, Math.min(this.cols - 3, Math.floor(fc)));
    const r0 = Math.max(1, Math.min(this.rows - 3, Math.floor(fr)));
    const tc = fc - c0;
    const tr = fr - r0;

    const i00 = r0 * this.cols + c0;
    const h00 = this.curr[i00];
    const h10 = this.curr[i00 + 1];
    const h01 = this.curr[i00 + this.cols];
    const h11 = this.curr[i00 + this.cols + 1];

    const h = (h00 * (1 - tc) + h10 * tc) * (1 - tr) + (h01 * (1 - tc) + h11 * tc) * tr;

    // Gentle ambient lullaby swell
    const ambient =
      (Math.sin(wx * 3.1 + this.time * 1.45) * Math.cos(wz * 3.6 - this.time * 1.15) * 0.0038 +
        Math.sin((wx + wz) * 4.7 - this.time * 1.9) * 0.0018) *
      this.waveScale;

    const dx = (this.curr[i00 + 1] - this.curr[i00 - 1]) / ((2 * this.rx) / this.cols);
    const dz = (this.curr[i00 + this.cols] - this.curr[i00 - this.cols]) / ((2 * this.rz) / this.rows);

    this._sample.height = this.waterY + h + ambient;
    this._sample.nx = -dx;
    this._sample.nz = -dz;
    return this._sample;
  }

  private syncGeometryRadii(): void {
    this.waterY = waterLevelToY(this.currentLevel);
    const radii = getTubInnerRadiiAtY(this.waterY);
    this.rx = radii.rx * 0.992;
    this.rz = radii.rz * 0.992;

    this.mesh.position.y = this.waterY;
    this.hitPlane.position.y = this.waterY;
    this.hitPlane.scale.set(this.rx, 1, this.rz);
    this.mat.userData.uWaterDepth.value = this.currentLevel;

    // Update XZ vertex coordinates cleanly to conform tightly to the tapered tub walls
    const pos = this.geo.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    for (let r = 0; r < this.rows; r++) {
      const nz = (r / (this.rows - 1)) * 2 - 1;
      for (let c = 0; c < this.cols; c++) {
        const nx = (c / (this.cols - 1)) * 2 - 1;
        const sx = nx * Math.sqrt(Math.max(0, 1 - 0.5 * nz * nz));
        const sz = nz * Math.sqrt(Math.max(0, 1 - 0.5 * nx * nx));
        const idx = (r * this.cols + c) * 3;
        arr[idx] = sx * this.rx;
        arr[idx + 2] = sz * this.rz;
      }
    }
    pos.needsUpdate = true;
  }

  public update(dt: number, faucetOn: boolean): void {
    const safeDt = Math.min(dt, 0.05);
    this.time += safeDt;

    // Smoothly approach target water level
    if (Math.abs(this.currentLevel - this.targetLevel) > 0.0004) {
      this.currentLevel = THREE.MathUtils.damp(this.currentLevel, this.targetLevel, 3.8, safeDt);
      this.syncGeometryRadii();
    }

    // Continuous lively ripples under the faucet stream when open
    if (faucetOn) {
      const jitterX = (Math.sin(this.time * 13.7) * 0.025);
      const jitterZ = (Math.cos(this.time * 11.3) * 0.025);
      this.addRipple(
        TUB_SPEC.faucetDropX + jitterX,
        TUB_SPEC.faucetDropZ + jitterZ,
        -0.0095,
        0.11,
      );
    }

    // Fixed-step 2D wave solver (~60Hz) for rock-solid stability at any frame rate
    this.accumDt += safeDt;
    const step = 1 / 60;
    let steps = 0;
    while (this.accumDt >= step && steps < 2) {
      this.stepWaveField();
      this.accumDt -= step;
      steps++;
    }

    // Push heights & finite-difference normals into BufferGeometry
    const posAttr = this.geo.attributes.position as THREE.BufferAttribute;
    const normAttr = this.geo.attributes.normal as THREE.BufferAttribute;
    const posArr = posAttr.array as Float32Array;
    const normArr = normAttr.array as Float32Array;

    const invDx = (this.cols - 1) / (2 * this.rx);
    const invDz = (this.rows - 1) / (2 * this.rz);

    for (let r = 0; r < this.rows; r++) {
      const rm = Math.max(0, r - 1);
      const rp = Math.min(this.rows - 1, r + 1);
      for (let c = 0; c < this.cols; c++) {
        const cm = Math.max(0, c - 1);
        const cp = Math.min(this.cols - 1, c + 1);
        const idx = r * this.cols + c;
        const pIdx = idx * 3;

        const wx = posArr[pIdx];
        const wz = posArr[pIdx + 2];
        const ambient =
          (Math.sin(wx * 3.1 + this.time * 1.45) * Math.cos(wz * 3.6 - this.time * 1.15) * 0.0038 +
            Math.sin((wx + wz) * 4.7 - this.time * 1.9) * 0.0018) *
          this.waveScale;

        const edgeAtten = this.mask[idx] ? 1.0 : 0.12;
        posArr[pIdx + 1] = (this.curr[idx] + ambient) * edgeAtten;

        const hL = this.curr[r * this.cols + cm];
        const hR = this.curr[r * this.cols + cp];
        const hD = this.curr[rm * this.cols + c];
        const hU = this.curr[rp * this.cols + c];

        const dHx = (hR - hL) * invDx * 0.55;
        const dHz = (hU - hD) * invDz * 0.55;
        const nx = -dHx;
        const ny = 1.0;
        const nz = -dHz;
        const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);

        normArr[pIdx] = nx * invLen;
        normArr[pIdx + 1] = ny * invLen;
        normArr[pIdx + 2] = nz * invLen;
      }
    }

    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;

    this.mat.userData.uTime.value = this.time;
    this.causticsMat.uniforms.uTime.value = this.time;
  }

  private stepWaveField(): void {
    const c2 = 0.24; // wave propagation speed squared (Courant-stable)
    const damping = 0.968;
    const cols = this.cols;
    const rows = this.rows;

    for (let r = 1; r < rows - 1; r++) {
      const rowOff = r * cols;
      for (let c = 1; c < cols - 1; c++) {
        const idx = rowOff + c;
        if (!this.mask[idx]) {
          // Soft reflective absorption at tub wall rim
          this.next[idx] = this.curr[idx] * 0.55;
          continue;
        }
        const laplacian =
          this.curr[idx - 1] +
          this.curr[idx + 1] +
          this.curr[idx - cols] +
          this.curr[idx + cols] -
          4 * this.curr[idx];
        const val = (2 * this.curr[idx] - this.prev[idx] + c2 * laplacian) * damping;
        this.next[idx] = THREE.MathUtils.clamp(val, -0.055, 0.055);
      }
    }

    // Rotate buffers with zero allocation
    const tmp = this.prev;
    this.prev = this.curr;
    this.curr = this.next;
    this.next = tmp;
  }

  public clearWaves(): void {
    this.curr.fill(0);
    this.prev.fill(0);
    this.next.fill(0);
  }

  public dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
    this.causticsMesh.geometry.dispose();
    this.causticsMat.dispose();
    this.hitPlane.geometry.dispose();
    (this.hitPlane.material as THREE.Material).dispose();
  }
}
