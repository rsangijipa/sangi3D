import type { Store } from '../game/state'
import { arrivalText, currentRoute, predictionText, routes } from '../game/circuit'

export function attachCircuitStatus(container: HTMLElement, store: Store) {
  const status = document.createElement('div')
  status.className = 'circuit-status'
  status.setAttribute('role', 'status')
  status.setAttribute('aria-label', 'Estado do circuito')
  const routeLabel = status.appendChild(document.createElement('span'))
  routeLabel.className = 'circuit-route'
  const prediction = status.appendChild(document.createElement('span'))
  const arrival = status.appendChild(document.createElement('span'))
  container.append(status)

  function update() {
    const values = store.state.sceneState.values
    const route = currentRoute(values)
    const marker = routes[route]
    const result = values.result
    status.dataset.route = String(route)
    routeLabel.textContent = `Desvio ${marker.letter} · ${marker.mark}`
    prediction.textContent = predictionText(values.prediction)
    arrival.textContent = result === 0 || result === 1
      ? `Chegou em ${routes[result].letter} · ${routes[result].mark}`
      : result === 2 ? 'Fora do percurso' : values.released ? 'Esfera em movimento' : 'Aguardando teste'
  }
  store.listeners.push(update)
  update()
}

export function circuitComparison(store: Store) {
  const panel = document.createElement('section')
  panel.className = 'circuit-comparison'
  panel.setAttribute('aria-label', 'Comparação por desvio')
  const entries = routes.map((route, index) => {
    const row = panel.appendChild(document.createElement('p'))
    row.dataset.route = String(index)
    const label = row.appendChild(document.createElement('strong'))
    label.textContent = `Desvio ${route.letter} · ${route.mark}`
    return row.appendChild(document.createElement('span'))
  })
  function update() {
    const values = store.state.sceneState.values
    entries.forEach((entry, index) => {
      const savedResult = currentRoute(values) === index && values.result >= 0 ? values.result : undefined
      const result = values[`testedResult${index}`] ?? savedResult
      const prediction = values[`testedPrediction${index}`] ?? values.prediction
      entry.textContent = result === undefined
        ? 'Sem tentativa registrada'
        : `${predictionText(prediction)} · ${arrivalText(result)}`
    })
  }
  store.listeners.push(update)
  update()
  return panel
}
