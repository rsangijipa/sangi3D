import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ResolvedQuality, SCENE_SEED } from '../types/botany';
import { SeededRandom } from './prng';
import { SceneTextureLibrary } from './textures';

export interface StudioEnvironmentRig {
  rootGroup: THREE.Group;
  updateAtmosphere: (
    timeSec: number,
    sunStrength: number,
    sunColor: THREE.Color,
    skyTop: THREE.Color,
    skyHorizon: THREE.Color,
    reducedMotion: boolean,
  ) => void;
  setBackdropOpacity: (visible: boolean) => void;
  setDetail: (tier: ResolvedQuality) => void;
  dispose: () => void;
}

export function createStudioEnvironment(
  textures: SceneTextureLibrary,
  enableVolumetrics: boolean,
  tier: ResolvedQuality = 'alta',
): StudioEnvironmentRig {
  const ultra = tier === 'ultra';
  const rootGroup = new THREE.Group();
  rootGroup.name = 'BancadaEJanela';

  const disposables: { dispose: () => void }[] = [];

  // ------------------------------------------------------------------
  // 1. LAB BENCH TOP (Surface strictly at y = 0)
  // ------------------------------------------------------------------
  const benchMat = new THREE.MeshStandardMaterial({
    map: textures.wood.map,
    normalMap: textures.wood.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: textures.wood.roughnessMap,
    roughness: 0.68,
    metalness: 0.0,
    color: 0x8a6d4f,
  });
  const benchGeo = new RoundedBoxGeometry(64, 2.2, 34, 3, 0.25);
  const benchMesh = new THREE.Mesh(benchGeo, benchMat);
  benchMesh.position.set(0, -1.1, -1.5);
  benchMesh.receiveShadow = true;
  rootGroup.add(benchMesh);
  disposables.push(benchMat, benchGeo);

  // Subtle laboratory wall behind & to the left, framing a wide recessed window
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x262924,
    roughness: 0.92,
    metalness: 0.0,
  });
  disposables.push(wallMat);

  // Back wall sections flanking the window opening (window opening x: -24..-4, y: 1.5..22, z: -16)
  const backWallRightGeo = new THREE.BoxGeometry(38, 30, 1.2);
  const backWallRight = new THREE.Mesh(backWallRightGeo, wallMat);
  backWallRight.position.set(15, 14, -16.5);
  backWallRight.receiveShadow = true;
  rootGroup.add(backWallRight);

  const backWallUnderGeo = new THREE.BoxGeometry(26, 4.0, 1.2);
  const backWallUnder = new THREE.Mesh(backWallUnderGeo, wallMat);
  backWallUnder.position.set(-16, 0.9, -16.5);
  backWallUnder.receiveShadow = true;
  rootGroup.add(backWallUnder);

  const backWallTopGeo = new THREE.BoxGeometry(26, 8.0, 1.2);
  const backWallTop = new THREE.Mesh(backWallTopGeo, wallMat);
  backWallTop.position.set(-16, 25, -16.5);
  rootGroup.add(backWallTop);

  // Mullioned Wooden Window Frame (at z = -16.2, x = -23..-4, y = 2.9..21)
  const frameMat = new THREE.MeshStandardMaterial({
    map: textures.wood.map,
    normalMap: textures.wood.normalMap,
    roughness: 0.72,
    color: 0x5c4735,
  });
  const sillGeo = new RoundedBoxGeometry(21, 0.6, 2.4, 2, 0.08);
  const sill = new THREE.Mesh(sillGeo, frameMat);
  sill.position.set(-13.5, 2.95, -16.0);
  sill.receiveShadow = true;
  rootGroup.add(sill);

  const mullionVGeo = new RoundedBoxGeometry(0.45, 18.2, 0.85, 2, 0.05);
  const mullionHGeo = new RoundedBoxGeometry(19.5, 0.42, 0.85, 2, 0.05);
  for (const mx of [-23.0, -13.5, -4.2]) {
    const mv = new THREE.Mesh(mullionVGeo, frameMat);
    mv.position.set(mx, 12.0, -16.2);
    mv.castShadow = true;
    rootGroup.add(mv);
  }
  for (const my of [3.2, 11.6, 20.8]) {
    const mh = new THREE.Mesh(mullionHGeo, frameMat);
    mh.position.set(-13.6, my, -16.2);
    mh.castShadow = true;
    rootGroup.add(mh);
  }
  disposables.push(
    backWallRightGeo,
    backWallUnderGeo,
    backWallTopGeo,
    frameMat,
    sillGeo,
    mullionVGeo,
    mullionHGeo,
  );

  // ------------------------------------------------------------------
  // 2. OUT-OF-FOCUS EXTERIOR SKY & LAYERED BOTANICAL GARDEN DEPTH
  // ------------------------------------------------------------------
  const skyUniforms = {
    uTopColor: { value: new THREE.Color(0x3a4d5c) },
    uHorizonColor: { value: new THREE.Color(0xc8b89a) },
  };
  const skyGeo = new THREE.PlaneGeometry(75, 42);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      varying vec2 vUv;
      void main() {
        float h = smoothstep(0.05, 0.88, vUv.y);
        vec3 col = mix(uHorizonColor, uTopColor, h);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    depthWrite: false,
  });
  const skyPlane = new THREE.Mesh(skyGeo, skyMat);
  skyPlane.position.set(-14, 14, -36);
  skyPlane.userData.noAO = true;
  rootGroup.add(skyPlane);
  disposables.push(skyGeo, skyMat);

  // Out-of-focus layered foliage canopy silhouettes outside the window
  const foliageGeo = new THREE.IcosahedronGeometry(2.6, ultra ? 4 : tier === 'baixa' ? 1 : 2);
  const foliageMat = new THREE.MeshLambertMaterial({
    color: 0x3b4d35,
  });
  const foliageCount = 26;
  const foliageInst = new THREE.InstancedMesh(foliageGeo, foliageMat, foliageCount);
  foliageInst.userData.noAO = true;
  const fRng = new SeededRandom(SCENE_SEED + 999);
  const dummy = new THREE.Object3D();
  const fCol = new THREE.Color();
  for (let i = 0; i < foliageCount; i++) {
    const depthLayer = i % 3;
    const z = -22 - depthLayer * 4.5 - fRng.range(0, 2.0);
    const x = fRng.range(-30, 2);
    const y = fRng.range(2.5, 19);
    dummy.position.set(x, y, z);
    dummy.rotation.set(fRng.range(0, 3), fRng.range(0, 3), 0);
    dummy.scale.set(
      fRng.range(1.1, 2.5),
      fRng.range(0.8, 1.8),
      fRng.range(0.7, 1.3),
    );
    dummy.updateMatrix();
    foliageInst.setMatrixAt(i, dummy.matrix);
    const shade = 0.28 + depthLayer * 0.14 + fRng.range(-0.04, 0.05);
    fCol.setRGB(shade * 0.65, shade * 0.92, shade * 0.52);
    foliageInst.setColorAt(i, fCol);
  }
  foliageInst.instanceMatrix.needsUpdate = true;
  if (foliageInst.instanceColor) foliageInst.instanceColor.needsUpdate = true;
  foliageInst.computeBoundingSphere();
  rootGroup.add(foliageInst);
  disposables.push(foliageGeo, foliageMat);

  // Horizonte extra (ultra): relevo em camadas, árvores, folhagem miúda e névoa
  const extraGroup = new THREE.Group();
  extraGroup.userData.noAO = true;
  rootGroup.add(extraGroup);
  const hills: { color: THREE.Color; base: THREE.Color; haze: number }[] = [];
  const hazeColor = { value: new THREE.Color(0xc8b89a) };

  if (ultra) {
    const xRng = new SeededRandom(SCENE_SEED + 4242);

    // Três cristas de relevo; quanto mais longe, mais próximas da cor do horizonte
    [
      { z: -35.6, y: 11.5, amp: 2.6, haze: 0.66 },
      { z: -35.0, y: 8.6, amp: 2.0, haze: 0.44 },
      { z: -34.4, y: 5.6, amp: 1.5, haze: 0.24 },
    ].forEach((layer, li) => {
      const shape = new THREE.Shape();
      shape.moveTo(-51, -6);
      for (let i = 0; i <= 150; i++) {
        const x = -51 + (74 * i) / 150;
        const y =
          layer.y +
          Math.sin(x * 0.17 + li * 2.1) * layer.amp +
          Math.sin(x * 0.53 + li * 4.7) * layer.amp * 0.35 +
          xRng.range(-0.18, 0.18);
        shape.lineTo(x, y);
      }
      shape.lineTo(23, -6);
      const geo = new THREE.ShapeGeometry(shape);
      const mat = new THREE.MeshBasicMaterial({ fog: false });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.z = layer.z;
      extraGroup.add(mesh);
      hills.push({ color: mat.color, base: new THREE.Color(0x1d2b1c), haze: layer.haze });
      disposables.push(geo, mat);
    });

    // Árvores distantes (tronco + copa em tufos)
    const trees = 46;
    const clumps = 5;
    const trunkGeo = new THREE.CylinderGeometry(0.1, 0.22, 1, 7);
    trunkGeo.translate(0, 0.5, 0);
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x3a2f24 });
    const crownGeo = new THREE.IcosahedronGeometry(1, 2);
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees);
    const crowns = new THREE.InstancedMesh(crownGeo, foliageMat, trees * clumps);
    for (let i = 0; i < trees; i++) {
      const x = -34 + (i / trees) * 36 + xRng.range(-0.7, 0.7);
      const z = xRng.range(-33.5, -28);
      const h = xRng.range(2.6, 6.8);
      dummy.position.set(x, -1, z);
      dummy.rotation.set(0, 0, xRng.range(-0.08, 0.08));
      dummy.scale.set(1, h + 1, 1);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      const tone = xRng.range(0.24, 0.46);
      for (let c = 0; c < clumps; c++) {
        dummy.position.set(x + xRng.range(-0.9, 0.9), h + xRng.range(-0.7, 1.1), z + xRng.range(-0.6, 0.6));
        dummy.rotation.set(xRng.range(0, 3), xRng.range(0, 3), 0);
        dummy.scale.set(xRng.range(0.6, 1.2), xRng.range(0.5, 1.0), xRng.range(0.6, 1.1));
        dummy.updateMatrix();
        crowns.setMatrixAt(i * clumps + c, dummy.matrix);
        const s = tone + xRng.range(-0.04, 0.06);
        crowns.setColorAt(i * clumps + c, fCol.setRGB(s * 0.65, s * 0.92, s * 0.52));
      }
    }
    extraGroup.add(trunks, crowns);
    disposables.push(trunkGeo, trunkMat, crownGeo, trunks, crowns);

    // Folhas miúdas em volta das copas existentes, para quebrar a silhueta lisa
    const perBlob = 110;
    const tuftGeo = new THREE.IcosahedronGeometry(0.24, 0);
    const tufts = new THREE.InstancedMesh(tuftGeo, foliageMat, foliageCount * perBlob);
    const blob = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const base = new THREE.Color();
    for (let b = 0; b < foliageCount; b++) {
      foliageInst.getMatrixAt(b, blob);
      foliageInst.getColorAt(b, base);
      for (let j = 0; j < perBlob; j++) {
        p.set(xRng.signed(), xRng.signed(), xRng.signed())
          .normalize()
          .multiplyScalar(2.6 * xRng.range(0.94, 1.2))
          .applyMatrix4(blob);
        dummy.position.copy(p);
        dummy.rotation.set(xRng.range(0, 3), xRng.range(0, 3), 0);
        dummy.scale.set(xRng.range(0.7, 1.6), xRng.range(0.25, 0.6), xRng.range(0.6, 1.2));
        dummy.updateMatrix();
        tufts.setMatrixAt(b * perBlob + j, dummy.matrix);
        tufts.setColorAt(b * perBlob + j, fCol.copy(base).multiplyScalar(xRng.range(0.85, 1.35)));
      }
    }
    extraGroup.add(tufts);
    disposables.push(tuftGeo, tufts);

    // Véus de névoa entre as camadas de distância
    const hazeMat = new THREE.ShaderMaterial({
      uniforms: { uColor: hazeColor },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float side = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
          gl_FragColor = vec4(uColor, (1.0 - smoothstep(0.1, 0.75, vUv.y)) * 0.2 * side);
        }
      `,
    });
    const hazeGeo = new THREE.PlaneGeometry(62, 18);
    for (const z of [-22.5, -27.5, -33.8]) {
      const haze = new THREE.Mesh(hazeGeo, hazeMat);
      haze.position.set(-14, 7, z);
      extraGroup.add(haze);
    }
    disposables.push(hazeGeo, hazeMat);
  }

  // ------------------------------------------------------------------
  // 3. VOLUMETRIC WINDOW LIGHT BEAM & FLOATING DUST MOTES
  // ------------------------------------------------------------------
  const beamUniforms = {
    uColor: { value: new THREE.Color(0xfff1d6) },
    uIntensity: { value: 0.14 },
  };
  let beamMesh: THREE.Mesh | null = null;
  let dustPoints: THREE.Points | null = null;
  let dustBasePos: Float32Array | null = null;

  if (enableVolumetrics) {
    const beamGeo = new THREE.CylinderGeometry(3.5, 9.5, 24, 24, 1, true);
    const beamMat = new THREE.ShaderMaterial({
      uniforms: beamUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        varying float vCamDist;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mvPos.xyz;
          vCamDist = length(mvPos.xyz);
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uIntensity;
        varying vec2 vUv;
        varying float vCamDist;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          // Fade along shaft length
          float along = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
          // Soft Fresnel edge fade so cylinder edges never look sharp
          vec3 V = normalize(vViewPos);
          float fresnel = pow(abs(dot(normalize(vNormalView), V)), 1.7);
          // Fade near camera so zooming in never turns into white veil
          float nearFade = smoothstep(3.5, 11.0, vCamDist);
          float alpha = along * fresnel * nearFade * uIntensity;
          gl_FragColor = vec4(uColor * alpha, alpha);
        }
      `,
    });
    beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.position.set(-7.5, 10.5, -6.5);
    beamMesh.rotation.set(0.55, 0.15, -0.58);
    beamMesh.userData.noAO = true;
    rootGroup.add(beamMesh);
    disposables.push(beamGeo, beamMat);

    // Subtle floating dust motes inside window light
    // Os primeiros 110 são os de sempre; o ultra só acrescenta
    const dustCount = ultra ? 480 : 110;
    const dustGeo = new THREE.BufferGeometry();
    const dustPos = new Float32Array(dustCount * 3);
    dustBasePos = new Float32Array(dustCount * 3);
    const dRng = new SeededRandom(SCENE_SEED + 612);
    for (let i = 0; i < dustCount; i++) {
      const x = dRng.range(-15, 6);
      const y = dRng.range(1.5, 18);
      const z = dRng.range(-13, 5);
      dustPos[i * 3] = x;
      dustPos[i * 3 + 1] = y;
      dustPos[i * 3 + 2] = z;
      dustBasePos[i * 3] = x;
      dustBasePos[i * 3 + 1] = y;
      dustBasePos[i * 3 + 2] = z;
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xffe8bf,
      size: 0.085,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    dustPoints = new THREE.Points(dustGeo, dustMat);
    dustPoints.userData.noAO = true;
    rootGroup.add(dustPoints);
    disposables.push(dustGeo, dustMat);
  }

  // ------------------------------------------------------------------
  // 4. SUPPORTING BENCH PROPS (Grounded at y = 0, never occluding center)
  // ------------------------------------------------------------------
  // A) Small Ceramic Specimen Dish with 2 Dry Bean Seeds for scale comparison
  const dishGroup = new THREE.Group();
  dishGroup.position.set(11.6, 0, 1.4);
  rootGroup.add(dishGroup);

  const dishShadowGeo = new THREE.PlaneGeometry(4.4, 4.4);
  const dishShadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const dishShadow = new THREE.Mesh(dishShadowGeo, dishShadowMat);
  dishShadow.rotation.x = -Math.PI / 2;
  dishShadow.position.y = 0.015;
  dishShadow.userData.noAO = true;
  dishGroup.add(dishShadow);

  const dishPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(1.25, 0.0),
    new THREE.Vector2(1.62, 0.22),
    new THREE.Vector2(1.74, 0.44),
    new THREE.Vector2(1.64, 0.48),
    new THREE.Vector2(1.50, 0.28),
    new THREE.Vector2(1.12, 0.14),
    new THREE.Vector2(0.0, 0.14),
  ];
  const dishGeo = new THREE.LatheGeometry(dishPoints, 28);
  const dishMat = new THREE.MeshStandardMaterial({
    color: 0xd9d5ca,
    roughness: 0.28,
    metalness: 0.02,
  });
  const dishMesh = new THREE.Mesh(dishGeo, dishMat);
  dishMesh.castShadow = true;
  dishMesh.receiveShadow = true;
  dishGroup.add(dishMesh);

  // Two ungerminated dry seeds inside the ceramic dish
  const dryBeanGeo = new THREE.SphereGeometry(1, 18, 12);
  const dbPos = dryBeanGeo.attributes.position;
  for (let i = 0; i < dbPos.count; i++) {
    const x = dbPos.getX(i);
    const y = dbPos.getY(i);
    const z = dbPos.getZ(i);
    const bend = -0.22 * (1 - x * x);
    dbPos.setXYZ(i, x * 0.64, y * 0.36 + bend + 0.1, z * 0.26);
  }
  dryBeanGeo.computeVertexNormals();
  const dryBeanMat = new THREE.MeshStandardMaterial({
    map: textures.testa.map,
    normalMap: textures.testa.normalMap,
    roughnessMap: textures.testa.roughnessMap,
    roughness: 0.46,
  });
  const beanA = new THREE.Mesh(dryBeanGeo, dryBeanMat);
  beanA.position.set(-0.42, 0.42, 0.15);
  beanA.rotation.set(1.42, 0.25, 0.65);
  beanA.castShadow = true;
  const beanB = new THREE.Mesh(dryBeanGeo, dryBeanMat);
  beanB.position.set(0.45, 0.41, -0.22);
  beanB.rotation.set(1.5, -0.35, -0.95);
  beanB.castShadow = true;
  dishGroup.add(beanA, beanB);
  disposables.push(dishShadowGeo, dishShadowMat, dishGeo, dishMat, dryBeanGeo, dryBeanMat);

  // B) Amber Glass Dropper Bottle (Composite Lathe + Cap + Rubber Bulb, grounded at y = 0)
  const bottleGroup = new THREE.Group();
  bottleGroup.position.set(-11.4, 0, -2.4);
  rootGroup.add(bottleGroup);

  const bottleShadowGeo = new THREE.PlaneGeometry(3.8, 3.8);
  const bottleShadow = new THREE.Mesh(bottleShadowGeo, dishShadowMat);
  bottleShadow.rotation.x = -Math.PI / 2;
  bottleShadow.position.y = 0.015;
  bottleShadow.userData.noAO = true;
  bottleGroup.add(bottleShadow);

  const bottleProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(1.05, 0.0),
    new THREE.Vector2(1.12, 0.22),
    new THREE.Vector2(1.12, 2.85),
    new THREE.Vector2(0.95, 3.25),
    new THREE.Vector2(0.42, 3.55),
    new THREE.Vector2(0.42, 4.05),
    new THREE.Vector2(0.48, 4.10),
    new THREE.Vector2(0.32, 4.10),
  ];
  const bottleGeo = new THREE.LatheGeometry(bottleProfile, 26);
  const amberGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x542c11,
    roughness: 0.1,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    transparent: true,
    opacity: 0.84,
  });
  const bottleMesh = new THREE.Mesh(bottleGeo, amberGlassMat);
  bottleMesh.castShadow = true;
  bottleMesh.receiveShadow = true;
  bottleGroup.add(bottleMesh);

  const capGeo = new THREE.CylinderGeometry(0.48, 0.50, 0.72, 20);
  const capMat = new THREE.MeshStandardMaterial({ color: 0x1d1e1c, roughness: 0.72 });
  const capMesh = new THREE.Mesh(capGeo, capMat);
  capMesh.position.y = 4.35;
  capMesh.castShadow = true;

  const bulbGeo = new THREE.CapsuleGeometry(0.24, 0.65, 8, 14);
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0x262422, roughness: 0.88 });
  const bulbMesh = new THREE.Mesh(bulbGeo, bulbMat);
  bulbMesh.position.y = 5.05;
  bulbMesh.castShadow = true;

  // Paper label wrapped on bottle
  const labelGeo = new THREE.CylinderGeometry(1.135, 1.135, 1.65, 24, 1, true, -1.1, 2.2);
  const labelMat = new THREE.MeshStandardMaterial({
    color: 0xe6dfd0,
    roughness: 0.85,
  });
  const labelMesh = new THREE.Mesh(labelGeo, labelMat);
  labelMesh.position.y = 1.65;
  bottleGroup.add(capMesh, bulbMesh, labelMesh);
  disposables.push(
    bottleShadowGeo,
    bottleGeo,
    amberGlassMat,
    capGeo,
    capMat,
    bulbGeo,
    bulbMat,
    labelGeo,
    labelMat,
  );

  const updateAtmosphere = (
    timeSec: number,
    sunStrength: number,
    sunColor: THREE.Color,
    skyTop: THREE.Color,
    skyHorizon: THREE.Color,
    reducedMotion: boolean,
  ) => {
    skyUniforms.uTopColor.value.copy(skyTop);
    skyUniforms.uHorizonColor.value.copy(skyHorizon);
    hazeColor.value.copy(skyHorizon);
    for (const h of hills) h.color.copy(h.base).lerp(skyHorizon, h.haze);
    beamUniforms.uColor.value.copy(sunColor);
    beamUniforms.uIntensity.value = sunStrength * 0.13;

    if (beamMesh) {
      beamMesh.visible = sunStrength > 0.04;
    }

    if (dustPoints && dustBasePos) {
      dustPoints.visible = sunStrength > 0.08 && !reducedMotion;
      if (dustPoints.visible) {
        const pos = dustPoints.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          const bx = dustBasePos[i * 3];
          const by = dustBasePos[i * 3 + 1];
          const bz = dustBasePos[i * 3 + 2];
          pos.setXYZ(
            i,
            bx + Math.sin(timeSec * 0.22 + i * 0.7) * 0.35,
            by + Math.cos(timeSec * 0.17 + i * 1.1) * 0.25,
            bz + Math.sin(timeSec * 0.19 + i * 0.5) * 0.25,
          );
        }
        pos.needsUpdate = true;
      }
    }
  };

  const setBackdropOpacity = (visible: boolean) => {
    backWallRight.visible = visible;
    backWallUnder.visible = visible;
    backWallTop.visible = visible;
    skyPlane.visible = visible;
    foliageInst.visible = visible;
    dishGroup.visible = visible;
    bottleGroup.visible = visible;
    extraGroup.visible = visible;
  };

  const setDetail = (next: ResolvedQuality) => {
    extraGroup.visible = next === 'ultra';
    dustPoints?.geometry.setDrawRange(0, next === 'ultra' ? 480 : next === 'baixa' ? 50 : 110);
  };

  return {
    rootGroup,
    updateAtmosphere,
    setBackdropOpacity,
    setDetail,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
