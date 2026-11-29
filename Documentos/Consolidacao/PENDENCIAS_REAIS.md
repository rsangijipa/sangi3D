# Pendências Reais

1. **Disco C: cheio (≈9,6 MB livres)**. Os commits (~35 MB) não foram feitos. Liberar espaço e então commitar.
2. `test/v2-e2e/` aponta para `launcher/server.mjs` e `launcher/01_Jogos_HTML` (estrutura antiga) — 55 testes cancelados. Atualizar para `Sistema/launcher/`.
3. Escada da Coragem premium: 1 recurso 404 no desktop.
4. Busca do launcher e toque em aparelho real não testados.
5. `Jogos/Ateliê dos Aromas/` sendo desenvolvido por outro agente — integrar/commitar quando ele terminar.
6. Decidir, por jogo, se a versão premium monolítica e a modular devem ser fundidas em uma só (hoje coexistem).
7. Os ~40 worktrees em `.claude/worktrees/` não fazem parte desta missão; auditar se têm trabalho não integrado.
8. Rodar `node Sistema/scripts/prepare-online-build.mjs` antes de publicar (não executado; sem espaço).
