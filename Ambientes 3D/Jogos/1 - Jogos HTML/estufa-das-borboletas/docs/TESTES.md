# Relatório de Testes e Métricas — Estufa das Borboletas 3.0

## 1. Testes Automatizados de Simulação (`node test/estufa-sim.test.mjs`)
- **Status**: Aprovado (`Command exited with code 0`).
- **Cobertura verificada**:
  - Autodiagnóstico completo (`runSelfDiagnosis`).
  - Presets (`demo`, `monarch`, `tropical`, `empty`) e cálculo de capacidade de suporte (`computeCarryingCapacity`).
  - Metamorfose completa em 4 estágios (*Danaus plexippus*: Ovo → Lagarta com herbivoria → Crisálida → Adulta).
  - Migração de estado legado `schemaVersion: 1` para `schemaVersion: 2`.
  - Ciclo solar e microclima (`interpolateTimeAtmosphere`, `stepMicroclimate`).
  - Física de voo (`stepFlightPhysics`) com contenção nos limites da estufa.
  - Máquina de estados comportamentais (`ButterflyBehaviorSystem`).

## 2. Testes E2E no Navegador (`node test/estufa-browser.test.mjs`)
- **Ambiente**: Chrome headless com WebGL2 via SwiftShader (software rendering), **100% offline** (origens externas bloqueadas via `page.route`).
- **Status**: Aprovado com **0 erros** (`pageerror`, `requestfailed`, `console.error`).
- **Fluxos validados**:
  - Inicialização WebGL2 com draw calls ativos (`window.sangiDraws > 0`).
  - `window.estufa.diagnose()`.
  - Seleção de canteiro e plantio (`#doPlant`).
  - Avanço temporal (`+ 3 dias`).
  - Câmera Macro + captura fotográfica real (`#shutter`) e registro no álbum.
  - Abertura e fechamento do Laboratório Científico (`#labModal`).
  - Layout responsivo em desktop (`1280×720`) e mobile (`390×844`).

## 3. Métricas Observadas (Desktop `1280×720`, perfil `Equilibrado`, SwiftShader CPU)
- **FPS (em SwiftShader software)**: 13 fps (nota: renderização por software em CPU; metas de 30 FPS em mobile intermediário e 60 FPS em desktop com GPU hardware dependem de aceleração por GPU e não foram medidas em hardware móvel real nesta suíte).
- **Chamadas de desenho (draw calls)**: 446 chamadas.
- **Triângulos**: 178.476 triângulos.

## 4. Capturas Reais
- `screenshots/01-estufa-desktop.png`
- `screenshots/02-estufa-macro-foto.png`
- `screenshots/03-estufa-laboratorio.png`
- `screenshots/04-estufa-mobile.png`
