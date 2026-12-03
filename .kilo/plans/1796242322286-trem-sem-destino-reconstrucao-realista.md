# Reconstrução integral — Trem sem Destino (fidelidade à referência `cena.png`)

## Contexto

- **Alvo:** `Ambientes 3D/Jogos/5 - Sangi3D 15 Experiencias/05-trem-sem-destino/` — entrega **in-place** (decisão do usuário), preservando o contrato do launcher (`index.html` registrado no inventário/redirecionamentos).
- **Estratégia (decisão do usuário):** reescrita de `trem.js` reutilizando a arquitetura comprovada do arquivo atual (1.545 linhas): referencial local do trem (`s += v*dt`), reciclagem de terreno/trilhos/flora, interpolação de clima, pós-processamento custom (bloom + ACES + vinheta), áudio procedural, contrato de IDs do HUD (`index.html`), acessibilidade e perfis de qualidade.
- **Referência visual:** `cena.png` na própria pasta (não existe `cena.webp` no repositório — mesma imagem descrita pelo usuário; usar `cena.png` como referência prioritária). Foto: interior de vagão de luxo com **abóbada de vidro panorâmica**, arcos de nogueira, frisos de latão, poltronas verde-musgo, mesa circular com xícara de chá fumegante, livro verde, almofada e manta creme, paisagem alpina dourada (neve nas altas altitudes, coníferas, flores silvestres, névoa em vale, trilhos em curva).
- **Stack:** Three.js r187 vendorado em `Ambientes 3D/Sistema/shared/vendor/three.module.js`, WebGL2, ES modules, sem CDN. Manter `sangi-bridge.js` (caminho `../../../Sistema/shared/sangi-bridge.js` válido).
- **Obrigatório:** funcionalidades atuais preservadas (rotas 4×, climas 4×, chá 3 etapas, livro, cortinas, luminárias, sentar/levantar, passeio, modo paisagem, foto, pausa, qualidade, som, joystick mobile, teclado). Nada simulado só na interface.

## Divergências da cena atual vs. referência (gap list)

1. **Teto opaco** (cilindro BackSide + caixa escura): referência tem **abóbada de vidro transparente** com nervuras/arcos visíveis e céu/montanhas através dela.
2. **Janelas retangulares altas:** referência tem vãos com **arco superior curvo** e vidro contínuo do lambri até a borda do teto.
3. **Arcos estruturais de nogueira ausentes** (hoje só torus de latão achatado).
4. **Materiais sem mapas normais/roughness/AO dedicados** — painéis e tecidos parecem plásticos de perto.
5. **Poltronas box-like:** falta volume orgânico, costuras, trama de tecido, braços de madeira+latão.
6. **Sem feixes volumétricos** de sol pelas janelas; sem god-rays no pós.
7. **Mesa/xícara/livro genéricos:** referência pede mesa com borda de latão, xícara de cerâmica esmaltada com pires, livro com capas grossas, manta com franjas.
8. **Piso/carpete:** corredor lateral com passadeira estreita e piso central — hoje plano único.

## Plano de tarefas (ordem de execução)

### Fase 0 — Baseline e infraestrutura de validação
1. Servir `python -m http.server 8000` na raiz e capturar baseline do estado atual (desktop 1920×1080 e mobile 390×844) com Playwright/skill `webapp-testing`, do mesmo ângulo da referência (poltrona da janela, salão panorâmico).
2. Criar `docs/audit/trem-sem-destino/captura.cjs` reutilizável (padrão `docs/audit/jardim-zen/captura.cjs`) que captura ângulos fixos com seed/estado determinísticos: `referencia` (vão da foto), `corredor`, `teto`, `closeup-mesa`, `mobile`.

### Fase 1 — Arquitetura dos vagões (reconstrução visual integral)
3. **Abóbada de vidro:** substituir teto opaco por arco de vidro contínuo (raio ≈ 1,9 m, semicilindro achatado) em `glassMat` (shader existente de chuva/gotas estendido ao teto), com **casca externa** translúcida para sombras suaves e aro de latão na borda. Teto recebe sol real (sombras alongadas no carpete).
4. **Arcos de nogueira:** a cada vão de janela (pitch 3,6 m), arco estrutural `TorusGeometry`/`ExtrudeGeometry` (perfil de T invertido com bevel) atravessando o vagão de lambri a lambri, madeira nogueira escura com veios orientados ao longo do arco.
5. **Janelas arredondadas:** vãos com topo em arco (ExtrudeGeometry de contorno retângulo+semicírculo por janela em vez de plane retangular); vidro por janela para permitir cortinas por vão. Caixilhos de latão com bevel.
6. **Frisos, rodapés, juntas e encaixes:** rodapé de madeira com friso de latão no lambri; filetes verticais de latão entre painéis; costura dourada nas paredes superiores (estofamento de parede com normal de costura).
7. **Portas trabalhadas:** painéis com moldura rebaixada (extrude com bevel), maçanetas de latão torneadas (LatheGeometry), vidro vitrificado no topo da porta.
8. Manter `mergeStatic` por material; alvo ≤ ~200 draw calls no HIGH.

### Fase 2 — Materiais PBR procedurais
9. Gerar, por material, **albedo + normal + roughness + AO** (canvas 2D → CanvasTexture; normal derivada de height com Sobel embutido). Lista mínima: nogueira (veios orientados + poros), mogno claro da mesa, latão escovado (anisotropia simulada via roughness estriada + microarranhões), tecido verde-musgo (trama warp/weft + costuras), linho da manta/almofada, carpete (pilots + desgaste no corredor), cerâmica esmaltada (poros + craquelê leve), vidro (Fresnel + espessura aparente nos caixilhos).
10. `scene.environment` PMREM mantido, mas regenerado por clima/rota (céu procedural → PMREM), intensidade ~0,6; `envMapIntensity` por material (latão 1,2, vidro 1,0, madeira 0,4, tecido 0,25).

### Fase 3 — Mobiliário e props
11. **Poltrona:** base em LatheGeometry/ExtrudeGeometry com almofadas capitonê (bump de boutis + costura), braços de madeira com apoio de latão, pés torneados; deformação natural das almofadas (deslocamento por ruído nos vértices).
12. **Manta com franjas** (dobra sobre o braço, plane subdividido + dobras por curva Bézier + franjas instanciadas), **almofada** com cantos puxados.
13. **Mesa circular:** tampo envernizado (roughness map com manchas de uso), borda de latão (TorusGeometry), pé torneado (LatheGeometry).
14. **Xícara + pires:** LatheGeometry com perfil real (borda fina, alça TubeGeometry/Bézier), esmalte creme com filete dourado, **chá** (disco com cor âmbar translúcida) e **vapor** (sprites/shader aditivo com curl noise, atual por clima).
15. **Livro:** caixa com capas espessas + bloco de páginas com estrias laterais (normal map de páginas individuais), fitilho.
16. **Vaso com arranjo:** LatheGeometry + flores instanciadas (esferas achatadas brancas/pequenas); espelhar nos outros vagões (café: toalha; leitura: estante).
17. Todos os props interativos existentes continuam acionáveis (`tagAction`): cortinas, xícara, servir, livro, luminárias, poltronas.

### Fase 4 — Iluminação cinematográfica
18. Sol direcional com **sombra PCF suave** atravessando o vidro (vidro `castShadow=false`, arcos/estruturas `castShadow=true` → faixas de luz e sombra no carpete, como na referência).
19. **Volumetria:** god-rays no pós (radial blur a partir da posição projetada do sol, intensidade ligada a `uSunI`, máscara de profundidade opcional) — pass novo entre bloom e composição, desligável no LOW.
20. Arandelas âmbar 2700 K (PointLights `0xffc98a` existentes) com material emissivo nos difusores; compensação de exposição do clima mantida.
21. Contact shadows: planos de AO falsos sob poltronas/mesas (textura radial) + `shadow.bias` calibrado.
22. Tone mapping ACES mantido (já presente no comp shader); revisar curva/exposição com a referência ao lado.

### Fase 5 — Mundo exterior (refino alpino)
23. Terreno contínuo mantido (GLSL height, reciclagem); melhorar: **neve dependente de altitude+inclinação** (mix por `vH`/`vSlope` já variáveis no shader), rochas irregulares instanciadas (Icosahedron deformado, 3 LODs), rio/vale ocasional no terreno, ponte a cada N segmentos (determinístico por seed).
24. **Coníferas ramificadas:** trocar cones por pinheiros com tronco + 3–4 camadas de ramos cônicos com flicker de vento (vertex shader leve) — manter InstancedMesh e reciclagem atuais.
25. **Vegetação rasteira:** tufos de grama e flores silvestres (lupino/rosa) instanciados próximos aos trilhos, com sway por vento.
26. **Neblina estratificada:** anéis/billboards de névoa em vale + `FogExp2` atual; manter.
27. Trilhos: múltiplos trilhos com brilho especular no topo (latão/regular), brita com textura própria, dormentes mantidos.
28. Transições de rota/clima mantidas (túnel/estação) — alinhar paletas com a referência (verdes saturados, luz dourada às 16h).

### Fase 6 — Ambiente vivo
29. Vibração amortecida do vagão (sistema de mola existente) reavaliada em intensidade para o novo teto de vidro; gotas nos vidros laterais + teto na chuva (shader existente estendido).
30. Sombras passageiras: sombras de árvores/passagens já vêm do sol em movimento + curvas; adicionar variação sutil de intensidade ao passar sob pontes/túneis (já parcial via `tunnelCoverage`).
31. Vapor do chá reagindo à velocidade (deriva para trás) e ao clima.

### Fase 7 — Qualidade, mobile e regressão
32. Perfis refeitos: LOW (sem god-rays, sombras off, DPR 1,25, mapas 1k), BALANCED (padrão, DPR 1,5), HIGH (DPR 2, mapas 4k, god-rays + amostras de sombra maiores). Histerese de tempo de frame mantida.
33. Validação de todas as interações: percursos entre vagões, chá completo, livro, cortinas por vão (agora janelas arqueadas), clima, rota, foto, pausa, som, mobile 390×844 e 360×800, teclado.
34. Smoke 10 min sem crescimento de memória (verificar `updateFlora`/`updateTrack` e novos pools).

### Fase 8 — Comparação com a referência e iteração
35. Capturar `referencia.png` (mesmo enquadramento: poltrona 1ª pessoa perto da janela, mesa com chá e livro à frente, olhar levemente para fora) e comparar lado a lado com `cena.png`: tonalidade dourada, arcos, teto de vidro, paisagem. Ajustar iluminação/cores/props até convergência (mín. 2 ciclos de captura → correção).
36. Capturas adicionais: corredor, teto, closeup da mesa, ângulos do café e leitura, mobile. Registrar evidências em `docs/audit/trem-sem-destino/`.
37. Atualizar `cena.png`? **Não** — manter referência original intacta; salvar capturas novas como `captura-*.png`.

## Restrições e riscos

- **Risco:** teto de vidro aumenta custo de transparência; mitigar com um único material de vidro compartilhado, `renderOrder` controlado, sem transparências sobrepostas (casca externa opcional no HIGH).
- **Risco:** god-rays em mobile; mitigar com pass desligável e meia-resolução.
- **Risco:** regressão de interações na reescrita; mitigar com checklist de teste da Fase 7 e contrato de IDs do HUD intacto.
- **Risco:** mergeStatic com novas geometrias curvas aumenta tempo de build; medir e, se >2 s, agregar por vagão em workers não é necessário — basta reusar geometrias e reduzir segmentos no LOW.
- Nenhuma imagem estática/panorama como mundo; tudo geometria real.
- Sem CDN; somente vendored r187. Sem chaves pagas.

## Fora de escopo

- Migração WebGPU/TSL; troca da rota/litoral/deserto (mantêm-se as 4 rotas, com benchmark visual na rota alpina); novos áudios gravados (mantém procedural); alteração no launcher.

## Validação

1. `python -m http.server 8000` → abrir `/Ambientes 3D/Jogos/5 - Sangi3D 15 Experiencias/05-trem-sem-destino/index.html`.
2. Playwright: capturas dos ângulos da Fase 0 pós-reconstrução; comparação visual com `cena.png` (Fase 8).
3. Script de checagem de interações (console limpo, sem erros; cliques em cada botão do HUD; chá → 100%; livro 4 páginas; cortina cobre vão; pausa congela `s`).
4. Viewports: 360×800, 390×844, 844×390, 1366×768, 1920×1080; FPS log em LOW/BALANCED/HIGH.
5. Evidências em `docs/audit/trem-sem-destino/` (antes/depois/ângulos).
