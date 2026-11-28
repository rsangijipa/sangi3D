import test from 'node:test'
import assert from 'node:assert/strict'
import { initial } from '../src/game/state.ts'
import { calculatePhysics, dispatch, stepPhysics } from '../src/game/rules.ts'
import { PRESETS } from '../src/game/content.ts'

test('Pesos iguais a distâncias iguais equilibram perfeitamente com ângulo 0,0°', () => {
  const state = initial()
  dispatch(state, { type: 'reset' })

  // Place equal cylinder weights (4.0 kg each) at -25 cm and +25 cm with fulcrum at 0
  dispatch(state, { type: 'add-weight', weightType: 'cylinder', slot: -25 })
  dispatch(state, { type: 'add-weight', weightType: 'cylinder', slot: 25 })

  const metrics = calculatePhysics(state.sceneState)
  assert.equal(metrics.netTorque, 0)
  assert.equal(metrics.targetAngle, 0)
  assert.equal(metrics.isEquilibrated, true)
})

test('Mudanças de posição e deslocamento do fulcro alteram a inclinação previsivelmente', () => {
  const state = initial()
  dispatch(state, { type: 'reset' })

  // Place 4.0 kg at -20 cm and 2.0 kg at +20 cm -> left side heavier
  dispatch(state, { type: 'add-weight', weightType: 'cylinder', slot: -20 })
  dispatch(state, { type: 'add-weight', weightType: 'fluted', slot: 20 })

  let metrics = calculatePhysics(state.sceneState)
  assert.ok(metrics.targetAngle < 0, 'Braço esquerdo deve inclinar para baixo (ângulo negativo)')

  // Move fulcrum to -10 cm (closer to the heavier weight, giving the right side longer lever arm)
  dispatch(state, { type: 'move-fulcrum', position: -10 })
  metrics = calculatePhysics(state.sceneState)
  // Torque with fulcrum at -10cm:
  // Main beam (2kg): center at 0 -> arm +10cm -> +2*9.81*0.1 = +1.962 N*m
  // Left weight (4kg) at -20cm -> arm -10cm -> -4*9.81*0.1 = -3.924 N*m
  // Right weight (2kg) at +20cm -> arm +30cm -> +2*9.81*0.3 = +5.886 N*m
  // Net torque = +3.924 N*m -> tilts to right side (positive angle)
  assert.ok(metrics.targetAngle > 0, 'Fulcro deslocado para esquerda transfere alavanca para direita')
})

test('Níveis encadeados de móbile (sub-braços) agregam massas e torques sem explosão numérica', () => {
  const state = initial()
  PRESETS.calder.setup(state)

  const metrics = calculatePhysics(state.sceneState)
  assert.ok(Number.isFinite(metrics.totalMass))
  assert.ok(Number.isFinite(metrics.netTorque))
  assert.ok(Number.isFinite(metrics.targetAngle))
  assert.ok(metrics.totalMass > 5.0, 'Massa total inclui barra principal, sub-barras e pesos')

  // Step physics simulation over multiple iterations
  for (let i = 0; i < 60; i++) {
    stepPhysics(state.sceneState, 0.016, false)
    assert.ok(!Number.isNaN(state.sceneState.mainAngle), 'Ângulo não deve ser NaN')
    assert.ok(Math.abs(state.sceneState.mainAngle) <= 35, 'Ângulo deve permanecer dentro dos limites físicos')
  }
})

test('Desfazer, refazer e reinício restauram o estado físico exato', () => {
  const state = initial()
  dispatch(state, { type: 'reset' })
  assert.equal(state.sceneState.weights.length, 0)

  dispatch(state, { type: 'add-weight', weightType: 'terracotta', slot: -30 })
  assert.equal(state.sceneState.weights.length, 1)

  // Undo
  dispatch(state, { type: 'undo' })
  assert.equal(state.sceneState.weights.length, 0)

  // Redo
  dispatch(state, { type: 'redo' })
  assert.equal(state.sceneState.weights.length, 1)
  assert.equal(state.sceneState.weights[0].type, 'terracotta')

  // Full reset
  dispatch(state, { type: 'reset' })
  assert.equal(state.sceneState.weights.length, 0)
  assert.equal(state.sceneState.subBeams.length, 0)
  assert.equal(state.sceneState.fulcrumPosition, 0)
})

test('Modo acompanhado registra observações objetivas por oportunidade sem escore', () => {
  const state = initial()
  dispatch(state, { type: 'observe', opportunity: 1, result: 'Independente' })
  dispatch(state, { type: 'observe', opportunity: 2, result: 'Com ajuda' })

  assert.equal(state.sceneState.observations.length, 2)
  assert.deepEqual(state.sceneState.observations[0], { opportunity: 1, result: 'Independente' })
  assert.deepEqual(state.sceneState.observations[1], { opportunity: 2, result: 'Com ajuda' })

  // Updating existing opportunity
  dispatch(state, { type: 'observe', opportunity: 2, result: 'Recusada' })
  assert.equal(state.sceneState.observations.length, 2)
  assert.equal(state.sceneState.observations[1].result, 'Recusada')
})

const clean = () => {
  const s = initial()
  dispatch(s, { type: 'reset' })
  return s
}
const angle = s => calculatePhysics(s.sceneState).targetAngle
const torque = s => calculatePhysics(s.sceneState).netTorque

test('Aceite: alterar a massa de um lado muda o torque em valor exato e o ângulo monotonicamente', () => {
  const s = clean()
  dispatch(s, { type: 'add-weight', weightType: 'cylinder', slot: -25 }) // 4,0 kg
  dispatch(s, { type: 'add-weight', weightType: 'ring', slot: 25 }) // 1,5 kg
  // torque = (1,5 - 4,0) * 9,81 * 0,25
  assert.equal(torque(s), Number((-2.5 * 9.81 * 0.25).toFixed(2)))
  const before = angle(s)
  const ringId = s.sceneState.weights.find(w => w.type === 'ring').id
  dispatch(s, { type: 'remove-weight', weightId: ringId })
  dispatch(s, { type: 'add-weight', weightType: 'glass', slot: 25 }) // 3,0 kg
  const mid = angle(s)
  dispatch(s, { type: 'remove-weight', weightId: s.sceneState.weights.find(w => w.type === 'glass').id })
  dispatch(s, { type: 'add-weight', weightType: 'cylinder', slot: 25 }) // 4,0 kg
  const after = angle(s)
  assert.ok(before < mid && mid < after, 'mais massa no lado direito reduz a inclinação para a esquerda')
  assert.equal(after, 0)
  assert.equal(calculatePhysics(s.sceneState).isEquilibrated, true)
})

test('Aceite: alterar o braço (distância ao fulcro) muda o torque proporcionalmente', () => {
  const s = clean()
  dispatch(s, { type: 'add-weight', weightType: 'cylinder', slot: -25 })
  dispatch(s, { type: 'add-weight', weightType: 'cylinder', slot: 25 })
  assert.equal(angle(s), 0)
  const rightId = s.sceneState.weights.find(w => w.slot === 25).id
  const seen = []
  for (const slot of [25, 30, 35, 40]) {
    dispatch(s, { type: 'move-weight', weightId: rightId, newSlot: slot })
    seen.push(torque(s))
  }
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i] > seen[i - 1], 'braço maior, torque maior')
  // delta de 5 cm de braço com 4 kg: 4 * 9,81 * 0,05
  assert.ok(Math.abs((seen[1] - seen[0]) - 4 * 9.81 * 0.05) < 0.01)
  // recuar o peso devolve o equilíbrio
  dispatch(s, { type: 'move-weight', weightId: rightId, newSlot: 25 })
  assert.equal(angle(s), 0)
})

test('Aceite: mover o ponto de conexão de um sub-braço altera o equilíbrio do braço principal', () => {
  const s = clean()
  dispatch(s, { type: 'add-subbeam', beamType: 'brass', slot: 20 })
  const sb = s.sceneState.subBeams[0]
  const t1 = torque(s)
  sb.slot = 35
  const t2 = torque(s)
  sb.slot = -20
  const t3 = torque(s)
  assert.ok(t1 > 0 && t2 > t1, 'sub-braço mais longe do fulcro à direita aumenta o torque')
  assert.ok(t3 < 0, 'sub-braço à esquerda inverte o sinal')
  assert.equal(angle(s), -35, 'ângulo satura no batente físico de 35°')
  sb.slot = 2
  assert.ok(Math.abs(angle(s)) < 35 && angle(s) > 0, 'perto do fulcro o ângulo é proporcional, sem saturar')
})

test('Aceite: peso no sub-braço muda o ângulo interno do sub-braço e preserva a massa total', () => {
  const s = clean()
  dispatch(s, { type: 'add-subbeam', beamType: 'brass', slot: 0 })
  const id = s.sceneState.subBeams[0].id
  const m0 = calculatePhysics(s.sceneState).totalMass
  dispatch(s, { type: 'add-weight', weightType: 'cylinder', slot: 0, subBeamId: id, subSlot: 'left' })
  calculatePhysics(s.sceneState)
  assert.ok(s.sceneState.subBeams[0].angle < 0, 'peso à esquerda inclina o sub-braço para a esquerda')
  assert.equal(calculatePhysics(s.sceneState).totalMass, Number((m0 + 4).toFixed(2)))
  assert.equal(angle(s), 0, 'conectado no fulcro o sub-braço não inclina o braço principal')
})

test('Aceite: mudança de equilíbrio é repetível, simétrica e reversível com desfazer', () => {
  const s = clean()
  dispatch(s, { type: 'add-weight', weightType: 'terracotta', slot: -30 })
  const left = angle(s)
  const s2 = clean()
  dispatch(s2, { type: 'add-weight', weightType: 'terracotta', slot: 30 })
  assert.equal(angle(s2), -left, 'espelho produz ângulo oposto')
  assert.equal(angle(s), left, 'cálculo determinístico')
  dispatch(s, { type: 'undo' })
  assert.equal(angle(s), 0)
})
