import * as THREE from 'three';
import { createVarzeaSiltPbr, disposePbrMaps, ProceduralPbrMaps } from './pbr';
import { QualityTier, SCENE_SEED } from '../data/botanicalData';
import { SharedLeafUniforms } from './deformShader';
import { getLeafRadiusAtAngle, getRimNotchFactor } from './victoriaLeaf';

export interface WaterSystemController {
  group: THREE.Group;
  waterMesh: THREE.Mesh;
  hitPlane: THREE.Mesh;
  setLighting: (
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    skyHorizon: THREE.Color,
    skyTop: THREE.Color,
    waterTint: THREE.Color
  ) => void;
  updateReflection: (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) => void;
  update: (elapsed: number) => void;
  dispose: () => void;
}

/**
 * Builds the dark tannin-rich várzea water surface with:
 * - Planar reflection render target (in Média/Alta) + sky Fresnel fallback
 * - Beer-Lambert depth absorption revealing submerged ribs & petiole near the surface
 * - Meniscus cling around the leaf rim & drainage notches
 * - Interactive expanding capillary-gravity ripples
 * - Underwater Snell's window when viewing from below ("Por baixo" / "Linha d'água")
 */
export function buildWaterSystem(
  quality: QualityTier,
  anisotropy: number,
  sharedUniforms: SharedLeafUniforms
): WaterSystemController {
  const group = new THREE.Group();
  group.name = 'varzea_water_system';

  // 1. Riverbed silt floor at y = -1.55 m
  const siltMaps: ProceduralPbrMaps = createVarzeaSiltPbr(
    quality === 'baixa' ? 256 : 512,
    SCENE_SEED + 313,
    anisotropy
  );
  siltMaps.map.repeat.set(6, 6);
  siltMaps.normalMap.repeat.set(6, 6);
  siltMaps.roughnessMap.repeat.set(6, 6);

  const siltGeo = new THREE.CircleGeometry(7.5, 48);
  siltGeo.rotateX(-Math.PI / 2);
  const siltMat = new THREE.MeshStandardMaterial({
    map: siltMaps.map,
    normalMap: siltMaps.normalMap,
    roughnessMap: siltMaps.roughnessMap,
    roughness: 0.95,
    metalness: 0.0,
  });
  const siltMesh = new THREE.Mesh(siltGeo, siltMat);
  siltMesh.position.y = -1.55;
  siltMesh.receiveShadow = true;
  group.add(siltMesh);

  // 2. Planar reflection render target (for realistic non-plastic water reflections)
  const reflRes = quality === 'alta' ? 512 : quality === 'media' ? 256 : 128;
  const reflectionRT = new THREE.WebGLRenderTarget(reflRes, reflRes, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.HalfFloatType,
  });
  const reflectionCam = new THREE.PerspectiveCamera();
  const textureMatrix = new THREE.Matrix4();

  // 3. Water Surface Geometry (annular radial mesh dense near leaf boundary r=0.80..1.35m for meniscus)
  const radialRings = quality === 'alta' ? 68 : quality === 'media' ? 48 : 32;
  const angSegs = quality === 'alta' ? 128 : quality === 'media' ? 96 : 64;
  const pondRadius = 7.2;

  const positions: number[] = [];
  const uvs: number[] = [];
  const meniscusWeights: number[] = [];
  const indices: number[] = [];

  for (let rIdx = 0; rIdx <= radialRings; rIdx++) {
    const t = rIdx / radialRings;
    // Non-linear radial distribution: dense near r = 0.85..1.25 m (leaf rim & flower)
    let r: number;
    if (t < 0.25) {
      r = (t / 0.25) * 0.82;
    } else if (t < 0.65) {
      r = 0.82 + ((t - 0.25) / 0.40) * 0.55;
    } else {
      const u = (t - 0.65) / 0.35;
      r = 1.37 + u * u * (pondRadius - 1.37);
    }

    for (let aIdx = 0; aIdx <= angSegs; aIdx++) {
      const theta = (aIdx / angSegs) * Math.PI * 2;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;

      const leafR = getLeafRadiusAtAngle(theta);
      const notch = getRimNotchFactor(theta);
      // Meniscus clings upward around the outer leaf wall, slightly lower in notches
      const distToWall = Math.abs(r - leafR * 0.99);
      const men = Math.exp(-(distToWall * distToWall) / 0.0022) * (0.45 + 0.55 * notch);

      positions.push(x, 0.0, z);
      uvs.push(x * 0.15 + 0.5, z * 0.15 + 0.5);
      meniscusWeights.push(men);
    }
  }

  const cols = angSegs + 1;
  for (let rIdx = 0; rIdx < radialRings; rIdx++) {
    for (let aIdx = 0; aIdx < angSegs; aIdx++) {
      const a = rIdx * cols + aIdx;
      const b = a + 1;
      const c = (rIdx + 1) * cols + aIdx;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const waterGeo = new THREE.BufferGeometry();
  waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  waterGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  waterGeo.setAttribute('aMeniscus', new THREE.Float32BufferAttribute(meniscusWeights, 1));
  waterGeo.setIndex(indices);
  waterGeo.computeVertexNormals();

  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uRipples: sharedUniforms.uRipples,
      uLoadAmount: sharedUniforms.uLoadAmount,
      uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4).normalize() },
      uSunColor: { value: new THREE.Color('#fff5e0') },
      uSkyTop: { value: new THREE.Color('#24352f') },
      uSkyHorizon: { value: new THREE.Color('#5a6d62') },
      uWaterTint: { value: new THREE.Color('#0f1c16') },
      tReflection: { value: reflectionRT.texture },
      uTextureMatrix: { value: textureMatrix },
      uUsePlanarRefl: { value: quality === 'baixa' ? 0.0 : 1.0 },
    },
    vertexShader: /* glsl */ `
      attribute float aMeniscus;
      uniform float uTime;
      uniform float uLoadAmount;
      uniform vec4 uRipples[6];
      uniform mat4 uTextureMatrix;

      varying vec3 vWorldPos;
      varying vec4 vReflCoord;
      varying float vMeniscus;
      varying float vWaveSlopeX;
      varying float vWaveSlopeZ;

      float waveHeight(vec2 xz) {
        float w = 0.0;
        // Subtle organic várzea wind ripples
        w += sin(xz.x * 4.2 + uTime * 1.15) * cos(xz.y * 3.6 - uTime * 0.85) * 0.0022;
        w += sin((xz.x + xz.y) * 8.5 - uTime * 1.8) * 0.0011;

        for (int i = 0; i < 6; i++) {
          float age = uTime - uRipples[i].z;
          if (age > 0.0 && age < 4.5) {
            float d = length(xz - uRipples[i].xy);
            float ring = sin(d * 18.0 - age * 8.2);
            float env = exp(-age * 0.95) * exp(-abs(d - age * 0.58) * 2.2);
            w += ring * env * uRipples[i].w * 0.011;
          }
        }
        return w;
      }

      void main() {
        vec3 pos = position;
        float r = length(pos.xz);
        // Dampen ripples slightly inside the leaf interior so water doesn't poke through the dry basin
        float insideLeaf = 1.0 - smoothstep(0.75, 0.90, r);
        float h = waveHeight(pos.xz) * (1.0 - insideLeaf * 0.85);

        // Capillary meniscus rises ~6.5 mm along outer leaf wall + slight sink when load depresses leaf
        float meniscusLift = aMeniscus * (0.0068 - uLoadAmount * 0.003);
        pos.y += h + meniscusLift;

        float eps = 0.025;
        float hx = waveHeight(pos.xz + vec2(eps, 0.0));
        float hz = waveHeight(pos.xz + vec2(0.0, eps));
        vWaveSlopeX = (hx - h) / eps;
        vWaveSlopeZ = (hz - h) / eps;
        vMeniscus = aMeniscus;

        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPos.xyz;
        vReflCoord = uTextureMatrix * worldPos;

        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyTop;
      uniform vec3 uSkyHorizon;
      uniform vec3 uWaterTint;
      uniform sampler2D tReflection;
      uniform float uUsePlanarRefl;

      varying vec3 vWorldPos;
      varying vec4 vReflCoord;
      varying float vMeniscus;
      varying float vWaveSlopeX;
      varying float vWaveSlopeZ;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        float r = length(vWorldPos.xz);
        // Discard inside the dry leaf basin (r < 0.875m) so the dry green interior is never flooded
        // while keeping the water visibly hugging the outer wall & notches!
        if (r < 0.865) {
          discard;
        }

        // Micro-capillary surface normal perturbation (prevents "plastic mirror" look)
        vec2 uv1 = vWorldPos.xz * 3.8 + vec2(uTime * 0.08, -uTime * 0.05);
        vec2 uv2 = vWorldPos.xz * 9.5 + vec2(-uTime * 0.11, uTime * 0.09);
        float n1 = noise2(uv1);
        float n2 = noise2(uv2);
        float microX = (n1 - 0.5) * 0.065 + (n2 - 0.5) * 0.035;
        float microZ = (noise2(uv1 + 4.3) - 0.5) * 0.065 + (noise2(uv2 + 7.1) - 0.5) * 0.035;

        vec3 N = normalize(vec3(-vWaveSlopeX * 0.85 + microX, 1.0, -vWaveSlopeZ * 0.85 + microZ));
        vec3 V = normalize(cameraPosition - vWorldPos);

        if (gl_FrontFacing) {
          // --- ABOVE WATER ---
          float NdotV = max(dot(N, V), 0.001);
          float fresnel = 0.024 + 0.976 * pow(1.0 - NdotV, 4.8);

          // Sky + Canopy fallback reflection
          vec3 R = reflect(-V, N);
          float skyGrad = smoothstep(0.0, 0.65, max(R.y, 0.0));
          vec3 skyRefl = mix(uSkyHorizon * 0.72, uSkyTop, skyGrad);

          vec3 reflColor = skyRefl;
          if (uUsePlanarRefl > 0.5 && vReflCoord.w > 0.001) {
            vec2 projUv = vReflCoord.xy / vReflCoord.w;
            // Distort planar reflection slightly with wave normal
            projUv += N.xz * 0.045;
            projUv = clamp(projUv, 0.002, 0.998);
            vec3 planar = texture2D(tReflection, projUv).rgb;
            reflColor = mix(skyRefl, planar, 0.86);
          }

          // Sun specular glint
          vec3 H = normalize(uSunDir + V);
          float spec = pow(max(dot(N, H), 0.0), 220.0) * 1.45;
          float broadSpec = pow(max(dot(N, H), 0.0), 28.0) * 0.12;
          vec3 specular = uSunColor * (spec + broadSpec);

          // Tannin-rich várzea water body tint + Beer-Lambert depth opacity
          float radialFade = smoothstep(4.2, 7.0, r);
          // Near leaf rim (meniscus & shallow edge), allow more translucent tannin peek-through
          float shallowClarity = vMeniscus * 0.28;
          vec3 deepWater = uWaterTint * (0.65 + 0.35 * n1);
          vec3 meniscusHighlight = mix(deepWater, uSkyHorizon * 0.45, vMeniscus * 0.35);

          vec3 finalRgb = mix(meniscusHighlight, reflColor, fresnel * 0.82) + specular;
          // Darken toward horizon edges so water blends into distant igapó fog
          finalRgb = mix(finalRgb, uSkyHorizon * 0.32, radialFade * 0.45);

          // Alpha: more transparent at steep viewing angles (looking down into submerged ribs/petiole),
          // more opaque at grazing angles & far edges
          float alpha = clamp(mix(0.46 - shallowClarity, 0.94, fresnel) + radialFade * 0.35, 0.28, 0.96);
          gl_FragColor = vec4(finalRgb, alpha);
        } else {
          // --- UNDERWATER LOOKING UP (Snell's Window + Total Internal Reflection) ---
          vec3 Ndown = -N;
          float cosTheta = max(dot(Ndown, V), 0.001);
          // Water->Air critical angle ~ 48.6 deg => cosTheta ~ 0.66
          float snellWindow = smoothstep(0.56, 0.78, cosTheta);
          vec3 skyTransmit = mix(uSkyHorizon * 0.55, uSkyTop * 0.95, snellWindow);
          vec3 tirColor = uWaterTint * 0.42 + vec3(0.02, 0.035, 0.025) * n2;
          vec3 underCol = mix(tirColor, skyTransmit, snellWindow * 0.68);

          // Meniscus rim bright line from below
          underCol += uSunColor * vMeniscus * 0.16;
          float alpha = mix(0.76, 0.34, snellWindow);
          gl_FragColor = vec4(underCol, alpha);
        }
      }
    `,
  });

  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.renderOrder = 2;
  waterMesh.userData.noAO = true;
  group.add(waterMesh);

  // Invisible hit plane for smooth ripple clicking everywhere on the pond
  const hitGeo = new THREE.CircleGeometry(pondRadius, 32);
  hitGeo.rotateX(-Math.PI / 2);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitPlane = new THREE.Mesh(hitGeo, hitMat);
  hitPlane.position.y = 0.002;
  hitPlane.userData.noAO = true;
  group.add(hitPlane);

  // 4. Subtle 3D Meniscus Collar hugging the exact outer leaf boundary
  const collarPts: THREE.Vector3[] = [];
  const collarSegs = 128;
  for (let i = 0; i < collarSegs; i++) {
    const theta = (i / collarSegs) * Math.PI * 2;
    const rad = getLeafRadiusAtAngle(theta) * 0.996;
    const notch = getRimNotchFactor(theta);
    collarPts.push(
      new THREE.Vector3(
        Math.cos(theta) * rad,
        0.005 + 0.004 * notch,
        Math.sin(theta) * rad
      )
    );
  }
  const collarCurve = new THREE.CatmullRomCurve3(collarPts, true);
  const collarGeo = new THREE.TubeGeometry(collarCurve, 128, 0.0048, 6, true);
  const collarMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#21362c'),
    roughness: 0.08,
    metalness: 0.0,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.62,
    envMapIntensity: 1.4,
  });
  const collarMesh = new THREE.Mesh(collarGeo, collarMat);
  collarMesh.userData.noAO = true;
  group.add(collarMesh);

  const mirrorMatrix = new THREE.Matrix4();
  const qCam = new THREE.Quaternion();
  const lookAtPos = new THREE.Vector3();
  const targetVec = new THREE.Vector3();
  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  const setLighting = (
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    skyHorizon: THREE.Color,
    skyTop: THREE.Color,
    waterTint: THREE.Color
  ) => {
    waterMat.uniforms.uSunDir.value.copy(sunDir).normalize();
    waterMat.uniforms.uSunColor.value.copy(sunColor);
    waterMat.uniforms.uSkyHorizon.value.copy(skyHorizon);
    waterMat.uniforms.uSkyTop.value.copy(skyTop);
    waterMat.uniforms.uWaterTint.value.copy(waterTint);
  };

  const updateReflection = (
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera
  ) => {
    if (quality === 'baixa' || camera.position.y <= 0.03) return;

    // Mirror camera across y = 0 water plane
    reflectionCam.fov = camera.fov;
    reflectionCam.aspect = camera.aspect;
    reflectionCam.near = camera.near;
    reflectionCam.far = camera.far;
    reflectionCam.updateProjectionMatrix();

    reflectionCam.position.set(camera.position.x, -camera.position.y, camera.position.z);
    camera.getWorldDirection(targetVec);
    lookAtPos.set(
      camera.position.x + targetVec.x,
      -(camera.position.y + targetVec.y),
      camera.position.z + targetVec.z
    );
    reflectionCam.up.set(0, 1, 0);
    reflectionCam.lookAt(lookAtPos);
    reflectionCam.updateMatrixWorld();

    // Update texture matrix for projective sampling
    textureMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    );
    textureMatrix.multiply(reflectionCam.projectionMatrix);
    textureMatrix.multiply(reflectionCam.matrixWorldInverse);

    const prevVisible = waterMesh.visible;
    const prevCollar = collarMesh.visible;
    const prevSilt = siltMesh.visible;
    const prevTarget = renderer.getRenderTarget();
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    const prevTone = renderer.toneMapping;

    waterMesh.visible = false;
    collarMesh.visible = false;
    siltMesh.visible = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = THREE.NoToneMapping;

    // Unused variables kept clean
    void mirrorMatrix;
    void qCam;
    void clipPlane;

    renderer.setRenderTarget(reflectionRT);
    renderer.clear();
    renderer.render(scene, reflectionCam);

    renderer.setRenderTarget(prevTarget);
    renderer.shadowMap.autoUpdate = prevShadowAuto;
    renderer.toneMapping = prevTone;
    waterMesh.visible = prevVisible;
    collarMesh.visible = prevCollar;
    siltMesh.visible = prevSilt;
  };

  const update = (_elapsed: number) => {
    collarMesh.position.y = -sharedUniforms.uLoadAmount.value * 0.004;
  };

  const dispose = () => {
    siltGeo.dispose();
    siltMat.dispose();
    disposePbrMaps(siltMaps);
    waterGeo.dispose();
    waterMat.dispose();
    hitGeo.dispose();
    hitMat.dispose();
    collarGeo.dispose();
    collarMat.dispose();
    reflectionRT.dispose();
  };

  return {
    group,
    waterMesh,
    hitPlane,
    setLighting,
    updateReflection,
    update,
    dispose,
  };
}
