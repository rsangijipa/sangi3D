# PROGRESS — 07 Poça de Maré e o Relógio da Lua

## Etapa atual
P0–P5 executados em passe único estruturado. Ver seção "Estado" abaixo.

## Decisões
- Pasta: `Cenas 3D/Jogos/7 - Cenas 3D/poca-de-mare-e-o-relogio-da-lua/` (padrão das cenas numeradas; catálogo varre `CONTENT_ROOTS`).
- Arquivo único `index.html` em seções (config, estado, simulação, geometria, materiais, luz, input, áudio, UI, ciclo de vida), Three.js **0.187.0** via importmap fixado (CDN jsdelivr; exige rede no primeiro carregamento — informado no README).
- WebGPU obrigatório: sem `navigator.gpu` → tela explicativa com "Tentar novamente", "Usar WebGL2 (escolha explícita)" e "Voltar". Nunca fallback silencioso. Se `navigator.gpu` existe mas o backend cai em WebGL2, segue rodando com aviso visível.
- Maré: `h(t)=h0+Am·cos(2πt/Tm+φm)+As·cos(2πt/Ts+φs)`, Tm=12,42 h, Ts=12 h, Am=1,0 m, As=0,5 m (declarados ◐ ilustrativos). Fase solar relativa à lunar: Δφ=π·(1−cos(2π·faseLua)) → alinhada em nova/cheia, oposta nos quartos.
- Poça retida por soleira (sill +0,35 m) com histerese ±0,06 m; drenagem ilustrativa quando desconectada.
- Estados de organismos: funções puras do estado (janela retroativa de 6 h amostrada a 10 min) → scrub para trás não duplica eventos por construção (sem fila de eventos; áudio é função contínua do estado).
- Materiais TSL: rocha molhada por faixa (nível atual vs. máx. das últimas 6 h — uniformes CPU), água com absorção por profundidade (atributo floorY) + Fresnel + IBL procedural, cáusticas como emissivo no fundo. Sway de algas/tentáculos em CPU (matrizes), determinístico.
- Ponte: eventos READY/PAUSE/RESUME/EXIT/ERROR/DISPOSE via postMessage com validação de origem/payload, compatível com `Sistema/shared/sangi-bridge.js` (implementado inline; sem dependência de caminho relativo).
- Sem GLB/texturas externas/fontes remotas; tipografia do sistema.

## Arquivos
- index.html — app completo (Jogos: maré 48 h, lente, corte, orrery, missões guiadas).
- metadata.json (schema igual às cenas vizinhas), GDD.md, QA.md, README.md, evidencias/ (capturas Playwright).

## Testes executados
- Testes unitários da simulação: `node tests/sim.test.mjs` (PASSOU — sizígia>quadratura, 2 máximos/dia lunar, histerese, determinismo scrub).
- Playwright headless (WebGPU + fallback WebGL2 explícito), matriz em QA.md.

## Bloqueios
- Nenhum crítico. p50/p95 de FPS: ver QA.md (NÃO MEDIDO em aparelho real; medido em Chromium desktop).
