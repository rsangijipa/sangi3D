# Relatório de Conflitos

Conflito arquitetural: após o ancestral `a87f539`, a principal recebeu "upgrades premium" em HTMLs monolíticos;
os worktrees refatoraram os mesmos jogos em módulos `src/`. Merge linha-a-linha é inviável.
**Resolução semântica: preservar as duas implementações como entradas distintas** (nenhuma descartada).

| Arquivo | Commits na principal desde a base | Estado encontrado | Resolução |
|---|---|---|---|
| Oficina de Bonsais — HTML 3D interativo.html | `9e47e11`, `325fc13` (pós-processamento, Harmonia, trilha) | sobrescrito pela versão da base (regressão) | restaurado de HEAD |
| oficina-de-bonsais/_versoes/…-2026-11-24.html | — | só diferença de EOL | restaurado de HEAD |
| bancada-do-florista.html | `5bdb7d2` (premium Vite) | substituído pelo shell 3.0 | HEAD restaurado; 3.0 → `bancada-do-florista-3.0.html` |
| estufa-das-borboletas.html | `087537d`, `325fc13` | substituído pelo shell modular | HEAD restaurado; modular → `estufa-das-borboletas-simulador.html` |
| escada_da_coragem_jardins_da_tcc…html | `ad866fc` (HDR, vaga-lumes) | substituído pelo shell modular | HEAD restaurado; modular → `escada-da-coragem-tcc-2.0.html` |
| colmeia-transparente.html | `f55a39e`, `325fc13` | virou redirect p/ index.html | HEAD restaurado (premium); modular segue em `index.html` |
| Confeitaria de Bolos 3D/index.html | `3360af9` (premium) | substituído pelo build modular | build modular mantido; premium → `confeitaria-de-bolos-premium/index.html` |

Catálogo: ids adicionados a `DISTINCT_ENTRY_IDS` e nomes/variantes em `CONSOLIDATION_VARIANTS`
(`Sistema/scripts/lib/catalog.mjs`), para não aparecerem como "versões anteriores".

Escada: o worktree butterfly havia apagado `escada-da-coragem.html`; **não apagado** — mantido como "Escada da Coragem (clássica)".
