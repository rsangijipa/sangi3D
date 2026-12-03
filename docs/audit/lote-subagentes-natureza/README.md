# Lote natureza — implementação

## 26 — Euphorbia sob o Céu
Rim antes amarelo fixo e forte (1,1), inclusive no crepúsculo. Agora cor e intensidade acompanham o sol; rebote acompanha céu/solo. Preserva geometria, shader botânico e versão Three r128. Painel com altura limitada, rolagem e estado aria-expanded.

## 27 — Beira do Igarapé
Areia com albedo reduzido (f2e6cc → d8ccb2) e metalness zero; luz de contorno menos saturante e rebote de margem acompanha clima/intensidade ambiente, inclusive noite. Barra superior empilha no celular, botões quebram linha e subtítulo técnico deixa área livre; dock mantém rolagem.

## 31 — Crepúsculo Beira Rio
Preenchimentos frontal/lateral antes constantes em 1,8 e 0,8, mesmo à noite. Agora caem com o horário, com cor frontal fria ao anoitecer; mantém luz principal, shader de água e controles existentes.

## Mobile e acesso
Nas três: alvos coarse de 44px, foco visível, painéis com rolagem e altura limitada, safe area e paisagem curta. Viewport permite zoom de página. Sem novas dependências.

## Verificação
Comandos: `node docs/audit/lote-subagentes-natureza/qa.mjs before` e `node docs/audit/lote-subagentes-natureza/qa.mjs after`.
Playwright Chromium/SwiftShader; 1440×900 desktop e 390×844 toque. Origem virtual interceptada com arquivos locais, porque loopback HTTP do ambiente falhou. Fontes externas bloqueadas; não há falha de JavaScript atribuída a fontes. Resultados em before-results.json e after-results.json: cada cena abriu canvas nas duas dimensões, sem pageerror e sem overflow horizontal.
Capturas nomeadas por cena/fase/dispositivo. Backups before.html representam o estado local recebido, preservando alterações prévias. A primeira coleta de capturas ocorreu cedo no fade do carregamento; script atualizado para aguardar loader invisível antes das capturas finais. Não são benchmarks de GPU real, nem validação da rede HTTP do launcher, nem prova de orientação/safari físico. Nenhum commit/publicação.

Coleta final antes/depois concluída aguardando loader: 12 capturas finais, 12 aberturas sem pageerror, canvas presente e sem overflow horizontal. Parse dos scripts inline das 3 cenas passou via node:vm. Limite visual constatado: pedras frontais da cena 31 permanecem silhuetas muito escuras em ambas as fases; este lote não corrige esse aspecto pré-existente. Não houve teste automatizado dos gestos/painéis por clique nem benchmark.
