# Cenas contemplativas — implementação e QA

Escopo: somente os HTML de 32-string-art, 34-lago-das-vitorias-regias e 37-atelie-de-aquarela. Three.js r128 preservado. Alterações pré-existentes preservadas; sem commit ou publicação.

## 32 — String Art
Antes: madeira apenas com textura de cor; gesto interrompido pelo sistema podia manter arraste ativo.
Depois: relevo sutil da madeira usa clone linear da textura, acabamento mais fosco e sem metalicidade; pointercancel e blur encerram o gesto pelo mesmo fluxo de pointerup.

## 34 — Lago das vitórias-régias
Antes: reflexão da água uniforme; smoothstep com limites invertidos (resultado indefinido em GLSL); cancelamento de toque não limpava arraste.
Depois: variação procedural lenta de copa refletida, sem custo de render target; margem usa 1-smoothstep com limites crescentes; cancelamento/perda de captura encerra arraste e blur limpa teclas pressionadas.
A reflexão de copa é aproximação artística, não reflexão geométrica de objetos.

## 37 — Ateliê de aquarela
Antes: mesa com cor de madeira sem relevo; paleta diretamente sobre a mesa; cancelamento podia manter pintura/órbita/áudio do pincel.
Depois: madeira com bump linear separado, pano de algodão fosco sob a paleta com pequenas dobras, cancelamento e blur encerram pintura e som; blur limpa o atalho temporário de órbita.

## Verificação desktop e mobile
Comando: node docs/audit/lote-subagentes-contemplativas/qa.mjs interaction
Chrome headless com SwiftShader; desktop 1440×900 e mobile emulado 390×844, seguido de resize 1280×800 e 844×390. Uma página por vez.
Nas 6 combinações: nenhum pageerror, nenhum overflow horizontal. Cliques em controles, cancelamento de ponteiro, blur e resize executados. Resultados completos: before.json, after.json, interaction.json.

## Capturas
Arquivos before/after por cena e desktop/mobile. Capturas iniciais do lago foram substituídas após aguardar o carregador desaparecer. O before do lago foi reconstruído revertendo em memória apenas as duas mudanças visuais da água, sem alterar os arquivos implementados. As outras capturas before são do HTML anterior às alterações desta execução.

## Limites
Loopback 5313 retornou ERR_CONNECTION_TIMED_OUT neste ambiente. QA serviu arquivos locais por interceptação Playwright no mesmo URL, preservando resolução de caminhos; isso comprova inicialização/interações da página, não integração HTTP real do launcher. Mobile é emulação, não aparelho físico. Não houve medição de desempenho ou validação perceptual por usuários. Mudanças de aparência são sutis; o pano aparece melhor em ângulos orbitais. Texturas procedurais e animação não são determinísticas entre capturas.

## Verificação do shader do lago
Reteste restrito ao lago aguardando loading-screen oculto; captura de console.error para THREE.WebGLProgram, VALIDATE_STATUS e shader error, além de pageerror. Resultados em afterlake.json; nenhuma falha capturada em desktop/mobile. Capturas before/after do lago verificadas após ocultar carregador.
