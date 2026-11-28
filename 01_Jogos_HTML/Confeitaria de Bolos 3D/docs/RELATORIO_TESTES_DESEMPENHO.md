# Relatório de Testes e Desempenho — Maison Amélie 3D

## 1. Suíte de Testes Automatizados (`tests/run-tests.mjs`)
Executada em Chromium headless via Playwright (`file:///.../index.html?diagnostico=1`) com renderizador WebGL SwiftShader:

| Teste | Resultado | Observação |
| --- | --- | --- |
| Autodiagnóstico (`confeitariaQA.diagnostics()`) | Passou | Receitas, limites, validação e migração v1→v2 |
| Carregamento offline Three.js r168 | Passou | `offlineEngine` descomprimido via `DecompressionStream('gzip')` |
| Erros de console/página no boot | Passou | `0` erros |
| Preparo de ingredientes (4 itens na tigela) | Passou | Ovo, farinha, leite, chocolate |
| Batedeira planetária e fouet manual | Passou | Aumento de homogeneidade e rotação do batedor |
| Forno e transferência para o pedestal | Passou | Porta, forma, potência, 15x, transferência para bolo |
| Sistema de corte (fatia angular) | Passou | Remoção de fatia e restauração |
| Estresse de decorações (139 elementos) | Passou | Sem erros nem travamentos |
| Desfazer / Refazer (`#undo`, `#redo`) | Passou | Histórico consistente |
| Salvamento (IndexedDB) e Encomendas | Passou | Avaliação de pedido e gravação executadas |
| Layout mobile (`390x844`, `hasTouch: true`) | Passou | `scrollWidth === 390` (zero transbordamento horizontal) |
| Erros em viewport mobile | Passou | `0` erros |

## 2. Métricas de Desempenho Observadas
- **Cena inicial (Fraise de Printemps, 1280×800)**: `143` draw calls, `26.144` triângulos, `dpr: 1`.
- **Cenário de estresse (4 camadas + 139 decorações)**: `277` draw calls, `47.560` triângulos.
- **Adaptação de qualidade (`Auto` com histerese)**: Em renderização por software (SwiftShader CPU) no ambiente headless, a taxa medida foi de `3 FPS` (janela de 1105 ms), acionando automaticamente a redução adaptativa de `dpr` para `0.75`. Em GPUs dedicadas/integradas reais e dispositivos móveis com aceleração por hardware, recomenda-se validar a meta de 60 FPS (desktop) / 30 FPS (mobile) diretamente no dispositivo alvo, pois este ambiente de teste não possui GPU física.
