import * as THREE from 'three';
import {
  createContactShadow,
  createLatheRadial,
  createRoundedBox,
  createTaperedTube,
  markShadowed,
  tagInteractive,
} from './model';
import type { PBRMaterialLibrary } from './pbr';
import type { LampId, LampState } from './types';

export interface LampRig {
  id: LampId;
  root: THREE.Group;
  focusPoint: THREE.Vector3;
  highlightPos: THREE.Vector3;
  highlightRadius: number;
  light: THREE.PointLight | THREE.SpotLight;
  maxLightIntensity: number;
  emissiveMaterials: THREE.MeshStandardMaterial[];
  maxEmissive: number;
  // Runtime smooth animation state (prevents strobing)
  currentPower: number; // 0..1
  currentColor: THREE.Color;
  targetColor: THREE.Color;
  // Optional mechanical animation hooks
  onTogglePulse?: () => void;
  updateExtra?: (dt: number, elapsed: number, power: number, reduceMotion: boolean) => void;
}

export interface SwitchControl {
  id: 'pendant' | 'sconce' | 'master';
  paddle: THREE.Mesh;
  ledMat: THREE.MeshStandardMaterial;
  currentAngle: number;
  targetAngle: number;
}

export interface FixturesBundle {
  group: THREE.Group;
  lamps: Record<LampId, LampRig>;
  switches: Record<'pendant' | 'sconce' | 'master', SwitchControl>;
  dimmerKnob: THREE.Group;
  dimmerLedMat: THREE.MeshStandardMaterial;
  setDimmerAngle: (normalized: number) => void;
  update: (
    dt: number,
    elapsed: number,
    lampStates: Record<LampId, LampState>,
    brightnessCap: number,
    reduceMotion: boolean,
  ) => boolean; // returns true if shadow-casting lamp power changed meaningfully
  dispose: () => void;
}

/**
 * Constructs all 6 composite 3D light fixtures plus the tactile wall switch panel
 * and rotary brass dimmer on the sideboard.
 */
export function buildFixtures(
  mats: PBRMaterialLibrary,
  allowSecondaryShadows: boolean,
): FixturesBundle {
  const group = new THREE.Group();
  group.name = 'InteractiveLightFixtures';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const washiTex = mats.generateWashiPaperTexture();
  textures.push(washiTex);

  // =========================================================================
  // 1. PENDENTE DE PAPEL (Hanging Washi Paper Lantern with pendulum sway)
  // =========================================================================
  const pendantRoot = new THREE.Group();
  pendantRoot.position.set(-0.05, 3.35, -0.15);

  const pendantPivot = new THREE.Group();
  pendantRoot.add(pendantPivot);

  // Ceiling brass rosette
  const rosette = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.085, 0.095, 0.035, 24)),
    mats.brushedBrass,
  );
  rosette.position.y = -0.018;
  pendantRoot.add(rosette);

  // Braided tapered suspension cord
  const cordCurve = new THREE.LineCurve3(
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, -0.82, 0),
  );
  const cord = new THREE.Mesh(
    trackGeom(createTaperedTube(cordCurve, 8, 8, () => 0.008)),
    mats.matteMetal,
  );
  pendantPivot.add(cord);

  // Upper wooden/brass collar
  const pCollar = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.075, 0.09, 0.045, 24)),
    mats.warmWood,
  );
  pCollar.position.y = -0.82;
  pendantPivot.add(pCollar);

  // Ribbed Washi Paper Lantern body (Lathe + subtle horizontal ribs)
  const pendantShadeMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: washiTex,
      color: new THREE.Color('#fbf2e3'),
      emissive: new THREE.Color('#ffd584'),
      emissiveIntensity: 1.15,
      roughness: 0.88,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );
  const lanternBody = new THREE.Mesh(
    trackGeom(
      createLatheRadial(
        [
          [0.085, 0.0],
          [0.24, -0.06],
          [0.34, -0.18],
          [0.36, -0.32],
          [0.31, -0.45],
          [0.19, -0.53],
          [0.09, -0.56],
        ],
        40,
        24,
        0.005,
      ),
    ),
    pendantShadeMat,
  );
  lanternBody.position.y = -0.83;
  pendantPivot.add(lanternBody);

  // Fine bamboo horizontal hoop rings
  for (const [ry, rr] of [
    [-0.95, 0.305],
    [-1.12, 0.363],
    [-1.28, 0.318],
  ] as const) {
    const hoop = new THREE.Mesh(
      trackGeom(new THREE.TorusGeometry(rr, 0.0045, 8, 40)),
      mats.darkWalnut,
    );
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = ry;
    pendantPivot.add(hoop);
  }

  // Bottom brass finial
  const finial = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.085, 0.055, 0.04, 24)),
    mats.brushedBrass,
  );
  finial.position.y = -1.4;
  pendantPivot.add(finial);

  const pendantLight = new THREE.PointLight('#ffd584', 4.6, 9.5, 1.85);
  pendantLight.position.set(0, -1.16, 0);
  pendantLight.castShadow = false; // Sun + Floor Spot cast crisp shadows; keeps GPU fast
  pendantPivot.add(pendantLight);

  markShadowed(pendantRoot, true, true);
  lanternBody.castShadow = false; // translucent paper shouldn't block its own inner light
  tagInteractive(pendantRoot, 'lamp', 'pendant', 'Pendente de Papel');
  group.add(pendantRoot);

  let pendantSwayVel = 0;
  let pendantSwayAngle = 0;

  // =========================================================================
  // 2. ABAJUR DE CERÂMICA (Table Lamp on side table with physical pull-chain)
  // =========================================================================
  const tableLampRoot = new THREE.Group();
  tableLampRoot.position.set(2.22, 0.62, -1.65);

  const tlBase = new THREE.Mesh(
    trackGeom(
      createLatheRadial(
        [
          [0.001, 0.0],
          [0.095, 0.0],
          [0.125, 0.06],
          [0.132, 0.14],
          [0.105, 0.22],
          [0.052, 0.28],
          [0.048, 0.31],
        ],
        36,
        18,
        0.004,
      ),
    ),
    mats.ceramicSage,
  );
  tableLampRoot.add(tlBase);

  const tlBrassNeck = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.022, 0.036, 0.09, 20)),
    mats.brushedBrass,
  );
  tlBrassNeck.position.y = 0.35;
  tableLampRoot.add(tlBrassNeck);

  // Pleated fabric shade
  const tableShadeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f7ecdc'),
      emissive: new THREE.Color('#ffb563'),
      emissiveIntensity: 1.25,
      roughness: 0.9,
      side: THREE.DoubleSide,
    }),
  );
  const tlShade = new THREE.Mesh(
    trackGeom(
      createLatheRadial(
        [
          [0.115, 0.58],
          [0.185, 0.34],
        ],
        48,
        28,
        0.007,
      ),
    ),
    tableShadeMat,
  );
  tableLampRoot.add(tlShade);

  // Physical animated beaded pull-chain
  const pullChainGroup = new THREE.Group();
  pullChainGroup.position.set(0.065, 0.37, 0.065);
  const chainStem = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.0025, 0.0025, 0.11, 8)),
    mats.brushedBrass,
  );
  chainStem.position.y = -0.055;
  pullChainGroup.add(chainStem);
  const chainBead = new THREE.Mesh(
    trackGeom(new THREE.SphereGeometry(0.012, 14, 12)),
    mats.brushedBrass,
  );
  chainBead.position.y = -0.115;
  pullChainGroup.add(chainBead);
  tableLampRoot.add(pullChainGroup);

  const tableLight = new THREE.PointLight('#ffb563', 3.4, 6.2, 1.9);
  tableLight.position.set(0, 0.44, 0);
  tableLampRoot.add(tableLight);

  markShadowed(tableLampRoot, true, true);
  tlShade.castShadow = false;
  tableLampRoot.add(createContactShadow(mats.contactShadowTex, 0.36, 0.36, 0.42));
  tagInteractive(tableLampRoot, 'lamp', 'tableLamp', 'Abajur de Cerâmica');
  group.add(tableLampRoot);

  let chainDip = 0;
  let chainVel = 0;

  // =========================================================================
  // 3. LUMINÁRIA DE ARCO (Arched Brass Floor Lamp over the reading armchair)
  // =========================================================================
  const floorLampRoot = new THREE.Group();
  floorLampRoot.position.set(2.38, 0, -0.22);
  floorLampRoot.rotation.y = 2.48;

  // Heavy travertine cylinder base
  const flBase = new THREE.Mesh(
    trackGeom(
      createLatheRadial(
        [
          [0.001, 0.0],
          [0.2, 0.0],
          [0.2, 0.055],
          [0.185, 0.075],
          [0.04, 0.08],
          [0.001, 0.08],
        ],
        32,
      ),
    ),
    mats.travertine,
  );
  floorLampRoot.add(flBase);

  // Graceful arched brass tube (taperedTube)
  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.07, 0),
    new THREE.Vector3(0.02, 1.15, 0),
    new THREE.Vector3(0.18, 1.92, 0),
    new THREE.Vector3(0.62, 2.08, 0),
    new THREE.Vector3(0.95, 1.84, 0),
  ]);
  const archStem = new THREE.Mesh(
    trackGeom(createTaperedTube(archCurve, 36, 12, (t) => 0.017 - t * 0.004, true)),
    mats.brushedBrass,
  );
  floorLampRoot.add(archStem);

  // Brass dome shade + glowing diffuser inside
  const domePivot = new THREE.Group();
  domePivot.position.set(0.96, 1.82, 0);
  domePivot.rotation.z = -0.22;

  const domeOuter = new THREE.Mesh(
    trackGeom(
      createLatheRadial(
        [
          [0.022, 0.06],
          [0.11, 0.03],
          [0.18, -0.06],
          [0.21, -0.15],
          [0.198, -0.155],
          [0.165, -0.065],
          [0.095, 0.015],
        ],
        32,
      ),
    ),
    mats.brushedBrass,
  );
  domePivot.add(domeOuter);

  const floorBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fff9ee'),
      emissive: new THREE.Color('#fff4e4'),
      emissiveIntensity: 1.8,
      roughness: 0.3,
    }),
  );
  const floorBulb = new THREE.Mesh(
    trackGeom(new THREE.SphereGeometry(0.068, 20, 16)),
    floorBulbMat,
  );
  floorBulb.position.y = -0.06;
  domePivot.add(floorBulb);
  floorLampRoot.add(domePivot);

  // Reading SpotLight casting warm soft shadow pool onto armchair & rug
  const floorSpot = new THREE.SpotLight('#fff4e4', 7.2, 7.5, Math.PI / 3.2, 0.62, 1.7);
  floorSpot.position.set(0.96, 1.72, 0);
  floorSpot.target.position.set(1.18, 0.35, 0);
  floorLampRoot.add(floorSpot.target);
  if (allowSecondaryShadows) {
    floorSpot.castShadow = true;
    floorSpot.shadow.mapSize.set(1024, 1024);
    floorSpot.shadow.camera.near = 0.25;
    floorSpot.shadow.camera.far = 6.5;
    floorSpot.shadow.bias = -0.0005;
    floorSpot.shadow.normalBias = 0.02;
    floorSpot.shadow.radius = 3.5;
    floorSpot.shadow.camera.updateProjectionMatrix();
  }
  floorLampRoot.add(floorSpot);

  markShadowed(floorLampRoot, true, true);
  floorBulb.castShadow = false;
  floorLampRoot.add(createContactShadow(mats.contactShadowTex, 0.56, 0.56, 0.52));
  tagInteractive(floorLampRoot, 'lamp', 'floorLamp', 'Luminária de Arco');
  group.add(floorLampRoot);

  // =========================================================================
  // 4. LANTERNA DE MADEIRA E VIDRO (Portable Lantern on coffee table)
  // =========================================================================
  const lanternRoot = new THREE.Group();
  lanternRoot.position.set(-0.62, 0.438, 0.32);
  lanternRoot.rotation.y = 0.35;

  // Rounded oak base & top cap
  const lanBase = new THREE.Mesh(
    trackGeom(createRoundedBox(0.21, 0.032, 0.21, 3, 0.012)),
    mats.darkWalnut,
  );
  lanBase.position.y = 0.016;
  lanternRoot.add(lanBase);

  const lanTop = new THREE.Mesh(
    trackGeom(createRoundedBox(0.22, 0.03, 0.22, 3, 0.012)),
    mats.darkWalnut,
  );
  lanTop.position.y = 0.295;
  lanternRoot.add(lanTop);

  const lanChimney = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.048, 0.068, 0.05, 20)),
    mats.brushedBrass,
  );
  lanChimney.position.y = 0.335;
  lanternRoot.add(lanChimney);

  // 4 corner oak posts
  const postGeom = trackGeom(createRoundedBox(0.022, 0.265, 0.022, 2, 0.006));
  for (const [px, pz] of [
    [-0.084, -0.084],
    [0.084, -0.084],
    [-0.084, 0.084],
    [0.084, 0.084],
  ] as const) {
    const post = new THREE.Mesh(postGeom, mats.darkWalnut);
    post.position.set(px, 0.162, pz);
    lanternRoot.add(post);
  }

  // Brass carry handle arch
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.095, 0.305, 0),
    new THREE.Vector3(-0.085, 0.405, 0),
    new THREE.Vector3(0, 0.44, 0),
    new THREE.Vector3(0.085, 0.405, 0),
    new THREE.Vector3(0.095, 0.305, 0),
  ]);
  const handle = new THREE.Mesh(
    trackGeom(createTaperedTube(handleCurve, 20, 8, () => 0.0055)),
    mats.brushedBrass,
  );
  lanternRoot.add(handle);

  // Frosted glass housing (transparent + clearcoat, zero transmission overhead)
  const lanternGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#fff4e4'),
      emissive: new THREE.Color('#ff9d7a'),
      emissiveIntensity: 0.42,
      roughness: 0.28,
      transparent: true,
      opacity: 0.34,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12,
      depthWrite: false,
    }),
  );
  const lanGlass = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.072, 0.072, 0.24, 24, 1, true)),
    lanternGlassMat,
  );
  lanGlass.position.y = 0.16;
  lanGlass.userData.noAO = true;
  lanGlass.renderOrder = 2;
  lanternRoot.add(lanGlass);

  // Warm wax candle body + soothing breathing flame core
  const candleWax = new THREE.Mesh(
    trackGeom(
      createLatheRadial(
        [
          [0.001, 0],
          [0.036, 0],
          [0.036, 0.095],
          [0.031, 0.102],
          [0.022, 0.094],
          [0.001, 0.092],
        ],
        20,
      ),
    ),
    mats.ceramicCream,
  );
  candleWax.position.y = 0.032;
  lanternRoot.add(candleWax);

  const flameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fff5d6'),
      emissive: new THREE.Color('#ff9d7a'),
      emissiveIntensity: 2.2,
      roughness: 0.2,
    }),
  );
  const flameMesh = new THREE.Mesh(
    trackGeom(
      createLatheRadial(
        [
          [0.001, 0],
          [0.016, 0.012],
          [0.015, 0.03],
          [0.006, 0.052],
          [0.001, 0.062],
        ],
        16,
      ),
    ),
    flameMat,
  );
  flameMesh.position.y = 0.128;
  flameMesh.userData.noAO = true;
  lanternRoot.add(flameMesh);

  const lanternLight = new THREE.PointLight('#ff9d7a', 2.8, 5.2, 1.9);
  lanternLight.position.set(0, 0.18, 0);
  lanternRoot.add(lanternLight);

  markShadowed(lanternRoot, true, true);
  lanGlass.castShadow = false;
  flameMesh.castShadow = false;
  lanternRoot.add(createContactShadow(mats.contactShadowTex, 0.34, 0.34, 0.42));
  tagInteractive(lanternRoot, 'lamp', 'lantern', 'Lanterna de Madeira');
  group.add(lanternRoot);

  // =========================================================================
  // 5. ARANDELA DE PAREDE (Back-wall walnut & fluted frosted globe sconce)
  // =========================================================================
  const sconceRoot = new THREE.Group();
  sconceRoot.position.set(-1.72, 1.86, -2.76);

  const scBackplate = new THREE.Mesh(
    trackGeom(createRoundedBox(0.18, 0.34, 0.035, 3, 0.016)),
    mats.darkWalnut,
  );
  sconceRoot.add(scBackplate);

  const scArm = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.014, 0.016, 0.12, 14)),
    mats.brushedBrass,
  );
  scArm.rotation.x = Math.PI / 2;
  scArm.position.set(0, -0.02, 0.07);
  sconceRoot.add(scArm);

  const scCup = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.048, 0.032, 0.04, 20)),
    mats.brushedBrass,
  );
  scCup.position.set(0, 0.01, 0.13);
  sconceRoot.add(scCup);

  const sconceGlobeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f8f2ff'),
      emissive: new THREE.Color('#c8a8ff'),
      emissiveIntensity: 1.45,
      roughness: 0.32,
      metalness: 0.0,
    }),
  );
  const scGlobe = new THREE.Mesh(
    trackGeom(
      createLatheRadial(
        [
          [0.035, -0.02],
          [0.088, 0.03],
          [0.105, 0.09],
          [0.092, 0.155],
          [0.042, 0.195],
          [0.001, 0.205],
        ],
        32,
        16,
        0.004,
      ),
    ),
    sconceGlobeMat,
  );
  scGlobe.position.set(0, 0.02, 0.13);
  sconceRoot.add(scGlobe);

  const sconceLight = new THREE.PointLight('#c8a8ff', 3.1, 5.8, 1.85);
  sconceLight.position.set(0, 0.11, 0.24);
  sconceRoot.add(sconceLight);

  markShadowed(sconceRoot, true, true);
  scGlobe.castShadow = false;
  tagInteractive(sconceRoot, 'lamp', 'sconce', 'Arandela de Parede');
  group.add(sconceRoot);

  // =========================================================================
  // 6. CORDÃO DE LUZES (Window alcove catenary fairy bulbs using InstancedMesh)
  // =========================================================================
  const fairyRoot = new THREE.Group();
  const fairyCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-3.04, 2.66, -1.56),
    new THREE.Vector3(-3.02, 2.38, -0.95),
    new THREE.Vector3(-3.02, 2.48, -0.35),
    new THREE.Vector3(-3.02, 2.36, 0.25),
    new THREE.Vector3(-3.04, 2.66, 0.86),
  ]);

  const fairyWire = new THREE.Mesh(
    trackGeom(createTaperedTube(fairyCurve, 36, 6, () => 0.0035)),
    mats.matteMetal,
  );
  fairyRoot.add(fairyWire);

  const bulbCount = 13;
  const fairyBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fff9ec'),
      emissive: new THREE.Color('#ffd584'),
      emissiveIntensity: 1.9,
      roughness: 0.22,
    }),
  );
  const bulbGeom = trackGeom(new THREE.SphereGeometry(0.026, 14, 12));
  const socketGeom = trackGeom(new THREE.CylinderGeometry(0.011, 0.012, 0.022, 10));

  const bulbInst = new THREE.InstancedMesh(bulbGeom, fairyBulbMat, bulbCount);
  const socketInst = new THREE.InstancedMesh(socketGeom, mats.brushedBrass, bulbCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < bulbCount; i++) {
    const t = (i + 0.5) / bulbCount;
    const pt = fairyCurve.getPointAt(t);
    dummy.position.set(pt.x + 0.015, pt.y - 0.018, pt.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    socketInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(pt.x + 0.015, pt.y - 0.048, pt.z);
    dummy.updateMatrix();
    bulbInst.setMatrixAt(i, dummy.matrix);
  }
  bulbInst.instanceMatrix.needsUpdate = true;
  socketInst.instanceMatrix.needsUpdate = true;
  bulbInst.computeBoundingSphere();
  socketInst.computeBoundingSphere();
  fairyRoot.add(socketInst);
  fairyRoot.add(bulbInst);

  // Invisible comfortable hit proxy for easy clicking/tapping on the fairy lights
  const fairyHitBox = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.22, 0.52, 2.48)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false })),
  );
  fairyHitBox.position.set(-3.0, 2.48, -0.35);
  fairyRoot.add(fairyHitBox);

  const fairyLight = new THREE.PointLight('#ffd584', 2.4, 5.2, 1.9);
  fairyLight.position.set(-2.75, 2.35, -0.35);
  fairyRoot.add(fairyLight);

  tagInteractive(fairyRoot, 'lamp', 'fairyLights', 'Cordão de Luzes');
  group.add(fairyRoot);

  // =========================================================================
  // PHYSICAL 3D WALL SWITCH PANEL (3 tactile wooden/brass rocker switches)
  // =========================================================================
  const panelGroup = new THREE.Group();
  panelGroup.position.set(-1.15, 1.38, -2.78);

  const plate = new THREE.Mesh(
    trackGeom(createRoundedBox(0.38, 0.2, 0.028, 3, 0.012)),
    mats.warmWood,
  );
  panelGroup.add(plate);

  // Recessed brass bezel trim
  const plateTrim = new THREE.Mesh(
    trackGeom(createRoundedBox(0.34, 0.16, 0.032, 2, 0.008)),
    mats.brushedBrass,
  );
  plateTrim.position.z = 0.002;
  panelGroup.add(plateTrim);

  const buildSwitch = (
    id: 'pendant' | 'sconce' | 'master',
    offsetX: number,
    label: string,
  ): SwitchControl => {
    const swHolder = new THREE.Group();
    swHolder.position.set(offsetX, 0, 0.022);

    const paddle = new THREE.Mesh(
      trackGeom(createRoundedBox(0.068, 0.095, 0.032, 3, 0.009)),
      mats.creamPlaster,
    );
    swHolder.add(paddle);

    const ledMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffe3a8',
        emissive: '#ffb85c',
        emissiveIntensity: 1.3,
        roughness: 0.3,
      }),
    );
    const ledDot = new THREE.Mesh(
      trackGeom(new THREE.SphereGeometry(0.008, 12, 10)),
      ledMat,
    );
    ledDot.position.set(0, 0.068, -0.002);
    swHolder.add(ledDot);

    // Larger invisible hit proxy so children can tap switches effortlessly
    const hit = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.11, 0.16, 0.08)),
      trackMat(new THREE.MeshBasicMaterial({ visible: false })),
    );
    swHolder.add(hit);

    tagInteractive(swHolder, 'switch', id, label);
    panelGroup.add(swHolder);

    return {
      id,
      paddle,
      ledMat,
      currentAngle: -0.26,
      targetAngle: -0.26,
    };
  };

  const switches: Record<'pendant' | 'sconce' | 'master', SwitchControl> = {
    pendant: buildSwitch('pendant', -0.105, 'Interruptor: Pendente'),
    sconce: buildSwitch('sconce', 0, 'Interruptor: Arandela'),
    master: buildSwitch('master', 0.105, 'Interruptor Geral'),
  };
  markShadowed(panelGroup, true, true);
  group.add(panelGroup);

  // =========================================================================
  // PHYSICAL 3D ROTARY BRASS DIMMER DIAL ON SIDEBOARD
  // =========================================================================
  const dimmerBaseGroup = new THREE.Group();
  dimmerBaseGroup.position.set(0.14, 0.71, -2.14);

  const dimPlinth = new THREE.Mesh(
    trackGeom(createRoundedBox(0.19, 0.042, 0.19, 3, 0.014)),
    mats.darkWalnut,
  );
  dimPlinth.position.y = 0.021;
  dimmerBaseGroup.add(dimPlinth);

  const dimmerKnob = new THREE.Group();
  dimmerKnob.position.y = 0.056;
  const knobCyl = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.058, 0.064, 0.036, 28)),
    mats.brushedBrass,
  );
  dimmerKnob.add(knobCyl);

  const dimmerLedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#fff4dc',
      emissive: '#ffbe63',
      emissiveIntensity: 1.6,
      roughness: 0.25,
    }),
  );
  const knobNotch = new THREE.Mesh(
    trackGeom(createRoundedBox(0.01, 0.012, 0.026, 2, 0.003)),
    dimmerLedMat,
  );
  knobNotch.position.set(0, 0.016, 0.034);
  dimmerKnob.add(knobNotch);
  dimmerBaseGroup.add(dimmerKnob);

  // Generous invisible hit cylinder
  const dimHit = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.12, 0.12, 0.12, 16)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false })),
  );
  dimHit.position.y = 0.06;
  dimmerBaseGroup.add(dimHit);

  markShadowed(dimmerBaseGroup, true, true);
  dimmerBaseGroup.add(createContactShadow(mats.contactShadowTex, 0.28, 0.28, 0.42));
  tagInteractive(dimmerBaseGroup, 'dimmer', 'masterDimmer', 'Dimmer Giratório');
  group.add(dimmerBaseGroup);

  let dimmerTargetRot = 0;
  let dimmerCurrentRot = 0;

  // =========================================================================
  // ASSEMBLE LAMP RIGS
  // =========================================================================
  const lamps: Record<LampId, LampRig> = {
    pendant: {
      id: 'pendant',
      root: pendantRoot,
      focusPoint: new THREE.Vector3(-0.05, 2.22, -0.15),
      highlightPos: new THREE.Vector3(-0.05, 0.01, -0.15),
      highlightRadius: 0.48,
      light: pendantLight,
      maxLightIntensity: 5.2,
      emissiveMaterials: [pendantShadeMat],
      maxEmissive: 1.35,
      currentPower: 0.78,
      currentColor: new THREE.Color('#ffd584'),
      targetColor: new THREE.Color('#ffd584'),
      onTogglePulse: () => {
        pendantSwayVel += 0.42;
      },
      updateExtra: (dt, elapsed, _power, reduceMotion) => {
        if (reduceMotion) {
          pendantSwayAngle = THREE.MathUtils.damp(pendantSwayAngle, 0, 5, dt);
          pendantPivot.rotation.z = pendantSwayAngle;
          pendantPivot.rotation.x = 0;
          return;
        }
        // Soft damped pendulum physics + tiny natural air drift
        const springAcc = -7.2 * pendantSwayAngle - 1.35 * pendantSwayVel;
        pendantSwayVel += springAcc * dt;
        pendantSwayAngle += pendantSwayVel * dt;
        const gentleDrift = Math.sin(elapsed * 0.65) * 0.008;
        pendantPivot.rotation.z = pendantSwayAngle + gentleDrift;
        pendantPivot.rotation.x = Math.cos(elapsed * 0.52) * 0.006;
      },
    },
    tableLamp: {
      id: 'tableLamp',
      root: tableLampRoot,
      focusPoint: new THREE.Vector3(2.22, 1.04, -1.65),
      highlightPos: new THREE.Vector3(2.22, 0.62, -1.65),
      highlightRadius: 0.34,
      light: tableLight,
      maxLightIntensity: 3.8,
      emissiveMaterials: [tableShadeMat],
      maxEmissive: 1.4,
      currentPower: 0.85,
      currentColor: new THREE.Color('#ffb563'),
      targetColor: new THREE.Color('#ffb563'),
      onTogglePulse: () => {
        chainVel = -0.78;
      },
      updateExtra: (dt, _elapsed, _power, reduceMotion) => {
        if (reduceMotion) {
          chainDip = 0;
          pullChainGroup.position.y = 0.37;
          return;
        }
        const acc = -64 * chainDip - 9.5 * chainVel;
        chainVel += acc * dt;
        chainDip = THREE.MathUtils.clamp(chainDip + chainVel * dt, -0.055, 0.015);
        pullChainGroup.position.y = 0.37 + chainDip;
      },
    },
    floorLamp: {
      id: 'floorLamp',
      root: floorLampRoot,
      focusPoint: new THREE.Vector3(1.65, 1.55, -0.82),
      highlightPos: new THREE.Vector3(2.38, 0.01, -0.22),
      highlightRadius: 0.38,
      light: floorSpot,
      maxLightIntensity: 8.4,
      emissiveMaterials: [floorBulbMat],
      maxEmissive: 2.1,
      currentPower: 0.0,
      currentColor: new THREE.Color('#fff4e4'),
      targetColor: new THREE.Color('#fff4e4'),
    },
    lantern: {
      id: 'lantern',
      root: lanternRoot,
      focusPoint: new THREE.Vector3(-0.62, 0.64, 0.32),
      highlightPos: new THREE.Vector3(-0.62, 0.44, 0.32),
      highlightRadius: 0.26,
      light: lanternLight,
      maxLightIntensity: 3.2,
      emissiveMaterials: [flameMat, lanternGlassMat],
      maxEmissive: 2.35,
      currentPower: 0.8,
      currentColor: new THREE.Color('#ff9d7a'),
      targetColor: new THREE.Color('#ff9d7a'),
      updateExtra: (_dt, elapsed, power, reduceMotion) => {
        // Gentle slow breathing flame — explicitly non-strobing!
        const breath = reduceMotion
          ? 1.0
          : 0.94 + 0.06 * Math.sin(elapsed * 2.1) * Math.cos(elapsed * 0.9);
        const s = Math.max(0.01, power * breath);
        flameMesh.scale.set(0.85 + s * 0.2, 0.45 + s * 0.68, 0.85 + s * 0.2);
        flameMesh.visible = power > 0.02;
        lanternGlassMat.emissiveIntensity = power * 0.52 * breath;
      },
    },
    sconce: {
      id: 'sconce',
      root: sconceRoot,
      focusPoint: new THREE.Vector3(-1.72, 1.94, -2.62),
      highlightPos: new THREE.Vector3(-1.72, 0.01, -2.55),
      highlightRadius: 0.36,
      light: sconceLight,
      maxLightIntensity: 3.5,
      emissiveMaterials: [sconceGlobeMat],
      maxEmissive: 1.65,
      currentPower: 0.72,
      currentColor: new THREE.Color('#c8a8ff'),
      targetColor: new THREE.Color('#c8a8ff'),
    },
    fairyLights: {
      id: 'fairyLights',
      root: fairyRoot,
      focusPoint: new THREE.Vector3(-2.95, 2.42, -0.35),
      highlightPos: new THREE.Vector3(-2.78, 0.51, -0.35),
      highlightRadius: 0.55,
      light: fairyLight,
      maxLightIntensity: 2.8,
      emissiveMaterials: [fairyBulbMat],
      maxEmissive: 2.1,
      currentPower: 0.76,
      currentColor: new THREE.Color('#ffd584'),
      targetColor: new THREE.Color('#ffd584'),
    },
  };

  let lastFloorPower = 0;

  return {
    group,
    lamps,
    switches,
    dimmerKnob,
    dimmerLedMat,
    setDimmerAngle: (normalized: number) => {
      dimmerTargetRot = (normalized - 0.5) * Math.PI * 1.45;
    },
    update: (dt, elapsed, lampStates, brightnessCap, reduceMotion) => {
      const lampDamp = reduceMotion ? 4.2 : 5.4;
      const colorDamp = 4.0;
      let shadowDirty = false;

      // Update each lamp smoothly (zero sudden flashes / zero strobing)
      for (const id of Object.keys(lamps) as LampId[]) {
        const rig = lamps[id];
        const st = lampStates[id];
        const targetPower = st.on ? st.intensity : 0;
        rig.currentPower = THREE.MathUtils.damp(rig.currentPower, targetPower, lampDamp, dt);

        rig.targetColor.set(st.color);
        const lerpAlpha = 1 - Math.exp(-colorDamp * dt);
        rig.currentColor.lerp(rig.targetColor, lerpAlpha);

        // Subtle calm breath only for candle lantern (very low amplitude, slow frequency)
        const breath =
          id === 'lantern' && !reduceMotion
            ? 0.96 + 0.04 * Math.sin(elapsed * 2.1)
            : 1.0;

        const effectivePower = rig.currentPower * brightnessCap * breath;
        rig.light.intensity = effectivePower * rig.maxLightIntensity;
        rig.light.color.copy(rig.currentColor);

        for (let i = 0; i < rig.emissiveMaterials.length; i++) {
          const emMat = rig.emissiveMaterials[i];
          emMat.emissive.copy(rig.currentColor);
          const scale = i === 0 ? rig.maxEmissive : rig.maxEmissive * 0.3;
          emMat.emissiveIntensity = effectivePower * scale;
        }

        if (rig.updateExtra) {
          rig.updateExtra(dt, elapsed, rig.currentPower, reduceMotion);
        }
      }

      if (Math.abs(lamps.floorLamp.currentPower - lastFloorPower) > 0.025) {
        lastFloorPower = lamps.floorLamp.currentPower;
        shadowDirty = true;
      }

      // Sync physical wall switches smoothly
      const anyOn = (Object.keys(lampStates) as LampId[]).some((k) => lampStates[k].on);
      switches.pendant.targetAngle = lampStates.pendant.on ? -0.26 : 0.26;
      switches.sconce.targetAngle = lampStates.sconce.on ? -0.26 : 0.26;
      switches.master.targetAngle = anyOn ? -0.26 : 0.26;

      for (const key of ['pendant', 'sconce', 'master'] as const) {
        const sw = switches[key];
        sw.currentAngle = THREE.MathUtils.damp(sw.currentAngle, sw.targetAngle, 14, dt);
        sw.paddle.rotation.x = sw.currentAngle;
        const isOn = sw.targetAngle < 0;
        sw.ledMat.emissiveIntensity = THREE.MathUtils.damp(
          sw.ledMat.emissiveIntensity,
          isOn ? 1.45 * brightnessCap : 0.05,
          8,
          dt,
        );
      }

      // Sync rotary brass dimmer knob
      dimmerCurrentRot = THREE.MathUtils.damp(dimmerCurrentRot, dimmerTargetRot, 11, dt);
      dimmerKnob.rotation.y = dimmerCurrentRot;
      dimmerLedMat.emissiveIntensity = anyOn ? 1.5 * brightnessCap : 0.12;

      return shadowDirty;
    },
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
