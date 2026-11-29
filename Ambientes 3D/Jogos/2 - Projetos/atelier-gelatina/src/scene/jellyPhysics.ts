import * as THREE from 'three';
import {
  CONSISTENCY_META,
  JELLY_FLAVORS,
  JellyBlockData,
  JellyConsistency,
  JellyShape,
  JellySize,
} from '../types/jelly';
import { createJellyGeometry, TRAY_HALF_D, TRAY_HALF_W, TRAY_SURFACE_Y } from './model';
import { createJellyMaterial, JellyMaterialBundle } from './jellyMaterial';

export interface JellyEntity {
  data: JellyBlockData;
  group: THREE.Group;
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  matBundle: JellyMaterialBundle;
  causticMesh: THREE.Mesh;
  causticMat: THREE.MeshBasicMaterial;
  bubbleMesh: THREE.Points;
  bubbleGeo: THREE.BufferGeometry;
  bubbleMat: THREE.PointsMaterial;

  // Dynamic rigid + soft-body spring state
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  squash: number;
  squashVel: number;
  shearX: number;
  shearZ: number;
  shearVelX: number;
  shearVelZ: number;
  ripplePhase: number;
  rippleAmp: number;
  dentLocal: THREE.Vector3;
  dentStrength: number;
  dentTarget: number;
  hoverTarget: number;
  selectedTarget: number;
  isGrabbed: boolean;
  wasAirborne: boolean;
  restedOnJellyId: string | null;
}

const SIZE_DIMS: Record<JellySize, { w: number; h: number; d: number }> = {
  sm: { w: 0.5, h: 0.44, d: 0.5 },
  md: { w: 0.68, h: 0.56, d: 0.68 },
  lg: { w: 0.86, h: 0.68, d: 0.86 },
};

const MAX_UNDO = 24;
const MAX_JELLIES = 26;

let nextJellyUid = 1;
function makeId(): string {
  return `jelly-${nextJellyUid++}`;
}

export function createInitialCuratedJellies(): JellyBlockData[] {
  return [
    {
      id: makeId(),
      x: -1.02,
      y: TRAY_SURFACE_Y,
      z: -0.34,
      width: 0.84,
      height: 0.68,
      depth: 0.84,
      rotationY: 0.14,
      shape: 'cube',
      consistency: 'soft',
      colorA: '#E84A63', // Morango Rubi
      colorB: '#E84A63',
      mixRatio: 0,
      swirlSeed: 1.1,
      cutGeneration: 0,
    },
    {
      id: makeId(),
      x: 0.05,
      y: TRAY_SURFACE_Y,
      z: -0.42,
      width: 0.8,
      height: 0.66,
      depth: 0.8,
      rotationY: -0.18,
      shape: 'dome',
      consistency: 'elastic',
      colorA: '#F38B2A', // Tangerina Solar
      colorB: '#F38B2A',
      mixRatio: 0,
      swirlSeed: 2.3,
      cutGeneration: 0,
    },
    {
      id: makeId(),
      x: 1.06,
      y: TRAY_SURFACE_Y,
      z: -0.26,
      width: 0.72,
      height: 0.58,
      depth: 0.72,
      rotationY: 0.25,
      shape: 'cushion',
      consistency: 'firm',
      colorA: '#48C27E', // Limão Menta
      colorB: '#48C27E',
      mixRatio: 0,
      swirlSeed: 3.7,
      cutGeneration: 0,
    },
    {
      id: makeId(),
      x: -0.52,
      y: TRAY_SURFACE_Y,
      z: 0.54,
      width: 0.66,
      height: 0.54,
      depth: 0.66,
      rotationY: -0.12,
      shape: 'cushion',
      consistency: 'elastic',
      colorA: '#4A8FE7', // Mirtilo Celeste
      colorB: '#4A8FE7',
      mixRatio: 0,
      swirlSeed: 4.5,
      cutGeneration: 0,
    },
    {
      id: makeId(),
      x: 0.54,
      y: TRAY_SURFACE_Y,
      z: 0.52,
      width: 0.68,
      height: 0.54,
      depth: 0.68,
      rotationY: 0.2,
      shape: 'cube',
      consistency: 'soft',
      colorA: '#9A63D9', // Lavanda Uva
      colorB: '#9A63D9',
      mixRatio: 0,
      swirlSeed: 5.2,
      cutGeneration: 0,
    },
    {
      id: makeId(),
      x: -1.02,
      y: TRAY_SURFACE_Y + 0.69,
      z: -0.34,
      width: 0.52,
      height: 0.44,
      depth: 0.52,
      rotationY: -0.22,
      shape: 'cube',
      consistency: 'elastic',
      colorA: '#F4A261', // Pêssego Mel stacked playfully on strawberry
      colorB: '#F4A261',
      mixRatio: 0,
      swirlSeed: 6.4,
      cutGeneration: 0,
    },
  ];
}

export class JellyManager {
  public readonly group = new THREE.Group();
  public entities: JellyEntity[] = [];

  private undoStack: JellyBlockData[][] = [];
  private causticGeo: THREE.PlaneGeometry;
  private sunDir = new THREE.Vector3(-0.7, 0.65, 0.3).normalize();
  private sunColor = new THREE.Color('#FFF3DA');
  private lightIntensity = 1.0;

  private tmpColorA = new THREE.Color();
  private tmpColorB = new THREE.Color();
  private tmpVec = new THREE.Vector3();

  constructor(
    private causticTexture: THREE.Texture,
    private dustTexture: THREE.Texture,
  ) {
    this.causticGeo = new THREE.PlaneGeometry(1, 1);
    this.causticGeo.rotateX(-Math.PI / 2);
  }

  public get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public get count(): number {
    return this.entities.length;
  }

  public pushUndoSnapshot(): void {
    const snap = this.entities.map((e) => ({
      ...e.data,
      x: e.pos.x,
      y: e.pos.y,
      z: e.pos.z,
      rotationY: e.group.rotation.y,
    }));
    this.undoStack.push(snap);
    if (this.undoStack.length > MAX_UNDO) {
      this.undoStack.shift();
    }
  }

  public undo(): boolean {
    const snap = this.undoStack.pop();
    if (!snap) return false;
    this.loadSnapshot(snap, true);
    return true;
  }

  public resetToInitial(): void {
    this.undoStack = [];
    this.loadSnapshot(createInitialCuratedJellies(), true);
  }

  public loadSnapshot(items: JellyBlockData[], withGentleWobble = false): void {
    this.clearAll();
    for (const item of items) {
      const entity = this.spawnFromData(item);
      if (withGentleWobble) {
        entity.squashVel = -1.3;
        entity.shearVelX = (Math.random() - 0.5) * 0.55;
        entity.rippleAmp = 0.04;
      }
    }
  }

  public spawnNew(
    flavorId: string,
    consistency: JellyConsistency,
    shape: JellyShape,
    size: JellySize,
  ): JellyEntity | null {
    if (this.entities.length >= MAX_JELLIES) {
      return null;
    }
    this.pushUndoSnapshot();

    const flavor = JELLY_FLAVORS.find((f) => f.id === flavorId) || JELLY_FLAVORS[0];
    const dims = SIZE_DIMS[size];

    // Pick a cozy open spot on the tray (or gentle drop above center)
    let sx = (Math.random() - 0.5) * 2.1;
    let sz = (Math.random() - 0.5) * 1.3;
    for (let attempt = 0; attempt < 12; attempt++) {
      const cx = (Math.random() - 0.5) * 2.4;
      const cz = (Math.random() - 0.5) * 1.5;
      let crowded = false;
      for (const e of this.entities) {
        if (Math.hypot(e.pos.x - cx, e.pos.z - cz) < (e.data.width + dims.w) * 0.55) {
          crowded = true;
          break;
        }
      }
      if (!crowded) {
        sx = cx;
        sz = cz;
        break;
      }
    }

    const data: JellyBlockData = {
      id: makeId(),
      x: sx,
      y: TRAY_SURFACE_Y + 0.95,
      z: sz,
      width: dims.w,
      height: dims.h,
      depth: dims.d,
      rotationY: (Math.random() - 0.5) * 0.6,
      shape,
      consistency,
      colorA: flavor.hex,
      colorB: flavor.hex,
      mixRatio: 0,
      swirlSeed: Math.random() * 10,
      cutGeneration: 0,
    };

    const ent = this.spawnFromData(data);
    ent.wasAirborne = true;
    ent.squash = -0.18;
    ent.rippleAmp = 0.06;
    return ent;
  }

  public spawnFromData(data: JellyBlockData): JellyEntity {
    const geometry = createJellyGeometry(data.shape, data.width, data.height, data.depth);
    const sizeVec = new THREE.Vector3(data.width, data.height, data.depth);

    const matBundle = createJellyMaterial({
      colorA: data.colorA,
      colorB: data.colorB,
      mixRatio: data.mixRatio,
      swirlSeed: data.swirlSeed,
      consistency: data.consistency,
      size: sizeVec,
      sunDir: this.sunDir,
      sunColor: this.sunColor,
      lightIntensity: this.lightIntensity,
    });

    const group = new THREE.Group();
    group.position.set(data.x, data.y, data.z);
    group.rotation.y = data.rotationY;

    const mesh = new THREE.Mesh(geometry, matBundle.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.jellyId = data.id;
    mesh.layers.enable(1); // Interactive picking layer
    group.add(mesh);

    // Tiny suspended internal air bubbles inside the translucent gelatin
    const bubbleCount = 14;
    const bPos = new Float32Array(bubbleCount * 3);
    for (let i = 0; i < bubbleCount; i++) {
      bPos[i * 3] = (Math.random() - 0.5) * data.width * 0.55;
      bPos[i * 3 + 1] = data.height * (0.18 + Math.random() * 0.62);
      bPos[i * 3 + 2] = (Math.random() - 0.5) * data.depth * 0.55;
    }
    const bubbleGeo = new THREE.BufferGeometry();
    bubbleGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
    const bubbleMat = new THREE.PointsMaterial({
      color: '#FFFFFF',
      map: this.dustTexture,
      size: 0.042,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const bubbleMesh = new THREE.Points(bubbleGeo, bubbleMat);
    bubbleMesh.userData.noAO = true;
    group.add(bubbleMesh);

    // Responsive colored caustic light pool projected onto the tray surface beneath the jelly
    this.tmpColorA.set(data.colorA);
    this.tmpColorB.set(data.colorB);
    const causticColor = this.tmpColorA.clone().lerp(this.tmpColorB, data.mixRatio * 0.5);
    const causticMat = new THREE.MeshBasicMaterial({
      color: causticColor,
      map: this.causticTexture,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const causticMesh = new THREE.Mesh(this.causticGeo, causticMat);
    causticMesh.position.set(data.x, TRAY_SURFACE_Y + 0.004, data.z);
    causticMesh.scale.set(data.width * 1.45, 1, data.depth * 1.45);
    causticMesh.userData.noAO = true;
    causticMesh.renderOrder = 1;
    this.group.add(causticMesh);

    this.group.add(group);

    const entity: JellyEntity = {
      data: { ...data },
      group,
      mesh,
      geometry,
      matBundle,
      causticMesh,
      causticMat,
      bubbleMesh,
      bubbleGeo,
      bubbleMat,
      pos: new THREE.Vector3(data.x, data.y, data.z),
      vel: new THREE.Vector3(),
      squash: 0,
      squashVel: 0,
      shearX: 0,
      shearZ: 0,
      shearVelX: 0,
      shearVelZ: 0,
      ripplePhase: 0,
      rippleAmp: 0,
      dentLocal: new THREE.Vector3(0, data.height * 0.5, 0),
      dentStrength: 0,
      dentTarget: 0,
      hoverTarget: 0,
      selectedTarget: 0,
      isGrabbed: false,
      wasAirborne: false,
      restedOnJellyId: null,
    };

    this.entities.push(entity);
    return entity;
  }

  public getPickableMeshes(): THREE.Object3D[] {
    return this.entities.map((e) => e.mesh);
  }

  public findById(id: string): JellyEntity | undefined {
    return this.entities.find((e) => e.data.id === id);
  }

  public findByMesh(obj: THREE.Object3D): JellyEntity | undefined {
    const id = obj.userData.jellyId;
    if (!id) return undefined;
    return this.findById(id);
  }

  public setLightingUniforms(sunDir: THREE.Vector3, sunColor: THREE.Color, lightIntensity: number): void {
    this.sunDir.copy(sunDir).normalize();
    this.sunColor.copy(sunColor);
    this.lightIntensity = lightIntensity;
    for (const e of this.entities) {
      e.matBundle.uniforms.uSunDir.value.copy(this.sunDir);
      e.matBundle.uniforms.uSunColor.value.copy(this.sunColor);
      e.matBundle.uniforms.uLightIntensity.value = lightIntensity;
    }
  }

  public applySqueeze(entity: JellyEntity, worldHitPoint: THREE.Vector3, continuous: boolean): void {
    const meta = CONSISTENCY_META[entity.data.consistency];
    const localHit = entity.group.worldToLocal(worldHitPoint.clone());
    localHit.y = THREE.MathUtils.clamp(localHit.y, 0.05, entity.data.height);
    entity.dentLocal.lerp(localHit, continuous ? 0.45 : 1.0);
    entity.dentTarget = 0.85 * meta.squishFactor;

    if (!continuous) {
      entity.squashVel += 3.8 * meta.squishFactor;
      entity.rippleAmp = Math.min(0.14, entity.rippleAmp + 0.085);
      entity.shearVelX += (Math.random() - 0.5) * 1.1;
      entity.shearVelZ += (Math.random() - 0.5) * 1.1;
    } else {
      entity.squash = THREE.MathUtils.lerp(entity.squash, 0.32 * meta.squishFactor, 0.22);
      entity.rippleAmp = Math.max(entity.rippleAmp, 0.04);
    }

    // Transmit subtle sympathy squish to any supporting jelly underneath
    if (entity.restedOnJellyId) {
      const below = this.findById(entity.restedOnJellyId);
      if (below) {
        below.squashVel += 1.4;
      }
    }
  }

  public releaseSqueeze(entity: JellyEntity): void {
    entity.dentTarget = 0;
    const meta = CONSISTENCY_META[entity.data.consistency];
    entity.squashVel -= 2.8 * meta.squishFactor;
    entity.rippleAmp = Math.min(0.14, entity.rippleAmp + 0.06);
  }

  public applyFlickImpulse(entity: JellyEntity, dirX: number, dirZ: number, strength = 1.0): void {
    const meta = CONSISTENCY_META[entity.data.consistency];
    entity.shearVelX += dirX * 2.4 * strength * meta.squishFactor;
    entity.shearVelZ += dirZ * 2.4 * strength * meta.squishFactor;
    entity.squashVel += 1.4 * strength;
    entity.rippleAmp = Math.min(0.15, entity.rippleAmp + 0.09);
  }

  public triggerTrayShake(dirX = 1, dirZ = 0.4): void {
    const len = Math.hypot(dirX, dirZ) || 1;
    const nx = dirX / len;
    const nz = dirZ / len;
    for (const e of this.entities) {
      const meta = CONSISTENCY_META[e.data.consistency];
      const phaseDelay = 0.75 + Math.sin(e.pos.x * 2.1 + e.pos.z * 1.7) * 0.28;
      e.shearVelX += nx * 3.1 * meta.squishFactor * phaseDelay;
      e.shearVelZ += nz * 3.1 * meta.squishFactor * phaseDelay;
      e.squashVel += (1.2 + Math.random() * 0.8) * meta.squishFactor;
      e.rippleAmp = Math.min(0.16, e.rippleAmp + 0.1);
      // Small playful hop on very elastic jellies
      if (e.data.consistency === 'elastic' && !e.isGrabbed) {
        e.vel.y = Math.max(e.vel.y, 1.15);
        e.wasAirborne = true;
      }
    }
  }

  public sliceJelly(
    entity: JellyEntity,
    worldStart: THREE.Vector3,
    worldEnd: THREE.Vector3,
  ): { pieces: [JellyEntity, JellyEntity]; center: THREE.Vector3; color: string } | null {
    if (this.entities.length >= MAX_JELLIES) return null;

    // Convert swipe direction into jelly local XZ plane to choose the cleanest cut axis
    const swipeWorld = worldEnd.clone().sub(worldStart);
    swipeWorld.y = 0;
    if (swipeWorld.lengthSq() < 0.004) {
      swipeWorld.set(0, 0, 1);
    }
    const rotInv = -entity.group.rotation.y;
    const cosR = Math.cos(rotInv);
    const sinR = Math.sin(rotInv);
    const localDx = swipeWorld.x * cosR - swipeWorld.z * sinR;
    const localDz = swipeWorld.x * sinR + swipeWorld.z * cosR;

    // Cut perpendicular to the larger side or along the user's swipe
    let splitAlongX = Math.abs(localDz) >= Math.abs(localDx);
    const minSliceDim = 0.34;

    if (splitAlongX && entity.data.width < minSliceDim * 1.65) {
      if (entity.data.depth >= minSliceDim * 1.65) {
        splitAlongX = false;
      } else {
        return null; // Too small to cut cleanly further
      }
    }
    if (!splitAlongX && entity.data.depth < minSliceDim * 1.65) {
      if (entity.data.width >= minSliceDim * 1.65) {
        splitAlongX = true;
      } else {
        return null;
      }
    }

    this.pushUndoSnapshot();

    const orig = entity.data;
    const origPos = entity.pos.clone();
    const origRotY = entity.group.rotation.y;

    const w1 = splitAlongX ? orig.width * 0.48 : orig.width;
    const d1 = splitAlongX ? orig.depth : orig.depth * 0.48;
    const shape1: JellyShape = orig.shape === 'dome' ? 'cushion' : orig.shape;

    const offsetLocal = splitAlongX
      ? new THREE.Vector3(orig.width * 0.27, 0, 0)
      : new THREE.Vector3(0, 0, orig.depth * 0.27);
    const offsetWorld = offsetLocal.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), origRotY);

    const posA = origPos.clone().sub(offsetWorld);
    const posB = origPos.clone().add(offsetWorld);

    const dataA: JellyBlockData = {
      ...orig,
      id: makeId(),
      x: posA.x,
      y: posA.y + 0.04,
      z: posA.z,
      width: w1,
      depth: d1,
      rotationY: origRotY,
      shape: shape1,
      cutGeneration: orig.cutGeneration + 1,
    };

    const dataB: JellyBlockData = {
      ...orig,
      id: makeId(),
      x: posB.x,
      y: posB.y + 0.04,
      z: posB.z,
      width: w1,
      depth: d1,
      rotationY: origRotY,
      shape: shape1,
      swirlSeed: orig.swirlSeed + 0.65,
      cutGeneration: orig.cutGeneration + 1,
    };

    const colorOut = orig.colorA;
    this.removeEntity(entity);

    const pieceA = this.spawnFromData(dataA);
    const pieceB = this.spawnFromData(dataB);

    const pushDir = offsetWorld.clone().normalize();
    pieceA.vel.copy(pushDir).multiplyScalar(-0.95);
    pieceA.vel.y = 1.05;
    pieceA.shearVelX = -pushDir.x * 2.2;
    pieceA.shearVelZ = -pushDir.z * 2.2;
    pieceA.squashVel = -2.2;
    pieceA.rippleAmp = 0.12;
    pieceA.wasAirborne = true;

    pieceB.vel.copy(pushDir).multiplyScalar(0.95);
    pieceB.vel.y = 1.05;
    pieceB.shearVelX = pushDir.x * 2.2;
    pieceB.shearVelZ = pushDir.z * 2.2;
    pieceB.squashVel = -2.2;
    pieceB.rippleAmp = 0.12;
    pieceB.wasAirborne = true;

    return { pieces: [pieceA, pieceB], center: origPos.add(new THREE.Vector3(0, orig.height * 0.5, 0)), color: colorOut };
  }

  public mixJellies(
    source: JellyEntity,
    target: JellyEntity,
  ): { merged: JellyEntity; center: THREE.Vector3; blendedHex: string } {
    this.pushUndoSnapshot();

    const volA = source.data.width * source.data.height * source.data.depth;
    const volB = target.data.width * target.data.height * target.data.depth;
    const totalVol = Math.min(0.86, volA + volB);
    const side = Math.min(1.06, Math.max(0.56, Math.cbrt(totalVol * 1.18)));
    const h = Math.min(0.84, Math.max(0.46, totalVol / (side * side)));

    // Compute perceptual blended primary & marbled secondary hue
    const colSrc = new THREE.Color(source.data.colorA).lerp(
      new THREE.Color(source.data.colorB),
      source.data.mixRatio * 0.45,
    );
    const colTgt = new THREE.Color(target.data.colorA).lerp(
      new THREE.Color(target.data.colorB),
      target.data.mixRatio * 0.45,
    );
    const colMid = colSrc.clone().lerp(colTgt, 0.5);

    // Consistency averages toward elastic when mixing two different consistencies
    const nextConsistency: JellyConsistency =
      source.data.consistency === target.data.consistency ? source.data.consistency : 'elastic';

    const mergePos = target.pos.clone().lerp(source.pos, 0.25);
    mergePos.y = Math.max(TRAY_SURFACE_Y, target.pos.y);

    const newData: JellyBlockData = {
      id: makeId(),
      x: mergePos.x,
      y: mergePos.y + 0.05,
      z: mergePos.z,
      width: side,
      height: h,
      depth: side,
      rotationY: target.group.rotation.y,
      shape: target.data.shape === 'dome' || source.data.shape === 'dome' ? 'dome' : 'cushion',
      consistency: nextConsistency,
      colorA: `#${colSrc.getHexString()}`,
      colorB: `#${colTgt.getHexString()}`,
      mixRatio: 0.88,
      swirlSeed: Math.random() * 12,
      cutGeneration: 0,
    };

    this.removeEntity(source);
    this.removeEntity(target);

    const merged = this.spawnFromData(newData);
    merged.squash = 0.24;
    merged.squashVel = -3.4;
    merged.rippleAmp = 0.15;
    merged.vel.y = 1.25;
    merged.wasAirborne = true;

    return {
      merged,
      center: mergePos.clone().add(new THREE.Vector3(0, h * 0.5, 0)),
      blendedHex: `#${colMid.getHexString()}`,
    };
  }

  public findClosestMixPartner(source: JellyEntity, maxDist = 0.92): JellyEntity | null {
    let best: JellyEntity | null = null;
    let bestD = Infinity;
    for (const other of this.entities) {
      if (other === source) continue;
      const dist = Math.hypot(other.pos.x - source.pos.x, other.pos.z - source.pos.z);
      const reach = (source.data.width + other.data.width) * 0.62;
      if (dist < Math.min(maxDist, reach) && dist < bestD) {
        bestD = dist;
        best = other;
      }
    }
    return best;
  }

  public removeEntity(entity: JellyEntity): void {
    const idx = this.entities.indexOf(entity);
    if (idx !== -1) this.entities.splice(idx, 1);
    this.group.remove(entity.group);
    this.group.remove(entity.causticMesh);
    entity.geometry.dispose();
    entity.matBundle.dispose();
    entity.causticMat.dispose();
    entity.bubbleGeo.dispose();
    entity.bubbleMat.dispose();
  }

  public clearAll(): void {
    while (this.entities.length > 0) {
      this.removeEntity(this.entities[this.entities.length - 1]);
    }
  }

  /**
   * Advances soft-body spring oscillators, gravity, stacking, tray collisions, and shader uniforms.
   * Returns `{ landed: Array<{ entity, onJelly }>, anyActiveMotion: boolean }`.
   */
  public update(
    dt: number,
    elapsed: number,
    reducedMotion: boolean,
  ): { landed: Array<{ entity: JellyEntity; onJelly: boolean }>; anyActiveMotion: boolean } {
    const step = Math.min(dt, 1 / 30);
    const motionMult = reducedMotion ? 0.45 : 1.0;
    const landed: Array<{ entity: JellyEntity; onJelly: boolean }> = [];
    let anyActiveMotion = false;

    // Sort bottom-to-top so lower supporting jellies settle before upper stacked ones
    const sorted = [...this.entities].sort((a, b) => a.pos.y - b.pos.y);

    for (const e of sorted) {
      const meta = CONSISTENCY_META[e.data.consistency];

      if (!e.isGrabbed) {
        // Gravity
        e.vel.y -= 13.5 * step;
        e.pos.addScaledVector(e.vel, step);

        // Compute dynamic floor height: tray surface OR top of any supporting jelly underneath
        let supportY = TRAY_SURFACE_Y;
        let supportEntity: JellyEntity | null = null;

        for (const other of sorted) {
          if (other === e || other.isGrabbed) continue;
          const overlapX = (e.data.width + other.data.width) * 0.42 - Math.abs(e.pos.x - other.pos.x);
          const overlapZ = (e.data.depth + other.data.depth) * 0.42 - Math.abs(e.pos.z - other.pos.z);
          if (overlapX > 0 && overlapZ > 0) {
            const otherSquashedH = other.data.height * Math.max(0.5, 1 - other.squash);
            const otherTop = other.pos.y + otherSquashedH - 0.015;
            // Only treat as support if this jelly's base is near or above the upper half of `other`
            if (e.pos.y >= other.pos.y + other.data.height * 0.45 && otherTop > supportY) {
              supportY = otherTop;
              supportEntity = other;
            }
          }
        }

        if (e.pos.y <= supportY) {
          const impactSpeed = -e.vel.y;
          e.pos.y = supportY;
          e.restedOnJellyId = supportEntity ? supportEntity.data.id : null;

          if (impactSpeed > 0.65) {
            const squishImpulse = Math.min(5.2, impactSpeed * 0.92 * meta.squishFactor);
            e.squashVel += squishImpulse;
            e.rippleAmp = Math.min(0.15, e.rippleAmp + Math.min(0.11, impactSpeed * 0.025));
            e.shearVelX += (e.vel.x * 0.65 + (Math.random() - 0.5) * 0.4) * meta.squishFactor;
            e.shearVelZ += (e.vel.z * 0.65 + (Math.random() - 0.5) * 0.4) * meta.squishFactor;

            // Coupled stack compression: squish the jelly underneath too!
            if (supportEntity) {
              const supMeta = CONSISTENCY_META[supportEntity.data.consistency];
              supportEntity.squashVel += squishImpulse * 0.72 * supMeta.squishFactor;
              supportEntity.shearVelX += e.vel.x * 0.45;
              supportEntity.shearVelZ += e.vel.z * 0.45;
              supportEntity.rippleAmp = Math.min(0.13, supportEntity.rippleAmp + 0.06);
            }

            if (e.wasAirborne) {
              landed.push({ entity: e, onJelly: Boolean(supportEntity) });
              e.wasAirborne = false;
            }

            // Gentle elastic mini-bounce if falling from high
            if (impactSpeed > 2.6 && meta.bounciness > 0.35 && !reducedMotion) {
              e.vel.y = impactSpeed * meta.bounciness * 0.34;
            } else {
              e.vel.y = 0;
            }
          } else {
            e.vel.y = 0;
            e.wasAirborne = false;
          }

          // Smooth dampened surface friction on glazed ceramic or jelly top
          const drag = Math.exp(-9.5 * step);
          e.vel.x *= drag;
          e.vel.z *= drag;
        } else {
          e.restedOnJellyId = null;
          e.wasAirborne = true;
        }

        // Soft horizontal tray boundary containment with playful elastic bounce
        const maxX = TRAY_HALF_W - e.data.width * 0.52;
        const maxZ = TRAY_HALF_D - e.data.depth * 0.52;
        if (e.pos.x < -maxX) {
          e.pos.x = -maxX;
          e.vel.x = Math.abs(e.vel.x) * 0.45;
          e.shearVelX -= 1.5;
        } else if (e.pos.x > maxX) {
          e.pos.x = maxX;
          e.vel.x = -Math.abs(e.vel.x) * 0.45;
          e.shearVelX += 1.5;
        }
        if (e.pos.z < -maxZ) {
          e.pos.z = -maxZ;
          e.vel.z = Math.abs(e.vel.z) * 0.45;
          e.shearVelZ -= 1.5;
        } else if (e.pos.z > maxZ) {
          e.pos.z = maxZ;
          e.vel.z = -Math.abs(e.vel.z) * 0.45;
          e.shearVelZ += 1.5;
        }
      }

      // Soft horizontal jelly-to-jelly push apart when on the same vertical level
      if (!e.isGrabbed) {
        for (const other of sorted) {
          if (other === e || other.isGrabbed) continue;
          const vertGap = Math.abs(e.pos.y - other.pos.y);
          if (vertGap < Math.min(e.data.height, other.data.height) * 0.55) {
            const dx = e.pos.x - other.pos.x;
            const dz = e.pos.z - other.pos.z;
            const minSep = (e.data.width + other.data.width) * 0.47;
            const dist = Math.hypot(dx, dz);
            if (dist < minSep && dist > 0.001) {
              const push = (minSep - dist) * 0.35;
              const nx = dx / dist;
              const nz = dz / dist;
              e.pos.x += nx * push;
              e.pos.z += nz * push;
              other.pos.x -= nx * push;
              other.pos.z -= nz * push;
              e.shearVelX += nx * push * 4.5;
              e.shearVelZ += nz * push * 4.5;
              other.shearVelX -= nx * push * 4.5;
              other.shearVelZ -= nz * push * 4.5;
            }
          }
        }
      }

      // --- Second-Order Elastic Spring Oscillators (Squash & Shear) ---
      const squashAcc = -meta.stiffness * e.squash - meta.damping * e.squashVel;
      e.squashVel += squashAcc * step;
      e.squash += e.squashVel * step;
      e.squash = THREE.MathUtils.clamp(e.squash, -0.38, 0.48);

      const shearAccX = -meta.shearStiffness * e.shearX - meta.shearDamping * e.shearVelX;
      const shearAccZ = -meta.shearStiffness * e.shearZ - meta.shearDamping * e.shearVelZ;
      e.shearVelX += shearAccX * step;
      e.shearVelZ += shearAccZ * step;
      e.shearX = THREE.MathUtils.clamp(e.shearX + e.shearVelX * step, -0.34, 0.34);
      e.shearZ = THREE.MathUtils.clamp(e.shearZ + e.shearVelZ * step, -0.34, 0.34);

      e.ripplePhase += step * 16.0;
      e.rippleAmp *= Math.exp(-3.4 * step);

      e.dentStrength = THREE.MathUtils.damp(e.dentStrength, e.dentTarget, 11, step);

      // Update transforms & shader uniforms
      e.group.position.copy(e.pos);
      // Higher jellies render after lower jellies for clean translucent stacking
      e.mesh.renderOrder = 2 + Math.round(e.pos.y * 4);

      const u = e.matBundle.uniforms;
      u.uTime.value = elapsed;
      u.uSquash.value = e.squash * motionMult;
      u.uShear.value.set(e.shearX * motionMult, e.shearZ * motionMult);
      u.uRipplePhase.value = e.ripplePhase;
      u.uRippleAmp.value = e.rippleAmp * motionMult;
      u.uDentPos.value.copy(e.dentLocal);
      u.uDentStrength.value = e.dentStrength;
      u.uHoverGlow.value = THREE.MathUtils.damp(u.uHoverGlow.value, e.hoverTarget, 10, step);
      u.uSelectedGlow.value = THREE.MathUtils.damp(u.uSelectedGlow.value, e.selectedTarget, 10, step);

      // Sync internal floating micro-bubbles with jelly squash/shear
      const sy = THREE.MathUtils.clamp(1 - e.squash * motionMult, 0.5, 1.45);
      e.bubbleMesh.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
      e.bubbleMesh.position.set(e.shearX * 0.45 * motionMult, 0, e.shearZ * 0.45 * motionMult);

      // Sync responsive colored caustic pool on the tray underneath
      const heightAboveTray = Math.max(0, e.pos.y - TRAY_SURFACE_Y);
      const sunOffsetX = -this.sunDir.x * (e.data.height * 0.38 + heightAboveTray * 0.55);
      const sunOffsetZ = -this.sunDir.z * (e.data.height * 0.38 + heightAboveTray * 0.55);
      e.causticMesh.position.set(
        THREE.MathUtils.clamp(e.pos.x + sunOffsetX + e.shearX * 0.35, -TRAY_HALF_W + 0.1, TRAY_HALF_W - 0.1),
        TRAY_SURFACE_Y + 0.004,
        THREE.MathUtils.clamp(e.pos.z + sunOffsetZ + e.shearZ * 0.35, -TRAY_HALF_D + 0.1, TRAY_HALF_D - 0.1),
      );
      const cScale = (1 + e.squash * 0.45 + heightAboveTray * 0.25);
      e.causticMesh.scale.set(e.data.width * 1.48 * cScale, 1, e.data.depth * 1.48 * cScale);
      e.causticMat.opacity =
        THREE.MathUtils.clamp(0.46 - heightAboveTray * 0.18 + e.rippleAmp * 0.9, 0.12, 0.62) *
        this.lightIntensity;

      const energy =
        e.vel.lengthSq() +
        Math.abs(e.squash) +
        Math.abs(e.squashVel) +
        Math.abs(e.shearX) +
        Math.abs(e.shearZ) +
        e.dentStrength;
      if (energy > 0.004 || e.isGrabbed) {
        anyActiveMotion = true;
      }
    }

    return { landed, anyActiveMotion };
  }

  public dispose(): void {
    this.clearAll();
    this.causticGeo.dispose();
  }
}
