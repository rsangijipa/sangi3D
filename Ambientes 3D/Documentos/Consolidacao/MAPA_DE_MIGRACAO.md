# Mapa de Migração

| Estrutura antiga (worktrees) | Estrutura oficial |
|---|---|
| `01_Jogos_HTML/<jogo>/` | `Jogos/1 - Jogos HTML/<jogo>/` |
| `launcher/server.mjs` | `Sistema/launcher/server.mjs` |
| `shared/` (`../../shared/...`) | `Sistema/shared/` (`../../../Sistema/shared/...`) |
| `api/apps.json` | `Sistema/api/apps.json` (gerado por `Sistema/scripts/generate-catalog.mjs`) |
| `scripts/` | `Sistema/scripts/` |
| `test/*.test.mjs` | `test/*.test.mjs` |
| `00_Organizacao/`, `04_Prompts/`, `05_Referencias/` | `Documentos/Organizacao`, `Documentos/Prompts`, `Documentos/Referencias` |
| `03_Colecoes/...` | `Jogos/<n> - ...` |

## Entradas novas/renomeadas
| Implementação | Arquivo oficial |
|---|---|
| Colmeia modular (worktree colmeia) | `colmeia-transparente/index.html` + `src/`, `vendor/`, `styles.css`, `tests/`, `docs/`, `original/` |
| Colmeia premium (principal) | `colmeia-transparente/colmeia-transparente.html` (restaurada) |
| Butterfly Ecosystem Simulator (modular) | `estufa-das-borboletas/estufa-das-borboletas-simulador.html` + `src/` |
| Estufa premium (principal) | `estufa-das-borboletas/estufa-das-borboletas.html` (restaurada) |
| Bancada do Florista 3.0 (modular) | `bancada-do-florista/bancada-do-florista-3.0.html` + `src/` |
| Bancada premium Vite (principal) | `bancada-do-florista/bancada-do-florista.html` (restaurada) |
| Escada 2.0 (modular) | `escada-da-coragem/escada-da-coragem-tcc-2.0.html` + `src/` |
| Escada TCC premium (principal) | `escada-da-coragem/escada_da_coragem_jardins_da_tcc_experi_ncia_3d.html` (restaurada) |
| Confeitaria modular (Maison Amélie 2.0) | `Confeitaria de Bolos 3D/` (`npm run build` → `index.html`, `dev.html`, `dist/index.html`) |
| Confeitaria premium (principal) | `confeitaria-de-bolos-premium/index.html` (nova pasta, conteúdo de HEAD) |
| Oficina de Bonsais 2.0 | `oficina-de-bonsais/oficina-de-bonsais-2.0.html` + `src/`, `vendor/`, `tests/` |
| Terrário de Vidro 2.0 | `terrario-de-vidro/terrario_de_vidro_2.html` + `src/` |
