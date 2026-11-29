import * as THREE from 'three';
import { CONSISTENCY_META, JellyConsistency } from '../types/jelly';

export interface JellyShaderUniforms {
  uTime: { value: number };
  uSize: { value: THREE.Vector3 };
  uSquash: { value: number };
  uShear: { value: THREE.Vector2 };
  uRipplePhase: { value: number };
  uRippleAmp: { value: number };
  uDentPos: { value: THREE.Vector3 };
  uDentStrength: { value: number };
  uDentRadius: { value: number };
  uColorA: { value: THREE.Color };
  uColorB: { value: THREE.Color };
  uMixRatio: { value: number };
  uSwirlSeed: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uLightIntensity: { value: number };
  uHoverGlow: { value: number };
  uSelectedGlow: { value: number };
}

export interface JellyMaterialBundle {
  material: THREE.MeshPhysicalMaterial;
  uniforms: JellyShaderUniforms;
  dispose: () => void;
}

export function createJellyMaterial(options: {
  colorA: string;
  colorB: string;
  mixRatio: number;
  swirlSeed: number;
  consistency: JellyConsistency;
  size: THREE.Vector3;
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  lightIntensity: number;
}): JellyMaterialBundle {
  const meta = CONSISTENCY_META[options.consistency];

  const uniforms: JellyShaderUniforms = {
    uTime: { value: 0 },
    uSize: { value: options.size.clone() },
    uSquash: { value: 0 },
    uShear: { value: new THREE.Vector2(0, 0) },
    uRipplePhase: { value: 0 },
    uRippleAmp: { value: 0 },
    uDentPos: { value: new THREE.Vector3(0, options.size.y, 0) },
    uDentStrength: { value: 0 },
    uDentRadius: { value: 0.38 },
    uColorA: { value: new THREE.Color(options.colorA) },
    uColorB: { value: new THREE.Color(options.colorB) },
    uMixRatio: { value: options.mixRatio },
    uSwirlSeed: { value: options.swirlSeed },
    uSunDir: { value: options.sunDir.clone().normalize() },
    uSunColor: { value: options.sunColor.clone() },
    uLightIntensity: { value: options.lightIntensity },
    uHoverGlow: { value: 0 },
    uSelectedGlow: { value: 0 },
  };

  // Translucent glossy gelatin using MeshPhysicalMaterial + custom SSS/deformation shader.
  // Intentionally avoids `transmission` (extra full-scene render pass) per performance spec.
  const material = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(options.colorA),
    roughness: meta.roughness,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.44,
    reflectivity: 0.85,
    iridescence: 0.22,
    iridescenceIOR: 1.32,
    iridescenceThicknessRange: [120, 320],
    transparent: true,
    opacity: 0.86,
    depthWrite: true,
  });

  material.customProgramCacheKey = () => 'atelier-jelly-sss-v1';

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader =
      `
      uniform float uTime;
      uniform vec3 uSize;
      uniform float uSquash;
      uniform vec2 uShear;
      uniform float uRipplePhase;
      uniform float uRippleAmp;
      uniform vec3 uDentPos;
      uniform float uDentStrength;
      uniform float uDentRadius;

      varying vec3 vJellyLocal;
      varying vec3 vJellyWorldPos;
      varying vec3 vJellyWorldNormal;
      varying float vHeightNorm;
      ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <beginnormal_vertex>',
      `
      #include <beginnormal_vertex>
      float nH = clamp(position.y / max(uSize.y, 0.05), 0.0, 1.0);
      float nShearSlope = (2.0 * nH * 1.35 - 1.05 * nH * nH) / max(uSize.y, 0.05);
      objectNormal.x -= uShear.x * nShearSlope * 0.42;
      objectNormal.z -= uShear.y * nShearSlope * 0.42;

      if (uDentStrength > 0.001) {
        vec3 toDentN = position - uDentPos;
        float dLenN = length(toDentN);
        float dFallN = exp(-(dLenN * dLenN) / max(0.012, uDentRadius * uDentRadius));
        vec3 radialN = normalize(toDentN + vec3(0.0001));
        objectNormal = normalize(objectNormal + radialN * dFallN * uDentStrength * 1.15);
      }
      objectNormal = normalize(objectNormal);
      `,
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      float hNorm = clamp(transformed.y / max(uSize.y, 0.05), 0.0, 1.0);
      vHeightNorm = hNorm;

      // Volume-preserving vertical squash / stretch anchored at y = 0
      float sy = clamp(1.0 - uSquash, 0.44, 1.52);
      float sxz = inversesqrt(sy);
      float belly = 1.0 + sin(hNorm * 3.14159265) * max(0.0, uSquash) * 0.24;

      transformed.y *= sy;
      transformed.x *= sxz * belly;
      transformed.z *= sxz * belly;

      // Classic top-lagging gelatin shear wobble
      float shearCurve = hNorm * hNorm * (1.35 - 0.35 * hNorm);
      transformed.x += uShear.x * shearCurve;
      transformed.z += uShear.y * shearCurve;

      // Subtle travelling elastic surface ripple
      if (uRippleAmp > 0.0005) {
        float wave = sin(hNorm * 11.5 - uRipplePhase + length(transformed.xz) * 7.5);
        float rScale = 1.0 + wave * uRippleAmp * sin(hNorm * 3.14159265) * 0.55;
        transformed.x *= rScale;
        transformed.z *= rScale;
        transformed.y += wave * uRippleAmp * hNorm * 0.045;
      }

      // Local touch / squeeze dent with surrounding volume bulge
      if (uDentStrength > 0.001) {
        vec3 toDent = transformed - uDentPos;
        float dist = length(toDent);
        float r2 = max(0.015, uDentRadius * uDentRadius);
        float indent = exp(-(dist * dist) / r2);
        float ring = exp(-pow(dist - uDentRadius * 1.15, 2.0) / (r2 * 0.9));
        vec3 centerOffset = transformed - vec3(0.0, uSize.y * 0.5 * sy, 0.0);
        vec3 pushDir = normalize(centerOffset + vec3(0.0001));
        transformed -= pushDir * indent * uDentStrength * 0.22;
        transformed += pushDir * ring * uDentStrength * 0.065;
        transformed.y = max(0.0, transformed.y);
      }

      vJellyLocal = transformed;
      `,
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `
      #include <worldpos_vertex>
      vec4 jellyWp = modelMatrix * vec4(transformed, 1.0);
      vJellyWorldPos = jellyWp.xyz;
      vJellyWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
      `,
    );

    shader.fragmentShader =
      `
      uniform float uTime;
      uniform vec3 uSize;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uMixRatio;
      uniform float uSwirlSeed;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uLightIntensity;
      uniform float uHoverGlow;
      uniform float uSelectedGlow;

      varying vec3 vJellyLocal;
      varying vec3 vJellyWorldPos;
      varying vec3 vJellyWorldNormal;
      varying float vHeightNorm;
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      // Dual-color marbled swirl when two gelatin blocks are mixed
      vec3 pSwirl = vJellyLocal * 4.4 + vec3(uSwirlSeed * 1.7, uSwirlSeed * 0.9, uSwirlSeed * 2.3);
      float swirlWave = sin(pSwirl.x + sin(pSwirl.y * 1.4 + pSwirl.z * 1.1) * 1.65);
      float swirlBand = smoothstep(-0.55, 0.55, swirlWave) * uMixRatio;
      vec3 jellyHue = mix(uColorA, uColorB, swirlBand);

      // Richer core saturation & slightly brighter upper translucent body
      float coreDepth = smoothstep(0.0, 0.85, vHeightNorm);
      diffuseColor.rgb = mix(jellyHue * 0.84, jellyHue * 1.12, coreDepth);
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <tonemapping_fragment>',
      `
      vec3 wNorm = normalize(vJellyWorldNormal);
      vec3 wView = normalize(cameraPosition - vJellyWorldPos);
      vec3 sDir = normalize(uSunDir);

      float ndotv = clamp(dot(wNorm, wView), 0.0, 1.0);
      float fresnel = pow(1.0 - ndotv, 2.6);

      // Backlit & wrap-around Subsurface Scattering glow through translucent gelatin (linear HDR)
      vec3 scatterDir = normalize(sDir + wNorm * 0.42);
      float backLight = pow(clamp(dot(wView, -scatterDir), 0.0, 1.0), 2.4);
      float wrapDiffuse = clamp((dot(wNorm, sDir) + 0.65) / 1.65, 0.0, 1.0);

      vec3 pSwirlF = vJellyLocal * 4.4 + vec3(uSwirlSeed * 1.7, uSwirlSeed * 0.9, uSwirlSeed * 2.3);
      float swirlBandF = smoothstep(-0.55, 0.55, sin(pSwirlF.x + sin(pSwirlF.y * 1.4 + pSwirlF.z * 1.1) * 1.65)) * uMixRatio;
      vec3 sssTint = mix(uColorA, uColorB, swirlBandF);
      vec3 luminousCore = mix(sssTint, vec3(1.0, 0.97, 0.92), 0.34);

      float sssEnergy = (backLight * 0.78 + wrapDiffuse * 0.28 + fresnel * 0.24) * uLightIntensity;
      gl_FragColor.rgb += luminousCore * uSunColor * sssEnergy * 0.62;

      // Glowing inner-edge caustics near the base where light concentrates
      float baseBounce = (1.0 - smoothstep(0.0, 0.48, vHeightNorm)) * (0.3 + 0.54 * wrapDiffuse);
      gl_FragColor.rgb += luminousCore * baseBounce * uLightIntensity * 0.24;

      // Wet glistening Fresnel sheen + soft hover/selection rim
      gl_FragColor.rgb += vec3(1.0, 0.98, 0.95) * fresnel * 0.22;
      float cue = max(uHoverGlow * 0.28, uSelectedGlow * 0.48);
      gl_FragColor.rgb += vec3(1.0, 0.96, 0.88) * fresnel * cue;

      // Slightly higher opacity on grazing Fresnel edges like real glass/gelatin
      gl_FragColor.a = clamp(0.75 + fresnel * 0.21 + (1.0 - vHeightNorm) * 0.06, 0.72, 0.96);

      #include <tonemapping_fragment>
      `,
    );
  };

  return {
    material,
    uniforms,
    dispose: () => {
      material.dispose();
    },
  };
}
