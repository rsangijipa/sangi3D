# Alterações Integradas

## Vindas dos worktrees (já copiadas, não commitadas, conteúdo conferido)
- Colmeia Transparente modular: `src/` (25), `vendor/` Three.js + addons (18), `docs/`, `tests/`, `styles.css`, `index.html`, `original/`.
- Butterfly / Estufa das Borboletas: `src/sim` (EcosystemSimulation, WeatherSystem, FlightPhysics, ButterflyBehaviorSystem…), `styles/`, `docs/`, `screenshots/`, README, ASSETS_MANIFEST.
- Bancada do Florista 3.0: `src/`, `styles/`, `docs/`, `_versoes/`, `screenshots/`.
- Confeitaria (Maison Amélie 2.0): `src/`, `scripts/`, `tests/`, `docs/`, `package.json`, `dev.html`.
- Escada da Coragem modular: `src/` (audio, core, graphics, styles, ui), README, relatório.
- Terrário de Vidro 2.0: `src/`, docs, `terrario_de_vidro_2.html`, `terr_rio_de_vidro_verde_mi_do_plantas.html`.
- Oficina de Bonsais 2.0 (alterações **não commitadas** do worktree butterfly): `src/` (app, audio, render, sim/physics, wiring, woodcarving, state), `vendor/`, `tests/`, `docs/`.
- Testes raiz: `test/estufa-*.test.mjs`, `test/florista-*.test.mjs`.

## Correções feitas nesta operação
- Caminhos `01_Jogos_HTML/…` e `launcher/server.mjs` corrigidos em: `test/estufa-*`, `test/florista-*`, Confeitaria `scripts/build.mjs`, `scripts/extract.mjs`, `tests/run-tests.mjs` (agora relativos ao próprio script; capturas em `tests/screenshots/`), `colmeia-transparente/tests/browser.test.mjs`, READMEs/docs, `terrario-de-vidro/ASSETS_MANIFEST.json`.
- Confeitaria `build.mjs` passa a gerar `dist/index.html` (esperado pelo launcher para projetos com `package.json`).
- `Jogos/1 - Jogos HTML/shared/sangi-bridge.js` sincronizado com `Sistema/shared/`.
- `Sistema/scripts/lib/catalog.mjs`: ids distintos + `CONSOLIDATION_VARIANTS`; id novo do Terrário verde.
- Capas novas em `Sistema/launcher/capas/` (capturas reais Playwright).
- Regressões revertidas (ver conflitos).
