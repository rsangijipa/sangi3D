import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dispatch } from '../src/game/rules.ts'
import { initial } from '../src/game/state.ts'

const start = (mode = 'free', vessel = 'bowl', count = 5) => {
  const state = initial(true)
  dispatch(state, { type: 'start', vessel, count, mode })
  return state
}
const placed = state => state.sceneState.fragments.flatMap(part => part.slot === null ? [] : [part.slot])
const assertIntact = (state, count) => {
  const { fragments } = state.sceneState
  assert.equal(fragments.length, count, 'nenhum fragmento some ou duplica')
  const slots = placed(state)
  assert.equal(new Set(slots).size, slots.length, 'nenhuma posição com dois fragmentos')
  for (const part of fragments) assert.ok(part.slot === null || (Number.isInteger(part.slot) && part.slot >= 0 && part.slot < count))
}

test('fragmento só encaixa na própria posição (modos livre, guiado e acompanhado)', () => {
  for (const mode of ['free', 'guided', 'facilitated']) {
    for (const id of [2, 3, 4]) {
      for (let slot = 0; slot < 5; slot++) {
        const state = start(mode)
        const result = dispatch(state, { type: 'fit', id, slot, angle: 0 })
        if (slot === id) assert.equal(result, 'Fragmento encaixado.', `${mode} ${id}`)
        else {
          assert.match(result, /disponível/, `${mode} ${id}->${slot}`)
          assert.equal(state.sceneState.fragments[id].slot, null)
          assert.equal(state.history.length, 0)
        }
      }
    }
  }
})

test('limites de tolerância de ângulo e distância são exatos', () => {
  const tolerance = initial(true).settings.tolerance
  const maxDistance = .035 + tolerance / 600
  const attempt = properties => { const state = start(); return dispatch(state, { type: 'fit', id: 2, slot: 2, ...properties }) }
  assert.equal(attempt({ angle: tolerance }), 'Fragmento encaixado.')
  assert.equal(attempt({ angle: -tolerance }), 'Fragmento encaixado.')
  assert.match(attempt({ angle: tolerance + .01 }), /alinhar/)
  assert.match(attempt({ angle: -tolerance - .01 }), /alinhar/)
  assert.equal(attempt({ angle: 360 }), 'Fragmento encaixado.', 'volta completa equivale a 0°')
  assert.match(attempt({ angle: 180 }), /alinhar/)
  assert.equal(attempt({ angle: 0, distance: maxDistance }), 'Fragmento encaixado.')
  assert.match(attempt({ angle: 0, distance: maxDistance + .001 }), /Aproxime/)
  for (const distance of [-.01, NaN, Infinity, -Infinity]) assert.match(attempt({ angle: 0, distance }), /Aproxime/)
  for (const angle of [Infinity, -Infinity, NaN]) assert.match(attempt({ angle }), /alinhar/)
})

test('encaixe recusado não altera peça, ângulo nem histórico', () => {
  const state = start()
  const before = structuredClone(state.sceneState)
  for (const command of [
    { type: 'fit', id: 2, slot: 3, angle: 0 }, { type: 'fit', id: 2, slot: 2, angle: 90 },
    { type: 'fit', id: 2, slot: 2, angle: 0, distance: 1 }, { type: 'fit', id: 0, slot: 0, angle: 0 },
    { type: 'fit', id: 9, slot: 2, angle: 0 }, { type: 'fit', id: -1, slot: 2, angle: 0 },
    { type: 'fit', id: 2.5, slot: 2, angle: 0 }, { type: 'fit', id: 2, slot: 2.5, angle: 0 },
    { type: 'fit', id: 2, slot: '2', angle: 0 }, { type: 'fit', id: 2, slot: -1, angle: 0 },
  ]) assert.notEqual(dispatch(state, command), 'Fragmento encaixado.', JSON.stringify(command))
  assert.deepEqual(state.sceneState, before)
  assert.equal(state.history.length, 0)
  assert.equal(state.future.length, 0)
})

test('desfazer encaixe devolve o fragmento solto com o ângulo anterior e refazer o reencaixa', () => {
  const state = start()
  const original = state.sceneState.fragments[2].angle
  dispatch(state, { type: 'turn', id: 2, degrees: 7 })
  const looseAngle = state.sceneState.fragments[2].angle
  assert.notEqual(looseAngle, original)
  assert.equal(dispatch(state, { type: 'fit', id: 2, slot: 2, angle: 7 }), 'Fragmento encaixado.')
  dispatch(state, { type: 'undo' })
  assert.equal(state.sceneState.fragments[2].slot, null)
  assert.equal(state.sceneState.fragments[2].angle, looseAngle)
  assertIntact(state, 5)
  dispatch(state, { type: 'redo' })
  assert.equal(state.sceneState.fragments[2].slot, 2)
  assertIntact(state, 5)
})

test('desfazer e refazer nunca perdem nem duplicam fragmentos (sequência determinística longa)', () => {
  for (const [mode, vessel, count] of [['free', 'bowl', 5], ['alternate', 'vase', 6], ['guided', 'plate', 4], ['alternate', 'bowl', 7]]) {
    const state = start(mode, vessel, count)
    const total = state.sceneState.count
    let seed = 7
    const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
    for (let step = 0; step < 400; step++) {
      const roll = random()
      const id = Math.floor(random() * total)
      const slot = Math.floor(random() * total)
      if (roll < .3) dispatch(state, { type: 'turn', id, degrees: Math.round(random() * 40 - 20) })
      else if (roll < .6) dispatch(state, { type: 'fit', id, slot, angle: Math.round(random() * 24 - 12) })
      else if (roll < .75) dispatch(state, { type: 'brush', id: slot, layer: random() < .5 ? 'lacquer' : 'gold' })
      else if (roll < .9) dispatch(state, { type: 'undo' })
      else dispatch(state, { type: 'redo' })
      assertIntact(state, total)
      for (const snapshot of [...state.history, ...state.future]) assert.equal(snapshot.fragments.length, total)
    }
    while (state.history.length) dispatch(state, { type: 'undo' })
    assertIntact(state, total)
    assert.deepEqual(placed(state).sort(), [0, 1], 'desfazer tudo volta ao início com as duas peças fixas')
  }
})

test('desfazer após reset recupera as peças encaixadas', () => {
  const state = start()
  dispatch(state, { type: 'fit', id: 2, slot: 2, angle: 0 })
  dispatch(state, { type: 'fit', id: 3, slot: 3, angle: 0 })
  dispatch(state, { type: 'reset' })
  assert.equal(placed(state).length, 2)
  dispatch(state, { type: 'undo' })
  assert.deepEqual(placed(state).sort(), [0, 1, 2, 3])
  dispatch(state, { type: 'undo' })
  dispatch(state, { type: 'undo' })
  assert.deepEqual(placed(state).sort(), [0, 1])
  assert.match(dispatch(state, { type: 'undo' }), /Não há/)
  assertIntact(state, 5)
})

test('encaixe novo após desfazer descarta o refazer sem perder peça', () => {
  const state = start()
  dispatch(state, { type: 'fit', id: 2, slot: 2, angle: 0 })
  dispatch(state, { type: 'undo' })
  assert.equal(state.future.length, 1)
  dispatch(state, { type: 'fit', id: 3, slot: 3, angle: 0 })
  assert.equal(state.future.length, 0)
  assert.deepEqual(placed(state).sort(), [0, 1, 3])
  assertIntact(state, 5)
})

test('desfazer só vale com a bancada ativa e não altera a peça em pausa', () => {
  const state = start()
  dispatch(state, { type: 'fit', id: 2, slot: 2, angle: 0 })
  dispatch(state, { type: 'pause' })
  assert.match(dispatch(state, { type: 'undo' }), /Retome/)
  assert.equal(state.sceneState.fragments[2].slot, 2)
  dispatch(state, { type: 'resume' })
  dispatch(state, { type: 'undo' })
  assert.equal(state.sceneState.fragments[2].slot, null)
})

test('histórico limitado a 100 passos nunca remove fragmento do estado atual', () => {
  const state = start()
  for (let i = 0; i < 150; i++) dispatch(state, { type: 'turn', id: 2, degrees: i % 2 ? -3 : 3 })
  assert.equal(state.history.length, 100)
  assertIntact(state, 5)
  while (state.history.length) dispatch(state, { type: 'undo' })
  assertIntact(state, 5)
})
