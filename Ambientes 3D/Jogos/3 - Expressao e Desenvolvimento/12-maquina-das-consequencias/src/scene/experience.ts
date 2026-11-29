import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import type { Env, Experience } from '../core/types'
import { atelier } from '../core/environments'
import { box, table, material, sphere, glass, V, cylinder, pick } from '../core/models'
import { currentRoute, recordCircuitResult, routes } from '../game/circuit'
import { circuitComparison } from '../ui/circuit'
import { clear } from './shared'

function receiverMark(route: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const { letter, color } = routes[route]
  ctx.fillStyle = '#24322d'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = color
  ctx.lineWidth = 5
  ctx.strokeRect(5, 5, 374, 118)
  ctx.fillStyle = color
  ctx.beginPath()
  if (route === 0) ctx.arc(108, 64, 24, 0, Math.PI * 2)
  else {
    ctx.moveTo(108, 34)
    ctx.lineTo(138, 64)
    ctx.lineTo(108, 94)
    ctx.lineTo(78, 64)
    ctx.closePath()
  }
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 86px system-ui'
  ctx.textBaseline = 'middle'
  ctx.fillText(letter, 177, 64)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const plate = new T.Mesh(
    new T.PlaneGeometry(.83, .28),
    new T.MeshBasicMaterial({ map, side: T.DoubleSide, toneMapped: false }),
  )
  plate.material.userData.label = true
  plate.position.set(0, .24, .46)
  return plate
}

export async function createExperience(e: Env): Promise<Experience> {
  await RAPIER.init()
  const { ui, store, send } = e
  const root = new T.Group()
  atelier(root, e.config.palette, 'forge')
  table(root, 5.5, 5, .7)
  const parts = new T.Group()
  root.add(parts)
  const wood = material('#b68d55', 'wood')
  const metal = material('#6d7c77', 'metal')
  const marble = sphere(root, .13, glass('#b9d9cf'), 0, 2.85, -1.7)
  pick(marble, 'ball')
  const receiverPositions = [-1.5, 1.5]
  const bins = new T.Group()
  root.add(bins)
  receiverPositions.forEach((x, index) => {
    const bin = new T.Group()
    bins.add(bin)
    bin.position.set(x, .82, 1.8)
    box(bin, .84, .08, .8, wood)
    for (const z of [-.4, .4]) box(bin, .9, .25, .07, wood, 0, .12, z)
    for (const edge of [-.42, .42]) box(bin, .07, .25, .8, wood, edge, .12, 0)
    bin.add(receiverMark(index))
  })
  let obstacles = -1
  let world: RAPIER.World
  let body: RAPIER.RigidBody
  let wasReleased = -1
  let branch = -1
  const comparison = circuitComparison(store)
  let forecast: HTMLButtonElement[] = []

  function fixedBox(size: T.Vector3, position: T.Vector3, orientation = new T.Quaternion()) {
    world.createCollider(RAPIER.ColliderDesc
      .cuboid(size.x / 2, size.y / 2, size.z / 2)
      .setTranslation(position.x, position.y, position.z)
      .setRotation(orientation).setFriction(.18).setRestitution(.15))
  }

  function track(start: T.Vector3, end: T.Vector3, guideColor?: string) {
    const width = .53 - store.state.sceneState.values.obstacles * .035
    const direction = end.clone().sub(start)
    const orientation = new T.Quaternion().setFromUnitVectors(V(0, 0, 1), direction.clone().normalize())
    const center = start.clone().add(end).multiplyScalar(.5)
    const length = direction.length()
    const plank = box(parts, width, .075, length, wood)
    plank.position.copy(center)
    plank.quaternion.copy(orientation)
    fixedBox(V(width, .075, length), center, orientation)
    for (const x of [-width / 2 - .015, width / 2 + .015]) {
      const offset = V(x, .12, 0).applyQuaternion(orientation)
      const rail = box(parts, .05, .26, length + .08, metal)
      rail.position.copy(center).add(offset)
      rail.quaternion.copy(orientation)
      fixedBox(V(.05, .26, length + .08), rail.position, orientation)
    }
    if (guideColor) {
      const guide = new T.Mesh(
        new T.BoxGeometry(.075, .006, length - .09),
        new T.MeshBasicMaterial({ color: guideColor, toneMapped: false }),
      )
      guide.position.copy(center).add(V(0, .043, 0).applyQuaternion(orientation))
      guide.quaternion.copy(orientation)
      parts.add(guide)
    }
    cylinder(parts, .055, .07, Math.max(.1, center.y - .77), metal, center.x, (center.y + .77) / 2, center.z)
  }

  function rebuild() {
    const values = store.state.sceneState.values
    world?.free()
    world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
    world.timestep = 1 / 60
    clear(parts)
    fixedBox(V(6, .1, 5.5), V(0, .7, 0))
    const route = currentRoute(values)
    const destination = receiverPositions[route]
    const color = routes[route].color
    track(V(0, 2.6, -1.8), V(0, 1.85, -.1))
    track(V(0, 1.85, -.1), V(destination, 1.12, 1.72), color)
    const diverter = box(parts, .7, .045, .65, material(color), 0, 1.86, -.1)
    diverter.rotation.y = route ? .65 : -.65
    pick(diverter, 'switch')
    for (const x of receiverPositions) {
      fixedBox(V(.84, .08, .8), V(x, .82, 1.8))
      fixedBox(V(.9, .25, .07), V(x, .94, 2.2))
      fixedBox(V(.07, .25, .8), V(x - .42, .94, 1.8))
      fixedBox(V(.07, .25, .8), V(x + .42, .94, 1.8))
    }
    const sphereBody = RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 2.85, -1.72)
      .setCcdEnabled(true).setLinearDamping(.12).setAngularDamping(.2)
    body = world.createRigidBody(sphereBody)
    world.createCollider(RAPIER.ColliderDesc.ball(.13).setDensity(2).setFriction(.16).setRestitution(.12), body)
    body.setBodyType(values.released ? RAPIER.RigidBodyType.Dynamic : RAPIER.RigidBodyType.Fixed, true)
    wasReleased = values.released
    branch = route
    obstacles = values.obstacles
    for (let index = 0; index < 2 + obstacles * 2; index++) {
      box(parts, .18, .32, .055, material(index % 2 ? '#4e8690' : '#b56546'), destination, 1.03, 1.62 + index * .09, .012)
    }
    const spring: T.Vector3[] = []
    for (let index = 0; index < 90; index++) {
      const angle = index / 90 * Math.PI * 12
      spring.push(V(1.6 + Math.cos(angle) * .1, .78 + index * .003, -1 + Math.sin(angle) * .1))
    }
    parts.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(spring), 120, .012, 8), metal))
  }

  function updateForecastButtons() {
    const values = store.state.sceneState.values
    forecast.forEach((button, index) => {
      button.disabled = Boolean(values.released)
      button.setAttribute('aria-pressed', String(values.prediction === index))
    })
  }

  function sync() {
    const state = store.state.sceneState
    const values = state.values
    if (!world || values.released !== wasReleased || currentRoute(values) !== branch || values.obstacles !== obstacles) rebuild()
    const ball = state.entities[0]
    body.setTranslation({ x: ball.x, y: ball.y, z: ball.z }, true)
    body.setLinvel({ x: values.vx ?? 0, y: values.vy ?? 0, z: values.vz ?? 0 }, true)
    marble.position.set(ball.x, ball.y, ball.z)
    updateForecastButtons()
  }

  function finish(result: number) {
    recordCircuitResult(store.state.sceneState.values, result)
    store.changed()
    if (result === 2) {
      e.notify('A esfera saiu do percurso. Restaure a esfera para testar de novo.')
      return
    }
    e.complete()
  }

  function step() {
    const state = store.state.sceneState
    const values = state.values
    if (!values.released || values.result >= 0) return
    world.step()
    const position = body.translation()
    const velocity = body.linvel()
    Object.assign(state.entities[0], { x: position.x, y: position.y, z: position.z })
    Object.assign(values, { vx: velocity.x, vy: velocity.y, vz: velocity.z })
    marble.position.set(position.x, position.y, position.z)
    marble.quaternion.copy(body.rotation() as T.Quaternion)
    values.progress = Math.max(values.progress, (position.z + 1.72) / 3.52)
    if (position.z > -.05 && Math.abs(position.x) < .1 && position.y < 2.1) {
      body.setLinvel({ x: branch ? 1.1 : -1.1, y: velocity.y, z: Math.max(.7, velocity.z) }, true)
    }
    if (position.z > 1.42 && position.y < 1.3) finish(position.x > 0 ? 1 : 0)
    else if (position.y < .8 && position.z < 1.4) finish(2)
  }

  return {
    root,
    camera: [3.9, 5.3, 7.7],
    target: [0, 1.05, .15],
    sync,
    step,
    summary: () => 'Escolha o desvio, registre a previsão e compare as chegadas.',
    dispose: () => world?.free(),
    tools: [
      {
        id: 'build', label: 'Construir',
        help: 'Edite a bifurcação com a esfera em repouso.',
        draw: () => {
          ui.button('Alternar desvio A / B', () => send({ type: 'switch' }))
          ui.select('Configuração do circuito', e.config.presets, store.state.preset, (preset) => store.reset(preset))
        },
      },
      {
        id: 'predict', label: 'Prever',
        help: 'A previsão fica registrada durante o teste.',
        draw: () => {
          forecast = routes.map(({ letter }, value) =>
            ui.button('Registrar previsão ' + letter, () => send({ type: 'value', id: 'prediction', value })))
          updateForecastButtons()
        },
      },
      {
        id: 'test', label: 'Testar',
        help: 'Acompanhe a esfera até o receptor. Restaure-a para alterar o desvio ou a previsão.',
        draw: () => {
          ui.button('Liberar esfera', () => send({ type: 'release' }), true)
          ui.button('Restaurar esfera', () => send({ type: 'resetBall' }))
        },
      },
      {
        id: 'review', label: 'Rever percurso',
        help: 'Compare a última tentativa de cada desvio.',
        draw: () => {
          ui.body.append(comparison)
          ui.button('Repetir percurso', () => {
            if (send({ type: 'resetBall' })) send({ type: 'release' })
          })
          ui.button('Editar novamente', () => send({ type: 'resetBall' }))
        },
      },
    ],
    pointer: (id, _point, phase) => {
      if (phase === 'start') {
        if (id === 'switch') send({ type: 'switch' })
        if (id === 'ball') send({ type: 'release' })
      }
    },
  }
}
