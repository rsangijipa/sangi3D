import * as THREE from 'three';
import type { ToyKind, ToySnapshot } from '../types/bath';
import { createSculptedBody, createTaperedTube } from './model';
import type { WaterSimulation } from './waterSim';
import type { FoamAndBubblesSystem } from './foamSystem';

export interface FloatingToy {
  id: string;
  kind: ToyKind;
  label: string;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  angularVel: number;
  pitch: number;
  roll: number;
  radius: number;
  draft: number; // how deeply it sits in water
  bobPhase: number;
  squash: number; // playful spring squash-and-stretch on tap
  squashVel: number;
  isDragging: boolean;
}

const TOY_LABELS: Record<ToyKind, string> = {
  'duck-mama': 'Patinho Grande',
  'duck-baby-yellow': 'Patinho Bebê',
  'duck-baby-mint': 'Patinho Menta',
  sailboat: 'Barquinho de Madeira',
  whale: 'Baleia Azul',
  starfish: 'Estrela-do-Mar',
  'bath-cup': 'Copinho Colorido',
};

/**
 * Shared procedural material factory for cozy matte vinyl, glossy eyes, warm wood, and fabric sails.
 */
class ToyMaterialLibrary {
  private readonly cache = new Map<string, THREE.Material>();

  public vinyl(hex: string, roughness = 0.36): THREE.MeshPhysicalMaterial {
    const key = `vinyl:${hex}:${roughness}`;
    let mat = this.cache.get(key) as THREE.MeshPhysicalMaterial | undefined;
    if (!mat) {
      mat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(hex),
        roughness,
        metalness: 0.0,
        clearcoat: 0.28,
        clearcoatRoughness: 0.38,
        envMapIntensity: 0.95,
      });
      this.cache.set(key, mat);
    }
    return mat;
  }

  public eyeBlack(): THREE.MeshPhysicalMaterial {
    const key = 'eye:black';
    let mat = this.cache.get(key) as THREE.MeshPhysicalMaterial | undefined;
    if (!mat) {
      mat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#191b22'),
        roughness: 0.06,
        metalness: 0.02,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
      });
      this.cache.set(key, mat);
    }
    return mat;
  }

  public eyeCatchlight(): THREE.MeshBasicMaterial {
    const key = 'eye:white';
    let mat = this.cache.get(key) as THREE.MeshBasicMaterial | undefined;
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      this.cache.set(key, mat);
    }
    return mat;
  }

  public warmWood(hex = '#c88c52'): THREE.MeshStandardMaterial {
    const key = `wood:${hex}`;
    let mat = this.cache.get(key) as THREE.MeshStandardMaterial | undefined;
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex),
        roughness: 0.68,
        metalness: 0.0,
      });
      this.cache.set(key, mat);
    }
    return mat;
  }

  public sailFabric(hex = '#fff6eb'): THREE.MeshPhysicalMaterial {
    const key = `fabric:${hex}`;
    let mat = this.cache.get(key) as THREE.MeshPhysicalMaterial | undefined;
    if (!mat) {
      mat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(hex),
        roughness: 0.85,
        metalness: 0.0,
        sheen: 0.75,
        sheenColor: new THREE.Color('#ffffff'),
        sheenRoughness: 0.6,
        side: THREE.DoubleSide,
      });
      this.cache.set(key, mat);
    }
    return mat;
  }

  public translucentCup(hex = '#a78bfa'): THREE.MeshPhysicalMaterial {
    const key = `cup:${hex}`;
    let mat = this.cache.get(key) as THREE.MeshPhysicalMaterial | undefined;
    if (!mat) {
      mat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(hex),
        roughness: 0.14,
        metalness: 0.0,
        clearcoat: 0.85,
        clearcoatRoughness: 0.12,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
      });
      this.cache.set(key, mat);
    }
    return mat;
  }

  public dispose(): void {
    for (const m of this.cache.values()) m.dispose();
    this.cache.clear();
  }
}

/**
 * Builds a charming multi-part sculpted rubber duck (10 distinct sculpted parts!).
 */
function buildRubberDuck(
  mats: ToyMaterialLibrary,
  bodyHex: string,
  billHex: string,
  scale = 1.0,
): THREE.Group {
  const root = new THREE.Group();
  const bodyMat = mats.vinyl(bodyHex, 0.34);
  const billMat = mats.vinyl(billHex, 0.32);
  const cheekMat = mats.vinyl('#ff9ea8', 0.55);
  const eyeMat = mats.eyeBlack();
  const catchMat = mats.eyeCatchlight();

  // 1. Plump sculpted teardrop body with cute upturned duck tail
  const bodyGeo = createSculptedBody(0.11, 28, 22, (v) => {
    v.x *= 1.02;
    v.y *= 0.82;
    v.z *= 1.32;
    // Flatten bottom gently so it floats like a true bath duck
    if (v.y < -0.04) {
      v.y = -0.04 + (v.y + 0.04) * 0.45;
    }
    // Upturned cute tail at -Z
    if (v.z < -0.045) {
      const t = (-v.z - 0.045) / 0.11;
      v.y += t * t * 0.072;
      v.x *= Math.max(0.22, 1 - t * 0.65);
    }
    // Rounded chest at +Z
    if (v.z > 0.04) {
      v.y += (v.z - 0.04) * 0.14;
    }
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.set(0, 0.075, -0.01);
  body.castShadow = true;
  body.receiveShadow = true;
  root.add(body);

  // 2. Smooth tapered neck blend + rounded head
  const headGeo = createSculptedBody(0.076, 24, 20, (v) => {
    v.x *= 0.98;
    v.y *= 0.94;
    v.z *= 1.03;
    // Gentle chubby cheeks
    if (v.y < 0.0 && v.z > -0.01) {
      v.x *= 1.08;
    }
  });
  const head = new THREE.Mesh(headGeo, bodyMat);
  head.position.set(0, 0.185, 0.068);
  head.castShadow = true;
  head.receiveShadow = true;
  root.add(head);

  // 3. Cute little crown feather tuft on top of head
  const tuftGeo = createTaperedTube(
    [
      new THREE.Vector3(0, 0.252, 0.062),
      new THREE.Vector3(0, 0.278, 0.052),
      new THREE.Vector3(0, 0.285, 0.03),
    ],
    (t) => 0.016 * (1 - t * 0.72),
    10,
    10,
  );
  const tuft = new THREE.Mesh(tuftGeo, bodyMat);
  tuft.castShadow = true;
  root.add(tuft);

  // 4. Sculpted friendly smiling orange bill (upper + lower rounded bill)
  const upperBillGeo = createSculptedBody(0.042, 18, 14, (v) => {
    v.x *= 1.15;
    v.y *= 0.42;
    v.z *= 1.32;
    if (v.z > 0.015) {
      v.y += (v.z - 0.015) * 0.2;
    }
  });
  const upperBill = new THREE.Mesh(upperBillGeo, billMat);
  upperBill.position.set(0, 0.172, 0.145);
  upperBill.rotation.x = 0.06;
  upperBill.castShadow = true;
  root.add(upperBill);

  const lowerBillGeo = createSculptedBody(0.033, 14, 10, (v) => {
    v.x *= 1.02;
    v.y *= 0.34;
    v.z *= 1.1;
  });
  const lowerBill = new THREE.Mesh(lowerBillGeo, billMat);
  lowerBill.position.set(0, 0.155, 0.136);
  lowerBill.rotation.x = 0.14;
  root.add(lowerBill);

  // 5 & 6. Two sculpted folded wing paddles hugging the sides
  const wingGeo = createSculptedBody(0.055, 16, 12, (v) => {
    v.x *= 0.34;
    v.y *= 0.68;
    v.z *= 1.35;
    if (v.z < 0) v.y += (-v.z) * 0.18;
  });
  const leftWing = new THREE.Mesh(wingGeo, bodyMat);
  leftWing.position.set(0.098, 0.088, -0.015);
  leftWing.rotation.set(0.14, 0.12, -0.22);
  leftWing.castShadow = true;
  root.add(leftWing);

  const rightWing = new THREE.Mesh(wingGeo, bodyMat);
  rightWing.position.set(-0.098, 0.088, -0.015);
  rightWing.rotation.set(0.14, -0.12, 0.22);
  rightWing.castShadow = true;
  root.add(rightWing);

  // 7 & 8. Glossy dark eyes with crisp white catchlights
  const eyeGeo = new THREE.SphereGeometry(0.0145, 14, 12);
  const catchGeo = new THREE.SphereGeometry(0.0046, 8, 8);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(side * 0.043, 0.202, 0.124);
    root.add(eye);

    const catchlight = new THREE.Mesh(catchGeo, catchMat);
    catchlight.position.set(side * 0.045 + side * 0.004, 0.207, 0.136);
    root.add(catchlight);

    // 9 & 10. Soft rosy cheeks
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), cheekMat);
    cheek.scale.set(1.15, 0.62, 0.55);
    cheek.position.set(side * 0.058, 0.172, 0.114);
    root.add(cheek);
  }

  root.scale.setScalar(scale);
  return root;
}

/**
 * Builds a carved wooden bath sailboat with curved hull, mast, billowing coral-striped fabric sail, and pennant.
 */
function buildSailboat(mats: ToyMaterialLibrary): THREE.Group {
  const root = new THREE.Group();
  const hullWood = mats.warmWood('#cc8b52');
  const deckWood = mats.warmWood('#e5bc8a');
  const trimPaint = mats.vinyl('#ef6c57', 0.42);
  const sailMat = mats.sailFabric('#fff7ec');
  const flagMat = mats.sailFabric('#f26a5b');

  // 1. Curved boat hull via beveled ExtrudeGeometry
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 0.17);
  hullShape.quadraticCurveTo(0.092, 0.08, 0.08, -0.13);
  hullShape.quadraticCurveTo(0, -0.165, -0.08, -0.13);
  hullShape.quadraticCurveTo(-0.092, 0.08, 0, 0.17);

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.068,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.012,
    bevelSegments: 4,
    curveSegments: 16,
  });
  hullGeo.rotateX(Math.PI / 2);
  hullGeo.translate(0, 0.082, 0);
  const hull = new THREE.Mesh(hullGeo, hullWood);
  hull.castShadow = true;
  hull.receiveShadow = true;
  root.add(hull);

  // 2. Painted waterline stripe & wooden cabin deck
  const deck = new THREE.Mesh(hullGeo.clone(), deckWood);
  deck.scale.set(0.84, 0.32, 0.84);
  deck.position.set(0, 0.078, 0);
  root.add(deck);

  const cabin = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.032, 16), trimPaint);
  cabin.scale.set(1.0, 1.0, 1.35);
  cabin.position.set(0, 0.105, -0.025);
  cabin.castShadow = true;
  root.add(cabin);

  // 3. Tapered wooden mast + finial ball
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0095, 0.25, 12), hullWood);
  mast.position.set(0, 0.22, 0.012);
  mast.castShadow = true;
  root.add(mast);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 10), trimPaint);
  finial.position.set(0, 0.348, 0.012);
  root.add(finial);

  // 4. Curved billowing canvas main sail
  const sailGeo = new THREE.PlaneGeometry(0.14, 0.185, 8, 8);
  const sPos = sailGeo.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    const x = sPos.getX(i); // -0.07..0.07
    const y = sPos.getY(i); // -0.09..0.09
    const ny = (y + 0.0925) / 0.185; // 0 bottom .. 1 top
    // Triangular taper toward mast top
    const nx = (x + 0.07) / 0.14;
    const widthAtY = 1.0 - ny * 0.82;
    const finalZ = -nx * 0.145 * widthAtY;
    const billow = Math.sin(nx * Math.PI) * Math.sin(ny * Math.PI) * 0.034;
    sPos.setXYZ(i, billow, y + 0.23, 0.006 + finalZ);
  }
  sailGeo.computeVertexNormals();
  const mainSail = new THREE.Mesh(sailGeo, sailMat);
  mainSail.castShadow = true;
  root.add(mainSail);

  // 5. Smaller jib front sail
  const jibGeo = new THREE.PlaneGeometry(0.09, 0.145, 6, 6);
  const jPos = jibGeo.attributes.position;
  for (let i = 0; i < jPos.count; i++) {
    const x = jPos.getX(i);
    const y = jPos.getY(i);
    const ny = (y + 0.0725) / 0.145;
    const nx = (x + 0.045) / 0.09;
    const widthAtY = 1.0 - ny * 0.88;
    const finalZ = nx * 0.115 * widthAtY;
    const billow = Math.sin(nx * Math.PI) * Math.sin(ny * Math.PI) * 0.022;
    jPos.setXYZ(i, billow, y + 0.21, 0.02 + finalZ);
  }
  jibGeo.computeVertexNormals();
  const jibSail = new THREE.Mesh(jibGeo, flagMat);
  jibSail.castShadow = true;
  root.add(jibSail);

  // 6. Boom spar
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.145, 8), hullWood);
  boom.rotation.x = Math.PI / 2;
  boom.position.set(0, 0.138, -0.062);
  root.add(boom);

  return root;
}

/**
 * Builds a plump smiling sky-blue bath whale with ridged cream belly, flippers, tail flukes, and blowhole.
 */
function buildWhale(mats: ToyMaterialLibrary): THREE.Group {
  const root = new THREE.Group();
  const blueMat = mats.vinyl('#4cb5e6', 0.34);
  const bellyMat = mats.vinyl('#eef8fc', 0.42);
  const eyeMat = mats.eyeBlack();
  const catchMat = mats.eyeCatchlight();
  const blushMat = mats.vinyl('#ff9eb0', 0.52);

  // 1. Sculpted rounded whale body tapering to a curved tail peduncle
  const bodyGeo = createSculptedBody(0.115, 28, 22, (v) => {
    v.x *= 0.95;
    v.y *= 0.85;
    v.z *= 1.38;
    // Broad friendly snout in front (+Z)
    if (v.z > 0.04) {
      v.x *= 1.05;
      v.y *= 1.04;
    }
    // Taper to tail in back (-Z)
    if (v.z < -0.03) {
      const t = (-v.z - 0.03) / 0.13;
      v.x *= Math.max(0.24, 1 - t * 0.72);
      v.y *= Math.max(0.28, 1 - t * 0.65);
      v.y += t * t * 0.055;
    }
  });
  const body = new THREE.Mesh(bodyGeo, blueMat);
  body.position.set(0, 0.095, 0.01);
  body.castShadow = true;
  body.receiveShadow = true;
  root.add(body);

  // 2. Creamy bottom belly shell
  const bellyGeo = createSculptedBody(0.095, 20, 14, (v) => {
    v.x *= 0.94;
    v.y *= 0.45;
    v.z *= 1.24;
  });
  const belly = new THREE.Mesh(bellyGeo, bellyMat);
  belly.position.set(0, 0.052, 0.032);
  root.add(belly);

  // 3 & 4. Side pectoral flippers
  const finGeo = createSculptedBody(0.045, 14, 10, (v) => {
    v.x *= 1.4;
    v.y *= 0.28;
    v.z *= 0.85;
  });
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(finGeo, blueMat);
    fin.position.set(side * 0.105, 0.068, 0.028);
    fin.rotation.set(0.08, -side * 0.35, -side * 0.25);
    fin.castShadow = true;
    root.add(fin);
  }

  // 5 & 6. Twin curved tail flukes
  const flukeGeo = createSculptedBody(0.046, 14, 10, (v) => {
    v.x *= 1.25;
    v.y *= 0.26;
    v.z *= 0.78;
  });
  for (const side of [-1, 1]) {
    const fluke = new THREE.Mesh(flukeGeo, blueMat);
    fluke.position.set(side * 0.042, 0.145, -0.155);
    fluke.rotation.set(-0.35, side * 0.45, side * 0.18);
    fluke.castShadow = true;
    root.add(fluke);
  }

  // 7. Little blowhole water-crown nub on top
  const spout = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.005, 8, 16), bellyMat);
  spout.rotation.x = Math.PI / 2;
  spout.position.set(0, 0.194, 0.055);
  root.add(spout);

  // 8 & 9. Glossy cheerful eyes + rosy cheeks
  const eyeGeo = new THREE.SphereGeometry(0.015, 12, 10);
  const catchGeo = new THREE.SphereGeometry(0.005, 8, 8);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(side * 0.086, 0.106, 0.108);
    root.add(eye);
    const catchlight = new THREE.Mesh(catchGeo, catchMat);
    catchlight.position.set(side * 0.095, 0.111, 0.116);
    root.add(catchlight);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 8), blushMat);
    cheek.scale.set(0.65, 0.65, 1.15);
    cheek.position.set(side * 0.094, 0.082, 0.096);
    root.add(cheek);
  }

  return root;
}

/**
 * Builds a plump 5-arm pastel coral starfish bath toy with tactile bumps and friendly eyes.
 */
function buildStarfish(mats: ToyMaterialLibrary): THREE.Group {
  const root = new THREE.Group();
  const bodyMat = mats.vinyl('#ff8090', 0.4);
  const dotMat = mats.vinyl('#ffd2c2', 0.46);
  const eyeMat = mats.eyeBlack();
  const catchMat = mats.eyeCatchlight();

  // Central hub
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.052, 18, 14), bodyMat);
  hub.scale.set(1, 0.56, 1);
  hub.position.y = 0.028;
  hub.castShadow = true;
  root.add(hub);

  // 5 tapered rounded arms with tactile pearls
  const armGeo = createTaperedTube(
    [
      new THREE.Vector3(0, 0.028, 0.015),
      new THREE.Vector3(0, 0.03, 0.068),
      new THREE.Vector3(0, 0.026, 0.125),
    ],
    (t) => 0.034 * (1 - t * 0.68),
    12,
    12,
  );
  const pearlGeo = new THREE.SphereGeometry(0.0085, 8, 8);

  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const armGroup = new THREE.Group();
    armGroup.rotation.y = angle;
    const arm = new THREE.Mesh(armGeo, bodyMat);
    arm.castShadow = true;
    armGroup.add(arm);

    for (let d = 0; d < 2; d++) {
      const pearl = new THREE.Mesh(pearlGeo, dotMat);
      pearl.position.set(0, 0.049 - d * 0.007, 0.056 + d * 0.036);
      armGroup.add(pearl);
    }
    root.add(armGroup);
  }

  // Cheerful eyes on top center
  const eyeGeo = new THREE.SphereGeometry(0.01, 10, 10);
  const catchGeo = new THREE.SphereGeometry(0.0034, 6, 6);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(side * 0.018, 0.054, 0.012);
    root.add(eye);
    const c = new THREE.Mesh(catchGeo, catchMat);
    c.position.set(side * 0.018 + side * 0.003, 0.061, 0.016);
    root.add(c);
  }

  return root;
}

/**
 * Builds a translucent pastel pouring bath cup with fluted rim and cozy handle.
 */
function buildBathCup(mats: ToyMaterialLibrary): THREE.Group {
  const root = new THREE.Group();
  const cupMat = mats.translucentCup('#a78bfa');
  const rimMat = mats.vinyl('#f4d06f', 0.34);

  const profile = [
    new THREE.Vector2(0.001, 0.004),
    new THREE.Vector2(0.058, 0.004),
    new THREE.Vector2(0.066, 0.015),
    new THREE.Vector2(0.082, 0.115),
    new THREE.Vector2(0.088, 0.125),
    new THREE.Vector2(0.076, 0.125),
    new THREE.Vector2(0.061, 0.018),
    new THREE.Vector2(0.001, 0.018),
  ];
  const cupGeo = new THREE.LatheGeometry(profile, 28);
  const cup = new THREE.Mesh(cupGeo, cupMat);
  cup.castShadow = true;
  cup.receiveShadow = true;
  root.add(cup);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.083, 0.009, 10, 28), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.124;
  root.add(rim);

  const handle = new THREE.Mesh(
    createTaperedTube(
      [
        new THREE.Vector3(0.078, 0.105, 0),
        new THREE.Vector3(0.115, 0.075, 0),
        new THREE.Vector3(0.072, 0.036, 0),
      ],
      () => 0.01,
      14,
      10,
    ),
    rimMat,
  );
  handle.castShadow = true;
  root.add(handle);

  return root;
}

/**
 * Manages all floating toys, multi-point wave buoyancy, soft elastic collisions,
 * drag wakes, squash-and-stretch delight reactions, and hover highlighting.
 */
export class ToyPhysicsSystem {
  public readonly group = new THREE.Group();
  public readonly toys: FloatingToy[] = [];
  public readonly hitMeshes: THREE.Mesh[] = [];

  private readonly mats = new ToyMaterialLibrary();
  private readonly hoverRing: THREE.Mesh;
  private hoveredToy: FloatingToy | null = null;
  private nextId = 1;
  private motionFactor = 1.0;

  constructor() {
    // Soft glowing floating highlight ring under hovered/grabbed toy
    const ringGeo = new THREE.RingGeometry(0.11, 0.145, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.hoverRing = new THREE.Mesh(ringGeo, ringMat);
    this.hoverRing.visible = false;
    this.hoverRing.renderOrder = 6;
    this.hoverRing.userData.noAO = true;
    this.group.add(this.hoverRing);
  }

  public setReducedMotion(reduced: boolean): void {
    this.motionFactor = reduced ? 0.35 : 1.0;
  }

  public setHoveredToy(toy: FloatingToy | null): void {
    this.hoveredToy = toy;
  }

  public spawnToy(kind: ToyKind, x: number, z: number, yaw = Math.random() * Math.PI * 2, waterY = 0.55): FloatingToy {
    let model: THREE.Group;
    let radius = 0.14;
    let draft = 0.025;

    switch (kind) {
      case 'duck-mama':
        model = buildRubberDuck(this.mats, '#ffcf25', '#ff7b29', 1.08);
        radius = 0.155;
        draft = 0.032;
        break;
      case 'duck-baby-yellow':
        model = buildRubberDuck(this.mats, '#ffe066', '#ff8c38', 0.72);
        radius = 0.112;
        draft = 0.022;
        break;
      case 'duck-baby-mint':
        model = buildRubberDuck(this.mats, '#8ce8c4', '#ff9457', 0.72);
        radius = 0.112;
        draft = 0.022;
        break;
      case 'sailboat':
        model = buildSailboat(this.mats);
        radius = 0.17;
        draft = 0.036;
        break;
      case 'whale':
        model = buildWhale(this.mats);
        radius = 0.16;
        draft = 0.034;
        break;
      case 'starfish':
        model = buildStarfish(this.mats);
        radius = 0.135;
        draft = 0.015;
        break;
      case 'bath-cup':
        model = buildBathCup(this.mats);
        radius = 0.115;
        draft = 0.028;
        break;
    }

    const wrapper = new THREE.Group();
    wrapper.add(model);

    // Simplified invisible sphere proxy for effortless kid-friendly touch picking
    const hitGeo = new THREE.SphereGeometry(radius * 1.18, 12, 10);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.y = radius * 0.65;
    wrapper.add(hitMesh);

    const id = `toy-${this.nextId++}`;
    const toy: FloatingToy = {
      id,
      kind,
      label: TOY_LABELS[kind],
      group: wrapper,
      hitMesh,
      x,
      y: waterY + 0.08,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw,
      angularVel: 0,
      pitch: 0,
      roll: 0,
      radius,
      draft,
      bobPhase: Math.random() * Math.PI * 2,
      squash: 0,
      squashVel: 0,
      isDragging: false,
    };

    hitMesh.userData.toy = toy;
    wrapper.position.set(x, toy.y, z);
    wrapper.rotation.y = yaw;

    this.toys.push(toy);
    this.hitMeshes.push(hitMesh);
    this.group.add(wrapper);
    return toy;
  }

  public spawnInitialRoster(waterY: number): void {
    this.clearAll();
    this.spawnToy('duck-mama', -0.18, 0.06, 0.45, waterY);
    this.spawnToy('duck-baby-yellow', 0.14, 0.22, -0.85, waterY);
    this.spawnToy('duck-baby-mint', -0.44, -0.22, 1.1, waterY);
    this.spawnToy('sailboat', 0.48, -0.14, -2.35, waterY);
    this.spawnToy('whale', 0.34, 0.25, -1.65, waterY);
    this.spawnToy('starfish', -0.05, -0.34, 0.7, waterY);
  }

  public restoreSnapshots(snaps: ToySnapshot[], waterY: number): void {
    this.clearAll();
    for (const s of snaps) {
      this.spawnToy(s.kind, s.x, s.z, s.yaw, waterY);
    }
  }

  public getSnapshots(): ToySnapshot[] {
    return this.toys.map((t) => ({
      id: t.id,
      kind: t.kind,
      x: t.x,
      z: t.z,
      yaw: t.yaw,
    }));
  }

  public countByKind(kind: ToyKind): number {
    return this.toys.filter((t) => t.kind === kind).length;
  }

  public removeLastOfKind(kind: ToyKind): boolean {
    for (let i = this.toys.length - 1; i >= 0; i--) {
      if (this.toys[i].kind === kind) {
        const [removed] = this.toys.splice(i, 1);
        const hIdx = this.hitMeshes.indexOf(removed.hitMesh);
        if (hIdx >= 0) this.hitMeshes.splice(hIdx, 1);
        if (this.hoveredToy === removed) this.hoveredToy = null;
        this.disposeToyGroup(removed.group);
        this.group.remove(removed.group);
        return true;
      }
    }
    return false;
  }

  public clearAll(): void {
    for (const t of this.toys) {
      this.disposeToyGroup(t.group);
      this.group.remove(t.group);
    }
    this.toys.length = 0;
    this.hitMeshes.length = 0;
    this.hoveredToy = null;
    this.hoverRing.visible = false;
  }

  /**
   * Playful bouncy squeeze/hop reaction when tapped.
   */
  public bounceToy(toy: FloatingToy, water: WaterSimulation, foam: FoamAndBubblesSystem): void {
    toy.squashVel = -4.2;
    toy.vy = 0.55;
    toy.angularVel += (Math.random() - 0.5) * 1.8;
    water.addRipple(toy.x, toy.z, -0.024, toy.radius * 1.25);
    foam.pushFoam(toy.x, toy.z, toy.radius * 1.9, 0.55);

    if (toy.kind === 'whale') {
      // Adorable tiny water-fountain puff from the whale's blowhole!
      foam.spawnSplash(toy.x, toy.y + 0.19, toy.z, 10, 1.35);
      foam.spawnAirBubble(toy.x, toy.y + 0.22, toy.z, true);
    } else {
      foam.spawnSplash(toy.x, toy.y + 0.03, toy.z, 5, 0.65);
    }
  }

  /**
   * Gentle impulse away from a finger wave touch so toys bob & drift organically.
   */
  public nudgeFromTouch(wx: number, wz: number, strength = 0.42): void {
    for (const t of this.toys) {
      if (t.isDragging) continue;
      const dx = t.x - wx;
      const dz = t.z - wz;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.55 || dist < 0.01) continue;
      const falloff = (1 - dist / 0.55) * strength;
      t.vx += (dx / dist) * falloff;
      t.vz += (dz / dist) * falloff;
      t.angularVel += ((dx * t.vz - dz * t.vx) * 0.4);
    }
  }

  public update(
    dt: number,
    elapsed: number,
    water: WaterSimulation,
    foam: FoamAndBubblesSystem,
    faucetOn: boolean,
  ): void {
    const safeDt = Math.min(dt, 0.05);
    const { rx, rz } = water.getRadii();

    for (let i = 0; i < this.toys.length; i++) {
      const t = this.toys[i];

      // Spring squash-and-stretch recovery
      const sqForce = -110 * t.squash - 12 * t.squashVel;
      t.squashVel += sqForce * safeDt;
      t.squash = THREE.MathUtils.clamp(t.squash + t.squashVel * safeDt, -0.26, 0.22);

      // Multi-point buoyancy sampling
      const sample = water.sampleWave(t.x, t.z);
      const targetY = sample.height - t.draft;

      if (!t.isDragging) {
        // Vertical buoyancy spring-damper
        const submerge = targetY - t.y;
        const accelY = submerge * 42 - t.vy * 6.5;
        t.vy += accelY * safeDt;
        t.y += t.vy * safeDt;

        // Water slope pushes toys gently across waves
        t.vx += sample.nx * 0.42 * safeDt * this.motionFactor;
        t.vz += sample.nz * 0.42 * safeDt * this.motionFactor;

        // Gentle current pushing toys slightly outward from running faucet
        if (faucetOn) {
          const fdx = t.x - (-0.88);
          const fdz = t.z;
          const fdist = Math.hypot(fdx, fdz);
          if (fdist < 0.52 && fdist > 0.02) {
            const push = (1 - fdist / 0.52) * 0.55 * safeDt;
            t.vx += (fdx / fdist) * push;
            t.vz += (fdz / fdist) * push;
          }
        }

        // Smooth viscous water drag
        const drag = Math.exp(-2.1 * safeDt);
        t.vx *= drag;
        t.vz *= drag;
        t.angularVel *= Math.exp(-2.4 * safeDt);

        // Subtle living bobbing yaw drift
        t.yaw += (t.angularVel + Math.sin(elapsed * 0.55 + t.bobPhase) * 0.06 * this.motionFactor) * safeDt;
        t.x += t.vx * safeDt;
        t.z += t.vz * safeDt;

        // Wake ripple & foam parting when moving noticeably
        const speed = Math.hypot(t.vx, t.vz);
        if (speed > 0.12) {
          water.addRipple(t.x, t.z, -Math.min(0.012, speed * 0.018), t.radius * 0.9);
          foam.pushFoam(t.x, t.z, t.radius * 1.45, speed * 0.45);
        }
      } else {
        // Gently hover just skimming the water surface while dragged
        t.y = THREE.MathUtils.damp(t.y, targetY + 0.045, 14, safeDt);
        t.vy = 0;
      }

      // Keep toy inside curved oval tub wall
      const maxRx = Math.max(0.25, rx - t.radius * 0.98);
      const maxRz = Math.max(0.2, rz - t.radius * 0.98);
      const ex = t.x / maxRx;
      const ez = t.z / maxRz;
      const ed = Math.hypot(ex, ez);
      if (ed > 1.0) {
        const inv = 1.0 / ed;
        t.x *= inv;
        t.z *= inv;
        // Soft bounce off ceramic wall
        const nx = ex / ed;
        const nz = ez / ed;
        const vn = t.vx * nx + t.vz * nz;
        if (vn > 0) {
          t.vx -= 1.45 * vn * nx;
          t.vz -= 1.45 * vn * nz;
        }
      }

      // Compute gentle wave-aligned pitch and roll
      const cosY = Math.cos(t.yaw);
      const sinY = Math.sin(t.yaw);
      const localSlopeZ = sample.nx * sinY + sample.nz * cosY;
      const localSlopeX = sample.nx * cosY - sample.nz * sinY;

      const idleRock = Math.sin(elapsed * 2.0 + t.bobPhase) * 0.045 * this.motionFactor;
      const targetPitch = THREE.MathUtils.clamp(-localSlopeZ * 1.65 + idleRock, -0.35, 0.35);
      const targetRoll = THREE.MathUtils.clamp(localSlopeX * 1.65 + Math.cos(elapsed * 1.7 + t.bobPhase) * 0.04 * this.motionFactor, -0.35, 0.35);

      t.pitch = THREE.MathUtils.damp(t.pitch, targetPitch, 7, safeDt);
      t.roll = THREE.MathUtils.damp(t.roll, targetRoll, 7, safeDt);

      t.group.position.set(t.x, t.y, t.z);
      t.group.rotation.order = 'YXZ';
      t.group.rotation.set(t.pitch, t.yaw, t.roll);

      // Apply playful squash-and-stretch
      const sy = 1 + t.squash;
      const sxz = 1 - t.squash * 0.45;
      t.group.scale.set(sxz, sy, sxz);
    }

    // Soft elastic toy-to-toy collisions so ducks & boats gently bump and spin
    for (let i = 0; i < this.toys.length; i++) {
      for (let j = i + 1; j < this.toys.length; j++) {
        const a = this.toys[i];
        const b = this.toys[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const minDist = (a.radius + b.radius) * 0.94;
        const d2 = dx * dx + dz * dz;
        if (d2 >= minDist * minDist || d2 < 0.00001) continue;

        const dist = Math.sqrt(d2);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = (minDist - dist) * 0.5;

        if (!a.isDragging) {
          a.x -= nx * overlap;
          a.z -= nz * overlap;
          a.vx -= nx * 0.25;
          a.vz -= nz * 0.25;
          a.angularVel -= 0.45 * safeDt * 12;
        }
        if (!b.isDragging) {
          b.x += nx * overlap;
          b.z += nz * overlap;
          b.vx += nx * 0.25;
          b.vz += nz * 0.25;
          b.angularVel += 0.45 * safeDt * 12;
        }
      }
    }

    // Update subtle hover selection ring
    if (this.hoveredToy) {
      const h = this.hoveredToy;
      this.hoverRing.visible = true;
      this.hoverRing.position.set(h.x, water.getWaterY() + 0.015, h.z);
      const rScale = (h.radius / 0.13) * (1 + Math.sin(elapsed * 4.5) * 0.04);
      this.hoverRing.scale.setScalar(rScale);
    } else {
      this.hoverRing.visible = false;
    }
  }

  private disposeToyGroup(group: THREE.Group): void {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (obj.material instanceof THREE.MeshBasicMaterial && !obj.material.visible) {
          obj.material.dispose();
        }
      }
    });
  }

  public dispose(): void {
    this.clearAll();
    this.hoverRing.geometry.dispose();
    (this.hoverRing.material as THREE.Material).dispose();
    this.mats.dispose();
  }
}
