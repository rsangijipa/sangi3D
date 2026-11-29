# Prompt mestre — S3D-066, Central dos Planos Alternativos

Trabalhe no workspace Ambientes 3D, com **Jogos/3 - Expressao e Desenvolvimento/13-central-dos-planos-alternativos/** como referência inicial. A base existente usa Three.js 0.183.2, TypeScript e Vite. Preserve a entrada do launcher, o formato dos dados e as opções de som e pausa que o jogo já oferece.

## Baseline

`tests/browser.mjs` reúne bloqueio anunciado, troca de agulha e verificação de avanço. O README descreve uma maquete ferroviária.

Abertura sem ocorrências registradas em 1366 × 768 e 390 × 844. Testes de regras: 5 aprovados.


Execute npm test na pasta do jogo. Sirva dist/index.html com node Sistema/launcher/server.mjs --no-prebuild a partir da raiz. Reproduza a ação principal e registre entrada, mudança de estado, saída visual e alternativa por teclado. Inspecione primeiro `src/scene/experience.ts`, `src/game/rules.ts` e `src/ui/interface.ts`.

## Implementação proposta

1. **Fluxo.** Traçar rota simples → apresentar bloqueio anunciado → comparar desvios → iniciar outra viagem livre. Use estados e ferramentas existentes para a primeira sequência. Mostre uma instrução por vez, ofereça saída e retorno ao modo livre ou à tela anterior.
2. **Ambiente e recursos.** Sinalização por forma, cor e texto. Câmera de mapa e câmera de maquete usam os mesmos marcos de rota. Valide enquadramentos antes de adicionar geometria. Use recursos locais. Registre origem, licença, escala e impacto de assets novos.
3. **Controles e conforto.** Faça a ação principal funcionar com toque e teclado. Preserve foco e alternativa textual. Respeite preferência por movimento reduzido e mantenha som opcional. Evite persistência involuntária de texto pessoal. Em conteúdo reflexivo, preserve alternativas sem notas de valor.
4. **Aceitação.** Trecho bloqueado impede partida e informa o motivo. Escolher desvio válido muda o caminho, e o trem retoma viagem pelo novo trecho. Verifique estado, imagem e retorno após pausa ou desfazer conforme o fluxo.

## Entrega

Teste rota direta e launcher em 1366 × 768 e 390 × 844, com retrato e paisagem no roteiro completo. Em projeto com teste de navegador que grava capturas, direcione os resultados para saída temporária. Distinga canvas presente de quadro renderizado e acione o fluxo principal. Compare imagens da mesma câmera. Registre dispositivo, qualidade, backend, tempo de quadro p95 e recursos ausentes se houver mudança no render. Documente o que foi medido e o que ficou pendente.
