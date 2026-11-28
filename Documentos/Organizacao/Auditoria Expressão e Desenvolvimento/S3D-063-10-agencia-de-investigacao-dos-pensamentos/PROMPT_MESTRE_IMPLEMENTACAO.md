# Prompt mestre — S3D-063, Agência de Investigação dos Pensamentos

Trabalhe no workspace Ambientes 3D, com **Jogos/3 - Expressao e Desenvolvimento/10-agencia-de-investigacao-dos-pensamentos/** como referência inicial. A base existente usa Three.js 0.183.2, TypeScript e Vite. Preserve a entrada do launcher, o formato dos dados e as opções de som e pausa que o jogo já oferece.

## Baseline

`src/game/content.ts` organiza um caso fictício. `tests/browser.mjs` contém classificação como Fato e criação de ligação no painel.

Abertura sem ocorrências registradas em 1366 × 768 e 390 × 844. Testes de regras: 5 aprovados.

**Verificações funcionais executadas.** WebGL2 inicializado · classificação e grafo de conexões · pausa congela simulação · exportação JSON voluntária · reinício exige confirmação · 1920×1080, 1280×720, 390×844, 360×640, tablet e paisagem · reload offline com cache local.

Execute npm test na pasta do jogo. Sirva dist/index.html com node Sistema/launcher/server.mjs --no-prebuild a partir da raiz. Reproduza a ação principal e registre entrada, mudança de estado, saída visual e alternativa por teclado. Inspecione primeiro `src/game/content.ts`, `src/scene/experience.ts` e `src/ui/interface.ts`.

## Implementação proposta

1. **Fluxo.** Abrir um caso fictício → classificar observação, interpretação e lacuna → ligar duas hipóteses → rever sem pontuação. Use estados e ferramentas existentes para a primeira sequência. Mostre uma instrução por vez, ofereça saída e retorno ao modo livre ou à tela anterior.
2. **Ambiente e recursos.** Quadro de evidências com etiquetas e símbolos, foco no cartão atual e alternativas ao arraste. Móveis e luz devem apoiar a leitura. Valide enquadramentos antes de adicionar geometria. Use recursos locais. Registre origem, licença, escala e impacto de assets novos.
3. **Controles e conforto.** Faça a ação principal funcionar com toque e teclado. Preserve foco e alternativa textual. Respeite preferência por movimento reduzido e mantenha som opcional. Evite persistência involuntária de texto pessoal. Em conteúdo reflexivo, preserve alternativas sem notas de valor.
4. **Aceitação.** Classificar e conectar por teclado e toque, desfazer, reorganizar e fechar a revisão sem exigir texto pessoal nem penalizar hipóteses alternativas. Verifique estado, imagem e retorno após pausa ou desfazer conforme o fluxo.

## Entrega

Teste rota direta e launcher em 1366 × 768 e 390 × 844, com retrato e paisagem no roteiro completo. Em projeto com teste de navegador que grava capturas, direcione os resultados para saída temporária. Distinga canvas presente de quadro renderizado e acione o fluxo principal. Compare imagens da mesma câmera. Registre dispositivo, qualidade, backend, tempo de quadro p95 e recursos ausentes se houver mudança no render. Documente o que foi medido e o que ficou pendente.
