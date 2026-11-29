// Rigid-body physics (Rapier) for tools, jars, lids and furniture.
// Granular materials, liquids, dough and combustion live in their own lightweight
// systems; this world only owns solid objects, per the GDD physics strategy.
import type RAPIER_T from '@dimforge/rapier3d-compat';

// Loaded on demand (≈2 MB chunk) so the first frame does not wait for physics.
let RAPIER: typeof RAPIER_T;

export type Vec3 = [number, number, number];

export interface BodyHandle {
  id: string;
  body: RAPIER_T.RigidBody;
}

/** Furniture as static boxes: [cx, cy, cz, halfX, halfY, halfZ]. Matches the workshop layout. */
const FURNITURE: Array<[string, number, number, number, number, number, number]> = [
  ['floor', 0, -0.05, 0.3, 4, 0.05, 3.2],
  ['bench-top', -0.6, 1.13, 0.45, 1.85, 0.06, 0.9],
  ['rack-table-top', 2.75, 0.98, 0.75, 0.73, 0.06, 1.13],
  ['test-bench-top', -2.9, 0.96, 0.6, 0.63, 0.06, 1.25],
  ['cabinet', 2.35, 1.13, -2.36, 1.25, 1.12, 0.31],
  ['back-wall', 0, 1.4, -2.85, 4, 1.4, 0.07],
];

export class PhysicsWorld {
  world!: RAPIER_T.World;
  ready = false;
  readonly bodies = new Map<string, BodyHandle>();
  private static rapier: typeof RAPIER_T | null = null;

  async init(): Promise<void> {
    if (!PhysicsWorld.rapier) {
      RAPIER = (await import('@dimforge/rapier3d-compat')).default;
      await RAPIER.init();
      PhysicsWorld.rapier = RAPIER;
    }
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = 1 / 60;
    for (const [id, x, y, z, hx, hy, hz] of FURNITURE) this.addStaticBox(id, [x, y, z], [hx, hy, hz]);
    this.ready = true;
  }

  addStaticBox(id: string, pos: Vec3, half: Vec3, friction = 0.8): void {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...pos));
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(...half).setFriction(friction), body);
    this.bodies.set(id, { id, body });
  }

  /** Dynamic cylinder (jars, pots, cones). */
  addCylinder(id: string, pos: Vec3, halfHeight: number, radius: number, density = 1): BodyHandle {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...pos).setCcdEnabled(true));
    this.world.createCollider(RAPIER.ColliderDesc.cylinder(halfHeight, radius).setDensity(density).setFriction(0.7).setRestitution(0.1), body);
    const h = { id, body };
    this.bodies.set(id, h);
    return h;
  }

  /** Kinematic body driven by gameplay/animation (pestle, spatula, hands). */
  addKinematicCapsule(id: string, pos: Vec3, halfHeight: number, radius: number): BodyHandle {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(...pos));
    this.world.createCollider(RAPIER.ColliderDesc.capsule(halfHeight, radius), body);
    const h = { id, body };
    this.bodies.set(id, h);
    return h;
  }

  moveKinematic(id: string, pos: Vec3): void {
    this.bodies.get(id)?.body.setNextKinematicTranslation({ x: pos[0], y: pos[1], z: pos[2] });
  }

  remove(id: string): void {
    const h = this.bodies.get(id);
    if (!h) return;
    this.world.removeRigidBody(h.body);
    this.bodies.delete(id);
  }

  /** Fixed 1/60 s step; call from the game clock, never with a frame delta. */
  step(): void {
    if (this.ready) this.world.step();
  }

  position(id: string): Vec3 | null {
    const b = this.bodies.get(id)?.body;
    if (!b) return null;
    const t = b.translation();
    return [t.x, t.y, t.z];
  }

  stats(): { bodies: number; colliders: number } {
    return { bodies: this.world?.bodies.len() ?? 0, colliders: this.world?.colliders.len() ?? 0 };
  }
}

export const physics = new PhysicsWorld();
