import * as T from 'three'
import type { Env, Experience } from '../core/types'
import { atelier } from '../core/environments'
import { box, table, material, sphere, glass, V, cylinder, pick } from '../core/models'
import { currentRoute, recordCircuitResult, routes } from '../game/circuit'
import { CircuitSim, initPhysics, receiverPositions, trackGeometry, circuitSegments } from '../game/circuitSim'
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
  await initPhysics()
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
  let sim: CircuitSim | undefined
  let wasReleased = -1
  let branch = -1
  const comparison = circuitComparison(store)
  let forecast: HTMLButtonElement[] = []

  function track(start: T.Vector3, end: T.Vector3, guideColor?: string) {
    const g = trackGeometry(start, end, store.state.sceneState.values.obstacles)
    const plank = box(parts, g.width, .075, g.length, wood)
    plank.position.copy(g.center)
    plank.quaternion.copy(g.orientation)
    for (const r of g.rails) {
      const rail = box(parts, .05, .26, g.length + .08, metal)
      rail.position.copy(r.position)
      rail.quaternion.copy(g.orientation)
    }
    if (guideColor) {
      const guide = new T.Mesh(
        new T.BoxGeometry(.075, .006, g.length - .09),
        new T.MeshBasicMaterial({ color: guideColor, toneMapped: false }),
      )
      guide.position.copy(g.center).add(V(0, .043, 0).applyQuaternion(g.orientation))
      guide.quaternion.copy(g.orientation)
      parts.add(guide)
    }
    cylinder(parts, .055, .07, Math.max(.1, g.center.y - .77), metal, g.center.x, (g.center.y + .77) / 2, g.center.z)
  }

  function rebuild() {
    const values = store.state.sceneState.values
    sim?.free()
    clear(parts)
    const route = currentRoute(values)
    const destination = receiverPositions[route]
    const color = routes[route].color
    circuitSegments(route).forEach(([start, end], index) => track(start, end, index ? color : undefined))
    const diverter = box(parts, .7, .045, .65, material(color), 0, 1.86, -.1)
    diverter.rotation.y = route ? .65 : -.65
    pick(diverter, 'switch')
    sim = new CircuitSim(route, values.obstacles, Boolean(values.released))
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
    if (!sim || values.released !== wasReleased || currentRoute(values) !== branch || values.obstacles !== obstacles) rebuild()
    const ball = state.entities[0]
    sim!.body.setTranslation({ x: ball.x, y: ball.y, z: ball.z }, true)
    sim!.body.setLinvel({ x: values.vx ?? 0, y: values.vy ?? 0, z: values.vz ?? 0 }, true)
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
    const result = sim!.step()
    const body = sim!.body
    const position = body.translation()
    const velocity = body.linvel()
    Object.assign(state.entities[0], { x: position.x, y: position.y, z: position.z })
    Object.assign(values, { vx: velocity.x, vy: velocity.y, vz: velocity.z })
    marble.position.set(position.x, position.y, position.z)
    marble.quaternion.copy(body.rotation() as T.Quaternion)
    values.progress = Math.max(values.progress, sim!.progress)
    if (result >= 0) finish(result)
  }

  return {
    root,
    camera: [3.9, 5.3, 7.7],
    target: [0, 1.05, .15],
    sync,
    step,
    summary: () => 'Escolha o desvio, registre a previsão e compare as chegadas.',
    dispose: () => sim?.free(),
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
