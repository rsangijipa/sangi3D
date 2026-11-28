# Prompt mestre — S3D-068, Farol da Atenção

Trabalhe no workspace Ambientes 3D, com **Jogos/3 - Expressao e Desenvolvimento/15-farol-da-atencao/** como referência inicial. A base existente usa Three.js 0.183.2, TypeScript e Vite. Preserve a entrada do launcher, o formato dos dados e as opções de som e pausa que o jogo já oferece.

## Baseline

`tests/browser.mjs` aciona rotação do feixe e marcação de um barco. Há menu de som na abertura e controles por descrições na documentação.

Abertura sem ocorrências registradas em 1366 × 768 e 390 × 844. Testes de regras: 5 aprovados.


Execute npm test na pasta do jogo. Sirva dist/index.html com node Sistema/launcher/server.mjs --no-prebuild a partir da raiz. Reproduza a ação principal e registre entrada, mudança de estado, saída visual e alternativa por teclado. Inspecione primeiro `src/scene/experience.ts`, `src/game/content.ts` e `src/ui/interface.ts`.

## Implementação proposta

1. **Fluxo.** Buscar um barco por descrição → marcar o alvo → ajustar o número de estímulos → rever a busca livremente. Use estados e ferramentas existentes para a primeira sequência. Mostre uma instrução por vez, ofereça saída e retorno ao modo livre ou à tela anterior.
2. **Ambiente e recursos.** Preservar horizonte e fundos escuros legíveis. Reduzir dispersão do feixe e dar rótulo correspondente ao barco, com modo estático. Valide enquadramentos antes de adicionar geometria. Use recursos locais. Registre origem, licença, escala e impacto de assets novos.
3. **Controles e conforto.** Faça a ação principal funcionar com toque e teclado. Preserve foco e alternativa textual. Respeite preferência por movimento reduzido e mantenha som opcional. Evite persistência involuntária de texto pessoal. Em conteúdo reflexivo, preserve alternativas sem notas de valor.
4. **Aceitação.** Localizar um barco por teclado usando a descrição e confirmar a marcação com redução de movimento e áudio desligado. Verifique estado, imagem e retorno após pausa ou desfazer conforme o fluxo.

## Entrega

Teste rota direta e launcher em 1366 × 768 e 390 × 844, com retrato e paisagem no roteiro completo. Em projeto com teste de navegador que grava capturas, direcione os resultados para saída temporária. Distinga canvas presente de quadro renderizado e acione o fluxo principal. Compare imagens da mesma câmera. Registre dispositivo, qualidade, backend, tempo de quadro p95 e recursos ausentes se houver mudança no render. Documente o que foi medido e o que ficou pendente.
