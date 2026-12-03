# Plano — Trilha do Mestre Mandou: Overhaul de Alta Fidelidade

Projeto: `Ambientes 3D/Jogos/3 - Expressao e Desenvolvimento/02-trilha-do-mestre-mandou/` (in-place, conforme AGENTS.md).
Stack: Vite 7 + TypeScript 5.9 + Three.js 0.183.2. Sem assets externos.

## 1. Contratos que DEVEM ser preservados

- Paleta canônica: `#365A43`, `#81945B`, `#5599A5`, `#9A704A`, `#E5BC58`, `#B9634B` (index.html, brand.ts, HUD).
- Textos canônicos do HUD: "Toque no sino azul", "Etapa 2 de 4", "Repetir", "Ajuda", "Pausa", "Minha vez de propor", "Ponto Seguro", "Tocar / Interagir (E)".
- `window.trilhaQA` (interface atual mantida; apenas ampliada: `stats()`, `moveTo`, `triggerTarget`, `setCameraMode`, `setPresetMarca`).
- `src/brand/brand.ts` (white-label original/neutro + postMessage) sem alteração de API.
- Eventos `sangi:pause/resume/mute/dispose`, `SANGI_APP_DISPOSE`, postMessage `{type:'ready'}`.
- `GameStateManager` (tests/rules.test.mjs depende do comportamento atual; extensões são aditivas).
- E2E (`tests/browser.mjs`): nenhuma requisição externa; screenshots em `capturas/`; `medicoes.json`.
- Teclas: WASD/setas, Espaço, E/Enter, C, M, P/Esc; click-to-move.
- Ids de alvo em `TARGETS_CATALOG` (sino_azul, tambor, roda_dagua, plataforma_estrela, plataforma_espiral, cabana, barco) preservados.

## 2. Decisões de engenharia (record)

- **D1 — Sem Rapier e sem novas dependências de runtime.** Controller cinemático próprio: cápsula sobre heightfield analítico + colliders estruturais, timestep fixo 1/60 com acumulador e interpolação visual. Motivo: `@dimforge/rapier3d-compat` (~2 MB WASM) romperia o orçamento de bundle (VERIFICACAO.md: ≤ 500 kB gzip) e o brief condiciona o Rapier ao orçamento. Salto/gravidade/degraus continuam no padrão atual, endurecidos.
- **D2 — 100% procedural e determinístico.** PRNG semeado (mulberry32) e value-noise/fBm próprios em `src/world/noise.ts`. `Math.random` proibido na geração do mundo. Texturas (albedo/roughness/normal/height) geradas em canvas no carregamento, com cache compartilhado (`src/world/textures.ts`).
- **D3 — Modelo de mundo compartilhado.** `src/world/world.ts` expõe `sampleWorld(x,z)` → altura, normal, distância ao riacho, umidade, tipo de superfície (terra/madeira/pedra/grama/interior), e centro do rio `riverCenter(z)` + direção do fluxo. Fonte única usada por terreno, água, vegetação, barco, avatar, colisores e navegação.
- **D4 — `preserveDrawingBuffer: false`** (page.screenshot do Playwright não depende dele).
- **D5 — Mundo ampliado para ~80×80 m com as 10 regiões do brief**, mantendo o layout geral (rio serpenteando em x≈riverCenter(z); platô do sino; colina da cabana). Posições do catálogo podem ser reajustadas UMA vez, atualizando em conjunto content.ts, sensores, colisores e o QA `triggerTarget`.
- **D6 — Orçamentos mantidos:** ≤ 100 draw calls, ≤ 150k triângulos, ≥ 60 FPS desktop / 30 FPS mobile (perfil adaptativo), ≤ 500 kB gzip. Fidelidade cabe em orçamento via instancing, LOD e atlas.

## 3. Arquitetura de módulos (novo layout)

```
src/
  world/    config.ts (SCENE_CONFIG, seeds, coordenadas, qualidade), rng.ts, noise.ts,
            world.ts (sampleWorld, riverCenter, fluxo, exclusões), textures.ts (atlas/canvas),
            colliders.ts (registro de cilindros/AABB/OBB + heightfield; consultas), events.ts (EventBus)
  scene/    terrain.ts, water.ts, vegetation.ts, bridge.ts, structures.ts (portão, túnel, rampas,
            plataformas, cabana), boat.ts, wheel.ts, bell.ts, drum.ts, avatar.ts, sky.ts,
            ambientLife.ts, scene.ts (composição, luz, câmera, manifest)
  game/     state.ts (extensões aditivas), content.ts (catálogo + níveis de tarefa), tasks.ts (sistema de tarefas/níveis 1–5)
  input/    controls.ts (teclado + clique + joystick virtual + toque direto)
  audio/    audio.ts (PositionalAudio sintetizado, camadas ambiente/efeitos/voz)
  ui/       hud.ts (redesign)
  main.ts
```

## 4. Fases de implementação (ordem de execução)

**F0 — Fundações.** `world/config.ts` (seeds, coordenadas das 10 regiões, presets de qualidade), `rng.ts`, `noise.ts` (value noise + fBm + ridged), `events.ts`, `colliders.ts` (registro + consultas de cápsula), `world.ts` com `sampleWorld`. Rewrite de `scene.ts` como compositor.

**F1 — Terreno.** Heightfield multiescala (fBm + ridged + depressões + máscaras de platô nivelado para cada região + trilha de terra via máscara de caminho amostrada por splines). Malha 128×128 segmentos com LOD de densidade por perfil. Splat por máscaras (altitude/inclinação/umidade/distância do rio/trilha) em shader com 4 texturas canvas procedurais (terra compactada, grama, musgo, folhas secas) + normal/roughness. Instancing de pedras semi-enterradas, raízes expostas, gravetos, cascas, folhas soltas.

**F2 — Água.** `water.ts` reescrito com ShaderMaterial: normais animadas em 3 frequências alinhadas ao fluxo, fresnel, céu/copa refletidos (aproximação com env procedural + cor por profundidade), refração aproximada do leito (offset UV do leito), cáusticas discretas, espuma nas margens/obstáculos (banda por distância ao rio + ruído), `splash(x,z,força)` para ondulações. Leito: seixos instanciados, pedras, areia, sedimentos, folhas submersas. Campo de fluxo analítico compartilhado (roda, barco, folhas flutuantes, partículas). Fallback simplificado para perfil baixo/SwiftShader.

**F3 — Vegetação.** `vegetation.ts`: 3 espécies procedurais (tronco lathe afunilado/curvo + casca com normal de fissuras, raízes radiais, bifurcações, galhos secundários, copa assimétrica com folhas em atlas alpha-tested + wind vertex shader com pesos distintos tronco/galho/folha). Undergrowth instanciado: samambaias (hastes curvas, folíolos bilaterais), gramíneas, arbustos, flores, trepadeiras, fungos, troncos caídos. Distribuição por sampleWorld (umidade, inclinação, luz) com zonas de exclusão (caminhos, ponte, cabana, plataformas, riacho). LOD 2 níveis + frustum culling. Populações por perfil de qualidade.

**F4 — Estruturas.**
- Ponte: spline compartilhada gera malha E colisores; tábuas individuais (dimensões/chanfros/rachaduras/desgaste via textura + geometria), cabos principais, suspensórios verticais, nós, estacas/ancoragens, ferragens, corrimãos, estruturas de acesso; oscilação amortecida (modo: deslocamento vertical + vibração local das tábuas) com colisores sincronizados por segmento.
- Portão: folhas articuladas com dobradiças, trava, abertura física animada; integração com tarefas.
- Plataformas (6 símbolos: estrela dourada, espiral verde, círculo azul, triângulo terracota, folha, lua): tábuas individuais + estrutura inferior + rampa/escada; símbolos pintados em textura canvas com desgaste/bordas artesanais; sensor de presença independente (círculo lógico) com feedback visual/sonoro discreto e acessível por forma+texto+cor.
- Cabana: paredes de tábuas, telhado 2 águas com telhas sobrepostas, vigas, janelas, porta articulada interativa (abre/fecha com estados), varanda, interior acessível com mapa da trilha, cartões de instrução, prateleira, objetos, luz interna suave e transição externo↔interno.
- Túnel: entrada orgânica pedra+madeira, interior navegável (colisores), raízes, musgo, luz suave, acústica (reverb curto via ConvolverNode sintético ou delay).
- Rampas conectando elevações com inclinação compatível com o controller e colisores precisos.

**F5 — Hero assets.**
- Sino: perfil de revolução curvo com espessura interna e borda reforçada; textura canvas de pátina azul celadon (variação de metalness/roughness, oxidação, microarranhões, zonas polidas); campanário com vigas chanfradas/encaixes/telhadinho/cordas/ferragens; badalo articulado com pêndulo próprio; física de impulso angular → oscilação amortecida; áudio disparado apenas no cruzamento do badalo com a parede interna (edge-triggered), espacializado.
- Tambor: corpo torneado com faixas/cordas tensionadas, membrana de couro com deformação radial amortecida (ondas por vértice, borda fixa), baqueta; intensidades de toque; respostas sonoras correspondentes; suporte a sequências rítmicas.
- Roda d'água: 2 aros, raios, pás curvas, eixo alinhado, mancais, fundação de pedra, ferragens; torque/inércia/atrito — comporta (sluice) manipulável acelera progressivamente; gotas das pás emergentes; som acoplado à velocidade; musgo/oxidação.

**F6 — Avatar.** Reconstrução orgânica procedural (corpo esculpido com lathe/capsules suavizadas, vestimenta verde-sálvia, acessórios terracota, botas com cadarços, mochila com tiras/fivelas, cabelo, expressão discreta). Sistema procedural articulado equivalente a AnimationMixer: estados idle(respiração)/walk/run/jump/land/ramp/balance-bridge/crouch/reach/pull/instrument/door/row/sit com blending suave; IK simples de pés no heightfield e de mãos nos pontos de interação; passada sincronizada à velocidade real (sem foot-slide).

**F7 — Física e navegação.** Cápsula cinemática (raio 0.32, altura 1.1): colisão com heightfield + colliders registrados, limite de inclinação (~42°), step-up ≤ 0.35 m, ground detection, gravidade/salto, plataformas cinemáticas, sensores; timestep fixo + acumulador + interpolação. Navegação por waypoints: grade 1 m derivada de sampleWorld + colliders (bloqueia árvores/parede/água), A* para click-to-move; clique em objeto → ponto de interação alcançável → navegar → agir. Checkpoints e recuperação fora dos limites.

**F8 — Gameplay.** `tasks.ts`: eventos reais de interação via EventBus; níveis 1–5 (individual, sequência 2, sequência 3–4, condicionais/espera/alternância, criação personalizada); modo livre; "Minha vez de propor" estendido (escolha de nível + sequência multi-ação); repetir/pista/pausar sem penalização. content.ts: novos alvos (túnel, portão, símbolos novos) com textos em pt-BR.

**F9 — Ambiente vivo.** Folhas caindo/levadas pelo vento, borboletas (trajetórias orgânicas), insetos, pássaros (pousar/voar), libélulas sobre o riacho, partículas suspensas nos fachos, gotas da roda, folhas flutuantes na correnteza. Pools + instancing + limites de população; movimentos calmos, sem flashes.

**F10 — Luz, câmera, áudio, UI.**
- Luz: sol direcional quente, hemisférica fria, environment procedural externo (gradiente de céu `sky.ts` → PMREM), sombras PCF com radius, fachos suaves pelas copas (cones aditivos com fade), ACES Filmic, exposição controlada, névoa moderada dourada; sem bloom forte, sem verde monocromático.
- Câmera: 3ª pessoa elevada amortecida com prevenção de atravessamento (raycast pull-in), zoom/rotação controlados, modo isométrico, reenquadramento em interações, abertura cinematográfica (avatar em 1º plano + ponte + sino).
- Áudio: PositionalAudio sintetizado (correnteza, vento, pássaros, rangidos, madeira, cordas); passos por superfície disparados por fase da passada; controles ambiente/efeitos/voz; narração opcional das instruções (speechSynthesis com guarda) com texto sempre visível; autoplay respeitado (init no primeiro gesto).
- UI: HUD redesign (creme translúcido, verdes, madeira, ícones simples, orgânico), progresso da sequência, joystick virtual, botão contextual, toque direto, ≥ 44×44 px, safe areas, redução de movimento, navegação por teclado preservada.

**F11 — Desempenho.** Qualidade adaptativa por tempo de frame com histerese (reduz: resolução, sombras, densidade vegetal, partículas; nunca lógica/colisores/objetivos); pooling; sem criação de geometria/material no loop; descarte completo no dispose (geometrias, materiais, texturas, listeners, nós de áudio).

**F12 — Validação e integração.**
- SCENE_MANIFEST ampliado: presença + verificação funcional (geometria não vazia, material definido, sensor registrado, collider registrado, evento conectado).
- Unit tests (node --test): GameStateManager (existentes + novos níveis/tarefas), determinismo do noise/rng, continuidade de sampleWorld, registro de colisores.
- E2E (tests/browser.mjs) ampliado: inicialização sem erros, travessia da ponte (posições contínuas, sem atravessar madeira), interação com sino (badalo+áudio), tambor, roda (aceleração via comporta), plataformas, barco (embarque/remo/desembarque), portão/túnel, pausa/retomada, resize/mobile, memória e tempo de frame; screenshots: desktop-inicial, sino-interação, travessia-ponte, roda-hidráulica, exploração, celular; `medicoes.json` com novos orçamentos.
- `npm run build` (tsc --noEmit + vite build) sem erros.
- Integração: `node Launcher/scripts/generate-catalog.mjs`, `verify-catalog.mjs` (0 erros), `smoke-test.mjs` (a partir da raiz).
- Atualizar README.md e VERIFICACAO.md com relatório real do que foi executado (nada declarado sem executar).

## 5. Riscos e mitigações

- Shader de água pesado em SwiftShader (E2E): perfil "baixo" automático para software rendering, mantendo lógica.
- Regressão de FPS com vegetação densa: LOD + densidade por perfil + medição contínua em medicoes.json.
- Dessincronia malha/colisor da ponte: spline única gera ambos + teste E2E de travessia.
- Regressão nos testes existentes (estados/HUD/marca/QA): F8 e F10 são aditivos; suite atual roda a cada fase.
- Bundle: texturas e geometria são código, sem assets; monitorar gzip no build.

## 6. Fora de escopo

- HDRI externo, modelos GLB externos, simulação de fluidos completa, multiplayer, mudanças no launcher além do catálogo.

## 7. Ordem de validação final

1. `npm test` — unitários.
2. `npm run test:browser` — E2E + capturas + medições.
3. `npm run build` — produção.
4. Catálogo: generate + verify + smoke-test na raiz.
5. Relatório final em VERIFICACAO.md com resultados reais.
