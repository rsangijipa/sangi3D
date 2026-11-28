import RAPIER from '@dimforge/rapier3d-compat'
import * as T from 'three'

export const receiverPositions = [-1.5, 1.5]
export const START = { x: 0, y: 2.85, z: -1.72 }
export const TIMESTEP = 1 / 60
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z)

export type Cuboid = { size: T.Vector3; position: T.Vector3; orientation: T.Quaternion }

export function trackGeometry(start: T.Vector3, end: T.Vector3, obstacles: number) {
  const width = .53 - obstacles * .035
  const direction = end.clone().sub(start)
  const orientation = new T.Quaternion().setFromUnitVectors(V(0, 0, 1), direction.clone().normalize())
  const center = start.clone().add(end).multiplyScalar(.5)
  const length = direction.length()
  const rails = [-width / 2 - .015, width / 2 + .015].map((x) => {
    const position = center.clone().add(V(x, .12, 0).applyQuaternion(orientation))
    return { size: V(.05, .26, length + .08), position, orientation } as Cuboid
  })
  return { width, center, length, orientation, plank: { size: V(width, .075, length), position: center, orientation } as Cuboid, rails }
}

export function circuitSegments(route: number) {
  return [
    [V(0, 2.6, -1.8), V(0, 1.85, -.1)],
    [V(0, 1.85, -.1), V(receiverPositions[route], 1.12, 1.72)],
  ] as const
}

export function circuitColliders(route: number, obstacles: number): Cuboid[] {
  const q = new T.Quaternion()
  const list: Cuboid[] = [{ size: V(6, .1, 5.5), position: V(0, .7, 0), orientation: q }]
  for (const [start, end] of circuitSegments(route)) {
    const g = trackGeometry(start, end, obstacles)
    list.push(g.plank, ...g.rails)
  }
  for (const x of receiverPositions) {
    list.push(
      { size: V(.84, .08, .8), position: V(x, .82, 1.8), orientation: q },
      { size: V(.9, .25, .07), position: V(x, .94, 2.2), orientation: q },
      { size: V(.07, .25, .8), position: V(x - .42, .94, 1.8), orientation: q },
      { size: V(.07, .25, .8), position: V(x + .42, .94, 1.8), orientation: q },
    )
  }
  return list
}

export async function initPhysics() { await RAPIER.init() }

export class CircuitSim {
  world: RAPIER.World
  body: RAPIER.RigidBody
  progress = 0
  constructor(public route: number, public obstacles: number, released: boolean) {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
    this.world.timestep = TIMESTEP
    for (const c of circuitColliders(route, obstacles)) {
      this.world.createCollider(RAPIER.ColliderDesc
        .cuboid(c.size.x / 2, c.size.y / 2, c.size.z / 2)
        .setTranslation(c.position.x, c.position.y, c.position.z)
        .setRotation(c.orientation).setFriction(.18).setRestitution(.15))
    }
    this.body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(START.x, START.y, START.z)
      .setCcdEnabled(true).setLinearDamping(.12).setAngularDamping(.2))
    this.world.createCollider(RAPIER.ColliderDesc.ball(.13).setDensity(2).setFriction(.16).setRestitution(.12), this.body)
    this.body.setBodyType(released ? RAPIER.RigidBodyType.Dynamic : RAPIER.RigidBodyType.Fixed, true)
  }
  /** Um passo fixo. Retorna 0/1 (chegada A/B), 2 (fora do percurso) ou -1 (em curso). */
  step(): number {
    this.world.step()
    const p = this.body.translation()
    const v = this.body.linvel()
    this.progress = Math.max(this.progress, (p.z + 1.72) / 3.52)
    if (p.z > -.05 && Math.abs(p.x) < .1 && p.y < 2.1) {
      this.body.setLinvel({ x: this.route ? 1.1 : -1.1, y: v.y, z: Math.max(.7, v.z) }, true)
    }
    if (p.z > 1.42 && p.y < 1.3) return p.x > 0 ? 1 : 0
    if (p.y < .8 && p.z < 1.4) return 2
    return -1
  }
  free() { this.world.free() }
}

export function simulate(route: number, obstacles: number, maxSteps = 1200) {
  const sim = new CircuitSim(route, obstacles, true)
  const path: number[][] = []
  let result = -1
  for (let i = 0; i < maxSteps && result < 0; i++) {
    result = sim.step()
    const p = sim.body.translation()
    path.push([p.x, p.y, p.z])
  }
  sim.free()
  return { result, steps: path.length, path }
}
