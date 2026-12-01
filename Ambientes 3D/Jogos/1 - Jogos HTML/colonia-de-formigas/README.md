# Sangi3D 126 — Colônia de formigas

MVP independente. Abra o HTML único distribuído ou sirva esta pasta (`python -m http.server 8000`) e abra localhost:8000. O motor 3D importa Three.js r170 de jsDelivr, requer internet e WebGL; sem acesso, o mapa 2D preserva a simulação e as ações. Não há integração comprovada com o launcher Sangi3D. Não há coleta de dados, conta ou servidor de aplicação.

## Arquitetura
- `simulation.js`: grafo, seed 126, agentes, difusão, evaporação, alimento, abertura de novas galerias e histórico, passo de 0,05 s virtual.
- `scene.js`: Three.js r170, malha de relevo em corte, câmera, instâncias de operárias, seleção e adaptação de pixel ratio.
- `app.js`: interface, comparação simultânea com referência de mesma seed, mapa Canvas 2D, atualização, pausa quando aba oculta.
- `index.html`: HTML e CSS responsivos.
- `assets.json`: manifesto de elementos procedurais.

## Decisões
Escalas de cena ilustrativas, sem equivalência física especificada. Operárias genéricas, 80 agentes; nenhuma espécie ou validação biológica. Bloqueio devolve agente ao nó anterior, sem reforço da trilha bloqueada; novas galerias liberadas após 12 entregas e 18 segundos virtuais de escavação. Modelo probabilístico, não previsão biológica. A referência corre em paralelo sem intervenção. Seleção via lista é alternativa ao clique. Sem áudio nesta versão. Snapshot interno serializável, sem salvamento/importação na interface. Encerrar pausa e permite nova sessão, não descarrega a página.

## QA observado
- Node 22: sintaxe dos três JS; execução de duas simulações de mesma seed por 2000 passos, snapshots iguais. Rota 0 bloqueada por 400 passos adicionais: feromônio 0,090495 → 0,013535; tráfego de entrada permanece 409. Escavação completa ao final. 
- Chromium via Playwright, HTML único injetado com set_content: pausa, alimento, cancelamento, bloqueio/reabertura, reset, ajuda; cinco viewports 360×800, 390×844, 844×390, 768×1024, 1366×768 sem overflow horizontal; alternância de abas em larguras <=800; zero pageerrors nesse teste.
- Servidor local bloqueado pelo navegador de ambiente; CDN sem resolução DNS. Cena Three.js não executada nem inspecionada visualmente. Captura é do mapa 2D. Não verificados: WebGL, raycasting real, qualidade visual 3D, GPU, FPS/p95, toque físico, Firefox/WebKit, descarte de contexto e ciclos de launcher. Não se afirma conclusão dos sete passes.

## Próximos passes
Validar cena 3D em navegador com WebGL e acesso à biblioteca; melhorar escavação visual e seleção macro individual; refinar materiais/raízes e anatomia, oclusão e iluminação; reduzir movimento, adicionar áudio opcional, descarte completo e integração com launcher real; calibrar com especialista; testar em dispositivos físicos. Documentação de referência: https://threejs.org/docs/.
