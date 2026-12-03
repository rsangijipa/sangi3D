# Cenas botânicas — lote 28, 29 e 30

Arquivos alterados: somente index.html de 28-cosmos-sulphureus, 29-cosmo-laranja e 30-rosa-de-jardim. Preservadas alterações locais existentes, Three r128 e dependências locais.

## 28 — Cosmos sulphureus
Pétalas menos uniformes em largura e distribuição angular, superfície mais fosca sem metal; preservados nervuras, recortes e shader de translucidez. Correção do salto de câmera ao terminar pinça (posição do dedo restante reancorada). Cancelar toque deixa de acionar inspeção.

## 29 — Cosmo laranja
Acabamento menos plástico (roughness 0,61, clearcoat 0,025), emissão reduzida 0,14 → 0,055 para preservar modelagem pela luz. Inclinações das pétalas variam sutilmente. Cancelamento de ponteiro limpa arrasto e pinça.

## 30 — Rosa de jardim
Pétalas acetinadas (roughness 0,74, clearcoat 0,035), base creme rosada, borda blush e leves ondulações de superfície. Reduzida emissão no miolo. Pointercancel deixa de executar inspeção. Barra de vistas mantém largura intrínseca dos botões e permite rolagem, eliminando textos sobrepostos no celular.

## Retrato nas três cenas
Zoom de projeção proporcional ao aspecto reduz corte lateral extremo em telas estreitas. Presets e distâncias continuam disponíveis, zoom manual continua funcional. Em paisagem/desktop zoom de projeção é 1.

## Verificação
Playwright Chromium SwiftShader, uma página por vez, desktop 1440×900 e mobile emulado 390×844. Capturas before/after PNG por cena e viewport e resultados em before.json/after.json. Primeira passagem: seis cenários abriram canvas, sem pageerror e sem overflow horizontal. Passagem final inclui clique de preset, arrasto e pointercancel. Capturas after são anteriores ao clique para comparação com a mesma vista inicial.

Servidor Launcher 5312 iniciou, mas acesso localhost por browser e Invoke-WebRequest apresentou timeout. A validação isolada usou interceptação Playwright dos URLs locais respondendo arquivos reais do workspace; não constitui prova da rota HTTP do Launcher. Google Fonts externo não é requisito de execução. Não foram medidos FPS, aparelho físico, áudio perceptual ou fidelidade científica. Pinça real não foi automatizada (correções revisadas pelo fluxo de eventos).

Comparação visual: arquivos *-before.png e *-after.png, mantendo viewport e preset inicial. Macro pode recortar pétalas intencionalmente; presets jardim/perfil/orbita oferecem contexto. Não adicionados assets ou draw calls.

Resultado final: 6/6 cenários desktop/mobile emulados sem pageerror e sem overflow; clique de preset, arrasto e evento de cancelamento executados. Inspeção visual final da rosa em retrato confirmou mais contexto da corola e barra sem textos sobrepostos. Browser encerrado após os testes.
