# Validação realizada — 29/11/2026

Projeto: Ateliê dos Aromas. Execução em Windows/PowerShell, Node 26.5.0, Chrome 158.0.8127.37 headless. As datas ISO do JSON são UTC; a data editorial usa America/Manaus. Não houve medição de FPS em hardware de referência.

| Comando | Diretório | Resultado |
| --- | --- | --- |
| `npm run test` | Jogo | Exit 0; oito arquivos; 135 testes aprovados |
| `npm run build` | Jogo | Exit 0; `tsc --noEmit` + Vite 5.4.21; 117 módulos; build em 4,04 s nesta execução |
| `node docs/auditorias/2026-11-29-game-quality-architect/verificar-navegador.mjs` | Jogo | Exit 0 na rodada final; 21 registros diagnósticos; JSON e capturas ao lado deste documento |
| `node Sistema/scripts/verify-catalog.mjs` | Raiz Ambientes 3D | Exit 0; 169 entradas, zero erros e zero avisos |
| `node Sistema/scripts/smoke-test.mjs` | Raiz Ambientes 3D | Exit 0; `/api/apps` e `/api/apps.json` HTTP 200, 169/169 rotas válidas |

`npm run release` não foi chamado como comando agregado; seus dois componentes (test e build) foram executados e aprovados. `generate-catalog.mjs` não foi executado: esta auditoria adiciona documentação/evidências e não altera experiências ou metadados do catálogo. Nenhum arquivo de implementação foi editado; `dist/` foi regenerado pelo build. A validação do catálogo existente e o smoke foram executados por cautela.

O runner inicia seu servidor Vite na porta 4183 e serve o build na 4180. Requer essas portas livres, Chrome instalado e Playwright resolvível no Node. Todos os caminhos de arquivos são derivados de `import.meta.url`. Fecha os servidores/contextos após a conclusão normal. É um diagnóstico que registra o comportamento atual: ele pode terminar com exit 0 e ter identificado defeitos do produto. Consultar os resultados individuais no JSON, sem interpretar o exit code como aprovação de todos os critérios.

A preparação dos estados é explícita: valores de dose iniciais, lotes prontos de presente/atacado, avanço da cura e mudança sintética de relógio. O percurso entre etapas e a observação de queima da receita r01 foram acionados pelos controles reais. Os testes não usam saves do navegador pessoal do usuário.

Capturas:

- `desktop-inicial.png`: inicialização com pedidos.
- `bancada-360x640.png`, `bancada-390x844.png`, `bancada-844x390.png`, `bancada-768x1024.png`, `bancada-1366x768.png`: matriz de viewport com mouse.
- `toque-390x844.png`: contexto com toque emulado e DPR 2.
- `fallback-canvas.png`: perda de WebGL.
- `producao-offline.png`: build carregado offline em caminho aninhado.

As capturas foram inspecionadas visualmente em desktop inicial, 360×640 e 844×390. As demais receberam inspeção automatizada de layout/estado; não afirmar revisão artística individual de todas.
