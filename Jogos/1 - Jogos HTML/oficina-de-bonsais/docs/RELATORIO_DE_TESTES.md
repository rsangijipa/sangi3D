# Relatório de Testes Automatizados — Oficina de Bonsais 2.0

**Script executado:** `node Jogos/1 - Jogos HTML/oficina-de-bonsais/tests/verify_bonsai.mjs`
**Ambiente:** Node.js v26.5.0 + Playwright 1.65.1 (Chromium headless com SwiftShader WebGL)

## 1. Testes Unitários de Lógica, Grafo e Simulação
- **11 Espécies × 12 Estilos (132 combinações):** todas geradas, validadas por `validate()` e avaliadas por `graph()` sem erros.
- **Integridade do Grafo:** rejeição confirmada para ciclos, autorreferências, nós órfãos e comprimentos negativos.
- **Migração v1 → v2 e Sanitização:** conversão de projeto `schemaVersion: 1` com remoção de tags HTML (`<script>`) e criação de grafo radicular.
- **Traversal & Poda:** `descendants()` validado em array invertido (independente de ordenação) e `prune()` confirmado na remoção exata da subárvore.
- **Crescimento Determinístico e Aramação:** duas execuções paralelas de 6 estações produziram grafos idênticos; `bendBranch()` e `unwireBranch()` validaram deformação elástica e retorno elástico parcial.
- **Sistema Radicular:** desembaraçamento (`untangleRoots`) e poda de raiz secundária (`pruneRoot`) validados.

## 2. Testes Reais em Navegador (Desktop 1280×800 e Mobile 390×844)
- **Funcionamento 100% Offline:** 0 requisições externas detectadas (`three.module.js` e `OrbitControls.js` servidos localmente de `vendor/three/`).
- **Autodiagnóstico no Navegador:** `window.bonsaiDiagnostics()` retornou `Autodiagnóstico OK: 11 espécies e 12 estilos validados.`
- **Interações e Undo/Redo:** poda estrutural, `undo()`, `redo()`, flexão com arame, avanço de 8 estações e irrigação executados sem erros.
- **Console / WebGL:** 0 erros de console e 0 exceções de página em Desktop e Mobile.
- **Capturas reais geradas:**
  - `docs/screenshots/01-desktop-geral.png`
  - `docs/screenshots/02-desktop-aramacao-painel.png`
  - `docs/screenshots/03-mobile-bottomsheet.png`
