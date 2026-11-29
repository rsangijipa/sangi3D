import * as THREE from 'three';
import {
  PBRTextureSet,
  WetnessUniforms,
  applyWetnessShader,
} from './pbr';
import {
  createContactShadow,
  createRoundedPlank,
  mergeStatic,
  taperedTube,
} from './model';

export interface IrrigationNozzle {
  position: THREE.Vector3;
  direction: THREE.Vector3;
  targetBromeliadIds: string[];
}

export interface ValveHandle {
  id: string;
  label: string;
  group: THREE.Group;
  wheel: THREE.Object3D;
  hitMesh: THREE.Mesh;
  position: THREE.Vector3;
  currentAngle: number;
}

export interface LanternFixture {
  bulbMat: THREE.MeshStandardMaterial;
  baseEmissive: number;
  phase: number;
  light?: THREE.PointLight;
}

export interface ArchitectureResult {
  group: THREE.Group;
  nozzles: IrrigationNozzle[];
  valves: ValveHandle[];
  lanterns: LanternFixture[];
  interactiveMeshes: THREE.Object3D[];
  update: (elapsed: number, dt: number, irrigationOn: boolean, lanternStrength: number) => void;
  dispose: () => void;
}

export function buildCanopyArchitecture(options: {
  timberPBR: PBRTextureSet;
  brassPBR: PBRTextureSet;
  ropePBR: PBRTextureSet;
  contactShadowTex: THREE.Texture;
  wetness: WetnessUniforms;
  isCinema: boolean;
}): ArchitectureResult {
  const { timberPBR, brassPBR, ropePBR, contactShadowTex, wetness, isCinema } = options;
  const group = new THREE.Group();
  group.name = 'CanopyArchitecture';

  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const materialsToDispose: THREE.Material[] = [];

  // Shared PBR materials
  const timberMat = new THREE.MeshStandardMaterial({
    map: timberPBR.map,
    normalMap: timberPBR.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: timberPBR.roughnessMap,
    roughness: 0.92,
    metalness: 0.0,
    color: new THREE.Color('#c8a98a'),
  });
  applyWetnessShader(timberMat, wetness, 1.0);
  materialsToDispose.push(timberMat);

  const darkBeamMat = new THREE.MeshStandardMaterial({
    map: timberPBR.map,
    normalMap: timberPBR.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: timberPBR.roughnessMap,
    roughness: 0.95,
    metalness: 0.0,
    color: new THREE.Color('#7d6149'),
  });
  applyWetnessShader(darkBeamMat, wetness, 0.95);
  materialsToDispose.push(darkBeamMat);

  const brassMat = new THREE.MeshStandardMaterial({
    map: brassPBR.map,
    normalMap: brassPBR.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: brassPBR.roughnessMap,
    roughness: 0.42,
    metalness: 0.84,
    color: new THREE.Color('#d9aa6c'),
  });
  applyWetnessShader(brassMat, wetness, 0.35);
  materialsToDispose.push(brassMat);

  const ropeMat = new THREE.MeshStandardMaterial({
    map: ropePBR.map,
    normalMap: ropePBR.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: ropePBR.roughnessMap,
    roughness: 0.94,
    metalness: 0.0,
    color: new THREE.Color('#bfa47d'),
  });
  applyWetnessShader(ropeMat, wetness, 0.8);
  materialsToDispose.push(ropeMat);

  const plankGeoms: THREE.BufferGeometry[] = [];
  const beamGeoms: THREE.BufferGeometry[] = [];
  const brassGeoms: THREE.BufferGeometry[] = [];
  const ropeGeoms: THREE.BufferGeometry[] = [];

  const pushTransformed = (
    target: THREE.BufferGeometry[],
    g: THREE.BufferGeometry,
    pos: THREE.Vector3,
    rotY = 0,
    rotX = 0,
    rotZ = 0,
  ) => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, rotZ, 'YXZ'));
    m.compose(pos, q, new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(m);
    target.push(g);
  };

  /**
   * Builds a timber observation deck with individual spaced chamfered planks,
   * supporting under-joists, corner timber posts, and draped natural-fiber handrail ropes.
   */
  const addObservationDeck = (
    center: THREE.Vector3,
    radius: number,
    sides: number,
    openAngles: number[] = [],
    innerHoleRadius = 0,
  ) => {
    const plankW = 0.24;
    const plankH = 0.065;
    const gap = 0.035;
    const step = plankW + gap;
    const count = Math.floor((radius * 2) / step);

    for (let i = -Math.floor(count / 2); i <= Math.floor(count / 2); i++) {
      const zOff = i * step;
      const chordHalf = Math.sqrt(Math.max(0, radius * radius - zOff * zOff));
      if (chordHalf < 0.35) continue;

      if (innerHoleRadius > 0 && Math.abs(zOff) < innerHoleRadius) {
        const holeHalf = Math.sqrt(Math.max(0, innerHoleRadius * innerHoleRadius - zOff * zOff));
        const segLen = chordHalf - holeHalf;
        if (segLen > 0.25) {
          for (const sign of [-1, 1]) {
            const p = createRoundedPlank(segLen, plankH, plankW, 0.014, 2);
            pushTransformed(
              plankGeoms,
              p,
              new THREE.Vector3(center.x + sign * (holeHalf + segLen * 0.5), center.y, center.z + zOff),
            );
          }
        }
      } else {
        const p = createRoundedPlank(chordHalf * 2, plankH, plankW, 0.014, 2);
        pushTransformed(plankGeoms, p, new THREE.Vector3(center.x, center.y, center.z + zOff));
      }
    }

    // Perimeter rim joists, diagonal timber braces, handrail posts, and sagging ropes
    const postPositions: THREE.Vector3[] = [];
    for (let s = 0; s < sides; s++) {
      const a0 = (s / sides) * Math.PI * 2;
      const a1 = ((s + 1) / sides) * Math.PI * 2;
      const p0 = new THREE.Vector3(
        center.x + Math.cos(a0) * radius,
        center.y,
        center.z + Math.sin(a0) * radius,
      );
      const p1 = new THREE.Vector3(
        center.x + Math.cos(a1) * radius,
        center.y,
        center.z + Math.sin(a1) * radius,
      );
      postPositions.push(p0);

      // Edge rim beam beneath planks
      const mid = p0.clone().add(p1).multiplyScalar(0.5);
      const edgeLen = p0.distanceTo(p1);
      const yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z);
      const rim = createRoundedPlank(0.14, 0.18, edgeLen + 0.08, 0.018, 2);
      pushTransformed(beamGeoms, rim, new THREE.Vector3(mid.x, center.y - 0.12, mid.z), yaw);

      // Handrail post
      const post = createRoundedPlank(0.11, 1.18, 0.11, 0.02, 2);
      pushTransformed(beamGeoms, post, new THREE.Vector3(p0.x, center.y + 0.52, p0.z), a0);

      // Brass post cap collar
      const cap = new THREE.CylinderGeometry(0.068, 0.075, 0.055, 10);
      pushTransformed(brassGeoms, cap, new THREE.Vector3(p0.x, center.y + 1.12, p0.z));

      // Diagonal under-brace angled back toward center
      const braceStart = new THREE.Vector3(p0.x, center.y - 0.14, p0.z);
      const dirIn = new THREE.Vector3(center.x - p0.x, 0, center.z - p0.z).normalize();
      const braceEnd = braceStart
        .clone()
        .addScaledVector(dirIn, Math.min(1.6, radius * 0.45))
        .add(new THREE.Vector3(0, -1.15, 0));
      const braceGeom = taperedTube([braceStart, braceEnd], () => 0.065, 6, 6);
      beamGeoms.push(braceGeom);

      // Skip handrail rope on walkway openings
      const midAngle = (a0 + a1) * 0.5;
      const isOpening = openAngles.some((oa) => {
        let diff = Math.abs(((midAngle - oa + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        return diff < 0.42;
      });

      if (!isOpening) {
        // Upper wooden handrail bar
        const rail = createRoundedPlank(0.075, 0.06, edgeLen, 0.015, 2);
        pushTransformed(beamGeoms, rail, new THREE.Vector3(mid.x, center.y + 1.04, mid.z), yaw);

        // Two natural-fiber tensioned ropes below top rail
        for (const hOff of [0.42, 0.72]) {
          const rMid = mid.clone().add(new THREE.Vector3(0, hOff - 0.04, 0));
          const rStart = p0.clone().add(new THREE.Vector3(0, hOff, 0));
          const rEnd = p1.clone().add(new THREE.Vector3(0, hOff, 0));
          ropeGeoms.push(taperedTube([rStart, rMid, rEnd], () => 0.019, 10, 6));
        }
      }
    }

    // Cross support joists underneath deck
    const joist1 = createRoundedPlank(radius * 1.9, 0.18, 0.15, 0.02, 2);
    pushTransformed(beamGeoms, joist1, new THREE.Vector3(center.x, center.y - 0.14, center.z), 0);
    const joist2 = createRoundedPlank(radius * 1.9, 0.18, 0.15, 0.02, 2);
    pushTransformed(beamGeoms, joist2, new THREE.Vector3(center.x, center.y - 0.14, center.z), Math.PI * 0.5);

    return postPositions;
  };

  /**
   * Builds a graceful curved suspension timber bridge with rope catenaries between two canopy points.
   */
  const addSuspensionBridge = (
    start: THREE.Vector3,
    end: THREE.Vector3,
    width: number,
    sag = 0.45,
    curveBow = 0.35,
  ) => {
    const mid = start.clone().lerp(end, 0.5);
    const dir = end.clone().sub(start);
    const len = dir.length();
    const perp = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
    mid.addScaledVector(perp, curveBow);
    mid.y -= sag;

    const curve = new THREE.CatmullRomCurve3([start, mid, end]);
    const steps = Math.max(10, Math.round(len / 0.28));

    const leftRopePts: THREE.Vector3[] = [];
    const rightRopePts: THREE.Vector3[] = [];
    const leftLowPts: THREE.Vector3[] = [];
    const rightLowPts: THREE.Vector3[] = [];
    const leftStringerPts: THREE.Vector3[] = [];
    const rightStringerPts: THREE.Vector3[] = [];

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const pt = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      const yaw = Math.atan2(tan.x, tan.z);

      // Beveled bridge plank
      const plank = createRoundedPlank(width, 0.055, 0.22, 0.012, 2);
      pushTransformed(plankGeoms, plank, pt, yaw);

      const halfW = width * 0.5;
      const lBase = pt.clone().addScaledVector(right, -halfW);
      const rBase = pt.clone().addScaledVector(right, halfW);
      leftStringerPts.push(lBase.clone().add(new THREE.Vector3(0, -0.06, 0)));
      rightStringerPts.push(rBase.clone().add(new THREE.Vector3(0, -0.06, 0)));

      leftRopePts.push(lBase.clone().add(new THREE.Vector3(0, 1.0, 0)));
      rightRopePts.push(rBase.clone().add(new THREE.Vector3(0, 1.0, 0)));
      leftLowPts.push(lBase.clone().add(new THREE.Vector3(0, 0.5, 0)));
      rightLowPts.push(rBase.clone().add(new THREE.Vector3(0, 0.5, 0)));

      // Vertical timber/rope stanchions every 4 planks
      if (i % 4 === 0 || i === steps) {
        const lPost = createRoundedPlank(0.075, 1.08, 0.075, 0.015, 2);
        pushTransformed(beamGeoms, lPost, lBase.clone().add(new THREE.Vector3(0, 0.5, 0)), yaw);
        const rPost = createRoundedPlank(0.075, 1.08, 0.075, 0.015, 2);
        pushTransformed(beamGeoms, rPost, rBase.clone().add(new THREE.Vector3(0, 0.5, 0)), yaw);
      }
    }

    ropeGeoms.push(taperedTube(leftRopePts, () => 0.024, steps, 6));
    ropeGeoms.push(taperedTube(rightRopePts, () => 0.024, steps, 6));
    ropeGeoms.push(taperedTube(leftLowPts, () => 0.017, steps, 6));
    ropeGeoms.push(taperedTube(rightLowPts, () => 0.017, steps, 6));
    beamGeoms.push(taperedTube(leftStringerPts, () => 0.05, steps, 6));
    beamGeoms.push(taperedTube(rightStringerPts, () => 0.05, steps, 6));
  };

  // === 3-TIER CANOPY DECKS ===
  // 1. Sub-bosque Platform (Y = 6.0 m) — nestled beside the mother Samaúma trunk
  addObservationDeck(new THREE.Vector3(-4.2, 6.0, 4.4), 2.75, 8, [0.45]);

  // 2. Central Jardim das Bromélias Main Platform (Y = 12.0 m) — wrapping the central trunk
  addObservationDeck(new THREE.Vector3(0, 12.0, 0), 4.15, 8, [0.25, 2.35, -1.85], 1.38);

  // 3. East Orchid Satellite Platform (Y = 13.0 m)
  addObservationDeck(new THREE.Vector3(7.4, 13.0, 1.6), 2.55, 6, [3.3]);

  // 4. West Tank Garden Platform (Y = 11.4 m)
  addObservationDeck(new THREE.Vector3(-6.9, 11.4, -3.5), 2.45, 6, [5.85, 1.25]);

  // 5. High Canopy Mirante do Dossel (Y = 19.0 m) — elevated crown observation platform
  addObservationDeck(new THREE.Vector3(-1.4, 19.0, -7.8), 3.1, 8, [1.55]);

  // === SUSPENDED WOODEN WALKWAYS ===
  // Main deck (12m) -> East Orchid deck (13m)
  addSuspensionBridge(
    new THREE.Vector3(3.85, 12.0, 0.85),
    new THREE.Vector3(5.1, 13.0, 1.2),
    1.28,
    0.22,
    0.25,
  );
  // Main deck (12m) -> West Tank deck (11.4m)
  addSuspensionBridge(
    new THREE.Vector3(-3.55, 12.0, -1.95),
    new THREE.Vector3(-4.85, 11.4, -2.55),
    1.24,
    0.25,
    -0.25,
  );
  // Main deck (12m) -> Ascending Skywalk to High Canopy Mirante (19m)
  addSuspensionBridge(
    new THREE.Vector3(-0.6, 12.0, -3.85),
    new THREE.Vector3(-1.1, 19.0, -5.0),
    1.22,
    -0.35,
    1.35,
  );
  // Sub-bosque (6m) -> Curved Forest Stair-bridge climbing to West Tank deck (11.4m)
  addSuspensionBridge(
    new THREE.Vector3(-4.9, 6.0, 2.0),
    new THREE.Vector3(-6.4, 11.4, -1.4),
    1.15,
    0.2,
    -1.05,
  );

  // Overhead rustic pergola arch over the Main Bromeliad Deck (carries copper irrigation mist bar)
  const archPts = [
    new THREE.Vector3(-3.2, 12.0, 2.4),
    new THREE.Vector3(-2.6, 14.9, 2.2),
    new THREE.Vector3(0.1, 15.65, 2.65),
    new THREE.Vector3(2.8, 14.9, 2.3),
    new THREE.Vector3(3.3, 12.0, 2.5),
  ];
  beamGeoms.push(taperedTube(archPts, (t) => 0.085 - Math.sin(t * Math.PI) * 0.015, 24, 8));

  // === COPPER / BRASS IRRIGATION PIPES & NOZZLES ===
  const nozzles: IrrigationNozzle[] = [];
  const mainPipePts = [
    new THREE.Vector3(2.95, 12.0, 2.45),
    new THREE.Vector3(2.55, 14.72, 2.28),
    new THREE.Vector3(0.1, 15.42, 2.6),
    new THREE.Vector3(-2.45, 14.72, 2.2),
    new THREE.Vector3(-2.85, 12.0, 2.38),
  ];
  brassGeoms.push(taperedTube(mainPipePts, () => 0.026, 28, 8));

  // Secondary copper irrigation arm feeding the East Orchid platform
  const eastPipePts = [
    new THREE.Vector3(5.6, 13.0, 2.35),
    new THREE.Vector3(5.8, 15.2, 2.2),
    new THREE.Vector3(7.5, 15.5, 1.5),
    new THREE.Vector3(9.0, 14.8, 1.1),
  ];
  brassGeoms.push(taperedTube(eastPipePts, () => 0.022, 18, 8));

  // High canopy irrigation hoop
  const highPipePts = [
    new THREE.Vector3(-3.3, 19.0, -7.2),
    new THREE.Vector3(-2.7, 21.4, -7.6),
    new THREE.Vector3(-0.9, 21.7, -8.2),
    new THREE.Vector3(0.7, 21.2, -7.5),
  ];
  brassGeoms.push(taperedTube(highPipePts, () => 0.022, 18, 8));

  const nozzleSpecs: Array<{ pos: THREE.Vector3; dir: THREE.Vector3; targets: string[] }> = [
    {
      pos: new THREE.Vector3(1.55, 15.15, 2.45),
      dir: new THREE.Vector3(0.15, -1, 0.22).normalize(),
      targets: ['bromelia-imperial', 'bromelia-rubra'],
    },
    {
      pos: new THREE.Vector3(-0.2, 15.38, 2.58),
      dir: new THREE.Vector3(-0.08, -1, 0.12).normalize(),
      targets: ['bromelia-imperial', 'bromelia-esmeralda'],
    },
    {
      pos: new THREE.Vector3(-1.85, 14.95, 2.28),
      dir: new THREE.Vector3(-0.2, -1, 0.15).normalize(),
      targets: ['bromelia-esmeralda', 'bromelia-sol'],
    },
    {
      pos: new THREE.Vector3(7.35, 15.42, 1.55),
      dir: new THREE.Vector3(0.05, -1, -0.05).normalize(),
      targets: ['orquidea-cattleya', 'bromelia-rubra'],
    },
    {
      pos: new THREE.Vector3(-1.3, 21.58, -8.0),
      dir: new THREE.Vector3(0.0, -1, 0.1).normalize(),
      targets: ['bromelia-dossel'],
    },
  ];

  nozzleSpecs.forEach((n) => {
    const cone = new THREE.CylinderGeometry(0.024, 0.044, 0.09, 10);
    pushTransformed(brassGeoms, cone, n.pos);
    nozzles.push({
      position: n.pos.clone(),
      direction: n.dir.clone(),
      targetBromeliadIds: n.targets,
    });
  });

  // Merge static architecture by material (massive draw-call savings!)
  const mergedPlanks = mergeStatic(plankGeoms);
  plankGeoms.forEach((g) => g.dispose());
  geometriesToDispose.push(mergedPlanks);
  const planksMesh = new THREE.Mesh(mergedPlanks, timberMat);
  planksMesh.castShadow = true;
  planksMesh.receiveShadow = true;
  group.add(planksMesh);

  const mergedBeams = mergeStatic(beamGeoms);
  beamGeoms.forEach((g) => g.dispose());
  geometriesToDispose.push(mergedBeams);
  const beamsMesh = new THREE.Mesh(mergedBeams, darkBeamMat);
  beamsMesh.castShadow = true;
  beamsMesh.receiveShadow = true;
  group.add(beamsMesh);

  const mergedBrass = mergeStatic(brassGeoms);
  brassGeoms.forEach((g) => g.dispose());
  geometriesToDispose.push(mergedBrass);
  const brassMesh = new THREE.Mesh(mergedBrass, brassMat);
  brassMesh.castShadow = true;
  brassMesh.receiveShadow = true;
  group.add(brassMesh);

  const mergedRopes = mergeStatic(ropeGeoms);
  ropeGeoms.forEach((g) => g.dispose());
  geometriesToDispose.push(mergedRopes);
  const ropesMesh = new THREE.Mesh(mergedRopes, ropeMat);
  ropesMesh.castShadow = true;
  ropesMesh.receiveShadow = true;
  group.add(ropesMesh);

  // === INTERACTIVE BRASS IRRIGATION VALVES ===
  const valves: ValveHandle[] = [];
  const interactiveMeshes: THREE.Object3D[] = [];

  const valveConfigs = [
    { id: 'valvula-principal', label: 'Válvula de Irrigação · Passarela (12m)', pos: new THREE.Vector3(2.85, 13.15, 2.48), rotY: -0.5 },
    { id: 'valvula-leste', label: 'Válvula de Nebulização · Orquidário (13m)', pos: new THREE.Vector3(5.68, 14.08, 2.3), rotY: 0.3 },
    { id: 'valvula-dossel', label: 'Válvula do Dossel · Mirante (19m)', pos: new THREE.Vector3(-3.12, 20.1, -7.32), rotY: 0.7 },
  ];

  const valveSpindleGeom = new THREE.CylinderGeometry(0.032, 0.038, 0.16, 12);
  const valveRimGeom = new THREE.TorusGeometry(0.135, 0.018, 10, 22);
  const valveSpokeGeom = new THREE.CylinderGeometry(0.012, 0.012, 0.25, 8);
  const valveHitGeom = new THREE.SphereGeometry(0.28, 10, 10);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  geometriesToDispose.push(valveSpindleGeom, valveRimGeom, valveSpokeGeom, valveHitGeom);
  materialsToDispose.push(hitMat);

  const valveRedBrassMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#c85a32'),
    roughness: 0.36,
    metalness: 0.65,
  });
  materialsToDispose.push(valveRedBrassMat);

  valveConfigs.forEach((cfg) => {
    const vGroup = new THREE.Group();
    vGroup.position.copy(cfg.pos);
    vGroup.rotation.y = cfg.rotY;

    const spindle = new THREE.Mesh(valveSpindleGeom, brassMat);
    spindle.rotation.x = Math.PI * 0.5;
    spindle.castShadow = true;
    vGroup.add(spindle);

    const wheel = new THREE.Group();
    wheel.position.z = 0.095;
    const rim = new THREE.Mesh(valveRimGeom, valveRedBrassMat);
    rim.castShadow = true;
    wheel.add(rim);

    for (let k = 0; k < 3; k++) {
      const sp = new THREE.Mesh(valveSpokeGeom, brassMat);
      sp.rotation.z = (k * Math.PI) / 3;
      wheel.add(sp);
    }
    vGroup.add(wheel);

    const hitMesh = new THREE.Mesh(valveHitGeom, hitMat);
    hitMesh.userData = {
      interactType: 'valvula',
      specimenId: cfg.id,
      label: cfg.label,
    };
    vGroup.add(hitMesh);
    interactiveMeshes.push(hitMesh);

    group.add(vGroup);
    valves.push({
      id: cfg.id,
      label: cfg.label,
      group: vGroup,
      wheel,
      hitMesh,
      position: cfg.pos.clone(),
      currentAngle: 0,
    });
  });

  // === CANOPY BRASS LANTERNS (Emissive > 1.2 for twilight bloom + max 2 budgeted PointLights) ===
  const lanterns: LanternFixture[] = [];
  const lanternPositions: Array<{ pos: THREE.Vector3; hasLight: boolean }> = [
    { pos: new THREE.Vector3(3.1, 13.28, -2.55), hasLight: true },
    { pos: new THREE.Vector3(-3.0, 13.28, 2.7), hasLight: false },
    { pos: new THREE.Vector3(7.4, 14.32, 3.9), hasLight: false },
    { pos: new THREE.Vector3(-1.3, 20.28, -4.95), hasLight: true },
    { pos: new THREE.Vector3(-3.8, 7.28, 6.8), hasLight: false },
  ];

  const lanternCapGeom = new THREE.ConeGeometry(0.14, 0.12, 8);
  const lanternBaseGeom = new THREE.CylinderGeometry(0.085, 0.1, 0.06, 8);
  const lanternGlassGeom = new THREE.CylinderGeometry(0.082, 0.072, 0.2, 10);
  const lanternBulbGeom = new THREE.SphereGeometry(0.042, 10, 10);
  geometriesToDispose.push(lanternCapGeom, lanternBaseGeom, lanternGlassGeom, lanternBulbGeom);

  const lanternGlassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#fff1d6'),
    transparent: true,
    opacity: 0.38,
    roughness: 0.14,
    metalness: 0.0,
    clearcoat: 1.0,
    depthWrite: false,
  });
  materialsToDispose.push(lanternGlassMat);

  lanternPositions.forEach((lp, idx) => {
    const lGroup = new THREE.Group();
    lGroup.position.copy(lp.pos);

    const base = new THREE.Mesh(lanternBaseGeom, brassMat);
    base.position.y = -0.11;
    lGroup.add(base);

    const cap = new THREE.Mesh(lanternCapGeom, brassMat);
    cap.position.y = 0.14;
    lGroup.add(cap);

    const glass = new THREE.Mesh(lanternGlassGeom, lanternGlassMat);
    glass.userData.noAO = true;
    lGroup.add(glass);

    const bulbMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffdfa4'),
      emissive: new THREE.Color('#ffaa44'),
      emissiveIntensity: 0.35,
      roughness: 0.25,
    });
    materialsToDispose.push(bulbMat);
    const bulb = new THREE.Mesh(lanternBulbGeom, bulbMat);
    bulb.userData.noAO = true;
    lGroup.add(bulb);

    let light: THREE.PointLight | undefined;
    if (lp.hasLight) {
      light = new THREE.PointLight('#ffaa55', 0.0, isCinema ? 12 : 9, 1.8);
      light.position.set(0, 0.04, 0);
      lGroup.add(light);
    }

    // Grounded contact shadow on top of post
    const cs = createContactShadow(contactShadowTex, 0.16, 0.42);
    cs.position.y = -0.14;
    lGroup.add(cs);

    group.add(lGroup);
    lanterns.push({
      bulbMat,
      baseEmissive: 1.85,
      phase: idx * 1.7 + 0.4,
      light,
    });
  });

  const update = (elapsed: number, dt: number, irrigationOn: boolean, lanternStrength: number) => {
    // Smoothly turn brass irrigation wheels when active/closed
    const targetRot = irrigationOn ? Math.PI * 1.65 : 0;
    for (const v of valves) {
      v.currentAngle = THREE.MathUtils.damp(v.currentAngle, targetRot, 4.5, dt);
      v.wheel.rotation.z = v.currentAngle;
    }

    // Organic lantern flicker for warm evening/twilight presence
    for (const l of lanterns) {
      const flicker =
        1 +
        Math.sin(elapsed * 5.2 + l.phase) * 0.06 +
        Math.sin(elapsed * 11.7 + l.phase * 2.1) * 0.035;
      l.bulbMat.emissiveIntensity = (0.2 + l.baseEmissive * lanternStrength) * flicker;
      if (l.light) {
        l.light.intensity = lanternStrength * 7.2 * flicker;
      }
    }
  };

  const dispose = () => {
    geometriesToDispose.forEach((g) => g.dispose());
    materialsToDispose.forEach((m) => m.dispose());
  };

  return {
    group,
    nozzles,
    valves,
    lanterns,
    interactiveMeshes,
    update,
    dispose,
  };
}
