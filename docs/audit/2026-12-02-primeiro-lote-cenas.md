# Execução — primeiro lote de cenas 3D

Base: branch `feat/evolucao-visual-etapa1-terrario`; trabalho prévio preservado. As caixas do inventário geral permanecem abertas até cumprir o aceite integral, não apenas as correções aqui registradas.

## A Arquitetura das Lamelas

- Falha reproduzida: PNG de Foto era transparente em WebGL 2, tanto na vista geral quanto na microscópica, porque a cena ativa não estava acessível à função de captura.
- Alteração: exposição da cena ativa para renderização no momento da captura, preservando as duas vistas. Sem alteração de assets ou dependências.
- Evidência: [auditoria focal](arquitetura-das-lamelas.md), incluindo medidas, versões e imagens. Chrome/Windows headless, SwiftShader, 390×844: foto passou de 0 para 329.160 pixels opacos nas duas vistas. Cinco vistas e cinco luzes testadas; rota HTTP 200, sem pageerror ou respostas HTTP de erro.
- Pendente: WebGPU, dispositivos físicos, seleção de lamelas, reset e ponte completa. Não considerar a cena aceita integralmente.

## A Engenharia da Teia de Aranha

- Redução de densidade e altura do capim de fundo, que competia visualmente com a teia. Imagens de comparação em `Cenas 3D/Jogos/7 - Cenas 3D/51-a-engenharia-da-teia-de-aranha/codex-avaliacao-teia.png` e `codex-avaliacao-teia-depois.png`; as capturas foram feitas em momentos distintos da simulação, portanto servem para análise visual qualitativa.
- Corrigida a interceptação de atalhos modificados e de espaço em botões focados. Fontes: `src/components/ImmersiveHUD.tsx`, `src/scene/botanicalScene.ts`; build `dist` atualizado com anterior preservado.
- Verificados carregamento e atalhos no Chrome headless/WebGL software em 1280×720 e 390×844, sem pageerror; `npm run lint` e `npm run build` passaram. O ciclo `sangi:pause`, `sangi:resume` e `sangi:reset` foi corrigido e testado no build servido, incluindo pausa manual e pausa antes de a cena ficar pronta; `node --test tests/launcher-lifecycle.test.cjs` passou. Pendente: teste em dispositivo físico e avaliação completa das interações.

## A Engrenagem Natural da Pinha

- Corrigidos atalhos com Ctrl/Meta/Alt e foco em controles; ação de foto não interfere com campos e botões. Arquivo: `Cenas 3D/Jogos/7 - Cenas 3D/43-engrenagem-natural-da-pinha/index.html`.
- Chrome headless/SwiftShader, 1280×720 e 390×844: HTTP 200, seis vistas, três presets e testes de teclado sem pageerror. Não houve avaliação estética nem teste físico; cenário permanece aberto para revisão visual.

## A Parede da Lagartixa

- Atalhos globais causavam reinício ao pressionar Ctrl/Meta/Alt+R e ativavam o destino ao pressionar espaço em botão focado. O teste reproduziu três reinícios e um destino indevido antes da correção.
- `lab.mjs`: ignorar modificadores e respeitar controles focados, mantendo Escape disponível. Criado `test/keyboard.test.mjs` para testar a cena real em Chrome com WebGL em software.
- `node --test "Cenas 3D/Jogos/7 - Cenas 3D/parede-da-lagartixa/test/keyboard.test.mjs" "Cenas 3D/Jogos/7 - Cenas 3D/parede-da-lagartixa/test/state.test.mjs"`: 12 testes passaram, incluindo as 11 verificações existentes de navegação e estado. Sem pageerror no teste de teclado. Mobile e revisão visual completos não executados.

## Abrigo na Serra

- A trilha existente ganhou solo mais escuro e capim progressivamente mais ralo junto à entrada, preservando a composição. Fonte: `Cenas 3D/Jogos/7 - Cenas 3D/23-abrigo-na-serra/index.html`.
- Comparação em `abrigo-na-serra/antes-desktop.png`, `depois-desktop.png` e `depois-retrato.png`. Chrome headless/SwiftShader em 1280×720 e 390×844: rota 200, ações de porta, luz, vento e ajuda funcionaram, sem pageerror.
- Pendente: GPU e celular físicos, teste integral de acessibilidade e performance sustentada.

## Validação e continuidade

Os resultados acima são por amostra e não demonstram conclusão das 68 cenas ou dos 162 recursos. As alterações foram feitas em arquivos separados por agentes, com revisão de integração neste lote. Prosseguir conforme o plano geral, mantendo cada item em aberto até concluir testes de cena, launcher, acessibilidade e responsividade aplicáveis.
