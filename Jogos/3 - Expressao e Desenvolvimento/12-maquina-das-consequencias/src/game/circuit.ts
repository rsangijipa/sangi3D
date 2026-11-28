export const routes = [
  { letter: 'A', mark: 'Círculo', color: '#78c9bb' },
  { letter: 'B', mark: 'Losango', color: '#f1b579' },
] as const

export function currentRoute(values: Record<string, number>) {
  return values.switch ? 1 : 0
}

export function predictionText(prediction: number) {
  return prediction === 0 || prediction === 1 ? `Previsão ${routes[prediction].letter}` : 'Sem previsão'
}

export function arrivalText(result: number) {
  return result === 0 || result === 1 ? `Chegada ${routes[result].letter}` : 'Fora do percurso'
}

export function recordCircuitResult(values: Record<string, number>, result: number) {
  const route = currentRoute(values)
  values.result = result
  values[`testedResult${route}`] = result
  values[`testedPrediction${route}`] = values.prediction
}
