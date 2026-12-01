import * as THREE from 'three';
import { createSandPBR, PBRTextureSet } from './pbr';

/**
 * Shared analytical heightfield of the small cozy cove.
 * - z < 0: gently sloping shallow turquoise seabed (down to ~ -2.0m)
 * - z ~ 0.0 .. 2.2: soft wet shoreline / swash zone
 * - z ~ 2.2 .. 9.5: warm sunlit playable sand beach
 * - outer edges (|x| > 9.5 or z > 9.5): natural curving dunes & rocky headland embrace
 */
export function baseBeachHeight(x: number, z: number): number {
  // Subtle horseshoe cove curvature so the shoreline wraps organically
  const coveCurve = x * x * 0.017;
  const shoreDist = z + coveCurve;

  // Smooth beach slope from seabed up onto the warm sand shelf
  let h = 0;
  if (shoreDist < 0) {
    // Gentle shallow seabed sloping into crystal water
    h = Math.tanh(shoreDist * 0.17) * 1.95;
  } else {
    // Soft playable beach berm rising gently to ~1.2m
    h = shoreDist * 0.145 - Math.max(0, shoreDist - 4.2) * 0.025;
  }

  // Gentle organic coastal dune undulation
  h += Math.sin(x * 0.31 + 0.6) * Math.cos(z * 0.27 - 0.3) * 0.09;
  h += Math.sin(x * 0.67 - z * 0.43) * 0.032;

  // Natural cove flanks rising smoothly at far left/right & back so there is never an artificial edge
  const backRise = Math.max(0, z - 8.2);
  h += backRise * backRise * 0.11;

  const sideDist = Math.max(0, Math.abs(x) - 9.2);
  const sideMask = THREE.MathUtils.smoothstep(z, -5.5, 4.0);
  h += sideDist * sideDist * 0.065 * sideMask;

  return h;
}

export interface SandSnapshot {
  heights: Float32Array;
  wetness: Float32Array;
}

export class SandSystem {
  public readonly group = new THREE.Group();
  public readonly playMesh: THREE.Mesh;
  public readonly outerMesh: THREE.Mesh;
  public readonly material: THREE.MeshStandardMaterial;

  // Playable deformable grid dimensions
  public readonly minX = -11.0;
  public readonly maxX = 11.0;
  public readonly minZ = -5.5;
  public readonly maxZ = 9.5;
  public readonly segX = 136;
  public readonly segZ = 96;

  private readonly cols: number;
  private readonly rows: number;
  private readonly stepX: number;
  private readonly stepZ: number;

  private readonly baseHeights: Float32Array;
  private readonly heights: Float32Array;
  private readonly wetness: Float32Array;

  private readonly posAttr: THREE.BufferAttribute;
  private readonly normAttr: THREE.BufferAttribute;
  private readonly wetAttr: THREE.BufferAttribute;
  private readonly pbr: PBRTextureSet;

  // Custom shader uniform references for live animation (caustics, sparkle, light)
  public readonly uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4).normalize() },
    uCausticIntensity: { value: 0.42 },
    uSparkleIntensity: { value: 0.26 },
    uWaterLevel: { value: 0.02 },
  };

  constructor(textureSize: number, anisotropy: number) {
    this.cols = this.segX + 1;
    this.rows = this.segZ + 1;
    this.stepX = (this.maxX - this.minX) / this.segX;
    this.stepZ = (this.maxZ - this.minZ) / this.segZ;

    const count = this.cols * this.rows;
    this.baseHeights = new Float32Array(count);
    this.heights = new Float32Array(count);
    this.wetness = new Float32Array(count);

    // Build deformable central beach geometry
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const uvs = new Float32Array(count * 2);
    const indices: number[] = [];

    for (let iz = 0; iz < this.rows; iz++) {
      const z = this.minZ + iz * this.stepZ;
      for (let ix = 0; ix < this.cols; ix++) {
        const x = this.minX + ix * this.stepX;
        const idx = iz * this.cols + ix;
        const h = baseBeachHeight(x, z);
        this.baseHeights[idx] = h;
        this.heights[idx] = h;
        this.wetness[idx] = h < 0.24 ? THREE.MathUtils.clamp((0.26 - h) * 3.5, 0, 1) : 0;

        positions[idx * 3] = x;
        positions[idx * 3 + 1] = h;
        positions[idx * 3 + 2] = z;

        // World-space UV in meters (2.6m per tile for rich quartz grain)
        uvs[idx * 2] = x / 2.6;
        uvs[idx * 2 + 1] = z / 2.6;
      }
    }

    for (let iz = 0; iz < this.segZ; iz++) {
      for (let ix = 0; ix < this.segX; ix++) {
        const a = iz * this.cols + ix;
        const b = a + 1;
        const c = a + this.cols;
        const d = c + 1;
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }

    this.posAttr = new THREE.BufferAttribute(positions, 3);
    this.normAttr = new THREE.BufferAttribute(normals, 3);
    this.wetAttr = new THREE.BufferAttribute(this.wetness, 1);

    geo.setAttribute('position', this.posAttr);
    geo.setAttribute('normal', this.normAttr);
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('aWetness', this.wetAttr);
    geo.setIndex(indices);

    this.recomputeNormalsRegion(0, this.cols - 1, 0, this.rows - 1);
    geo.computeBoundingSphere();

    // Generate seamless procedural sand PBR textures
    this.pbr = createSandPBR(textureSize, anisotropy);

    this.material = new THREE.MeshStandardMaterial({
      map: this.pbr.map,
      normalMap: this.pbr.normalMap,
      normalScale: new THREE.Vector2(0.72, 0.72),
      roughnessMap: this.pbr.roughnessMap,
      roughness: 0.92,
      metalness: 0.0,
    });

    // Extend PBR sand shader with dynamic per-vertex wetness, dry quartz glints, and underwater caustics
    this.material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.uniforms.uTime;
      shader.uniforms.uSunDir = this.uniforms.uSunDir;
      shader.uniforms.uCausticIntensity = this.uniforms.uCausticIntensity;
      shader.uniforms.uSparkleIntensity = this.uniforms.uSparkleIntensity;
      shader.uniforms.uWaterLevel = this.uniforms.uWaterLevel;

      shader.vertexShader =
        `
        attribute float aWetness;
        varying float vWetness;
        varying vec3 vSandWorldPos;
        ` + shader.vertexShader;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vWetness = aWetness;
        vec4 swp = modelMatrix * vec4(transformed, 1.0);
        vSandWorldPos = swp.xyz;
        `
      );

      shader.fragmentShader =
        `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform float uCausticIntensity;
        uniform float uSparkleIntensity;
        uniform float uWaterLevel;
        varying float vWetness;
        varying vec3 vSandWorldPos;

        float sandHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float causticPattern(vec2 uv, float t) {
          vec2 p = uv * 2.1;
          float a = sin(p.x * 1.7 + t * 1.15 + sin(p.y * 1.3 - t * 0.85));
          float b = sin(p.y * 1.9 - t * 1.05 + cos(p.x * 1.5 + t * 0.75));
          float c = sin((p.x + p.y) * 1.4 + t * 0.9);
          float v = abs(a + b + c * 0.6);
          return pow(clamp(1.0 - v * 0.52, 0.0, 1.0), 3.0);
        }
        ` + shader.fragmentShader;

      // Darken albedo smoothly with wetness & add shallow underwater caustics
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        float wet = clamp(vWetness, 0.0, 1.0);
        // Wet sand darkens and shifts slightly warmer-amber
        vec3 wetTint = diffuseColor.rgb * vec3(0.56, 0.52, 0.46);
        diffuseColor.rgb = mix(diffuseColor.rgb, wetTint, wet * 0.88);

        // Shallow crystal-water sunlight caustics on submerged sand
        float depthBelow = uWaterLevel - vSandWorldPos.y;
        if (depthBelow > -0.05) {
          float subMask = smoothstep(-0.04, 0.14, depthBelow) * smoothstep(2.4, 0.12, depthBelow);
          float caust = causticPattern(vSandWorldPos.xz * 0.9, uTime);
          diffuseColor.rgb += vec3(0.32, 0.44, 0.40) * caust * subMask * uCausticIntensity;
        }
        `
      );

      // Wet sand is noticeably smoother & reflects the sky/sun
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.19, clamp(vWetness, 0.0, 1.0) * 0.9);
        `
      );

      // Smooth out normal grain slightly where wet (blend toward unperturbed view-space geometryNormal)
      // 'geometryNormal' não existe nesta versão do Three; guardamos a normal antes do mapeamento.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        `
        #include <normal_fragment_begin>
        vec3 wetGeomNormal = normal;
        `
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
        #include <normal_fragment_maps>
        normal = normalize(mix(normal, wetGeomNormal, clamp(vWetness, 0.0, 1.0) * 0.52));
        `
      );

      // Subtle view-dependent quartz grain glints on sunlit dry sand
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `
        vec3 viewDirW = normalize(cameraPosition - vSandWorldPos);
        vec3 halfV = normalize(uSunDir + viewDirW);
        vec2 grainCell = floor(vSandWorldPos.xz * 36.0);
        float gRnd = sandHash(grainCell);
        float gAng = sandHash(grainCell + 17.3) * 6.2831;
        vec3 microN = normalize(vec3(cos(gAng) * 0.35, 1.0, sin(gAng) * 0.35));
        float glint = pow(max(0.0, dot(microN, halfV)), 56.0) * step(0.86, gRnd);
        float dryMask = (1.0 - clamp(vWetness, 0.0, 1.0)) * smoothstep(0.0, 0.35, vSandWorldPos.y);
        gl_FragColor.rgb += vec3(1.0, 0.96, 0.86) * glint * dryMask * uSparkleIntensity;
        #include <dithering_fragment>
        `
      );
    };

    this.playMesh = new THREE.Mesh(geo, this.material);
    this.playMesh.receiveShadow = true;
    this.playMesh.castShadow = false;
    this.playMesh.name = 'beach-play-sand';
    this.group.add(this.playMesh);

    // Outer continuous apron terrain extending far out to the horizon / seabed (never a floating box!)
    this.outerMesh = this.buildOuterApron();
    this.group.add(this.outerMesh);
  }

  private buildOuterApron(): THREE.Mesh {
    const outerGeo = new THREE.PlaneGeometry(110, 96, 68, 56);
    outerGeo.rotateX(-Math.PI / 2);

    const pos = outerGeo.getAttribute('position');
    const uvs = outerGeo.getAttribute('uv');
    const wet = new Float32Array(pos.count);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i) - 4.0;
      pos.setZ(i, z);

      let h = baseBeachHeight(x, z);
      // Drop slightly underneath the playable patch so there is zero Z-fighting where they meet
      const inPlayX = x > this.minX + 0.35 && x < this.maxX - 0.35;
      const inPlayZ = z > this.minZ + 0.35 && z < this.maxZ - 0.35;
      if (inPlayX && inPlayZ) {
        h -= 0.38;
      } else {
        // Gentle blend at seam edge
        const dx = Math.max(0, Math.max(this.minX - x, x - this.maxX));
        const dz = Math.max(0, Math.max(this.minZ - z, z - this.maxZ));
        const edgeDist = Math.hypot(dx, dz);
        if (edgeDist < 0.8) {
          h -= (1 - edgeDist / 0.8) * 0.04;
        }
      }

      pos.setY(i, h);
      uvs.setXY(i, x / 2.6, z / 2.6);
      wet[i] = h < 0.24 ? THREE.MathUtils.clamp((0.26 - h) * 3.5, 0, 1) : 0;
    }

    outerGeo.setAttribute('aWetness', new THREE.BufferAttribute(wet, 1));
    outerGeo.computeVertexNormals();
    outerGeo.computeBoundingSphere();

    const mesh = new THREE.Mesh(outerGeo, this.material);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.name = 'beach-outer-sand';
    return mesh;
  }

  /** Fast bilinear query of exact sculpted sand height at any world (x, z). */
  public getHeightAt(x: number, z: number): number {
    if (x < this.minX || x > this.maxX || z < this.minZ || z > this.maxZ) {
      return baseBeachHeight(x, z);
    }
    const fx = (x - this.minX) / this.stepX;
    const fz = (z - this.minZ) / this.stepZ;
    const ix = Math.min(this.segX - 1, Math.max(0, Math.floor(fx)));
    const iz = Math.min(this.segZ - 1, Math.max(0, Math.floor(fz)));
    const tx = fx - ix;
    const tz = fz - iz;

    const i00 = iz * this.cols + ix;
    const h00 = this.heights[i00];
    const h10 = this.heights[i00 + 1];
    const h01 = this.heights[i00 + this.cols];
    const h11 = this.heights[i00 + this.cols + 1];

    const h0 = h00 + (h10 - h00) * tx;
    const h1 = h01 + (h11 - h01) * tx;
    return h0 + (h1 - h0) * tz;
  }

  /** Compute smoothed surface normal at world (x, z) so objects tilt naturally with the sand slope. */
  public getNormalAt(x: number, z: number, target = new THREE.Vector3()): THREE.Vector3 {
    const eps = 0.14;
    const hL = this.getHeightAt(x - eps, z);
    const hR = this.getHeightAt(x + eps, z);
    const hD = this.getHeightAt(x, z - eps);
    const hU = this.getHeightAt(x, z + eps);
    return target.set(hL - hR, 2 * eps, hD - hU).normalize();
  }

  public isWithinPlayableSand(x: number, z: number): boolean {
    return x > this.minX + 0.6 && x < this.maxX - 0.6 && z > this.minZ + 0.6 && z < this.maxZ - 0.6;
  }

  /**
   * Localized finite-difference normal update — strictly touches only the modified region.
   * Keeps every sand brush stroke well under 1 ms!
   */
  private recomputeNormalsRegion(minIx: number, maxIx: number, minIz: number, maxIz: number): void {
    const x0 = Math.max(0, minIx);
    const x1 = Math.min(this.cols - 1, maxIx);
    const z0 = Math.max(0, minIz);
    const z1 = Math.min(this.rows - 1, maxIz);
    const inv2StepX = 1 / (2 * this.stepX);
    const inv2StepZ = 1 / (2 * this.stepZ);

    for (let iz = z0; iz <= z1; iz++) {
      const izPrev = Math.max(0, iz - 1);
      const izNext = Math.min(this.rows - 1, iz + 1);
      for (let ix = x0; ix <= x1; ix++) {
        const ixPrev = Math.max(0, ix - 1);
        const ixNext = Math.min(this.cols - 1, ix + 1);

        const hL = this.heights[iz * this.cols + ixPrev];
        const hR = this.heights[iz * this.cols + ixNext];
        const hD = this.heights[izPrev * this.cols + ix];
        const hU = this.heights[izNext * this.cols + ix];

        const nx = (hL - hR) * inv2StepX;
        const nz = (hD - hU) * inv2StepZ;
        const ny = 1.0;
        const invLen = 1.0 / Math.sqrt(nx * nx + ny * ny + nz * nz);

        const idx = iz * this.cols + ix;
        this.normAttr.setXYZ(idx, nx * invLen, ny * invLen, nz * invLen);
      }
    }
    this.normAttr.needsUpdate = true;
  }

  /**
   * Draw a tactile groove in the sand with softly raised rims on both edges.
   */
  public drawGroove(x: number, z: number, radius: number, strength: number): void {
    const outerR = radius * 1.85;
    const minIx = Math.max(1, Math.floor((x - outerR - this.minX) / this.stepX));
    const maxIx = Math.min(this.cols - 2, Math.ceil((x + outerR - this.minX) / this.stepX));
    const minIz = Math.max(1, Math.floor((z - outerR - this.minZ) / this.stepZ));
    const maxIz = Math.min(this.rows - 2, Math.ceil((z + outerR - this.minZ) / this.stepZ));

    if (minIx > maxIx || minIz > maxIz) return;

    for (let iz = minIz; iz <= maxIz; iz++) {
      const vz = this.minZ + iz * this.stepZ;
      for (let ix = minIx; ix <= maxIx; ix++) {
        const vx = this.minX + ix * this.stepX;
        const dist = Math.hypot(vx - x, vz - z);
        if (dist >= outerR) continue;

        const idx = iz * this.cols + ix;
        const base = this.baseHeights[idx];
        const t = dist / radius;

        let delta = 0;
        if (t < 1.0) {
          // Smooth carved furrow center
          const fall = Math.cos(t * Math.PI * 0.5);
          delta = -fall * fall * strength * 0.085;
        } else {
          // Displaced sand pushed gently onto the groove rim
          const rimT = (dist - radius) / (outerR - radius);
          const rim = Math.sin(rimT * Math.PI);
          delta = rim * strength * 0.032;
        }

        const nextH = THREE.MathUtils.clamp(this.heights[idx] + delta, base - 0.34, base + 0.55);
        this.heights[idx] = nextH;
        this.posAttr.setY(idx, nextH);

        // Freshly carved deeper grooves expose slightly moister sand underneath
        if (t < 0.85 && nextH < base - 0.06) {
          this.wetness[idx] = Math.min(1, this.wetness[idx] + 0.12);
          this.wetAttr.setX(idx, this.wetness[idx]);
        }
      }
    }

    this.posAttr.needsUpdate = true;
    this.wetAttr.needsUpdate = true;
    this.recomputeNormalsRegion(minIx - 1, maxIx + 1, minIz - 1, maxIz + 1);
  }

  /** Build cozy rounded sand mounds / mini castles. */
  public sculptMound(x: number, z: number, radius: number, strength: number): void {
    const minIx = Math.max(1, Math.floor((x - radius - this.minX) / this.stepX));
    const maxIx = Math.min(this.cols - 2, Math.ceil((x + radius - this.minX) / this.stepX));
    const minIz = Math.max(1, Math.floor((z - radius - this.minZ) / this.stepZ));
    const maxIz = Math.min(this.rows - 2, Math.ceil((z + radius - this.minZ) / this.stepZ));

    if (minIx > maxIx || minIz > maxIz) return;

    for (let iz = minIz; iz <= maxIz; iz++) {
      const vz = this.minZ + iz * this.stepZ;
      for (let ix = minIx; ix <= maxIx; ix++) {
        const vx = this.minX + ix * this.stepX;
        const dist = Math.hypot(vx - x, vz - z);
        if (dist >= radius) continue;

        const idx = iz * this.cols + ix;
        const base = this.baseHeights[idx];
        const fall = Math.cos((dist / radius) * Math.PI * 0.5);
        const delta = fall * fall * strength * 0.075;
        const nextH = THREE.MathUtils.clamp(this.heights[idx] + delta, base - 0.45, base + 0.85);
        this.heights[idx] = nextH;
        this.posAttr.setY(idx, nextH);
      }
    }

    this.posAttr.needsUpdate = true;
    this.recomputeNormalsRegion(minIx - 1, maxIx + 1, minIz - 1, maxIz + 1);
  }

  /** Dig a rounded hollow/tidepool in the sand, pushing displaced sand onto the rim. */
  public digPit(x: number, z: number, radius: number, strength: number): void {
    const outerR = radius * 1.7;
    const minIx = Math.max(1, Math.floor((x - outerR - this.minX) / this.stepX));
    const maxIx = Math.min(this.cols - 2, Math.ceil((x + outerR - this.minX) / this.stepX));
    const minIz = Math.max(1, Math.floor((z - outerR - this.minZ) / this.stepZ));
    const maxIz = Math.min(this.rows - 2, Math.ceil((z + outerR - this.minZ) / this.stepZ));

    if (minIx > maxIx || minIz > maxIz) return;

    for (let iz = minIz; iz <= maxIz; iz++) {
      const vz = this.minZ + iz * this.stepZ;
      for (let ix = minIx; ix <= maxIx; ix++) {
        const vx = this.minX + ix * this.stepX;
        const dist = Math.hypot(vx - x, vz - z);
        if (dist >= outerR) continue;

        const idx = iz * this.cols + ix;
        const base = this.baseHeights[idx];
        const t = dist / radius;
        let delta = 0;

        if (t < 1.0) {
          const fall = Math.cos(t * Math.PI * 0.5);
          delta = -fall * fall * strength * 0.095;
        } else {
          const rimT = (dist - radius) / (outerR - radius);
          delta = Math.sin(rimT * Math.PI) * strength * 0.042;
        }

        const nextH = THREE.MathUtils.clamp(this.heights[idx] + delta, base - 0.52, base + 0.72);
        this.heights[idx] = nextH;
        this.posAttr.setY(idx, nextH);

        // Deep pits near the waterline naturally seep dark moisture
        if (t < 0.85 && nextH < 0.38) {
          this.wetness[idx] = Math.min(1, this.wetness[idx] + 0.25);
          this.wetAttr.setX(idx, this.wetness[idx]);
        }
      }
    }

    this.posAttr.needsUpdate = true;
    this.wetAttr.needsUpdate = true;
    this.recomputeNormalsRegion(minIx - 1, maxIx + 1, minIz - 1, maxIz + 1);
  }

  /** Splash water onto sand: darkens wetness & gently softens sharp carved marks. */
  public wetArea(x: number, z: number, radius: number, strength: number): void {
    const minIx = Math.max(1, Math.floor((x - radius - this.minX) / this.stepX));
    const maxIx = Math.min(this.cols - 2, Math.ceil((x + radius - this.minX) / this.stepX));
    const minIz = Math.max(1, Math.floor((z - radius - this.minZ) / this.stepZ));
    const maxIz = Math.min(this.rows - 2, Math.ceil((z + radius - this.minZ) / this.stepZ));

    if (minIx > maxIx || minIz > maxIz) return;

    for (let iz = minIz; iz <= maxIz; iz++) {
      const vz = this.minZ + iz * this.stepZ;
      for (let ix = minIx; ix <= maxIx; ix++) {
        const vx = this.minX + ix * this.stepX;
        const dist = Math.hypot(vx - x, vz - z);
        if (dist >= radius) continue;

        const idx = iz * this.cols + ix;
        const fall = Math.cos((dist / radius) * Math.PI * 0.5);
        this.wetness[idx] = Math.min(1, this.wetness[idx] + fall * strength * 0.35);
        this.wetAttr.setX(idx, this.wetness[idx]);

        // Gently relax sculpted height toward smooth wet sand
        const base = this.baseHeights[idx];
        const nextH = THREE.MathUtils.lerp(this.heights[idx], base, fall * strength * 0.045);
        this.heights[idx] = nextH;
        this.posAttr.setY(idx, nextH);
      }
    }

    this.posAttr.needsUpdate = true;
    this.wetAttr.needsUpdate = true;
    this.recomputeNormalsRegion(minIx - 1, maxIx + 1, minIz - 1, maxIz + 1);
  }

  /** Leave a soft physical resting imprint when a shell, starfish, or pebble settles onto sand. */
  public stampImprint(x: number, z: number, radius = 0.28, depth = 0.032): void {
    if (!this.isWithinPlayableSand(x, z)) return;
    const outerR = radius * 1.45;
    const minIx = Math.max(1, Math.floor((x - outerR - this.minX) / this.stepX));
    const maxIx = Math.min(this.cols - 2, Math.ceil((x + outerR - this.minX) / this.stepX));
    const minIz = Math.max(1, Math.floor((z - outerR - this.minZ) / this.stepZ));
    const maxIz = Math.min(this.rows - 2, Math.ceil((z + outerR - this.minZ) / this.stepZ));

    if (minIx > maxIx || minIz > maxIz) return;

    for (let iz = minIz; iz <= maxIz; iz++) {
      const vz = this.minZ + iz * this.stepZ;
      for (let ix = minIx; ix <= maxIx; ix++) {
        const vx = this.minX + ix * this.stepX;
        const dist = Math.hypot(vx - x, vz - z);
        if (dist >= outerR) continue;
        const idx = iz * this.cols + ix;
        const base = this.baseHeights[idx];
        const t = dist / radius;
        const delta =
          t < 1.0
            ? -Math.cos(t * Math.PI * 0.5) * depth
            : Math.sin(((dist - radius) / (outerR - radius)) * Math.PI) * depth * 0.28;
        const nextH = THREE.MathUtils.clamp(this.heights[idx] + delta, base - 0.35, base + 0.75);
        this.heights[idx] = nextH;
        this.posAttr.setY(idx, nextH);
      }
    }

    this.posAttr.needsUpdate = true;
    this.recomputeNormalsRegion(minIx - 1, maxIx + 1, minIz - 1, maxIz + 1);
  }

  /**
   * Called gently every few frames: updates dynamic shoreline wetness where live waves wash up,
   * slowly dries upper wet sand in the sun, and gently softens marks right inside the breaking surf.
   */
  public updateShorelineSwash(getWaveY: (x: number, z: number) => number, dt: number): void {
    let wetChanged = false;
    let heightChanged = false;
    let dirtyMinIz = this.rows;
    let dirtyMaxIz = -1;

    // Only scan the shoreline & lower beach band (z <= 5.5) for high performance
    const maxSwashRow = Math.min(this.rows - 1, Math.ceil((5.6 - this.minZ) / this.stepZ));

    for (let iz = 0; iz <= maxSwashRow; iz++) {
      const z = this.minZ + iz * this.stepZ;
      for (let ix = 0; ix < this.cols; ix++) {
        const x = this.minX + ix * this.stepX;
        const idx = iz * this.cols + ix;
        const h = this.heights[idx];
        const waveY = getWaveY(x, z);

        if (waveY >= h - 0.03) {
          // Wave is covering or kissing this sand vertex -> immediately saturate wetness
          if (this.wetness[idx] < 0.99) {
            this.wetness[idx] = Math.min(1.0, this.wetness[idx] + dt * 3.8);
            this.wetAttr.setX(idx, this.wetness[idx]);
            wetChanged = true;
          }
          // Gentle waves very slowly wash smooth any deep marks right in the surf zone
          const base = this.baseHeights[idx];
          const diff = base - h;
          if (Math.abs(diff) > 0.004) {
            const nextH = h + diff * Math.min(1, dt * 0.18);
            this.heights[idx] = nextH;
            this.posAttr.setY(idx, nextH);
            heightChanged = true;
            if (iz < dirtyMinIz) dirtyMinIz = iz;
            if (iz > dirtyMaxIz) dirtyMaxIz = iz;
          }
        } else if (this.wetness[idx] > 0.002 && h > 0.16) {
          // Warm sun slowly dries wet sand above the waterline
          const dryRate = h > 0.42 ? 0.045 : 0.018;
          this.wetness[idx] = Math.max(0, this.wetness[idx] - dt * dryRate);
          this.wetAttr.setX(idx, this.wetness[idx]);
          wetChanged = true;
        }
      }
    }

    if (wetChanged) {
      this.wetAttr.needsUpdate = true;
    }
    if (heightChanged && dirtyMaxIz >= dirtyMinIz) {
      this.posAttr.needsUpdate = true;
      this.recomputeNormalsRegion(0, this.cols - 1, dirtyMinIz - 1, dirtyMaxIz + 1);
    }
  }

  public captureSnapshot(): SandSnapshot {
    return {
      heights: new Float32Array(this.heights),
      wetness: new Float32Array(this.wetness),
    };
  }

  public restoreSnapshot(snap: SandSnapshot): void {
    this.heights.set(snap.heights);
    this.wetness.set(snap.wetness);
    for (let i = 0; i < this.heights.length; i++) {
      this.posAttr.setY(i, this.heights[i]);
      this.wetAttr.setX(i, this.wetness[i]);
    }
    this.posAttr.needsUpdate = true;
    this.wetAttr.needsUpdate = true;
    this.recomputeNormalsRegion(0, this.cols - 1, 0, this.rows - 1);
  }

  public resetSand(): void {
    for (let i = 0; i < this.heights.length; i++) {
      const h = this.baseHeights[i];
      this.heights[i] = h;
      this.wetness[i] = h < 0.24 ? THREE.MathUtils.clamp((0.26 - h) * 3.5, 0, 1) : 0;
      this.posAttr.setY(i, h);
      this.wetAttr.setX(i, this.wetness[i]);
    }
    this.posAttr.needsUpdate = true;
    this.wetAttr.needsUpdate = true;
    this.recomputeNormalsRegion(0, this.cols - 1, 0, this.rows - 1);
  }

  public dispose(): void {
    this.playMesh.geometry.dispose();
    this.outerMesh.geometry.dispose();
    this.material.dispose();
    this.pbr.dispose();
  }
}
