# Relatório de Testes — Terrário de Vidro 2.0

**Data:** 28/11/2026  
**Ferramenta:** Playwright `1.65.1` (Chromium headless com SwiftShader WebGL)  
**Resultado:** **12 / 12 verificações aprovadas** (`0` erros de console ou página)

## Resultados Medidos

| # | Cenário Validado | Resultado | Detalhes Observados |
|---|------------------|-----------|---------------------|
| 1 | Montagem do canvas WebGL (`1366×820`) | PASS | Canvas renderizado em `1366×820` |
| 2 | Troca de recipiente e bioma | PASS | `esfera` + biomas `deserto` e `tropical` |
| 3 | Física granular (despejar e nivelar) | PASS | Deposição localizada e nivelamento sem erros |
| 4 | Botânica procedural e Desfazer (`Undo`) | PASS | Planta adicionada e revertida via `btn-undo` |
| 5 | Simulação ecológica (`+7d`) | PASS | Avanço para `Dia 8` com gráfico histórico |
| 6 | Câmera Corte Didático e Modo Fotografia | PASS | Geometria de corte e overlay DoF alternados |
| 7 | Salvamento multi-terrário (`localStorage`) | PASS | Slot `Terrário Dia 8` salvo e listado |
| 8 | Telemetria gráfica (SwiftShader software GL) | PASS | `Draw calls: 79`, `Triângulos: 49.476`, `FPS: 11` (renderização por software SwiftShader) |
| 9 | Capturas reais em perfis distintos | PASS | `terrario_alta.png` e `terrario_leve.png` gerados |
| 10 | Estabilidade em desktop | PASS | `0` erros de console ou exceções |
| 11 | Layout responsivo mobile (`390×844` touch) | PASS | `overflowX=false`, `0` erros |
| 12 | Modo Embed (`?embed=1`) + Fallback (`?nowebgl=1`) | PASS | Fallback 2D e classe `embed-mode` ativos |

> **Nota sobre desempenho:** Os `11 FPS` medidos no ambiente automatizado refletem a rasterização por software (`SwiftShader`) em máquina virtual headless. Em hardware com GPU dedicada/integrada, o baixo orçamento de `79` draw calls e `49.476` triângulos visa sustentar `60 FPS` em desktops e `30 FPS` em celulares intermediários (com redução adaptativa automática caso necessário).
