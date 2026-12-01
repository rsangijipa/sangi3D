# Relatório de QA

Ambiente: Chromium headless (Playwright), WebGL por software (SwiftShader), servidor estático local. **FPS medido nesse ambiente (≈7–18) não representa hardware real; nenhuma meta de 30/60 FPS foi comprovada.**

## Executado e aprovado (script automatizado)
Pupila dilata no escuro (≈0,25) e contrai na luz (≈0,09) com resposta gradual (valor intermediário medido 400 ms após o degrau); clique no mapa identifica as 4 regiões; setor angular idêntico ao ir a ×6000 e voltar; estágio cósmico rotulado "Ficção" e banner trocado; seis transições rápidas seguidas sem erro; captura de 2 pares macro/cósmico; 8 reconstruções por troca de qualidade sem acúmulo (geometrias e texturas iguais ao baseline); persistência após recarregar (regiões, presets, setor); roda amplia; ausência de erros de console; viewport Pixel 7 com botões ≥ 44 px.

## Corrigido durante o QA
Córnea lavava a pupila (opacidade escalava o reflexo): agora é filme reflexivo aditivo; densidade do campo polar baixa demais; cosmos acinzentado (cores complementares misturadas) e névoa colada à câmera; enquadramento em retrato cortava o olho.

## Não testado
Hardware real, Safari/Firefox, desempenho, áudio audível, pinça real em toque físico, perda de contexto WebGL provocada, importação de JSON malformado, execução em iframe no launcher. O desfoque de profundidade de campo (CSS) não foi avaliado visualmente.
