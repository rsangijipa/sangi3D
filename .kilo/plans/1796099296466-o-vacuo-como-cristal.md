# Plano — "O Vácuo como Cristal" (Sangi3D 15 Experiências)

## Contexto

- Prompt de origem (não está no workspace): `C:\Users\aless\Desktop\Sangi3D_30_Prompts_Individuais\05-o-vacuo-como-cristal.md` — birrefringência do vácuo (previsão da QED, evidência observacional compatível). Adaptação criativa; o projeto declara o que é simplificado.
- Workspace: `C:\Users\aless\Downloads\3D`. Conteúdo oficial em `Ambientes 3D/` (ver `Ambientes 3D/AGENTS.md`).
- Precedente da coleção: `Ambientes 3D/Jogos/5 - Sangi3D 15 Experiencias/` — experiências 16/17/18, `engine.css`, `runtime.js` (runtime compartilhado) e `qa.cjs`/`qa-hummingbird.cjs` (Playwright).
- Three.js r187 local em `Ambientes 3D/Sistema/shared/vendor/three.module.js` (sem CDN). Motor compartilhado em `Ambientes 3D/Sistema/shared/engine/` (`renderer.js`, `materials.js`, `lighting.js`, `performance.js`, `audio.js`).
- Entrega decidida: pasta própria `19-o-vacuo-como-cristal/` com `src/` modular e HUD próprio (não usa `runtime.js`/`mount()`, mas reusa o motor e a convenção de assets/QA).
- Idempotência de catálogo: `Launcher/scripts/generate-catalog.mjs` varre `Ambientes 3D/Jogos/` e cria a entrada automaticamente (pasta com `index.html`, sem `package.json`). `src/` e `assets/` estão em `SKIP_DIRS`, então não geram entradas extras.
- Defeito pré-existente detectado: a entrada `5-sangi3d-15-experiencias-18-expedicao-a-uma-biosfera-desconhecida` está em `Launcher/api/apps.json` com `"thumb": null` → `verify-catalog.mjs` acusa "Capa ausente". Tratar no mesmo passe (capa real da 18) para entregar 0 erros.

## Arquivos

Novos em `Ambientes 3D/Jogos/5 - Sangi3D 15 Experiencias/19-o-vacuo-como-cristal/`:

- `index.html` — shell, HUD DOM (mostrador angular, painel de ferramentas, painel de inspeção recolhível, gráfico, legenda de falsa cor, onboarding, diálogo de modelo/QA), import map/módulos ES.
- `styles.css` — layout desktop/mobile/landscape, safe areas, foco visível, `prefers-reduced-motion`.
- `src/main.js` — bootstrap: renderer (`EngineRenderer`), loop único, resize, pausa (usuário/host/aba oculta), descarte, `SangiBridge.notifyReady`, fallback textual e recuperação de contexto WebGL.
- `src/simulation.js` — fonte de verdade: campo dipolar analítico, meio anisotrópico efetivo, Stokes simplificado, Malus, presets, passo fixo, serialização.
- `src/scene.js` — estrela de nêutrons (regiões térmicas procedurais), linhas de campo (só no modo analítico), disco de filtro do polarímetro, ambiente escuro, iluminação motivada.
- `src/interaction.js` — mapeamento central de comandos (selecionar/confirmar/cancelar/navegar/ajustar/pausar/reiniciar), mouse/teclado/WASD, toque/arrasto/pinça, arrasto do mostrador, separação gesto de câmera × gesto de ferramenta.
- `src/ui.js` — DOM e acessibilidade, onboarding, ciclo guiado, gráfico de intensidade (canvas 2D), atualização a 10 Hz (não por quadro).
- `src/audio.js` — ambiência de sala científica via Web Audio, ativada só após gesto, volumes separados, mudo persistente.
- `src/quality.js` — perfis baixo/médio/alto/automático com histerese por frame time, DPR, sombras, contagem de raios analíticos.
- `assets/manifest.json` — manifesto (chave, função, origem/licença, escala, pivô, material, colisão, LOD).
- `MODEL.md` — equações, hipóteses, unidades, limites, o que é ficcional.
- `README.md` — execução local, integração, controles.
- `QA.md` — matriz de testes com passou/falhou/não executado e evidências.
- `miniatura.png` — capa real (captura do próprio QA, sem imagem gerada por IA).

Novo na raiz da coleção: `qa-vacuo.cjs` (Playwright, mesma convenção de `qa-hummingbird.cjs`).

Editados na coleção: `index.html` (card da nova experiência), `LEIA-ME.md` (linha da nova experiência e nota da 18), e `18-expedicao-a-uma-biosfera-desconhecida/miniatura.png` (capa real que falta).

## Modelo físico (simplificado, documentado)

Unidades: campo e intensidade normalizados (u.n.); comprimento de onda de referência fixada em 600 nm; ângulos em graus na UI e radianos no cálculo.

1. **Campo** — dipolo analítico no centro da estrela: `B(p) = (μ0/4π)(3(m·r̂)r̂ − m)/|r|³`. Parâmetros: intensidade `|m|` (0–1 u.n.) e orientação do dipolo (azimute/elevação, normalizados). `|B| = 0` desliga toda a contribuição ilustrativa (linhas de campo somem, Δn = 0).
2. **Meio efetivo** — índice de refração dependente da orientação do campo: `n_⊥ = n0 + c·|B|`, `n_∥ = n0` (regime de campo fraco, primeiro ordem). `Δn(p) = c·|B(p)|`, com `c` fixo e calibrado para que o exemplo inicial produza retardamento visível mas não extremo.
3. **Acumulação ao longo do raio** — amostragem da trajetória estrela→observador em N pontos (24–96 conforme perfil): em cada ponto, eixo rápido = projeção de `B` no plano perpendicular à propagação; retardamento `δ = Σ k0·Δn·ds`, `k0 = 2π/λ`.
4. **Stokes simplificado** — representação por amplitudes complexas `(A_x e^{iφx}, A_y e^{iφy})` ao longo do caminho, com defasagem entre eixos acumulados: `Q = Ax² − Ay²`, `U = 2AxAy cos δ`, `V = 2AxAy sin δ`, `I = Ax² + Ay²`. `I` normalizado 0–1.
5. **Analisador linear (Malus)** — `I(θ) = ½(I + Q cos 2θ + U sin 2θ)` para o analisador principal e `½(I − Q cos 2θ − U sin 2θ)` para o cruzado. A curva medida no gráfico é essa expressão amostrada em 0–180°; o alvo é a previsão do modelo, nunca pixels.
6. **Saídas derivadas** — grau de polarização `√(Q²+U²)/I`, ângulo do eixo `½·atan2(U,Q)`, contraste `|I(θ) − I(θ+90°)|/I`.
7. **Posição do observador** — muda `L` (caminho) e a orientação local de `B`; portanto muda `δ` e a rotação da elipse. Campo desligado ⇒ curva plana (critério de aceite).
8. **Física real declarada**: rotação do plano de polarização por retardamento de fase e.elipsidade são consequências corretas da birrefringência; a dependência `n∥/n⊥` em `|B|` é aproximação de primeiro ordem e não é o resultado exato da QED. Não se afirma confirmação laboratorial.

Passo fixo 1/60 s, no máximo 4 subpassos, delta clamp 50 ms; sem motor de física externo; colisões analíticas (nenhuma — o observador orbita analiticamente).

## Direções de arte e composição

- **Vista inicial (geral)**: estrela de nêutrons dominante no terço direito, ocupando ~55% da altura, fundo quase preto com poeira interestelar tênue; câmera em órbita lenta a ~3,2 R* (R* = 20 m escalado, declarando a escala). Espaço negativo à esquerda para o HUD.
- **Vista de detalhe**: disco do analisador em primeiro plano (filtro com ranhuras radiais e eixo gravado), estrela ao fundo desfocado pela própria composição; o disco gira fisicamente com o ângulo do polarizador.
- **Vista contextual**: campo distante, linhas magnéticas analíticas desenham a escala e a direção do dipolo.
- **Estrela**: esfera com regiões térmicas procedurais (ruído FBM em shader, 3–4 domínios quentes + crosta escura), borda com escurecimento de limbo, halo em sprite aditivo, granulação sutil. Sem arco-íris físico.
- **Iluminação motivada**: key quente da estrela (PointLight com queda física) como fonte dominante; fill frio muito fraco do fundo; rim sutil para separar o disco. `ACESFilmicToneMapping`, exposição calibrada, sombras apenas onde há contato real (o disco sobre o suporte). Sem bloom como cobertura de erro; sem DOF pesado.
- **Paleta**: carvão quase preto, âmbar quente da estrela, ciano-gelo para o analítico, magenta só para a falsa cor analítica (sempre rotulada).
- **Falsa cor** (modo analítico): shader sobre a estrela mapeia o retardamento acumulado `δ` para uma rampa sequencial de 5 faixas, com legenda numérica e rótulo "visualização didática — cor não física".

## Interações

Verbos: **rodar polarizador** (mostrador + slider + setas ←/→), **mudar direção do campo** (azimute/elevação), **mudar intensidade do campo** (0–1 u.n.), **mover observador** (altitude 2,5–8 R*, azimute), **comparar** (curva campo ligado × desligado, lado a lado no gráfico).

Ciclo guiado (sem pontuação/cronômetro): 1) obter a curva do analisador girando o filtro; 2) comparar campo ligado/desligado; 3) identificar a orientação predominante — o usuário marca o ângulo no mostrador e o modelo confirma/corige com texto.

Presets: **Inicial** (campo 0,45 u.n., dipolo 35°/20°, observador 4 R*), **Contraste** (campo 0,15 u.n., observador 7 R*), **Extremo seguro** (campo 1,0 u.n., observador 2,5 R*, tudo saturado mas sem NaN).

Feedback: feedback imediato no mostrador, no disco 3D, no gráfico e no texto de leitura; transição de câmera por interpolação curta (desativável com "movimento reduzido").

## UI/UX

- Desktop: canvas ocupa a área útil; título discreto no topo; ferramentas contextuais na borda esquerda; painel de inspeção recolhível à direita; gráfico de intensidade em painel inferior (canvas 2D, 10 Hz); rodapé com unidades e aviso "unidades normalizadas".
- Mobile: HUD principal não esconde a estrela; gaveta inferior recolhível para painel/gráfico; alvos ≥ 44 px; arrasto no mostrador e pinça para zoom; sem pointer lock.
- Onboarding: uma frase de objetivo + primeira ação (girar o polarizador).
- Acessibilidade: botões DOM com rótulo e foco visível, navegação por teclado, `aria-live` para leituras, contraste verificado, opções de movimento reduzido, efeitos luminosos reduzidos, mudo persistente, alternativa textual (diálogo "Modelo, assets e limites" contém todas as leituras numéricas).
- Persistência: `localStorage` versionado (`sangi3d:15:19:v1`) só para preferências, presets e observações; export/import JSON das observações; reset explícito.

## Passes de execução

1. **P0 — fatia vertical**: `simulation.js` (modelo + testes numéricos) + `main.js` mínimo + cena com estrela e disco + botão "girar polarizador" com efeito visível + reset. Rodar o teste numérico do modelo antes de qualquer arte.
2. **P1 — realismo visual**: shader térmico da estrela, halo, campo analítico, iluminação e materiais do instrumento; capturas geral/detalhe/contexto e correção de silhueta, escala e sombras.
3. **P2 — regras e interatividade**: presets, todos os controles ligados ao estado, ciclo guiado, presets extremados (sem NaN), posição do observador, gráfico de intensidade, diagnóstico (linhas, malha, seção) com legenda.
4. **P3 — acabamento**: HUD responsivo, acessibilidade, áudio, persistência, modo contemplativo, `prefers-reduced-motion`, integração com `SangiBridge` e catálogo.
5. **P4 — QA/entrega**: `qa-vacuo.cjs` (console limpo, responsivo 390×844 / 844×390 / 1366×768 / 1920×1080, Malus conferido contra o modelo, pausa/reset, capturas reais), `miniatura.png`, `node Launcher/scripts/generate-catalog.mjs`, `node Launcher/scripts/verify-catalog.mjs` (0 erros), `node Launcher/scripts/smoke-test.mjs`, `QA.md` preenchido com o que foi de fato executado.

## Critérios de aceite verificáveis

- `I(θ)` medida pelo modelo coincide com `½(I + Q cos2θ + U sin2θ)` (teste numérico com tolerância 1e-6) e a curva no gráfico reproduz a fórmula.
- `|B| = 0` ⇒ `Q = U = 0`, curva plana, sem linhas de campo e sem contribuição ilustrativa do campo.
- Falsa cor só no modo analítico, sempre com legenda numérica e aviso de que não é cor física.
- Nenhum texto afirma confirmação laboratorial; `MODEL.md` lista hipóteses e limites.
- Zero erros de console em carga, resize, troca de preset, pausa e reset; sem NaN em 1000 passos com presets extremos.
- Layout sem overflow horizontal em 390×844, 844×390 e 1366×768; HUD recolhível não impede pausa/retorno.
- `verify-catalog.mjs` e `smoke-test.mjs` passam com 0 erros após a integração.

## Riscos

- Curva quase plana em campo fraco pode parecer "quebrada" → garantir que o preset inicial tenha contraste visível e mostrar o valor numérico de contraste ao lado do gráfico.
- Falsa cor confundida com cor física → legenda fixa e rótulo no HUD, nunca cores no modo natural.
- Contagem de raios/samples pesando no mobile → perfil baixo reduz N (96→24) e desliga linhas de campo.
- `verify-catalog` acusando a capa ausente da 18 → gerar `miniatura.png` real da 18 antes de rodar a verificação.
- Dependência de WebGL 2 → fallback textual obrigatório com as leituras do modelo.

## Fora de escopo

- QED exata, propagação de fótons, efeitos de cura, áudio posicional avançado, multiplayer/backend, coleta de dados.
- Exportação de imagem em alta resolução e diagramas de universos.
