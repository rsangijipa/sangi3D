import * as THREE from 'three';
import type { MineralTextureLibrary } from './textures';
import type { QualityTier } from '../types/mineralogy';

export interface OpticalSharedUniforms {
  uUVIntensity: { value: number };
  uUVSpotPos: { value: THREE.Vector3 };
  uUVSpotRadius: { value: number };
  uTransStrength: { value: number };
  uBacklightPos: { value: THREE.Vector3 };
  uVolcanicGlow: { value: number };
  uAgateContrast: { value: number };
  uTime: { value: number };
  uGrowthColorMix: { value: number }; // 0 = colorless quartz nucleus -> 1 = full violet amethyst
}

export interface MineralMaterialSuite {
  basalt: THREE.MeshStandardMaterial;
  celadonite: THREE.MeshStandardMaterial;
  agate: THREE.MeshPhysicalMaterial;
  chalcedony: THREE.MeshPhysicalMaterial;
  milkyQuartz: THREE.MeshPhysicalMaterial;
  amethyst: THREE.MeshPhysicalMaterial;
  calcite: THREE.MeshPhysicalMaterial;
  goethite: THREE.MeshStandardMaterial;
  pedestalSlate: THREE.MeshStandardMaterial;
  pedestalBrass: THREE.MeshStandardMaterial;
  uniforms: OpticalSharedUniforms;
  allClippedMaterials: THREE.Material[];
  dispose: () => void;
}

export function createOpticalSharedUniforms(): OpticalSharedUniforms {
  return {
    uUVIntensity: { value: 0 },
    uUVSpotPos: { value: new THREE.Vector3(0, 0.15, 0.25) },
    uUVSpotRadius: { value: 0.72 },
    uTransStrength: { value: 0 },
    uBacklightPos: { value: new THREE.Vector3(0, 0.15, -1.6) },
    uVolcanicGlow: { value: 0 },
    uAgateContrast: { value: 1.0 },
    uTime: { value: 0 },
    uGrowthColorMix: { value: 1.0 },
  };
}

const GLSL_NOISE_HELPERS = /* glsl */ `
float sangiHash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float sangiNoise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = sangiHash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = sangiHash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = sangiHash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = sangiHash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = sangiHash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = sangiHash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = sangiHash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = sangiHash31(i + vec3(1.0, 1.0, 1.0));
  return mix(
    mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
    mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
    f.z
  );
}
`;

export function createMineralMaterialSuite(
  textures: MineralTextureLibrary,
  clippingPlanes: THREE.Plane[],
  uniforms: OpticalSharedUniforms,
  quality: QualityTier,
  violetHueShift: number
): MineralMaterialSuite {
  const isLeve = quality === 'leve';
  const isCinema = quality === 'cinema';

  // 1. BASALT CRUST (matte dark volcanic rock + optional Stage 1 cooling magma ember glow)
  const basalt = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2d3138'),
    map: textures.basalt.map,
    normalMap: textures.basalt.normalMap,
    normalScale: new THREE.Vector2(1.45, 1.45),
    roughnessMap: textures.basalt.roughnessMap,
    roughness: 0.94,
    metalness: 0.03,
    side: THREE.DoubleSide,
    clippingPlanes,
    clipShadows: true,
  });

  basalt.onBeforeCompile = (shader) => {
    shader.uniforms.uVolcanicGlow = uniforms.uVolcanicGlow;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSangiWorldPos;')
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvSangiWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uVolcanicGlow;
        varying vec3 vSangiWorldPos;
        ${GLSL_NOISE_HELPERS}`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if (uVolcanicGlow > 0.001) {
          float crack = smoothstep(0.56, 0.82, sangiNoise3(vSangiWorldPos * 8.5));
          float innerHeat = smoothstep(0.95, 0.55, length(vSangiWorldPos));
          totalEmissiveRadiance += vec3(1.65, 0.36, 0.05) * crack * (0.35 + 0.65 * innerHeat) * uVolcanicGlow;
        }`
      );
  };
  basalt.customProgramCacheKey = () => `sangi_basalt_${quality}`;

  // 2. CELADONITE (earthy green-grey hydrothermal mineral coating)
  const celadonite = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#4f7865'),
    map: textures.celadonite.map,
    normalMap: textures.celadonite.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: textures.celadonite.roughnessMap,
    roughness: 0.84,
    metalness: 0.02,
    side: THREE.DoubleSide,
    clippingPlanes,
    clipShadows: true,
  });

  // 3. CONCENTRIC AGATE BANDS (waxy-subvitreous silica with 3D radial banding on cuts)
  const agate = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#c8d0dc'),
    map: textures.agate.map,
    normalMap: textures.agate.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: textures.agate.roughnessMap,
    roughness: 0.28,
    metalness: 0.0,
    clearcoat: isLeve ? 0.15 : 0.45,
    clearcoatRoughness: 0.22,
    ior: 1.535,
    side: THREE.DoubleSide,
    clippingPlanes,
    clipShadows: true,
  });

  agate.onBeforeCompile = (shader) => {
    shader.uniforms.uAgateContrast = uniforms.uAgateContrast;
    shader.uniforms.uTransStrength = uniforms.uTransStrength;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAgateLocalPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAgateLocalPos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uAgateContrast;
        uniform float uTransStrength;
        varying vec3 vAgateLocalPos;
        ${GLSL_NOISE_HELPERS}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float rDist = length(vAgateLocalPos * vec3(1.12, 0.92, 1.18));
        float warp = sangiNoise3(vAgateLocalPos * 5.2) * 0.048;
        float bands = sin((rDist + warp) * 78.0) * 0.5 + 0.5;
        float fineBands = sin((rDist + warp * 0.6) * 185.0) * 0.5 + 0.5;
        float bandPattern = mix(bands, fineBands, 0.35);
        vec3 darkBand = vec3(0.24, 0.27, 0.33);
        vec3 lightBand = vec3(0.84, 0.86, 0.90);
        vec3 amberBand = vec3(0.68, 0.52, 0.34);
        vec3 bandCol = mix(darkBand, lightBand, smoothstep(0.18, 0.85, bandPattern));
        bandCol = mix(bandCol, amberBand, smoothstep(0.76, 0.95, sin((rDist + warp) * 34.0) * 0.5 + 0.5) * 0.35);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * bandCol * 1.45, clamp(0.62 * uAgateContrast, 0.2, 0.85));`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if (uTransStrength > 0.001) {
          float bandGlow = sin(length(vAgateLocalPos) * 76.0) * 0.5 + 0.5;
          totalEmissiveRadiance += vec3(0.55, 0.44, 0.36) * (0.28 + 0.42 * bandGlow) * uTransStrength;
        }`
      );
  };
  agate.customProgramCacheKey = () => `sangi_agate_${quality}`;

  // 4. TRANSLUCENT CHALCEDONY (botryoidal pale blue-grey + localized hyalite green UV fluorescence + transillumination)
  const chalcedony = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#b9c4d6'),
    map: textures.chalcedony.map,
    normalMap: textures.chalcedony.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: textures.chalcedony.roughnessMap,
    roughness: 0.25,
    metalness: 0.0,
    clearcoat: isLeve ? 0.2 : 0.55,
    clearcoatRoughness: 0.16,
    ior: 1.536,
    side: THREE.DoubleSide,
    clippingPlanes,
    clipShadows: true,
  });

  chalcedony.onBeforeCompile = (shader) => {
    shader.uniforms.uUVIntensity = uniforms.uUVIntensity;
    shader.uniforms.uUVSpotPos = uniforms.uUVSpotPos;
    shader.uniforms.uUVSpotRadius = uniforms.uUVSpotRadius;
    shader.uniforms.uTransStrength = uniforms.uTransStrength;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vChalWorldPos;\nvarying vec3 vChalLocalPos;'
      )
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvChalWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvChalLocalPos = position;'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uUVIntensity;
        uniform vec3 uUVSpotPos;
        uniform float uUVSpotRadius;
        uniform float uTransStrength;
        varying vec3 vChalWorldPos;
        varying vec3 vChalLocalPos;
        ${GLSL_NOISE_HELPERS}`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        // Localized hyalite/opaline chalcedony green-lime fluorescence under 365 nm UV
        if (uUVIntensity > 0.001) {
          float spotDist = distance(vChalWorldPos, uUVSpotPos);
          float spotMask = smoothstep(uUVSpotRadius, uUVSpotRadius * 0.15, spotDist);
          float veinNoise = sangiNoise3(vChalLocalPos * 9.5 + vec3(1.7, 3.2, 0.8));
          float hyaliteVeins = smoothstep(0.54, 0.82, veinNoise);
          totalEmissiveRadiance += vec3(0.28, 1.35, 0.32) * hyaliteVeins * spotMask * uUVIntensity * 0.95;
        }
        // Translucent milky-blue subsurface glow under transillumination
        if (uTransStrength > 0.001) {
          totalEmissiveRadiance += vec3(0.46, 0.56, 0.78) * uTransStrength * 0.65;
        }`
      );
  };
  chalcedony.customProgramCacheKey = () => `sangi_chalcedony_${quality}`;

  // 5. MILKY QUARTZ (crystalline white transition zone)
  const milkyQuartz = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#dfe4ef'),
    map: textures.milkyQuartz.map,
    normalMap: textures.milkyQuartz.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: textures.milkyQuartz.roughnessMap,
    roughness: 0.34,
    metalness: 0.0,
    clearcoat: isLeve ? 0.1 : 0.45,
    clearcoatRoughness: 0.2,
    ior: 1.544,
    side: THREE.DoubleSide,
    clippingPlanes,
    clipShadows: true,
  });

  milkyQuartz.onBeforeCompile = (shader) => {
    shader.uniforms.uTransStrength = uniforms.uTransStrength;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTransStrength;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if (uTransStrength > 0.001) {
          totalEmissiveRadiance += vec3(0.62, 0.54, 0.78) * uTransStrength * 0.52;
        }`
      );
  };
  milkyQuartz.customProgramCacheKey = () => `sangi_milky_${quality}`;

  // 6. AMETHYST OPTICAL CRYSTAL MATERIAL (Zero-transmission Beer-Lambert optical shader)
  // Solves transparency sorting artifacts completely while delivering true jewel depth,
  // horizontal growth striations, chevron color zoning, microfracture rainbow iridescence,
  // parallax inclusions, transillumination, and scientifically non-uniform UV inertness.
  const amethyst = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    normalMap: textures.crystalStriations.normalMap,
    normalScale: new THREE.Vector2(0.72, 0.72),
    roughnessMap: textures.crystalStriations.roughnessMap,
    roughness: 0.12,
    metalness: 0.0,
    ior: 1.544,
    reflectivity: 0.94,
    specularIntensity: 1.0,
    specularColor: new THREE.Color('#f4ebff'),
    clearcoat: isLeve ? 0.45 : 1.0,
    clearcoatRoughness: 0.045,
    envMapIntensity: isLeve ? 1.1 : 1.55,
    side: THREE.FrontSide,
    clippingPlanes,
    clipShadows: true,
  });

  const hueShiftRad = violetHueShift * Math.PI * 2;
  const deepViolet = new THREE.Color().setHSL(((0.768 + violetHueShift) % 1 + 1) % 1, 0.88, 0.24);
  const midViolet = new THREE.Color().setHSL(((0.774 + violetHueShift) % 1 + 1) % 1, 0.78, 0.44);
  const rootMilky = new THREE.Color('#ded8ea');

  amethyst.onBeforeCompile = (shader) => {
    shader.uniforms.uUVIntensity = uniforms.uUVIntensity;
    shader.uniforms.uUVSpotPos = uniforms.uUVSpotPos;
    shader.uniforms.uUVSpotRadius = uniforms.uUVSpotRadius;
    shader.uniforms.uTransStrength = uniforms.uTransStrength;
    shader.uniforms.uBacklightPos = uniforms.uBacklightPos;
    shader.uniforms.uGrowthColorMix = uniforms.uGrowthColorMix;
    shader.uniforms.uDeepViolet = { value: deepViolet };
    shader.uniforms.uMidViolet = { value: midViolet };
    shader.uniforms.uRootMilky = { value: rootMilky };
    shader.uniforms.uHueShift = { value: hueShiftRad };
    shader.uniforms.uHighQuality = { value: isCinema ? 1.0 : isLeve ? 0.0 : 0.65 };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vCrystalUv;
        varying vec3 vCrystalWorldPos;
        varying vec3 vCrystalWorldNormal;
        varying vec3 vCrystalLocalPos;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vCrystalUv = uv;
        vCrystalLocalPos = position;
        vec4 sangiWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          sangiWp = instanceMatrix * sangiWp;
        #endif
        sangiWp = modelMatrix * sangiWp;
        vCrystalWorldPos = sangiWp.xyz;
        vec3 sangiWn = objectNormal;
        #ifdef USE_INSTANCING
          sangiWn = mat3(instanceMatrix) * sangiWn;
        #endif
        vCrystalWorldNormal = normalize(mat3(modelMatrix) * sangiWn);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uUVIntensity;
        uniform vec3 uUVSpotPos;
        uniform float uUVSpotRadius;
        uniform float uTransStrength;
        uniform vec3 uBacklightPos;
        uniform float uGrowthColorMix;
        uniform vec3 uDeepViolet;
        uniform vec3 uMidViolet;
        uniform vec3 uRootMilky;
        uniform float uHighQuality;
        varying vec2 vCrystalUv;
        varying vec3 vCrystalWorldPos;
        varying vec3 vCrystalWorldNormal;
        varying vec3 vCrystalLocalPos;
        ${GLSL_NOISE_HELPERS}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 viewDirW = normalize(cameraPosition - vCrystalWorldPos);
        vec3 normW = normalize(vCrystalWorldNormal);
        float NdotV = clamp(abs(dot(normW, viewDirW)), 0.05, 1.0);
        float hTip = clamp(vCrystalUv.y, 0.0, 1.0);

        // Beer-Lambert approximate internal optical path length
        float optPath = clamp(0.45 / (NdotV + 0.18), 0.35, 2.2);

        // Natural amethyst color zoning: milky-translucent root -> lavender prism -> deep violet chevron tip
        float chevron = sin(hTip * 26.0 - abs(fract(vCrystalUv.x * 6.0) - 0.5) * 5.0) * 0.5 + 0.5;
        float zoneWeight = smoothstep(0.14, 0.84, hTip + (chevron - 0.5) * 0.12);
        vec3 zonedCol = mix(uRootMilky, uMidViolet, smoothstep(0.06, 0.45, hTip));
        zonedCol = mix(zonedCol, uDeepViolet, smoothstep(0.38, 0.92, zoneWeight));

        // Beer-Lambert chromatic absorption: thick oblique paths deepen into royal amethyst
        vec3 absorption = exp(-vec3(0.42, 0.95, 0.22) * optPath * (0.25 + 0.75 * hTip) * uGrowthColorMix);
        zonedCol *= mix(vec3(1.0), absorption * 1.48, 0.65);

        // During early nucleation (geologic time stage 4), crystals start as milky/clear quartz before Fe color centers deepen
        zonedCol = mix(mix(uRootMilky, vec3(0.86, 0.85, 0.92), hTip), zonedCol, uGrowthColorMix);

        // Internal dark goethite micro-inclusions / smoky veils via refracted parallax ray (Equilibrada & Cinema)
        if (uHighQuality > 0.2) {
          vec3 refractedRay = refract(-viewDirW, normW, 1.0 / 1.544);
          vec3 innerSamplePos = vCrystalWorldPos * 14.0 + refractedRay * 0.85;
          float veil = sangiNoise3(innerSamplePos);
          float inclusion = smoothstep(0.79, 0.88, sangiNoise3(innerSamplePos * 2.6));
          zonedCol *= mix(1.0, 0.64, smoothstep(0.62, 0.88, veil) * 0.45);
          zonedCol *= mix(1.0, 0.32, inclusion * 0.55);
        }

        // Blend with per-instance color variation from InstancedMesh
        diffuseColor.rgb = zonedCol * mix(vec3(1.0), diffuseColor.rgb * 1.45, 0.58);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 vDir = normalize(cameraPosition - vCrystalWorldPos);
        vec3 nW = normalize(vCrystalWorldNormal);
        float ndv = clamp(abs(dot(nW, vDir)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 3.4);
        float tipH = clamp(vCrystalUv.y, 0.0, 1.0);

        // Internal refracted crystal "fire" & back-facet bounce approximation
        vec3 refr = refract(-vDir, nW, 1.0 / 1.544);
        float facetFire = pow(clamp(dot(refr, normalize(vec3(0.35, 0.72, -0.58))), 0.0, 1.0), 6.0);
        float rimFire = pow(clamp(dot(refr, normalize(vec3(-0.6, 0.4, 0.7))), 0.0, 1.0), 8.0);
        vec3 internalBounce = mix(uMidViolet, vec3(0.82, 0.56, 1.0), tipH) * (facetFire * 0.32 + rimFire * 0.22) * (1.0 - uUVIntensity * 0.82);

        // Localized internal microfracture thin-film rainbow iridescence (matching macro reference photo!)
        if (uHighQuality > 0.2) {
          float fracField = sangiNoise3(vCrystalWorldPos * 11.5 + refr * 1.4);
          float fracMask = smoothstep(0.73, 0.86, fracField) * smoothstep(0.25, 0.85, tipH) * (0.35 + 0.65 * fresnel);
          float phase = (dot(nW, vDir) * 7.5 + fracField * 12.0);
          vec3 rainbow = 0.5 + 0.5 * cos(phase + vec3(0.0, 2.094, 4.188));
          internalBounce += rainbow * fracMask * 0.55 * (1.0 - uUVIntensity * 0.7);
        }

        // Crisp glassy Fresnel edge luminance
        internalBounce += vec3(0.58, 0.44, 0.82) * fresnel * (0.14 + 0.14 * tipH) * (1.0 - uUVIntensity * 0.78);

        // Transillumination backlighting (strongest through thinner crystal tips & beveled edges)
        if (uTransStrength > 0.001) {
          vec3 backDir = normalize(uBacklightPos - vCrystalWorldPos);
          float forwardScatter = pow(clamp(dot(vDir, -backDir), 0.0, 1.0), 2.2);
          float thinness = smoothstep(0.08, 0.98, tipH) * (0.45 + 0.55 * (1.0 - ndv));
          vec3 transCol = mix(vec3(0.86, 0.66, 1.0), vec3(0.56, 0.18, 0.98), tipH * 0.7);
          internalBounce += transCol * (0.32 + 0.95 * forwardScatter) * thinness * uTransStrength * 1.15;
        }

        // Scientifically accurate UV 365 nm response:
        // Amethyst is NON-fluorescent overall (dark velvety absorption); only sparse (<6%) root micro-inclusions show faint bluish scatter
        if (uUVIntensity > 0.001) {
          float spotD = distance(vCrystalWorldPos, uUVSpotPos);
          float uvCone = smoothstep(uUVSpotRadius, uUVSpotRadius * 0.15, spotD);
          float microSpeck = smoothstep(0.87, 0.94, sangiNoise3(vCrystalWorldPos * 22.0)) * (1.0 - smoothstep(0.0, 0.35, tipH));
          internalBounce += vec3(0.18, 0.22, 0.48) * microSpeck * uvCone * uUVIntensity * 0.5;
        }

        totalEmissiveRadiance += internalBounce;`
      );
  };
  amethyst.customProgramCacheKey = () => `sangi_amethyst_${quality}`;

  // 7. ACCESSORY CALCITE (Honey-amber rhombohedra with vivid coral-amber fluorescence under UV 365 nm!)
  const calcite = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#dfa243'),
    roughness: 0.16,
    metalness: 0.0,
    ior: 1.58,
    clearcoat: isLeve ? 0.3 : 0.85,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.25,
    clippingPlanes,
    clipShadows: true,
  });

  calcite.onBeforeCompile = (shader) => {
    shader.uniforms.uUVIntensity = uniforms.uUVIntensity;
    shader.uniforms.uUVSpotPos = uniforms.uUVSpotPos;
    shader.uniforms.uUVSpotRadius = uniforms.uUVSpotRadius;
    shader.uniforms.uTransStrength = uniforms.uTransStrength;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCalcWorldPos;')
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 cwp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          cwp = instanceMatrix * cwp;
        #endif
        vCalcWorldPos = (modelMatrix * cwp).xyz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uUVIntensity;
        uniform vec3 uUVSpotPos;
        uniform float uUVSpotRadius;
        uniform float uTransStrength;
        varying vec3 vCalcWorldPos;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        // Strong illustrative Mn2+-activated orange-rose fluorescence under 365 nm UV
        if (uUVIntensity > 0.001) {
          float spotDist = distance(vCalcWorldPos, uUVSpotPos);
          float spotMask = smoothstep(uUVSpotRadius * 1.1, uUVSpotRadius * 0.12, spotDist);
          totalEmissiveRadiance += vec3(1.85, 0.56, 0.28) * spotMask * uUVIntensity;
        }
        if (uTransStrength > 0.001) {
          totalEmissiveRadiance += vec3(0.95, 0.64, 0.22) * uTransStrength * 0.45;
        }`
      );
  };
  calcite.customProgramCacheKey = () => `sangi_calcite_${quality}`;

  // 8. ACCESSORY GOETHITE (golden-brown acicular metallic-earthy inclusions)
  const goethite = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#6b4822'),
    roughness: 0.42,
    metalness: 0.48,
    side: THREE.DoubleSide,
    clippingPlanes,
    clipShadows: true,
  });

  // 9. MUSEUM PEDESTAL MATERIALS (Honed natural graphite slate + brushed brass ring)
  const pedestalSlate = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#22252b'),
    map: textures.pedestalSlate.map,
    normalMap: textures.pedestalSlate.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: textures.pedestalSlate.roughnessMap,
    roughness: 0.68,
    metalness: 0.06,
  });

  const pedestalBrass = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#b8985e'),
    roughness: 0.34,
    metalness: 0.88,
  });

  const allClippedMaterials: THREE.Material[] = [
    basalt,
    celadonite,
    agate,
    chalcedony,
    milkyQuartz,
    amethyst,
    calcite,
    goethite,
  ];

  return {
    basalt,
    celadonite,
    agate,
    chalcedony,
    milkyQuartz,
    amethyst,
    calcite,
    goethite,
    pedestalSlate,
    pedestalBrass,
    uniforms,
    allClippedMaterials,
    dispose: () => {
      basalt.dispose();
      celadonite.dispose();
      agate.dispose();
      chalcedony.dispose();
      milkyQuartz.dispose();
      amethyst.dispose();
      calcite.dispose();
      goethite.dispose();
      pedestalSlate.dispose();
      pedestalBrass.dispose();
    },
  };
}
