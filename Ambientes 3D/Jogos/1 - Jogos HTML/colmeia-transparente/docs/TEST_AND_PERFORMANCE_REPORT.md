# Relatório de Testes e Desempenho

## 1. Testes Automatizados Executados

### A. Simulação Determinística (`tests/sim.test.mjs`)
Executado via `node Jogos/1 - Jogos HTML/colmeia-transparente/tests/sim.test.mjs` — **6/6 aprovados**:
1. `PASS: Presets & initial state integrity` — Validação de `demo`, `empty`, `meadow`, `scarce` com `schemaVersion: 2`, 3 quadros × 48 células e agentes iniciais.
2. `PASS: Empty preset invariant` — 600 ticks sem geração espúria de mel ou visitas.
3. `PASS: Deterministic soak & mass-balance bounds` — 18.000 ticks (5 minutos simulados) em duas execuções independentes com resultados idênticos (`visits`, `pollinations`), reservas ≤ capacidade e temperatura da colmeia estável (20–42 °C).
4. `PASS: Schema v1 -> v2 migration` — Migração de arquivo `schemaVersion: 1` preservando quadros, reservas, flores, visitas e potes.
5. `PASS: Undo/Redo & CSV export` — Pilha desfazer/refazer e exportação CSV de telemetria.
6. `PASS: MissionSystem (8 chapters) & A/B Experiment runner` — Avaliação dos 8 capítulos e comparador A/B determinístico.

### B. Verificação em Navegador Real (`tests/browser.test.mjs` via Playwright/Chromium)
Executado via `node Jogos/1 - Jogos HTML/colmeia-transparente/tests/browser.test.mjs` — **Aprovado com 0 erros**:
- `BOOT_OK`: Inicialização completa via servidor HTTP local, zero erros 404 e zero erros de console/página.
- `TABS_OK`: Navegação por todas as abas (`colony`, `garden`, `build`, `lab`, `missions`, `encyclopedia`, `cameras`, `settings`).
- `AB_OK`: Execução do experimento comparativo A/B no Laboratório e renderização dos resultados.
- Microscópio Virtual: abertura, troca de espécimes e fechamento.
- Responsividade: validação em desktop (`1280×800`) e celular (`390×844`).

## 2. Otimizações de Desempenho Implementadas

- **Detecção de renderizador por software**: Se `WEBGL_debug_renderer_info` reportar `SwiftShader`, `llvmpipe` ou `Software`, o perfil gráfico ajusta automaticamente para `Econômico`.
- **Instancing & Pooling**: Células hexagonais dos favos (96 instâncias por quadro), grama, árvores e partículas usam `InstancedMesh` e buffers pré-alocados.
- **Suspensão em segundo plano**: O loop `CoreEngine` suspende a simulação quando `document.hidden` é verdadeiro ou quando pausado pelo `sangi-bridge.js`.
