import * as THREE from 'three';
import {
  createCeramicTilePBR,
  createContactShadowTexture,
  createPlasterWallPBR,
  createSoftGlowTexture,
  createWarmOakPBR,
  createWovenFabricPBR,
  type PBRTextureSet,
} from './pbr';
import { createBathtubGeometry, createRoundedBox, createSculptedBody, createTaperedTube, TUB_SPEC } from './model';

export interface BathroomSceneHandles {
  root: THREE.Group;
  faucetHitMesh: THREE.Mesh;
  soapHitMesh: THREE.Mesh;
  drainPlug: THREE.Mesh;
  windowGlassMat: THREE.MeshBasicMaterial;
  nightlightMat: THREE.MeshStandardMaterial;
  nightlightPoint: THREE.PointLight;
  sunbeamMat: THREE.ShaderMaterial;
  update: (dt: number, elapsed: number, faucetOn: boolean, waterY: number, isDraining: boolean, reducedMotion: boolean, reducedParticles: boolean) => void;
  setQuality: (cinema: boolean) => void;
  dispose: () => void;
}

/**
 * Builds the complete sunlit cozy children's bathroom environment:
 *  - Glazed ceramic freestanding bathtub + brass drain + overflow plate
 *  - Interactive gooseneck brass faucet with animated handles & flowing water stream
 *  - Handmade tiled walls, oak floor, woven bath mat, contact shadow decals
 *  - Frosted sunlit wooden window + distance/camera-fading volumetric sunbeams + gentle steam
 *  - Wooden stool with fluffy towel & clickable bubble-bath soap dispenser bottle
 *  - Floating oak shelf with potted greenery & glowing cloud nightlight for bedtime mood
 */
export function createBathroomScene(anisotropy: number, isCinema: boolean): BathroomSceneHandles {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const pbrSets: PBRTextureSet[] = [];

  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // --- Procedural PBR Texture Sets ---
  const tilePBR = createCeramicTilePBR(anisotropy, 6, 2.2, 512);
  const oakPBR = createWarmOakPBR(anisotropy, 3.5, 3.5, 512);
  const matPBR = createWovenFabricPBR(anisotropy, '#cde9e4', 5, 3.5, 256);
  const towelPBR = createWovenFabricPBR(anisotropy, '#f8b4a0', 4, 4, 256);
  const plasterPBR = createPlasterWallPBR(anisotropy, 3, 2, 256);
  pbrSets.push(tilePBR, oakPBR, matPBR, towelPBR, plasterPBR);

  const contactTex = track(createContactShadowTexture(256));
  const glowTex = track(createSoftGlowTexture(128));

  // --- Shared Materials ---
  const porcelainMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#fffdf8'),
      roughness: 0.14,
      metalness: 0.0,
      clearcoat: isCinema ? 0.85 : 0.3,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.05,
    }),
  );

  const tubOuterMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#f5efe4'),
      roughness: 0.22,
      metalness: 0.0,
      clearcoat: isCinema ? 0.5 : 0.15,
      clearcoatRoughness: 0.18,
    }),
  );

  const brassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#e6c27a'),
      roughness: 0.18,
      metalness: 0.92,
      anisotropy: 0.55,
      envMapIntensity: 1.35,
    }),
  );

  const floorMat = track(
    new THREE.MeshStandardMaterial({
      map: oakPBR.map,
      normalMap: oakPBR.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: oakPBR.roughnessMap,
      roughness: 0.72,
      metalness: 0.0,
    }),
  );

  const tileMat = track(
    new THREE.MeshStandardMaterial({
      map: tilePBR.map,
      normalMap: tilePBR.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: tilePBR.roughnessMap,
      roughness: 0.32,
      metalness: 0.0,
    }),
  );

  const plasterMat = track(
    new THREE.MeshStandardMaterial({
      map: plasterPBR.map,
      normalMap: plasterPBR.normalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: plasterPBR.roughnessMap,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );

  const woodTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d2a472'),
      roughness: 0.62,
      metalness: 0.0,
    }),
  );

  // =========================================================================
  // 1. ROOM ARCHITECTURE (Floor, Lower Tiled Wainscoting, Upper Warm Plaster, Window)
  // =========================================================================
  const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(9.5, 8.5)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  floor.receiveShadow = true;
  root.add(floor);

  // Back wall (Z = -1.65)
  const backLowerWall = new THREE.Mesh(track(new THREE.PlaneGeometry(9.5, 1.55)), tileMat);
  backLowerWall.position.set(0, 0.775, -1.65);
  backLowerWall.receiveShadow = true;
  root.add(backLowerWall);

  const backUpperWall = new THREE.Mesh(track(new THREE.PlaneGeometry(9.5, 2.8)), plasterMat);
  backUpperWall.position.set(0, 2.95, -1.65);
  backUpperWall.receiveShadow = true;
  root.add(backUpperWall);

  // Wooden wainscoting trim rail
  const wainscotRail = new THREE.Mesh(track(createRoundedBox(9.4, 0.065, 0.055, 0.014)), woodTrimMat);
  wainscotRail.position.set(0, 1.56, -1.63);
  wainscotRail.receiveShadow = true;
  root.add(wainscotRail);

  // Left wall (X = -2.45)
  const leftLowerWall = new THREE.Mesh(track(new THREE.PlaneGeometry(8.5, 1.55)), tileMat);
  leftLowerWall.rotation.y = Math.PI / 2;
  leftLowerWall.position.set(-2.45, 0.775, 0.5);
  leftLowerWall.receiveShadow = true;
  root.add(leftLowerWall);

  const leftUpperWall = new THREE.Mesh(track(new THREE.PlaneGeometry(8.5, 2.8)), plasterMat);
  leftUpperWall.rotation.y = Math.PI / 2;
  leftUpperWall.position.set(-2.45, 2.95, 0.5);
  root.add(leftUpperWall);

  const leftRail = new THREE.Mesh(track(createRoundedBox(0.055, 0.065, 8.4, 0.014)), woodTrimMat);
  leftRail.position.set(-2.43, 1.56, 0.5);
  root.add(leftRail);

  // Right wall (X = 2.75) - far enough so camera orbits cleanly without clipping
  const rightLowerWall = new THREE.Mesh(track(new THREE.PlaneGeometry(8.5, 1.55)), tileMat);
  rightLowerWall.rotation.y = -Math.PI / 2;
  rightLowerWall.position.set(2.75, 0.775, 0.5);
  rightLowerWall.receiveShadow = true;
  root.add(rightLowerWall);

  const rightUpperWall = new THREE.Mesh(track(new THREE.PlaneGeometry(8.5, 2.8)), plasterMat);
  rightUpperWall.rotation.y = -Math.PI / 2;
  rightUpperWall.position.set(2.75, 2.95, 0.5);
  root.add(rightUpperWall);

  // =========================================================================
  // 2. SUNLIT FROSTED WINDOW & SOFT VOLUMETRIC SUNBEAMS
  // =========================================================================
  const windowGroup = new THREE.Group();
  windowGroup.position.set(0.32, 2.25, -1.62);

  const windowGlassMat = track(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fff9e8'),
    }),
  );
  const windowPane = new THREE.Mesh(track(new THREE.PlaneGeometry(1.55, 1.12)), windowGlassMat);
  windowPane.userData.noAO = true;
  windowGroup.add(windowPane);

  // Wooden window frame & cross mullions
  const frameMat = woodTrimMat;
  const topFrame = new THREE.Mesh(track(createRoundedBox(1.72, 0.08, 0.09, 0.015)), frameMat);
  topFrame.position.set(0, 0.59, 0.03);
  const botFrame = new THREE.Mesh(track(createRoundedBox(1.78, 0.09, 0.14, 0.018)), frameMat);
  botFrame.position.set(0, -0.59, 0.05);
  const leftFrame = new THREE.Mesh(track(createRoundedBox(0.08, 1.24, 0.09, 0.015)), frameMat);
  leftFrame.position.set(-0.81, 0, 0.03);
  const rightFrame = new THREE.Mesh(track(createRoundedBox(0.08, 1.24, 0.09, 0.015)), frameMat);
  rightFrame.position.set(0.81, 0, 0.03);
  const mullionV = new THREE.Mesh(track(createRoundedBox(0.045, 1.14, 0.05, 0.01)), frameMat);
  mullionV.position.set(0, 0, 0.025);
  const mullionH = new THREE.Mesh(track(createRoundedBox(1.56, 0.045, 0.05, 0.01)), frameMat);
  mullionH.position.set(0, 0.06, 0.025);

  [topFrame, botFrame, leftFrame, rightFrame, mullionV, mullionH].forEach((m) => {
    m.castShadow = true;
    windowGroup.add(m);
  });
  root.add(windowGroup);

  // Volumetric soft sunbeam cone entering from the frosted window toward the tub
  // Fades smoothly with distance AND near the camera so it never turns into a white veil!
  const sunbeamGeo = track(new THREE.CylinderGeometry(0.68, 1.15, 3.2, 24, 1, true));
  const sunbeamMat = track(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color('#fff4d4') },
        uOpacity: { value: 0.13 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vNormalW;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vNormalW;
        void main() {
          vec3 V = normalize(cameraPosition - vWorldPos);
          float edgeSoft = pow(abs(dot(normalize(vNormalW), V)), 1.6);
          float lengthFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.2, vUv.y);
          float camFade = smoothstep(0.65, 1.75, distance(cameraPosition, vWorldPos));
          float shimmer = 0.85 + 0.15 * sin(vUv.x * 18.0 + uTime * 0.4);
          float alpha = edgeSoft * lengthFade * camFade * shimmer * uOpacity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  const sunbeam = new THREE.Mesh(sunbeamGeo, sunbeamMat);
  sunbeam.position.set(0.22, 1.38, -0.58);
  sunbeam.rotation.set(0.76, 0.04, 0.16);
  sunbeam.userData.noAO = true;
  sunbeam.renderOrder = 9;
  root.add(sunbeam);

  // =========================================================================
  // 3. HERO FREESTANDING BATHTUB + DRAIN + OVERFLOW + CONTACT SHADOW
  // =========================================================================
  const tubGeo = track(createBathtubGeometry(76));
  const tubMesh = new THREE.Mesh(tubGeo, porcelainMat);
  tubMesh.castShadow = true;
  tubMesh.receiveShadow = true;
  root.add(tubMesh);

  // Subtle decorative pastel outer belly trim ring around the lower pedestal base
  const pedestalRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.0, 0.032, 12, 64)),
    tubOuterMat,
  );
  pedestalRing.rotation.x = Math.PI / 2;
  pedestalRing.scale.set(TUB_SPEC.topRx * 0.85, TUB_SPEC.topRz * 0.85, 1);
  pedestalRing.position.y = 0.042;
  pedestalRing.receiveShadow = true;
  root.add(pedestalRing);

  // Shiny brass drain flange & animated pop-up drain plug at bottom of tub
  const drainRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.046, 0.009, 10, 24)), brassMat);
  drainRing.rotation.x = Math.PI / 2;
  drainRing.position.set(-0.46, TUB_SPEC.innerBottomY - 0.004, 0);
  root.add(drainRing);

  const drainPlug = new THREE.Mesh(track(new THREE.CylinderGeometry(0.038, 0.038, 0.012, 20)), brassMat);
  drainPlug.position.set(-0.46, TUB_SPEC.innerBottomY + 0.001, 0);
  root.add(drainPlug);

  // Brass overflow cover plate on inner left wall
  const overflowPlate = new THREE.Mesh(track(new THREE.CylinderGeometry(0.036, 0.036, 0.014, 20)), brassMat);
  overflowPlate.rotation.z = Math.PI / 2 - 0.25;
  overflowPlate.position.set(-1.1, 0.72, 0);
  root.add(overflowPlate);

  // Soft contact shadow directly under the tub so it sits firmly grounded on the oak floor
  const tubShadowMat = track(
    new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const tubShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(2.85, 1.88)), tubShadowMat);
  tubShadow.rotation.x = -Math.PI / 2;
  tubShadow.position.set(0, 0.004, 0);
  tubShadow.userData.noAO = true;
  root.add(tubShadow);

  // =========================================================================
  // 4. INTERACTIVE GOOSENECK BRASS FAUCET + ROTATING HANDLES + WATER STREAM
  // =========================================================================
  const faucetGroup = new THREE.Group();
  root.add(faucetGroup);

  // Floor-mounted freestanding brass standpipe rising beside the left end of the tub
  const standpipe = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.038, 1.04, 20)), brassMat);
  standpipe.position.set(-1.42, 0.52, 0);
  standpipe.castShadow = true;
  faucetGroup.add(standpipe);

  const standBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.075, 0.095, 0.045, 24)), brassMat);
  standBase.position.set(-1.42, 0.022, 0);
  standBase.castShadow = true;
  faucetGroup.add(standBase);

  // Mixer body bridge
  const mixerBody = new THREE.Mesh(track(new THREE.CylinderGeometry(0.042, 0.042, 0.24, 18)), brassMat);
  mixerBody.rotation.x = Math.PI / 2;
  mixerBody.position.set(-1.42, 1.03, 0);
  mixerBody.castShadow = true;
  faucetGroup.add(mixerBody);

  // Sculpted graceful gooseneck spout curving over the tub rim
  const spoutGeo = track(
    createTaperedTube(
      [
        new THREE.Vector3(-1.42, 1.05, 0),
        new THREE.Vector3(-1.38, 1.24, 0),
        new THREE.Vector3(-1.14, 1.29, 0),
        new THREE.Vector3(-0.92, 1.18, 0),
        new THREE.Vector3(TUB_SPEC.faucetDropX, TUB_SPEC.faucetSpoutY, 0),
      ],
      (t) => THREE.MathUtils.lerp(0.029, 0.021, t),
      32,
      16,
      false,
    ),
  );
  const spoutMesh = new THREE.Mesh(spoutGeo, brassMat);
  spoutMesh.castShadow = true;
  faucetGroup.add(spoutMesh);

  // Aerator nozzle ring at spout tip
  const aerator = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.022, 0.028, 16)), brassMat);
  aerator.position.set(TUB_SPEC.faucetDropX, TUB_SPEC.faucetSpoutY, 0);
  faucetGroup.add(aerator);

  // Hot & Cold rotatable cross handles
  const hotHandle = new THREE.Group();
  hotHandle.position.set(-1.42, 1.03, 0.145);
  const coldHandle = new THREE.Group();
  coldHandle.position.set(-1.42, 1.03, -0.145);

  const buildCrossHandle = (target: THREE.Group, inlayHex: string) => {
    const hub = new THREE.Mesh(track(new THREE.CylinderGeometry(0.022, 0.026, 0.04, 14)), brassMat);
    hub.rotation.x = Math.PI / 2;
    target.add(hub);

    const bar1 = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.0085, 0.075, 6, 10)), brassMat);
    bar1.rotation.z = Math.PI / 2;
    bar1.position.z = 0.015;
    target.add(bar1);

    const bar2 = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.0085, 0.075, 6, 10)), brassMat);
    bar2.position.z = 0.015;
    target.add(bar2);

    const capMat = track(new THREE.MeshStandardMaterial({ color: inlayHex, roughness: 0.25 }));
    const cap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.013, 0.013, 0.008, 14)), capMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.z = 0.026;
    target.add(cap);
  };

  buildCrossHandle(hotHandle, '#f07167');
  coldHandle.rotation.y = Math.PI;
  buildCrossHandle(coldHandle, '#56b4e9');
  faucetGroup.add(hotHandle, coldHandle);

  // Generous invisible hit proxy over the faucet so kids can tap anywhere on the faucet to toggle water!
  const faucetHitMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.76, 0.45, 0.42)),
    track(new THREE.MeshBasicMaterial({ visible: false })),
  );
  faucetHitMesh.position.set(-1.18, 1.13, 0);
  faucetHitMesh.name = 'faucet-hit';
  faucetGroup.add(faucetHitMesh);

  // Animated shimmering translucent flowing water stream from spout down into the water
  const streamGeo = track(new THREE.CylinderGeometry(0.015, 0.022, 1, 16, 16, true));
  const streamMat = track(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
      },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec3 pos = position;
          float ripple = sin(uv.y * 22.0 + uTime * 19.0) * 0.0022;
          pos.x += ripple;
          pos.z += cos(uv.y * 19.0 + uTime * 17.0) * 0.0022;
          vec4 wp = modelMatrix * vec4(pos, 1.0);
          vWorldPos = wp.xyz;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          vec3 V = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - abs(dot(normalize(vNormalW), V)), 1.6);
          float streak = 0.65 + 0.35 * sin(vUv.y * 28.0 + uTime * 24.0 + vUv.x * 12.0);
          vec3 col = mix(vec3(0.68, 0.94, 0.98), vec3(1.0), fresnel * 0.75 + streak * 0.25);
          float alpha = uOpacity * (0.48 + fresnel * 0.42) * streak;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const waterStream = new THREE.Mesh(streamGeo, streamMat);
  waterStream.visible = false;
  waterStream.renderOrder = 6;
  waterStream.userData.noAO = true;
  faucetGroup.add(waterStream);

  // =========================================================================
  // 5. COZY BATHROOM PROPS (Bath Mat, Step Stool, Towel, Clickable Soap Dispenser, Shelf, Plant, Nightlight)
  // =========================================================================

  // Woven soft mint bath mat in front of the tub
  const bathMatGeo = track(createRoundedBox(1.38, 0.026, 0.68, 0.012, 3));
  const bathMatMat = track(
    new THREE.MeshPhysicalMaterial({
      map: matPBR.map,
      normalMap: matPBR.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: matPBR.roughnessMap,
      roughness: 0.92,
      sheen: 0.75,
      sheenColor: new THREE.Color('#ffffff'),
      sheenRoughness: 0.65,
    }),
  );
  const bathMat = new THREE.Mesh(bathMatGeo, bathMatMat);
  bathMat.position.set(0.05, 0.014, 1.15);
  bathMat.receiveShadow = true;
  root.add(bathMat);

  // Cozy wooden step stool on the right side of the tub
  const stoolGroup = new THREE.Group();
  stoolGroup.position.set(1.52, 0, 0.18);
  const stoolTop = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.23, 0.042, 28)), woodTrimMat);
  stoolTop.position.y = 0.42;
  stoolTop.castShadow = true;
  stoolTop.receiveShadow = true;
  stoolGroup.add(stoolTop);

  const legGeo = track(new THREE.CylinderGeometry(0.02, 0.016, 0.43, 12));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    const leg = new THREE.Mesh(legGeo, woodTrimMat);
    leg.position.set(Math.cos(a) * 0.145, 0.205, Math.sin(a) * 0.145);
    leg.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12);
    leg.castShadow = true;
    stoolGroup.add(leg);
  }

  // Contact shadow under stool
  const stoolShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(0.62, 0.62)), tubShadowMat);
  stoolShadow.rotation.x = -Math.PI / 2;
  stoolShadow.position.y = 0.005;
  stoolShadow.userData.noAO = true;
  stoolGroup.add(stoolShadow);

  // Folded fluffy coral towel on stool
  const towelMat = track(
    new THREE.MeshPhysicalMaterial({
      map: towelPBR.map,
      normalMap: towelPBR.normalMap,
      roughnessMap: towelPBR.roughnessMap,
      roughness: 0.9,
      sheen: 0.8,
      sheenColor: new THREE.Color('#fff1eb'),
      sheenRoughness: 0.65,
    }),
  );
  const towelFold = new THREE.Mesh(track(createRoundedBox(0.26, 0.068, 0.22, 0.025, 4)), towelMat);
  towelFold.position.set(0.05, 0.474, 0.03);
  towelFold.rotation.y = 0.28;
  towelFold.castShadow = true;
  stoolGroup.add(towelFold);

  // Clickable pastel turquoise bubble-bath soap pump bottle on the stool!
  const soapGroup = new THREE.Group();
  soapGroup.position.set(-0.08, 0.44, -0.05);
  const soapBottleMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#5cc8d4'),
      roughness: 0.18,
      clearcoat: 0.7,
      clearcoatRoughness: 0.12,
    }),
  );
  const bottleProfile = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.052, 0),
    new THREE.Vector2(0.058, 0.015),
    new THREE.Vector2(0.058, 0.13),
    new THREE.Vector2(0.028, 0.165),
    new THREE.Vector2(0.024, 0.185),
    new THREE.Vector2(0.001, 0.185),
  ];
  const soapBody = new THREE.Mesh(track(new THREE.LatheGeometry(bottleProfile, 22)), soapBottleMat);
  soapBody.castShadow = true;
  soapGroup.add(soapBody);

  // Soap label band
  const labelMat = track(new THREE.MeshStandardMaterial({ color: '#fffaf0', roughness: 0.72 }));
  const soapLabel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.0595, 0.0595, 0.065, 22, 1, true)), labelMat);
  soapLabel.position.y = 0.078;
  soapGroup.add(soapLabel);

  // Animated pump head
  const pumpHead = new THREE.Group();
  const collar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.025, 0.022, 16)), brassMat);
  collar.position.y = 0.19;
  const stem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.009, 0.009, 0.045, 12)), brassMat);
  stem.position.y = 0.215;
  const nozzle = new THREE.Mesh(track(createRoundedBox(0.075, 0.018, 0.022, 0.006)), brassMat);
  nozzle.position.set(-0.026, 0.236, 0);
  pumpHead.add(collar, stem, nozzle);
  soapGroup.add(pumpHead);

  const soapHitMesh = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.085, 0.085, 0.28, 12)),
    track(new THREE.MeshBasicMaterial({ visible: false })),
  );
  soapHitMesh.position.y = 0.13;
  soapHitMesh.name = 'soap-hit';
  soapGroup.add(soapHitMesh);
  stoolGroup.add(soapGroup);
  root.add(stoolGroup);

  // Floating oak wall shelf on the back-left wall with potted plant & glowing Cloud Nightlight
  const shelfGroup = new THREE.Group();
  shelfGroup.position.set(-1.12, 1.72, -1.48);

  const shelfPlank = new THREE.Mesh(track(createRoundedBox(0.95, 0.048, 0.26, 0.012)), woodTrimMat);
  shelfPlank.castShadow = true;
  shelfPlank.receiveShadow = true;
  shelfGroup.add(shelfPlank);

  // Ceramic terracotta/cream planter + InstancedMesh eucalyptus leaves
  const potMat = track(new THREE.MeshStandardMaterial({ color: '#e9c8b4', roughness: 0.62 }));
  const pot = new THREE.Mesh(track(new THREE.CylinderGeometry(0.078, 0.06, 0.125, 20)), potMat);
  pot.position.set(-0.28, 0.086, 0);
  pot.castShadow = true;
  shelfGroup.add(pot);

  const leafMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#6ca87d'),
      roughness: 0.58,
      side: THREE.DoubleSide,
    }),
  );
  const leafGeo = track(new THREE.SphereGeometry(0.032, 8, 6));
  leafGeo.scale(0.85, 0.22, 1.35);
  const leafCount = 26;
  const leavesMesh = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
  const lDummy = new THREE.Object3D();
  const lCol = new THREE.Color();
  for (let i = 0; i < leafCount; i++) {
    const a = (i / leafCount) * Math.PI * 6 + Math.random() * 0.4;
    const h = 0.15 + (i / leafCount) * 0.22;
    const rad = 0.03 + Math.sin((i / leafCount) * Math.PI) * 0.085;
    lDummy.position.set(-0.28 + Math.cos(a) * rad, h, Math.sin(a) * rad);
    lDummy.rotation.set(0.45 + Math.random() * 0.5, a, (Math.random() - 0.5) * 0.4);
    lDummy.scale.setScalar(0.8 + Math.random() * 0.45);
    lDummy.updateMatrix();
    leavesMesh.setMatrixAt(i, lDummy.matrix);
    lCol.setHSL(0.38 + (Math.random() - 0.5) * 0.05, 0.36, 0.45 + Math.random() * 0.14);
    leavesMesh.setColorAt(i, lCol);
  }
  leavesMesh.instanceMatrix.needsUpdate = true;
  if (leavesMesh.instanceColor) leavesMesh.instanceColor.needsUpdate = true;
  leavesMesh.computeBoundingSphere();
  shelfGroup.add(leavesMesh);

  // Cute Cloud Nightlight on the shelf (glows warmly in Banho Noturno mood for bloom!)
  const nightlightMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fffaf0'),
      emissive: new THREE.Color('#ffd38a'),
      emissiveIntensity: 0.18,
      roughness: 0.42,
    }),
  );
  const cloudGroup = new THREE.Group();
  cloudGroup.position.set(0.22, 0.105, 0.02);
  const cloudSpecs: Array<[number, number, number, number]> = [
    [0, 0.03, 0, 0.068],
    [-0.06, 0.005, 0, 0.052],
    [0.062, 0.008, 0, 0.054],
    [0, -0.012, 0, 0.056],
  ];
  for (const [cx, cy, cz, cr] of cloudSpecs) {
    const puff = new THREE.Mesh(
      track(createSculptedBody(cr, 14, 12, (v) => {
        v.z *= 0.68;
      })),
      nightlightMat,
    );
    puff.position.set(cx, cy, cz);
    cloudGroup.add(puff);
  }
  shelfGroup.add(cloudGroup);

  const nightlightPoint = new THREE.PointLight('#ffcf87', 0.0, 4.2, 1.8);
  nightlightPoint.position.set(-0.9, 1.88, -1.32);
  root.add(nightlightPoint);
  root.add(shelfGroup);

  // =========================================================================
  // 6. SUBTLE WARM BATH STEAM WISPS (GPU Points, userData.noAO)
  // =========================================================================
  const steamCount = 28;
  const steamPositions = new Float32Array(steamCount * 3);
  const steamSeeds = new Float32Array(steamCount);
  for (let i = 0; i < steamCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const rad = Math.sqrt(Math.random()) * 0.72;
    steamPositions[i * 3] = Math.cos(a) * rad * TUB_SPEC.bottomRx;
    steamPositions[i * 3 + 1] = 0.6 + Math.random() * 0.9;
    steamPositions[i * 3 + 2] = Math.sin(a) * rad * TUB_SPEC.bottomRz;
    steamSeeds[i] = Math.random() * Math.PI * 2;
  }
  const steamGeo = track(new THREE.BufferGeometry());
  steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPositions, 3));
  const steamMat = track(
    new THREE.PointsMaterial({
      map: glowTex,
      color: new THREE.Color('#ffffff'),
      size: 0.34,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      blending: THREE.NormalBlending,
    }),
  );
  const steamPoints = new THREE.Points(steamGeo, steamMat);
  steamPoints.userData.noAO = true;
  steamPoints.renderOrder = 7;
  root.add(steamPoints);

  // Animation state
  let handleAngle = 0;
  let streamOpacity = 0;
  let soapPumpSpring = 0;

  // Expose pump animation trigger via userData on soapHitMesh
  soapHitMesh.userData.triggerPump = () => {
    soapPumpSpring = 1.0;
  };

  const update = (
    dt: number,
    elapsed: number,
    faucetOn: boolean,
    waterY: number,
    isDraining: boolean,
    reducedMotion: boolean,
    reducedParticles: boolean,
  ) => {
    const safeDt = Math.min(dt, 0.05);
    const motion = reducedMotion ? 0.3 : 1.0;

    // Rotate faucet handles smoothly when faucet turns on/off
    const targetHandle = faucetOn ? 0.78 : 0.0;
    handleAngle = THREE.MathUtils.damp(handleAngle, targetHandle, 7, safeDt);
    hotHandle.rotation.z = handleAngle;
    coldHandle.rotation.z = -handleAngle;

    // Flowing water stream geometry stretch from spout tip to current waterY
    const targetStream = faucetOn ? 1.0 : 0.0;
    streamOpacity = THREE.MathUtils.damp(streamOpacity, targetStream, 10, safeDt);
    if (streamOpacity > 0.015) {
      waterStream.visible = true;
      const topY = TUB_SPEC.faucetSpoutY - 0.01;
      const len = Math.max(0.08, topY - waterY + 0.02);
      waterStream.position.set(TUB_SPEC.faucetDropX, waterY + len * 0.5 - 0.01, TUB_SPEC.faucetDropZ);
      waterStream.scale.set(0.65 + streamOpacity * 0.35, len, 0.65 + streamOpacity * 0.35);
      streamMat.uniforms.uTime.value = elapsed;
      streamMat.uniforms.uOpacity.value = streamOpacity;
    } else {
      waterStream.visible = false;
    }

    // Pop-up drain plug rises gently while lowering water level
    const targetDrainY = isDraining ? TUB_SPEC.innerBottomY + 0.022 : TUB_SPEC.innerBottomY + 0.001;
    drainPlug.position.y = THREE.MathUtils.damp(drainPlug.position.y, targetDrainY, 8, safeDt);

    // Soap bottle pump press bounce
    if (soapPumpSpring > 0.001) {
      soapPumpSpring = THREE.MathUtils.damp(soapPumpSpring, 0, 10, safeDt);
      pumpHead.position.y = -Math.sin(soapPumpSpring * Math.PI) * 0.028;
    } else {
      pumpHead.position.y = 0;
    }

    // Update sunbeam shader time
    sunbeamMat.uniforms.uTime.value = elapsed * motion;

    // Gentle rising warm bath steam wisps
    steamPoints.visible = !reducedParticles;
    if (!reducedParticles) {
      const sPos = steamGeo.attributes.position as THREE.BufferAttribute;
      const arr = sPos.array as Float32Array;
      for (let i = 0; i < steamCount; i++) {
        arr[i * 3 + 1] += (0.095 + (i % 4) * 0.018) * safeDt * motion;
        arr[i * 3] += Math.sin(elapsed * 0.7 + steamSeeds[i]) * 0.018 * safeDt * motion;
        if (arr[i * 3 + 1] > waterY + 0.95) {
          const a = steamSeeds[i] + elapsed * 0.3;
          const rad = 0.2 + ((i * 0.37) % 0.65);
          arr[i * 3] = Math.cos(a) * rad * TUB_SPEC.bottomRx;
          arr[i * 3 + 1] = waterY + 0.06;
          arr[i * 3 + 2] = Math.sin(a) * rad * TUB_SPEC.bottomRz;
        }
      }
      sPos.needsUpdate = true;
      steamMat.opacity = faucetOn ? 0.18 : 0.11;
    }
  };

  const setQuality = (cinema: boolean) => {
    porcelainMat.clearcoat = cinema ? 0.85 : 0.3;
    tubOuterMat.clearcoat = cinema ? 0.5 : 0.15;
    sunbeam.visible = true;
  };

  const dispose = () => {
    for (const set of pbrSets) set.dispose();
    for (const d of disposables) d.dispose();
  };

  return {
    root,
    faucetHitMesh,
    soapHitMesh,
    drainPlug,
    windowGlassMat,
    nightlightMat,
    nightlightPoint,
    sunbeamMat,
    update,
    setQuality,
    dispose,
  };
}
