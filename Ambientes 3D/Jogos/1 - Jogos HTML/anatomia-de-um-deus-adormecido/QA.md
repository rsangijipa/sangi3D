# Relatório de QA

Ambiente: Chromium headless (Playwright), WebGL por software (SwiftShader), servidor estático local. **FPS medidos nesse ambiente (≈6–7) não representam hardware real; nenhuma meta de 30/60 FPS foi comprovada.**

## Executado e aprovado (script automatizado)
Registro de observações por F; prioridade entre observação e portal no poro; portal bloqueado até um ciclo respiratório completo; entrada no órgão e nos capilares; seleção de vaso; hipótese (resposta errada rejeitada, correta aceita com dados medidos); retorno entre níveis; balanço de nutrientes |erro| < 1e-6 após variar os três parâmetros nos limites; fluxos finitos; **10 travessias de escala sem acúmulo** (geometrias 8→8, texturas 2→2); persistência após recarregar; pausa/retomada via `__SANGI_PAUSED__`; modo contemplativo; ausência de erros de console; viewport Pixel 7 com toque (joystick visível, botões ≥ 44 px).

## Corrigido durante o QA
Wrap de partículas fora de [0,1] quebrava o loop; poro ganhava do portal por empate de distância; rota abria antes de um ciclo completo; sobreposição do HUD em telas estreitas.

## Não testado
Hardware real e dispositivos móveis físicos; desempenho; Safari/Firefox; perda real de contexto WebGL (tratada no código, não provocada); áudio audível; importação de JSON malformado; gestos de pinça; execução dentro do launcher em iframe.
