# Vale das Portas — Sangi3D 082

MVP independente baseado no briefing 082. Nenhum outro jogo foi alterado. Não há integração verificada com launcher.

## Executar

- Abra `Vale-das-Portas.html` (versão de arquivo único, distribuída separadamente) em Chrome/Edge/Firefox com WebGL e internet. O único recurso externo é Three.js 0.170.0 via jsDelivr. Não é offline.
- Para editar o projeto modular, descompacte e execute `python -m http.server 8080` na pasta, depois acesse `http://localhost:8080`. A aplicação tenta `vendor/three.module.js` antes da CDN. Para execução offline, obtenha a distribuição oficial Three.js 0.170.0 e copie o módulo e quaisquer módulos importados por ele para `vendor/`, incluindo a licença MIT. Não incluídos neste pacote por indisponibilidade de rede.
- WASD/setas: caminhar; arrastar: olhar; roda: zoom; E ou botão de contexto: abrir, atravessar e recolher. Atlas aproxima da porta e permite favoritos. Botão voltar preserva posição e orientação de origem. No celular, setas virtuais e arraste; sem pointer lock.
- Pausa oferece qualidade, volume, mute, movimento reduzido, reinício e saída. Persistência local de lembranças, portas, favoritos e preferências. A reabertura inicia no vale, não no último mundo.

## Espaço e regras

Praça circular (origem x=0, z=9), trilha central, portas em (-5,-8), (0,-14), (5,-8), todas com eixo Y vertical e pivô lateral. Grafo: vale ↔ bosque, vale ↔ ruínas, vale ↔ lua. Cada destino possui um percurso e uma lembrança em (0,-13), retorno por porta ou HUD. O primeiro gesto abre a folha da porta; o segundo solicita travessia. Durante carga, cancelar conserva a origem; a troca só ocorre após a construção da nova cena. Coleta é única por destino. Sem pontuação nem bloqueios de progressão. A abertura explica controles; não há tutorial guiado completo ou quebra-cabeças adicionais.

## Arquivos
- `index.html`: HUD, abertura, atlas, pausa, carga.
- `style.css`: design responsivo, safe areas, foco, controles táteis.
- `state.mjs`: configuração dos mundos, serialização, regras de coleta/favoritos/travessia.
- `scene.mjs`: terreno, assets procedurais, materiais, iluminação, colisores e instâncias.
- `main.mjs`: render, câmera, interação, transições, persistência, efeitos sonoros e qualidade.
- `test.mjs`: testes de estado via Node.
- `assets.json`: manifesto de famílias de assets.

## QA e limitações
- Node 22.16.0: `node --check` nos três módulos e `node test.mjs`: aprovados. Testes cobrem bloqueio de portal, os três destinos, coleta única, retorno de pose, favoritos, persistência e reset do estado. Não comprovam o fluxo visual.
- `npm pack three@0.170.0` e tentativa de CDN falharam por DNS indisponível. Chromium/Playwright também bloqueou as navegações de teste por política (`ERR_BLOCKED_BY_ADMINISTRATOR`), inclusive tentativa com URL interceptada. Assim, nenhuma renderização, captura, teste de toque, viewport, cancelamento visual, FPS, p95, draw calls ou ciclo de descarte foi confirmado. Não declarar compatibilidade mobile comprovada.
- Arte procedural estilizada, não fotorrealismo comprovado. Água é superfície visual, não simulação; portal tem superfície emissiva, não prévia ao vivo do destino. Colisores aproximados, física cinemática. Sem música nem áudio ambiente; somente efeitos originais sintetizados por gesto. Sem texturas PBR de dados externas; materiais standard com roughness e metalness. A qualidade automática usa média de frame time com histerese, não uma medição de p95.
- Próximos passes: validar execução WebGL e screenshots nos cinco viewports, testar cancelamento e recuperação de contexto, refinar madeira e metal com mapas procedurais, melhorar água/reflexos, colisores e descarte, medir performance em aparelhos reais e verificar contrato de launcher. `window.Sangi082` expõe `getState()` e `dispose()` preliminar; listeners globais não são removidos por completo, portanto use isolamento por iframe até homologação.
