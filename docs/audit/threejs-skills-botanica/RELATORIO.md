# Threejs-skills — Botânica 35 e 36

Aplicados threejs-director → lighting → tsl-materials. Mantido Three r128/WebGL existente conforme escopo autorizado; usados os princípios de proporção das fontes, variação física e separação macro/micro. Nenhuma importação TSL/WebGPU incompatível.

## Universo dentro de uma flor (35)
- Luz matinal: recorte 2,15 → 1,35; fill esverdeado 0,85 → 0,48 com tonalidade mais neutra. Reduzida competição com fonte principal 2,35.
- Pétalas: roughness por espécie +0,09 e clearcoat 0,14 → 0,06, com relevo geométrico fino sem novos meshes.
- Rosa: perfil obovado mantém largura na borda superior, corrigindo pontas agudas produzidas pelo fechamento senoidal a zero.
- Retrato: painel começa recolhido; espécies mantêm largura e rolam; projeção mostra mais contexto.
- Toque: pinça em modo orbital, reancoragem após retirar dedo; cancelamento limpa arrasto. Clique usa coordenada atual e não interpreta arrasto rápido como autofocus.

## Jardim de orquídeas (36)
- Superfície distingue espécies: Vanda menos áspera; demais pétalas acetinadas; labellum do sapatinho mantém maior lustro. Reduzida emissão das pétalas 0,09 → 0,025.
- Musgo: normalScale 1,5 → 0,65. Aumentado suavemente sky fill diurno; pétalas recebem ondulação em escala proporcional à largura.
- Retrato: visão geral oferece contexto de tronco, bancada e raízes; dock sem textos sobrepostos; telemetria afastada da barra de modos.
- Pinça deixa de ser interpretada como tap, reancora dedo restante e cancelamento encerra gesto.

## Evidências e validação
8 PNG before/after, desktop 1440×900 e retrato 390×844. Todos aguardaram #loader invisível, uma página/context por vez. before.json/after.json: 4/4 cenários com canvas, sem pageerror e sem overflow horizontal. rose-final.json contém repetição final do 35 após ajuste do contorno da rosa.

interactions.json: dois cenários retrato, CDP touchStart com dois dedos → touchMove → retirada de um dedo → deslocamento do restante → touchCancel, mais arrasto de mouse. 35 alternou para orquídea e acionou escala; 36 acionou bancada. Sem pageerror/overflow. Não medido numericamente deslocamento da câmera; correção validada também pelo fluxo do código. Scripts qa.mjs/interactions.mjs/rose-final.mjs permitem repetição.

Sintaxe de scripts inline validada por vm.Script nos dois HTML. Sem novas dependências, draw calls ou assets.

## Limites
Capturas não são comparação pixel exata: partículas/vento/animação continuam ativos. Desktop e retrato são Chromium SwiftShader emulado, não aparelho físico nem medida FPS. Browser QA respondeu URLs locais por page.route com arquivos reais do workspace, contornando timeout de loopback previamente observado; não prova HTTP do Launcher. Fontes externas não são necessárias à execução. Não avaliados áudio perceptual, precisão botânica científica ou acessibilidade completa. Nenhum commit/publicação; shared, catálogo e launcher intactos.
