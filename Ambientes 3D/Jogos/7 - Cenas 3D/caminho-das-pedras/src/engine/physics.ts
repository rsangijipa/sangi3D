import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import { WORKSPACE_BOUNDS } from './config.ts';
import type { SimulationParams, StabilityFeedback } from './types.ts';

export interface PhysicsStoneRecord {
  id: string;
  body: CANNON.Body;
  massKg: number;
  hullVertices: THREE.Vector3[];
  footprintRadius: number;
  isHeld: boolean;
  onImpact?: (intensity: number) => void;
}

const _tmpVec = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _upVec = new THREE.Vector3(0, 1, 0);

export class PhysicsWorldManager {
  public readonly world: CANNON.World;
  public readonly stoneMaterial: CANNON.Material;
  public readonly surfaceMaterial: CANNON.Material;
  private stoneContactMat: CANNON.ContactMaterial;
  private stoneSelfContactMat: CANNON.ContactMaterial;
  private stones = new Map<string, PhysicsStoneRecord>();
  private accumulator = 0;
  private readonly fixedTimeStep = 1 / 120;
  private readonly maxSubSteps = 4;

  constructor(initialParams: SimulationParams) {
    this.world = new CANNON.World();
    this.world.gravity.set(0, -initialParams.gravity, 0);
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = true;

    const solver = new CANNON.GSSolver();
    solver.iterations = 14;
    solver.tolerance = 0.0005;
    this.world.solver = solver;

    this.stoneMaterial = new CANNON.Material('stone');
    this.surfaceMaterial = new CANNON.Material('surface');

    this.stoneContactMat = new CANNON.ContactMaterial(
      this.stoneMaterial,
      this.surfaceMaterial,
      {
        friction: initialParams.friction,
        restitution: initialParams.restitution,
        contactEquationStiffness: 1e7,
        contactEquationRelaxation: 3,
      },
    );

    this.stoneSelfContactMat = new CANNON.ContactMaterial(
      this.stoneMaterial,
      this.stoneMaterial,
      {
        friction: initialParams.friction * 0.96,
        restitution: initialParams.restitution,
        contactEquationStiffness: 1e7,
        contactEquationRelaxation: 3,
      },
    );

    this.world.addContactMaterial(this.stoneContactMat);
    this.world.addContactMaterial(this.stoneSelfContactMat);

    this.buildStaticColliders();
  }

  private buildStaticColliders(): void {
    // Ground sand plane (Y = 0)
    const groundBody = new CANNON.Body({
      mass: 0,
      material: this.surfaceMaterial,
    });
    groundBody.addShape(new CANNON.Plane());
    groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    groundBody.position.set(0, 0, 0);
    this.world.addBody(groundBody);

    // Balancing Plinth top slab (center [0, 0, 0], top at Y = 0.16)
    const plinthBody = new CANNON.Body({
      mass: 0,
      material: this.surfaceMaterial,
      position: new CANNON.Vec3(
        WORKSPACE_BOUNDS.plinthCenter[0],
        0.08,
        WORKSPACE_BOUNDS.plinthCenter[2],
      ),
    });
    plinthBody.addShape(
      new CANNON.Cylinder(
        WORKSPACE_BOUNDS.plinthRadius,
        WORKSPACE_BOUNDS.plinthRadius * 1.04,
        0.16,
        24,
      ),
    );
    this.world.addBody(plinthBody);

    // Shore Supply Tray top (center [-2.55, 0.07, 0.25], top at Y = 0.14)
    const shoreBody = new CANNON.Body({
      mass: 0,
      material: this.surfaceMaterial,
      position: new CANNON.Vec3(
        WORKSPACE_BOUNDS.shoreCenter[0],
        0.07,
        WORKSPACE_BOUNDS.shoreCenter[2],
      ),
    });
    shoreBody.addShape(
      new CANNON.Box(
        new CANNON.Vec3(
          WORKSPACE_BOUNDS.shoreSize[0] * 0.5,
          0.07,
          WORKSPACE_BOUNDS.shoreSize[2] * 0.5,
        ),
      ),
    );
    this.world.addBody(shoreBody);

    // Gallery Pedestals (3 static plinths in Gallery zone)
    const galleryPositions: [number, number, number][] = [
      [2.85, 0.24, -0.75],
      [3.55, 0.28, 0.05],
      [2.95, 0.22, 0.85],
    ];
    for (const [gx, gy, gz] of galleryPositions) {
      const pedBody = new CANNON.Body({
        mass: 0,
        material: this.surfaceMaterial,
        position: new CANNON.Vec3(gx, gy * 0.5, gz),
      });
      pedBody.addShape(new CANNON.Box(new CANNON.Vec3(0.36, gy * 0.5, 0.36)));
      this.world.addBody(pedBody);
    }
  }

  public updateParams(params: SimulationParams): void {
    this.world.gravity.set(0, -params.gravity, 0);
    this.stoneContactMat.friction = params.friction;
    this.stoneContactMat.restitution = params.restitution;
    this.stoneSelfContactMat.friction = params.friction * 0.96;
    this.stoneSelfContactMat.restitution = params.restitution;

    // Wake bodies so friction change has immediate physical effect
    for (const rec of this.stones.values()) {
      rec.body.wakeUp();
    }
  }

  public addStone(options: {
    id: string;
    hullVertices: THREE.Vector3[];
    hullFaces: number[][];
    massKg: number;
    footprintRadius: number;
    position: THREE.Vector3;
    quaternion: THREE.Quaternion;
    onImpact?: (intensity: number) => void;
  }): PhysicsStoneRecord {
    const cannonVerts = options.hullVertices.map(
      (v) => new CANNON.Vec3(v.x, v.y, v.z),
    );
    const shape = new CANNON.ConvexPolyhedron({
      vertices: cannonVerts,
      faces: options.hullFaces,
    });

    const body = new CANNON.Body({
      mass: options.massKg,
      material: this.stoneMaterial,
      linearDamping: 0.22,
      angularDamping: 0.34,
      sleepSpeedLimit: 0.045,
      sleepTimeLimit: 0.6,
    });
    body.addShape(shape);
    body.position.set(options.position.x, options.position.y, options.position.z);
    body.quaternion.set(
      options.quaternion.x,
      options.quaternion.y,
      options.quaternion.z,
      options.quaternion.w,
    );

    const record: PhysicsStoneRecord = {
      id: options.id,
      body,
      massKg: options.massKg,
      hullVertices: options.hullVertices,
      footprintRadius: options.footprintRadius,
      isHeld: false,
      onImpact: options.onImpact,
    };

    body.addEventListener('collide', (evt: { contact: CANNON.ContactEquation }) => {
      if (record.isHeld) return;
      const relVel = Math.abs(evt.contact.getImpactVelocityAlongNormal());
      if (relVel > 0.28 && record.onImpact) {
        record.onImpact(Math.min(1, relVel / 3.5));
      }
    });

    this.world.addBody(body);
    this.stones.set(options.id, record);
    return record;
  }

  public removeStone(id: string): void {
    const rec = this.stones.get(id);
    if (!rec) return;
    this.world.removeBody(rec.body);
    this.stones.delete(id);
  }

  public beginHold(id: string): void {
    const rec = this.stones.get(id);
    if (!rec) return;
    rec.isHeld = true;
    rec.body.type = CANNON.Body.KINEMATIC;
    rec.body.mass = 0;
    rec.body.updateMassProperties();
    rec.body.velocity.setZero();
    rec.body.angularVelocity.setZero();
    rec.body.collisionResponse = false;
    rec.body.wakeUp();
  }

  public setHeldTransform(
    id: string,
    position: THREE.Vector3,
    quaternion: THREE.Quaternion,
  ): void {
    const rec = this.stones.get(id);
    if (!rec) return;
    rec.body.position.set(position.x, position.y, position.z);
    rec.body.quaternion.set(quaternion.x, quaternion.y, quaternion.z, quaternion.w);
    rec.body.velocity.setZero();
    rec.body.angularVelocity.setZero();
  }

  public releaseHold(id: string): void {
    const rec = this.stones.get(id);
    if (!rec) return;
    rec.isHeld = false;
    rec.body.type = CANNON.Body.DYNAMIC;
    rec.body.mass = rec.massKg;
    rec.body.updateMassProperties();
    rec.body.velocity.set(0, -0.02, 0);
    rec.body.angularVelocity.setZero();
    rec.body.collisionResponse = true;

    // Wake neighboring stones so stack reacts physically
    for (const other of this.stones.values()) {
      other.body.wakeUp();
    }
  }

  public setStoneTransformDirect(
    id: string,
    position: THREE.Vector3,
    quaternion: THREE.Quaternion,
  ): void {
    const rec = this.stones.get(id);
    if (!rec) return;
    rec.body.position.set(position.x, position.y, position.z);
    rec.body.quaternion.set(quaternion.x, quaternion.y, quaternion.z, quaternion.w);
    rec.body.velocity.setZero();
    rec.body.angularVelocity.setZero();
    rec.body.wakeUp();
  }

  /**
   * Computes lowest local-Y vertex in world orientation so stone bottoms sit cleanly on surfaces.
   */
  public getLowestPointOffset(id: string, quaternion: THREE.Quaternion): number {
    const rec = this.stones.get(id);
    if (!rec) return 0.1;
    let minY = Infinity;
    for (const v of rec.hullVertices) {
      _tmpVec.copy(v).applyQuaternion(quaternion);
      if (_tmpVec.y < minY) minY = _tmpVec.y;
    }
    return -minY;
  }

  /**
   * Evaluates center-of-mass projection against support below for Assistente de Encaixe.
   */
  public evaluateStability(
    id: string,
    position: THREE.Vector3,
    quaternion: THREE.Quaternion,
    supportCenter: THREE.Vector3 | null,
    supportRadius: number,
    supportLabel: string,
  ): StabilityFeedback {
    const rec = this.stones.get(id);
    if (!rec) {
      return {
        active: false,
        comOffsetMeters: 0,
        withinSupport: false,
        tiltDegrees: 0,
        massKg: 0,
        supportLabel: 'Sem apoio',
      };
    }

    _tmpVec.copy(_upVec).applyQuaternion(quaternion).normalize();
    const tiltRad = Math.acos(Math.max(-1, Math.min(1, _tmpVec.y)));
    const tiltDegrees = Math.round(THREE.MathUtils.radToDeg(tiltRad));

    if (!supportCenter) {
      return {
        active: true,
        comOffsetMeters: 0,
        withinSupport: false,
        tiltDegrees,
        massKg: rec.massKg,
        supportLabel: 'Fora da área de apoio',
      };
    }

    const dx = position.x - supportCenter.x;
    const dz = position.z - supportCenter.z;
    const dist = Math.hypot(dx, dz);
    const effectiveRadius = Math.max(0.05, supportRadius * 0.88);

    return {
      active: true,
      comOffsetMeters: Number(dist.toFixed(3)),
      withinSupport: dist <= effectiveRadius && tiltDegrees <= 32,
      tiltDegrees,
      massKg: rec.massKg,
      supportLabel,
    };
  }

  public step(deltaSeconds: number): void {
    const dt = Math.min(deltaSeconds, 0.05);
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= this.fixedTimeStep && steps < this.maxSubSteps) {
      this.world.step(this.fixedTimeStep);
      this.accumulator -= this.fixedTimeStep;
      steps++;
    }

    // Clamp runaway velocities & keep dynamic stones within outer sanctuary perimeter
    for (const rec of this.stones.values()) {
      if (rec.isHeld) continue;
      if (rec.body.position.y < -0.6) {
        rec.body.position.set(-2.55, 0.4, 0.25);
        rec.body.velocity.setZero();
        rec.body.angularVelocity.setZero();
      }
      _tmpQuat.set(
        rec.body.quaternion.x,
        rec.body.quaternion.y,
        rec.body.quaternion.z,
        rec.body.quaternion.w,
      );
      _tmpQuat.normalize();
      rec.body.quaternion.set(_tmpQuat.x, _tmpQuat.y, _tmpQuat.z, _tmpQuat.w);
    }
  }

  public getBodyTransform(
    id: string,
    outPos: THREE.Vector3,
    outQuat: THREE.Quaternion,
  ): boolean {
    const rec = this.stones.get(id);
    if (!rec) return false;
    outPos.set(rec.body.position.x, rec.body.position.y, rec.body.position.z);
    outQuat.set(
      rec.body.quaternion.x,
      rec.body.quaternion.y,
      rec.body.quaternion.z,
      rec.body.quaternion.w,
    );
    return true;
  }

  public isStoneSleeping(id: string): boolean {
    const rec = this.stones.get(id);
    if (!rec) return true;
    return (
      rec.body.sleepState === CANNON.Body.SLEEPING ||
      (rec.body.velocity.lengthSquared() < 0.0008 &&
        rec.body.angularVelocity.lengthSquared() < 0.001)
    );
  }

  public dispose(): void {
    for (const rec of this.stones.values()) {
      this.world.removeBody(rec.body);
    }
    this.stones.clear();
  }
}
