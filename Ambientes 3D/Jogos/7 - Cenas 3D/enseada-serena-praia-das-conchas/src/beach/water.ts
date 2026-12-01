import * as THREE from 'three';
import { createFoamNoiseTexture } from './pbr';
import { baseBeachHeight } from './sand';

const MAX_RIPPLES = 8;

/**
 * Shared analytical gentle ocean wave height function used across CPU (floating objects,
 * dynamic sand swash wetting, surf audio) and mirrored identically in the GLSL water shader.
 */
export function computeWaveHeight(x: number, z: number, time: number, motionScale = 1.0): number {
  const t = time * motionScale;
  // Gentle shoreline swash surge rolling softly onto the beach every ~7.5 seconds
  const swashCycle = Math.sin(t * 0.84 + x * 0.085);
  const swash = (swashCycle * 0.5 + 0.5) * 0.145;

  // Primary smooth coastal swell moving toward +Z (shore)
  const swell1 = Math.sin(z * 0.62 - t * 1.35 + Math.sin(x * 0.18) * 0.8) * 0.055;
  // Cross gentle ripple
  const swell2 = Math.sin(x * 0.45 + z * 0.48 - t * 1.05) * 0.028;
  // Fine shimmering wavelet
  const ripple = Math.sin(x * 1.35 - z * 1.1 + t * 1.8) * 0.012;

  // Dampen amplitude smoothly right where depth approaches zero
  const shoreFade = THREE.MathUtils.smoothstep(z, 3.8, -4.5);
  return 0.02 + swash * (0.45 + 0.55 * shoreFade) + (swell1 + swell2 + ripple) * (0.35 + 0.65 * shoreFade);
}

/** Returns 0..1 swash phase (1 = wave rolling up shore, 0 = wave receding) for surf audio sync. */
export function computeSwashPhase(time: number, motionScale = 1.0): number {
  return Math.sin(time * motionScale * 0.84) * 0.5 + 0.5;
}

export class WaterSystem {
  public readonly mesh: THREE.Mesh;
  public readonly material: THREE.ShaderMaterial;
  private readonly foamTex: THREE.DataTexture;
  private rippleIndex = 0;
  private readonly rippleArray: THREE.Vector4[];

  constructor() {
    this.foamTex = createFoamNoiseTexture(256);
    this.rippleArray = Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, -100, 0));

    // Detailed water plane extending from behind the wet shore out to the distant horizon
    const geo = new THREE.PlaneGeometry(116, 72, 160, 110);
    geo.rotateX(-Math.PI / 2);
    // Position so water covers z ∈ [-66, +6] (far horizon to dry beach margin)
    geo.translate(0, 0, -30);

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uMotionScale: { value: 1.0 },
        uSunDir: { value: new THREE.Vector3(0.45, 0.72, 0.4).normalize() },
        uSunColor: { value: new THREE.Color('#fff4dc') },
        uSkyColor: { value: new THREE.Color('#8ecae6') },
        uHorizonColor: { value: new THREE.Color('#d9eef7') },
        uShallowColor: { value: new THREE.Color('#5fd3ca') },
        uDeepColor: { value: new THREE.Color('#136f8a') },
        uFoamColor: { value: new THREE.Color('#fbfaf6') },
        uFogColor: { value: new THREE.Color('#dceef4') },
        uFogDensity: { value: 0.011 },
        uFoamMap: { value: this.foamTex },
        uRipples: { value: this.rippleArray },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uMotionScale;
        uniform vec4 uRipples[${MAX_RIPPLES}];

        varying vec3 vWorldPos;
        varying vec3 vNormalW;
        varying float vWaveCrest;
        varying float vRippleAmp;

        float waveY(vec2 p, float t) {
          float swashCycle = sin(t * 0.84 + p.x * 0.085);
          float swash = (swashCycle * 0.5 + 0.5) * 0.145;
          float swell1 = sin(p.y * 0.62 - t * 1.35 + sin(p.x * 0.18) * 0.8) * 0.055;
          float swell2 = sin(p.x * 0.45 + p.y * 0.48 - t * 1.05) * 0.028;
          float ripple = sin(p.x * 1.35 - p.y * 1.1 + t * 1.8) * 0.012;
          float shoreFade = smoothstep(3.8, -4.5, p.y);
          return 0.02 + swash * (0.45 + 0.55 * shoreFade) + (swell1 + swell2 + ripple) * (0.35 + 0.65 * shoreFade);
        }

        float interactiveRipples(vec2 p, float t) {
          float sum = 0.0;
          for (int i = 0; i < ${MAX_RIPPLES}; i++) {
            vec4 rp = uRipples[i];
            float age = t - rp.z;
            if (age > 0.0 && age < 4.5 && rp.w > 0.001) {
              float d = length(p - rp.xy);
              float radius = age * 2.15;
              float ring = exp(-pow((d - radius) * 2.4, 2.0));
              float fade = exp(-age * 0.85) * rp.w;
              sum += sin((d - radius) * 14.0) * ring * fade * 0.048;
            }
          }
          return sum;
        }

        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float t = uTime * uMotionScale;

          float h = waveY(wp.xz, t);
          float rAmp = interactiveRipples(wp.xz, uTime);
          wp.y = h + rAmp;

          // Finite-difference normal for crisp dynamic specular sparkle
          float eps = 0.18;
          float hX = waveY(wp.xz + vec2(eps, 0.0), t) + interactiveRipples(wp.xz + vec2(eps, 0.0), uTime);
          float hZ = waveY(wp.xz + vec2(0.0, eps), t) + interactiveRipples(wp.xz + vec2(0.0, eps), uTime);
          vec3 n = normalize(vec3(wp.y - hX, eps, wp.y - hZ));

          vWorldPos = wp.xyz;
          vNormalW = n;
          vWaveCrest = smoothstep(0.06, 0.19, h);
          vRippleAmp = abs(rAmp) * 24.0;

          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uMotionScale;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uSkyColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uShallowColor;
        uniform vec3 uDeepColor;
        uniform vec3 uFoamColor;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform sampler2D uFoamMap;

        varying vec3 vWorldPos;
        varying vec3 vNormalW;
        varying float vWaveCrest;
        varying float vRippleAmp;

        // Mirrors baseBeachHeight() in sand.ts for smooth analytical crystal depth
        float approxBedHeight(vec2 p) {
          float coveCurve = p.x * p.x * 0.017;
          float shoreDist = p.y + coveCurve;
          float h = 0.0;
          if (shoreDist < 0.0) {
            float e2 = exp(2.0 * shoreDist * 0.17);
            float th = (e2 - 1.0) / (e2 + 1.0);
            h = th * 1.95;
          } else {
            h = shoreDist * 0.145 - max(0.0, shoreDist - 4.2) * 0.025;
          }
          h += sin(p.x * 0.31 + 0.6) * cos(p.y * 0.27 - 0.3) * 0.09;
          h += sin(p.x * 0.67 - p.y * 0.43) * 0.032;
          return h;
        }

        void main() {
          float bedY = approxBedHeight(vWorldPos.xz);
          float depth = vWorldPos.y - bedY;

          // Discard dry sand cleanly with soft feathered edge
          if (depth < -0.025) discard;

          float t = uTime * uMotionScale;

          // Multi-layer micro surface ripples for sparkling normal perturbation
          vec2 uvA = vWorldPos.xz * 0.24 + vec2(t * 0.035, -t * 0.055);
          vec2 uvB = vWorldPos.xz * 0.42 + vec2(-t * 0.04, -t * 0.03);
          vec3 foamA = texture2D(uFoamMap, uvA).rgb;
          vec3 foamB = texture2D(uFoamMap, uvB).rgb;

          vec3 microN = normalize(vec3(
            (foamA.g - 0.5) * 0.14 + (foamB.b - 0.5) * 0.11,
            1.0,
            (foamA.b - 0.5) * 0.14 - (foamB.g - 0.5) * 0.11
          ));
          vec3 N = normalize(vNormalW + vec3(microN.x, 0.0, microN.z));
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uSunDir);

          // Depth-based crystal turquoise color transition
          float depthT = clamp(depth / 1.95, 0.0, 1.0);
          vec3 waterBody = mix(uShallowColor, uDeepColor, pow(depthT, 0.65));

          // Subsurface turquoise glow when backlit / shallow
          float sss = pow(max(0.0, dot(V, -L + N * 0.4)), 3.0) * (1.0 - depthT * 0.5);
          waterBody += uShallowColor * sss * 0.28;

          // Fresnel sky reflection
          float ndv = max(0.0, dot(N, V));
          float fresnel = 0.04 + 0.88 * pow(1.0 - ndv, 4.0);
          vec3 R = reflect(-V, N);
          vec3 skyRefl = mix(uHorizonColor, uSkyColor, clamp(R.y * 1.4, 0.0, 1.0));

          // Crisp sunlit sparkle & soft broad specular path
          vec3 H = normalize(L + V);
          float specBroad = pow(max(0.0, dot(N, H)), 64.0) * 0.35;
          float specSparkle = pow(max(0.0, dot(N, H)), 380.0) * 1.65;
          vec3 specular = uSunColor * (specBroad + specSparkle);

          vec3 col = mix(waterBody, skyRefl, fresnel * 0.68) + specular;

          // Organic shoreline lacy foam + receding swash froth + ripple rings
          float lace = foamA.r * 0.65 + foamB.r * 0.45;
          float shoreEdge = smoothstep(0.32, 0.01, depth) * smoothstep(-0.02, 0.04, depth);
          float shoreLineBand = smoothstep(0.085, 0.01, abs(depth - 0.035));
          float lacyFoam = smoothstep(0.46 - shoreEdge * 0.28, 0.78, lace) * smoothstep(0.68, 0.04, depth);
          float crestFoam = smoothstep(0.62, 0.92, lace * vWaveCrest * 1.35) * smoothstep(0.15, 0.5, depth) * 0.32;
          float rippleFoam = clamp(vRippleAmp * 0.65, 0.0, 0.55);

          float foamMask = clamp(shoreLineBand * 0.85 + lacyFoam * 0.9 + crestFoam + rippleFoam, 0.0, 0.95);
          col = mix(col, uFoamColor, foamMask);

          // Crystal-clear alpha: super transparent in the shallow swash, richer offshore
          float edgeFeather = smoothstep(-0.02, 0.055, depth);
          float alpha = mix(0.24, 0.91, pow(depthT, 0.55));
          alpha = clamp(max(alpha, foamMask * 0.92) * edgeFeather, 0.0, 0.97);

          // Distance horizon fog matching scene.fog
          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.renderOrder = 2;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.userData.noAO = true;
    this.mesh.name = 'beach-crystal-water';
  }

  public addRipple(x: number, z: number, time: number, amplitude = 1.0): void {
    this.rippleArray[this.rippleIndex].set(x, z, time, amplitude);
    this.rippleIndex = (this.rippleIndex + 1) % MAX_RIPPLES;
  }

  public getWaveHeightAt(x: number, z: number, time: number): number {
    return computeWaveHeight(x, z, time, this.material.uniforms.uMotionScale.value);
  }

  /** Returns approximate water depth at world (x, z) at the current time. */
  public getDepthAt(x: number, z: number, time: number): number {
    return this.getWaveHeightAt(x, z, time) - baseBeachHeight(x, z);
  }

  public update(time: number, motionScale: number): void {
    this.material.uniforms.uTime.value = time;
    this.material.uniforms.uMotionScale.value = motionScale;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.foamTex.dispose();
  }
}
