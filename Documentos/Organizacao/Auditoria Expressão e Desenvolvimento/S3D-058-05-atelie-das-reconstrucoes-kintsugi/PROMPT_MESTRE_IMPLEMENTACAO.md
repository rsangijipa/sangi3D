# Prompt mestre — S3D-058, Ateliê das Reconstruções

Trabalhe no workspace Ambientes 3D, com **Jogos/3 - Expressao e Desenvolvimento/05-atelie-das-reconstrucoes-kintsugi/** como referência inicial. A base existente usa Three.js 0.183.2, TypeScript e Vite. Preserve a entrada do launcher, o formato dos dados e as opções de som e pausa que o jogo já oferece.

## Baseline

`src/game/rules.ts` usa `jointAvailable`, `coverage` e `dispatch` para encaixe, laca e pigmento. `src/storage.ts` existe. Há três presets de cerâmica na documentação.

Abertura sem ocorrências registradas em 1366 × 768 e 390 × 844. Testes de regras: 5 aprovados.

**Ensaio funcional.** Bancada, encaixe, desfazer/refazer, IndexedDB, exportação, perfis de qualidade e fallback WebGL passaram. A suíte encerrou com falha na leitura imediata do evento resume na linha 186. Repetição focada recebeu o evento em 3/3 execuções quando aguardado, e a leitura imediata se antecipou ao evento em uma delas.

Execute npm test na pasta do jogo. Sirva dist/index.html com node Sistema/launcher/server.mjs --no-prebuild a partir da raiz. Reproduza a ação principal e registre entrada, mudança de estado, saída visual e alternativa por teclado. Inspecione primeiro `src/game/rules.ts`, `src/ui/layout.ts` e `src/storage.ts`.

## Implementação proposta

1. **Fluxo.** Encaixar um fragmento sinalizado → aplicar laca → pigmento na mesma junta → revisão opcional ou composição livre. Use estados e ferramentas existentes para a primeira sequência. Mostre uma instrução por vez, ofereça saída e retorno ao modo livre ou à tela anterior.
2. **Ambiente e recursos.** Luz rasante na junta, contraste entre cerâmica e laca, reflexo do dourado restrito ao acabamento. Guiar câmera sem tapar a bancada. Valide enquadramentos antes de adicionar geometria. Use recursos locais. Registre origem, licença, escala e impacto de assets novos.
3. **Controles e conforto.** Faça a ação principal funcionar com toque e teclado. Preserve foco e alternativa textual. Respeite preferência por movimento reduzido e mantenha som opcional. Evite persistência involuntária de texto pessoal. Em conteúdo reflexivo, preserve alternativas sem notas de valor.
4. **Aceitação.** Completar uma junta nas duas modalidades de input, desfazer/refazer e conferir que encaixe, laca e pigmento retornam de forma independente. Verifique estado, imagem e retorno após pausa ou desfazer conforme o fluxo.

## Entrega

Teste rota direta e launcher em 1366 × 768 e 390 × 844, com retrato e paisagem no roteiro completo. Em projeto com teste de navegador que grava capturas, direcione os resultados para saída temporária. Distinga canvas presente de quadro renderizado e acione o fluxo principal. Compare imagens da mesma câmera. Registre dispositivo, qualidade, backend, tempo de quadro p95 e recursos ausentes se houver mudança no render. Documente o que foi medido e o que ficou pendente.
