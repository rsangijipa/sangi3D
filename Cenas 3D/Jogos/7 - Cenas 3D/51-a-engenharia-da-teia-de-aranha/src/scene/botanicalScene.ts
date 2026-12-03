import * as THREE from 'three';
import {
  createBarkPBR,
  createBokehFoliageTexture,
  createContactShadowTexture,
  createLeafPBR,
  type PBRTextureSet,
} from './pbr';
import {
  createBotanicalLeafGeometry,
  createGrassBladeGeometry,
  createSilkAnchorPadGeometry,
  createTaperedTube,
  createTwigBudGeometry,
} from './model';
import type { WebAnchorSpec } from './webPhysics';

export interface BotanicalSceneHandle {
  group: THREE.Group;
  anchors: WebAnchorSpec[];
  leftSwayOffset: THREE.Vector3;
  rightSwayOffset: THREE.Vector3;
  update: (elapsedTime: number, windStrength: number, reducedMotion: boolean) => void;
  setFogColorTint: (tint: THREE.Color) => void;
  dispose: () => void;
}

interface LeafShaderUniforms {
  uTime: { value: number };
  uWind: { value: number };
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Injects synchronized wind sway into both a leaf PBR material and its customDepthMaterial
 * so cast shadows move identically with the fluttering botanical foliage.
 */
function createWindLeafMaterials(
  leafPbr: PBRTextureSet,
  sharedUniforms: LeafShaderUniforms
): { material: THREE.MeshStandardMaterial; depthMaterial: THREE.MeshDepthMaterial } {
  const windChunk = /* glsl */ `
    #include <begin_vertex>
    float leafWeight = clamp(position.y * 4.0, 0.0, 1.0);
    vec4 instOrigin = vec4(0.0, 0.0, 0.0, 1.0);
    #ifdef USE_INSTANCING
      instOrigin = instanceMatrix * instOrigin;
    #endif
    float phase = instOrigin.x * 2.7 + instOrigin.y * 1.9 + instOrigin.z * 1.4;
    float flutter = sin(uTime * 2.2 + phase) * 0.65 + sin(uTime * 4.8 + phase * 1.7) * 0.35;
    float gust = (0.28 + uWind * 1.15) * leafWeight * leafWeight;
    transformed.x += flutter * gust * 0.022;
    transformed.z += (flutter * 0.7 + uWind * 0.45) * gust * 0.036;
  `;

  const material = new THREE.MeshStandardMaterial({
    map: leafPbr.map,
    normalMap: leafPbr.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: leafPbr.roughnessMap,
    roughness: 0.72,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uWind = sharedUniforms.uWind;
    shader.vertexShader = `uniform float uTime;\nuniform float uWind;\n${shader.vertexShader}`;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', windChunk);
  };

  const depthMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    side: THREE.DoubleSide,
  });
  depthMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uWind = sharedUniforms.uWind;
    shader.vertexShader = `uniform float uTime;\nuniform float uWind;\n${shader.vertexShader}`;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', windChunk);
  };

  return { material, depthMaterial };
}

/**
 * Builds the hero botanical micro-environment:
 * - Left & right composite gnarled shrub branches (primary limbs, forked twigs, buds, silk anchor pads)
 * - Living 3D curved leaves with synchronized depth-shadow wind shader
 * - Multi-layered out-of-focus meadow depth (midground stems, curved grass blades, sunlit bokeh foliage)
 * - Grounded forest floor with soft radial contact shadows
 */
export function createBotanicalScene(
  maxAnisotropy: number,
  textureSize: number
): BotanicalSceneHandle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const rand = mulberry32(40921);

  const barkPbr = createBarkPBR(textureSize, maxAnisotropy);
  const leafPbr = createLeafPBR(Math.min(512, textureSize), maxAnisotropy);
  const contactShadowTex = createContactShadowTexture(256);
  const bokehTex = createBokehFoliageTexture(128);
  disposables.push(barkPbr, leafPbr, contactShadowTex, bokehTex);

  const barkMat = new THREE.MeshStandardMaterial({
    map: barkPbr.map,
    normalMap: barkPbr.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: barkPbr.roughnessMap,
    roughness: 0.92,
    metalness: 0.0,
  });
  const budMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#6a7243'),
    roughness: 0.62,
    metalness: 0.0,
  });
  const anchorPadMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f7f4eb'),
    emissive: new THREE.Color('#e8e0cc'),
    emissiveIntensity: 0.18,
    roughness: 0.42,
    metalness: 0.0,
    transparent: true,
    opacity: 0.92,
  });
  disposables.push(barkMat, budMat, anchorPadMat);

  const windUniforms: LeafShaderUniforms = {
    uTime: { value: 0 },
    uWind: { value: 0.25 },
  };
  const { material: leafMat, depthMaterial: leafDepthMat } = createWindLeafMaterials(
    leafPbr,
    windUniforms
  );
  disposables.push(leafMat, leafDepthMat);

  // =========================================================================
  // 1. HERO SHRUB BRANCHES (Left & Right composite multi-part groups)
  // =========================================================================
  const leftBranchGroup = new THREE.Group();
  const rightBranchGroup = new THREE.Group();
  // Pivot both branches near their base so subtle wind rotation feels naturally rooted
  leftBranchGroup.position.set(-1.52, -1.35, -0.06);
  rightBranchGroup.position.set(1.56, -1.35, -0.04);
  group.add(leftBranchGroup, rightBranchGroup);

  // Curves defined in WORLD space first so anchor points are mathematically exact,
  // then converted into each branch group's local space.
  const leftMainWorldPts = [
    new THREE.Vector3(-1.52, -1.35, -0.06),
    new THREE.Vector3(-1.36, -0.78, -0.04),
    new THREE.Vector3(-1.18, -0.18, -0.01),
    new THREE.Vector3(-1.08, 0.36, 0.02),
    new THREE.Vector3(-0.92, 0.88, -0.02),
    new THREE.Vector3(-0.62, 1.26, -0.08),
  ];
  const leftMainCurveWorld = new THREE.CatmullRomCurve3(leftMainWorldPts);

  const leftForkWorldPts = [
    leftMainCurveWorld.getPointAt(0.28),
    new THREE.Vector3(-1.42, -0.45, 0.14),
    new THREE.Vector3(-1.66, -0.05, 0.26),
    new THREE.Vector3(-1.84, 0.34, 0.22),
  ];
  const leftUpperTwigWorldPts = [
    leftMainCurveWorld.getPointAt(0.68),
    new THREE.Vector3(-1.28, 0.72, -0.14),
    new THREE.Vector3(-1.58, 1.02, -0.22),
  ];
  const leftLowerTwigWorldPts = [
    leftMainCurveWorld.getPointAt(0.45),
    new THREE.Vector3(-1.38, 0.12, -0.16),
    new THREE.Vector3(-1.62, 0.42, -0.25),
  ];

  const rightMainWorldPts = [
    new THREE.Vector3(1.56, -1.35, -0.04),
    new THREE.Vector3(1.38, -0.74, -0.02),
    new THREE.Vector3(1.22, -0.14, 0.02),
    new THREE.Vector3(1.12, 0.42, 0.01),
    new THREE.Vector3(0.95, 0.94, -0.03),
    new THREE.Vector3(0.66, 1.32, -0.11),
  ];
  const rightMainCurveWorld = new THREE.CatmullRomCurve3(rightMainWorldPts);

  const rightForkWorldPts = [
    rightMainCurveWorld.getPointAt(0.32),
    new THREE.Vector3(1.48, -0.35, 0.16),
    new THREE.Vector3(1.74, 0.08, 0.24),
    new THREE.Vector3(1.94, 0.46, 0.18),
  ];
  const rightUpperTwigWorldPts = [
    rightMainCurveWorld.getPointAt(0.72),
    new THREE.Vector3(1.32, 0.82, -0.15),
    new THREE.Vector3(1.66, 1.14, -0.24),
  ];
  const rightInnerSprigWorldPts = [
    rightMainCurveWorld.getPointAt(0.18),
    new THREE.Vector3(1.06, -0.82, 0.06),
    new THREE.Vector3(0.72, -0.76, 0.04),
  ];

  const addLocalTube = (
    parent: THREE.Group,
    worldPts: THREE.Vector3[],
    rStart: number,
    rEnd: number,
    tubularSegs: number,
    radialSegs: number,
    seed: number
  ): THREE.CatmullRomCurve3 => {
    const localPts = worldPts.map((p) => p.clone().sub(parent.position));
    const localCurve = new THREE.CatmullRomCurve3(localPts);
    const geo = createTaperedTube(localCurve, {
      tubularSegments: tubularSegs,
      radialSegments: radialSegs,
      radiusStart: rStart,
      radiusEnd: rEnd,
      bumpAmplitude: 0.09,
      seed,
    });
    disposables.push(geo);
    const mesh = new THREE.Mesh(geo, barkMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return localCurve;
  };

  const leftCurvesLocal = [
    addLocalTube(leftBranchGroup, leftMainWorldPts, 0.056, 0.014, 38, 12, 11),
    addLocalTube(leftBranchGroup, leftForkWorldPts, 0.028, 0.008, 20, 9, 23),
    addLocalTube(leftBranchGroup, leftUpperTwigWorldPts, 0.022, 0.006, 18, 8, 37),
    addLocalTube(leftBranchGroup, leftLowerTwigWorldPts, 0.018, 0.006, 16, 8, 51),
  ];

  const rightCurvesLocal = [
    addLocalTube(rightBranchGroup, rightMainWorldPts, 0.058, 0.014, 38, 12, 67),
    addLocalTube(rightBranchGroup, rightForkWorldPts, 0.029, 0.008, 20, 9, 83),
    addLocalTube(rightBranchGroup, rightUpperTwigWorldPts, 0.021, 0.006, 18, 8, 97),
    addLocalTube(rightBranchGroup, rightInnerSprigWorldPts, 0.024, 0.009, 16, 8, 113),
  ];

  // =========================================================================
  // 2. EXACT WEB ANCHOR POINTS + SILK ATTACHMENT PADS ON BRANCH BARK
  // =========================================================================
  const makeAnchorOnCurve = (
    id: string,
    curveWorld: THREE.CatmullRomCurve3,
    t: number,
    branchSide: 'left' | 'right',
    radiusAtT: number,
    inwardDir: THREE.Vector3
  ): WebAnchorSpec => {
    const center = curveWorld.getPointAt(t);
    const normal = inwardDir.clone().normalize();
    const position = center.clone().addScaledVector(normal, radiusAtT * 0.92);
    return {
      id,
      position,
      branchSide,
      swayWeight: THREE.MathUtils.clamp((position.y + 1.2) / 2.2, 0.25, 1.0),
      normal,
    };
  };

  const rightInnerCurveWorld = new THREE.CatmullRomCurve3(rightInnerSprigWorldPts);

  // Ordered clockwise around the orb opening starting top-left
  const anchors: WebAnchorSpec[] = [
    makeAnchorOnCurve('top-left', leftMainCurveWorld, 0.86, 'left', 0.022, new THREE.Vector3(0.95, -0.22, 0.1)),
    makeAnchorOnCurve('top-right', rightMainCurveWorld, 0.87, 'right', 0.022, new THREE.Vector3(-0.95, -0.2, 0.08)),
    makeAnchorOnCurve('mid-right', rightMainCurveWorld, 0.58, 'right', 0.032, new THREE.Vector3(-0.98, 0.05, 0.05)),
    makeAnchorOnCurve('low-right', rightMainCurveWorld, 0.34, 'right', 0.041, new THREE.Vector3(-0.96, 0.22, 0.06)),
    makeAnchorOnCurve('bottom-right', rightInnerCurveWorld, 0.82, 'right', 0.013, new THREE.Vector3(-0.35, 0.92, 0.04)),
    makeAnchorOnCurve('bottom-left', leftMainCurveWorld, 0.24, 'left', 0.046, new THREE.Vector3(0.94, 0.32, 0.06)),
    makeAnchorOnCurve('mid-left', leftMainCurveWorld, 0.58, 'left', 0.033, new THREE.Vector3(0.98, 0.04, 0.08)),
  ];

  // Add tiny physical silk attachment discs directly on the branch meshes at every anchor point
  const padGeo = createSilkAnchorPadGeometry();
  disposables.push(padGeo);
  const upY = new THREE.Vector3(0, 1, 0);
  for (const a of anchors) {
    const parent = a.branchSide === 'left' ? leftBranchGroup : rightBranchGroup;
    const pad = new THREE.Mesh(padGeo, anchorPadMat);
    pad.position.copy(a.position).sub(parent.position);
    pad.quaternion.setFromUnitVectors(upY, a.normal);
    pad.userData.noAO = true;
    parent.add(pad);
  }

  // =========================================================================
  // 3. INSTANCED 3D CURVED LEAVES & SPRING BUDS ON THE HERO BRANCHES
  // =========================================================================
  const leafGeo = createBotanicalLeafGeometry(0.24, 0.098);
  const budGeo = createTwigBudGeometry();
  disposables.push(leafGeo, budGeo);

  const populateBranchFoliage = (
    parent: THREE.Group,
    curves: THREE.CatmullRomCurve3[],
    isLeft: boolean
  ) => {
    const leafMatrices: THREE.Matrix4[] = [];
    const leafColors: THREE.Color[] = [];
    const budMatrices: THREE.Matrix4[] = [];

    const m = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const euler = new THREE.Euler();
    const color = new THREE.Color();

    curves.forEach((curve, cIdx) => {
      const count = cIdx === 0 ? 22 : 14;
      for (let i = 0; i < count; i++) {
        const t = 0.14 + (i / count) * 0.82 + (rand() - 0.5) * 0.03;
        if (t > 0.98 || t < 0.08) continue;

        // Keep the central orb window uncluttered on the main branches so the web silhouette stays iconic
        if (cIdx === 0 && t > 0.3 && t < 0.78) {
          // Only sprout outward (away from web center) along the framing arch
          curve.getPointAt(t, pos);
          const outwardYaw = isLeft ? Math.PI * 0.65 + (rand() - 0.5) * 0.9 : -Math.PI * 0.65 + (rand() - 0.5) * 0.9;
          euler.set(
            0.35 + (rand() - 0.5) * 0.55,
            outwardYaw,
            (isLeft ? 0.55 : -0.55) + (rand() - 0.5) * 0.45
          );
        } else {
          curve.getPointAt(t, pos);
          euler.set(
            (rand() - 0.5) * 1.15,
            rand() * Math.PI * 2,
            (rand() - 0.5) * 1.1
          );
        }

        quat.setFromEuler(euler);
        const s = 0.65 + rand() * 0.62;
        scale.set(s, s * (0.9 + rand() * 0.25), s);
        m.compose(pos, quat, scale);
        leafMatrices.push(m.clone());

        // Subtle organic chlorophyll variation per leaf (warm dawn olive to deep forest sage)
        color.setHSL(0.24 + (rand() - 0.5) * 0.05, 0.34 + rand() * 0.14, 0.38 + rand() * 0.18);
        leafColors.push(color.clone());

        // Add occasional small dormant twig buds along the stems
        if (rand() < 0.42) {
          const bQuat = new THREE.Quaternion().setFromEuler(
            new THREE.Euler((rand() - 0.5) * 1.2, rand() * Math.PI * 2, (rand() - 0.5) * 1.2)
          );
          const bs = 0.8 + rand() * 0.55;
          m.compose(pos, bQuat, new THREE.Vector3(bs, bs, bs));
          budMatrices.push(m.clone());
        }
      }
    });

    const leafInst = new THREE.InstancedMesh(leafGeo, leafMat, leafMatrices.length);
    leafInst.castShadow = true;
    leafInst.receiveShadow = true;
    leafInst.customDepthMaterial = leafDepthMat;
    for (let i = 0; i < leafMatrices.length; i++) {
      leafInst.setMatrixAt(i, leafMatrices[i]);
      leafInst.setColorAt(i, leafColors[i]);
    }
    leafInst.instanceMatrix.needsUpdate = true;
    if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
    leafInst.computeBoundingSphere();
    parent.add(leafInst);

    const budInst = new THREE.InstancedMesh(budGeo, budMat, budMatrices.length);
    for (let i = 0; i < budMatrices.length; i++) {
      budInst.setMatrixAt(i, budMatrices[i]);
    }
    budInst.instanceMatrix.needsUpdate = true;
    budInst.computeBoundingSphere();
    parent.add(budInst);
  };

  populateBranchFoliage(leftBranchGroup, leftCurvesLocal, true);
  populateBranchFoliage(rightBranchGroup, rightCurvesLocal, false);

  // =========================================================================
  // 4. LAYERED BOTANICAL BACKGROUND (Real 3D Meadow Depth & Soft Foliage Bokeh)
  // =========================================================================
  // Subtle mossy forest ground far below
  const floorGeo = new THREE.PlaneGeometry(24, 24);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1c261b'),
    roughness: 0.96,
    metalness: 0.0,
  });
  disposables.push(floorGeo, floorMat);
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = -1.42;
  floor.receiveShadow = true;
  group.add(floor);

  // Contact shadow decals grounding the base of both shrub branches
  const shadowDecalGeo = new THREE.PlaneGeometry(1.15, 1.15);
  shadowDecalGeo.rotateX(-Math.PI / 2);
  const shadowDecalMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
  });
  disposables.push(shadowDecalGeo, shadowDecalMat);
  const leftShadow = new THREE.Mesh(shadowDecalGeo, shadowDecalMat);
  leftShadow.position.set(-1.52, -1.4, -0.06);
  leftShadow.userData.noAO = true;
  const rightShadow = new THREE.Mesh(shadowDecalGeo, shadowDecalMat);
  rightShadow.position.set(1.56, -1.4, -0.04);
  rightShadow.userData.noAO = true;
  group.add(leftShadow, rightShadow);

  // Midground curved tall meadow grass blades (InstancedMesh) for authentic natural parallax
  const grassGeo = createGrassBladeGeometry(1.15, 0.038);
  const grassMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#253321'),
    roughness: 0.90,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  disposables.push(grassGeo, grassMat);

  const grassCount = 110;
  const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  grassInst.receiveShadow = false;
  grassInst.castShadow = false;
  const gm = new THREE.Matrix4();
  const gp = new THREE.Vector3();
  const gq = new THREE.Quaternion();
  const gs = new THREE.Vector3();
  const gc = new THREE.Color();

  for (let i = 0; i < grassCount; i++) {
    const angle = (rand() - 0.5) * Math.PI * 1.15;
    const dist = 2.0 + rand() * 5.8;
    gp.set(
      Math.sin(angle) * dist * 1.45,
      -1.42,
      -1.35 - Math.cos(angle) * dist * 0.75
    );
    gq.setFromEuler(
      new THREE.Euler(
        (rand() - 0.5) * 0.25,
        rand() * Math.PI * 2,
        (rand() - 0.5) * 0.22
      )
    );
    const scaleH = 0.55 + rand() * 0.75;
    gs.set(0.85 + rand() * 0.45, scaleH, 1.0);
    gm.compose(gp, gq, gs);
    grassInst.setMatrixAt(i, gm);

    gc.setHSL(0.24 + (rand() - 0.5) * 0.06, 0.30 + rand() * 0.14, 0.18 + rand() * 0.16);
    grassInst.setColorAt(i, gc);
  }
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  group.add(grassInst);

  // Soft distant botanical silhouettes & sunlit dawn foliage bokeh planes (adds natural macro shallow-DOF feel)
  const bokehGeo = new THREE.PlaneGeometry(1, 1);
  const bokehMat = new THREE.MeshBasicMaterial({
    map: bokehTex,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  disposables.push(bokehGeo, bokehMat);

  const bokehCount = 96;
  const bokehInst = new THREE.InstancedMesh(bokehGeo, bokehMat, bokehCount);
  bokehInst.userData.noAO = true;
  bokehInst.renderOrder = 1;
  for (let i = 0; i < bokehCount; i++) {
    const z = -2.8 - rand() * 6.5;
    const x = (rand() - 0.5) * 11.5;
    const y = -0.8 + rand() * 4.4;
    gp.set(x, y, z);
    gq.identity();
    const radius = 0.42 + rand() * 1.25;
    gs.set(radius, radius, 1);
    gm.compose(gp, gq, gs);
    bokehInst.setMatrixAt(i, gm);

    // Mix deep emerald shadow foliage with occasional golden dawn backlit bokeh highlights
    const isSunlit = rand() < 0.28;
    if (isSunlit) {
      gc.setHSL(0.11 + rand() * 0.05, 0.58, 0.56 + rand() * 0.18);
    } else {
      gc.setHSL(0.27 + (rand() - 0.5) * 0.08, 0.32, 0.14 + rand() * 0.14);
    }
    bokehInst.setColorAt(i, gc);
  }
  bokehInst.instanceMatrix.needsUpdate = true;
  if (bokehInst.instanceColor) bokehInst.instanceColor.needsUpdate = true;
  bokehInst.computeBoundingSphere();
  group.add(bokehInst);

  // Sway state exposed to SpiderWebPhysics so branch motion pulls on pinned silk anchors
  const leftSwayOffset = new THREE.Vector3();
  const rightSwayOffset = new THREE.Vector3();

  const update = (elapsedTime: number, windStrength: number, reducedMotion: boolean) => {
    const effectiveWind = reducedMotion ? windStrength * 0.22 : windStrength;
    windUniforms.uTime.value = elapsedTime;
    windUniforms.uWind.value = effectiveWind;

    // Gentle organic branch bending in the dawn breeze
    const swayBase = 0.008 + effectiveWind * 0.036;
    const leftAngleZ =
      -Math.sin(elapsedTime * 0.85) * swayBase * 0.55 -
      effectiveWind * 0.018;
    const leftAngleX =
      Math.sin(elapsedTime * 1.15 + 0.6) * swayBase * 0.72 +
      effectiveWind * 0.022;

    const rightAngleZ =
      -Math.sin(elapsedTime * 0.82 + 0.9) * swayBase * 0.52 -
      effectiveWind * 0.016;
    const rightAngleX =
      Math.sin(elapsedTime * 1.12 + 1.4) * swayBase * 0.68 +
      effectiveWind * 0.02;

    leftBranchGroup.rotation.set(leftAngleX, 0, leftAngleZ);
    rightBranchGroup.rotation.set(rightAngleX, 0, rightAngleZ);

    // Approximate tip linear displacement (~1.9m lever arm from pivot) to pull web anchor nodes smoothly
    const lever = 1.85;
    leftSwayOffset.set(-leftAngleZ * lever, 0, leftAngleX * lever);
    rightSwayOffset.set(-rightAngleZ * lever, 0, rightAngleX * lever);
  };

  const setFogColorTint = (tint: THREE.Color) => {
    bokehMat.color.copy(tint).lerp(new THREE.Color('#ffffff'), 0.65);
  };

  const dispose = () => {
    for (const d of disposables) {
      d.dispose();
    }
    leafInstDispose(leftBranchGroup);
    leafInstDispose(rightBranchGroup);
  };

  return {
    group,
    anchors,
    leftSwayOffset,
    rightSwayOffset,
    update,
    setFogColorTint,
    dispose,
  };
}

function leafInstDispose(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      obj.dispose();
    }
  });
}
