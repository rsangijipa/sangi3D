import * as THREE from 'three';

export interface SharedLeafUniforms {
  uTime: { value: number };
  uLoadAmount: { value: number };
  uLoadPos: { value: THREE.Vector2 };
  uMacroDetail: { value: number };
  uRipples: { value: THREE.Vector4[] };
}

export function createSharedLeafUniforms(): SharedLeafUniforms {
  return {
    uTime: { value: 0 },
    uLoadAmount: { value: 0 },
    uLoadPos: { value: new THREE.Vector2(0.06, -0.05) },
    uMacroDetail: { value: 0 },
    uRipples: {
      value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -100, 0)),
    },
  };
}

/**
 * Injects synchronized buoyancy bobbing, ripple tilt, and illustrative radial-truss
 * load deflection into any PBR material attached to the floating Victoria amazonica leaf.
 * Keeps CPU allocation at zero per frame and preserves shadows & normal lighting.
 */
export function attachLeafDeformation(
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  shared: SharedLeafUniforms,
  options: {
    followLoad?: boolean;
    followWaterBob?: boolean;
    petioleAnchor?: boolean;
    macroNormalBoost?: number;
    dimFactor?: { value: number };
  } = {}
): void {
  const followLoad = options.followLoad ?? true;
  const followWaterBob = options.followWaterBob ?? true;
  const petioleAnchor = options.petioleAnchor ?? false;
  const macroNormalBoost = options.macroNormalBoost ?? 0;
  const dimUniform = options.dimFactor ?? { value: 1.0 };

  material.customProgramCacheKey = () =>
    `va_leaf_${followLoad ? 1 : 0}_${followWaterBob ? 1 : 0}_${petioleAnchor ? 1 : 0}_${macroNormalBoost.toFixed(1)}`;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.uTime;
    shader.uniforms.uLoadAmount = shared.uLoadAmount;
    shader.uniforms.uLoadPos = shared.uLoadPos;
    shader.uniforms.uMacroDetail = shared.uMacroDetail;
    shader.uniforms.uRipples = shared.uRipples;
    shader.uniforms.uDimFactor = dimUniform;

    shader.vertexShader =
      `
      uniform float uTime;
      uniform float uLoadAmount;
      uniform vec2 uLoadPos;
      uniform vec4 uRipples[6];
      varying vec3 vWorldPosLeaf;

      float leafBuoyancyY(vec2 xz) {
        float bob = sin(uTime * 0.72) * 0.0045 + cos(uTime * 0.43) * 0.0025;
        float tilt = (xz.x * sin(uTime * 0.55) + xz.y * cos(uTime * 0.48)) * 0.006;
        float rip = 0.0;
        for (int i = 0; i < 6; i++) {
          float age = uTime - uRipples[i].z;
          if (age > 0.0 && age < 4.5) {
            float d = length(xz - uRipples[i].xy);
            float wave = sin(d * 14.0 - age * 7.5);
            float env = exp(-age * 0.95) * exp(-abs(d - age * 0.58) * 1.8);
            rip += wave * env * uRipples[i].w * 0.012;
          }
        }
        return bob + tilt + rip;
      }

      float leafLoadSag(vec2 xz) {
        float d = length(xz - uLoadPos);
        // Smooth radial-truss deflection basin that tapers gently toward the rim
        float basin = exp(-d * d * 4.4);
        float rimFade = 1.0 - smoothstep(0.68, 0.92, length(xz));
        return -uLoadAmount * (0.048 * basin + 0.009 * rimFade);
      }
      ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vec4 wpTemp = modelMatrix * vec4(transformed, 1.0);
      ${
        petioleAnchor
          ? `
        // Petiole top (y ~ 0) moves with leaf center; bottom (y ~ -1.55) stays anchored in silt
        float anchorW = smoothstep(-1.45, -0.04, wpTemp.y);
        float dyBob = ${followWaterBob ? 'leafBuoyancyY(vec2(0.0, 0.0))' : '0.0'};
        float dyLoad = ${followLoad ? 'leafLoadSag(vec2(0.0, 0.0))' : '0.0'};
        transformed.y += (dyBob + dyLoad) * anchorW;
      `
          : `
        float dyBob = ${followWaterBob ? 'leafBuoyancyY(wpTemp.xz)' : '0.0'};
        float dyLoad = ${followLoad ? 'leafLoadSag(wpTemp.xz)' : '0.0'};
        transformed.y += dyBob + dyLoad;
      `
      }
      vWorldPosLeaf = (modelMatrix * vec4(transformed, 1.0)).xyz;
      `
    );

    shader.fragmentShader =
      `
      uniform float uMacroDetail;
      uniform float uDimFactor;
      varying vec3 vWorldPosLeaf;
      ` + shader.fragmentShader;

    if (macroNormalBoost > 0) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
        #include <normal_fragment_maps>
        // Macro cellular micro-relief revealed smoothly when inspecting closely
        float microCell = sin(vWorldPosLeaf.x * 420.0) * cos(vWorldPosLeaf.z * 420.0);
        float microPore = sin(vWorldPosLeaf.x * 910.0 + 1.4) * sin(vWorldPosLeaf.z * 870.0);
        normal = normalize(normal + vec3(microCell, 0.0, microPore) * (uMacroDetail * ${macroNormalBoost.toFixed(3)}));
        `
      );
    }

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      gl_FragColor.rgb *= uDimFactor;
      #include <dithering_fragment>
      `
    );
  };
}
