# Relatório de Testes — 2026-11-28 (Chrome via Playwright, SwiftShader)

| Suíte | Resultado |
|---|---|
| `node --test test/estufa-sim.test.mjs test/florista-sim.test.mjs` | ✅ 2/2 |
| `colmeia-transparente/tests/sim.test.mjs` | ✅ |
| `colmeia-transparente/tests/browser.test.mjs` (desktop+mobile, WebGL, UI) | ✅ 0 erros |
| `test/estufa-browser.test.mjs` (Butterfly Simulator) | ✅ 0 erros, 4 capturas |
| `test/florista-browser.test.mjs` (Florista 3.0) | ✅ |
| Confeitaria `npm run build && npm test` | ✅ (build reproduz `index.html` byte a byte) |
| `oficina-de-bonsais/tests/verify_bonsai.mjs` | ✅ 132 combinações, 0 req. externas, 0 erros |
| `Sistema/scripts/smoke-test.mjs` | ✅ 169/169 rotas 200 OK |
| `Sistema/scripts/verify-catalog.mjs` | ✅ 0 erros, 0 avisos |
| QA própria: launcher + 16 experiências × desktop/mobile | ✅ canvas WebGL ativo, sem rolagem horizontal, 0 erros (exceto 1 abaixo) |

Capturas e JSON bruto: `Documentos/Consolidacao/screenshots/` (`qa-results.json`).

## Falhas / limitações
- `Escada da Coragem` (premium, desktop): 1 recurso 404 no console — não investigado (falta de espaço em disco).
- `test/v2-e2e/` — **quebrada antes desta operação**: chama `launcher/server.mjs` (caminho antigo); 55 testes cancelados.
- Busca no launcher não testada: o disco encheu (ENOSPC) durante o teste.
- Física/partículas validadas apenas pelos testes de cada jogo; não houve teste de toque real em aparelho.
