# Anatomia de um Deus Adormecido — Sangi3D

Expedição naturalista por um organismo fictício colossal: superfície continental → cavidade de um órgão → rede capilar. Ficção; nomes, escalas e números são imaginários, não é fisiologia nem CFD.

## Executar
Three.js r187 (MIT) está em `vendor/`, sem CDN. Módulos ES exigem HTTP: no launcher já funciona; avulso, na pasta `Ambientes 3D` execute `python -m http.server 8000` e abra `/Jogos/1%20-%20Jogos%20HTML/anatomia-de-um-deus-adormecido/index.html`. Requer WebGL2. O `index.html` carrega `../../../Sistema/shared/sangi-bridge.js` (ciclo de vida do launcher); sem ele o jogo roda igual.

## Controles
- Desktop: WASD/setas mover (Shift acelera) · arrastar olhar · **F** inspecionar/entrar · Q/E descer/subir (interior) · V próximo vaso · R nível anterior · P foto · Espaço pausa · M som · Esc sair.
- Toque: joystick, arrastar para olhar, botões Inspecionar/▲/▼ (≥ 44 px); tocar num vaso o seleciona.
- Modos: **Expedição** (seis observações + hipótese), **Laboratório** (frequência respiratória, atividade circulatória e temperatura), **Contemplativo** (câmera guiada, sem HUD; o relógio continua). Sem pontuação.

## Objetivo da expedição
Registrar seis observações (costela, abertura respiratória, membrana, vaso, célula, filamento) e responder à hipótese do painel: em qual fase o retorno venoso é maior (medido pela simulação). O poro só dá passagem **depois de um ciclo respiratório completo** (2π de fase) contado a partir do registro da abertura.

## Arquitetura (`src/`)
- `sim.js` — passo fixo 30 Hz; oscilador respiratório compartilhado (fase acumulada, sem saltos ao mudar a frequência) e pulso; grafo de 9 nós/10 arestas com pressão por Gauss-Seidel, vazão = ΔP/R; nutrientes conservados (`estoque + consumido − produzido − inicial ≈ 0`, exibido no painel).
- `world.js` — regiões procedurais construídas ao entrar e descartadas ao sair; deslocamento respiratório no vertex shader (mesma fórmula em JS para o chão caminhável); perfis de qualidade.
- `main.js` — renderer, entrada, câmera, escalas, diário, persistência, qualidade automática, ciclo de vida. `audio.js` — vento, água e batimentos sintetizados.
- Persistência: `localStorage` (`sangi.anatomia-deus.v1`, schema 1, validado); exportar/importar JSON; reset com confirmação; captura PNG no modo foto.
- Launcher: respeita `__SANGI_PAUSED__`/`__SANGI_MUTED__` e os eventos `sangi:pause|resume|mute|reset|quality|dispose` do `sangi-bridge.js` existente. Não foi inventado nenhum outro contrato.
- Diagnóstico: `window.atlasDiagnostics()`.

## Limitações
Normais do terreno não são recalculadas com a respiração (amplitude ≤ 1,6 m, gradiente desprezível). Colisão: altura do terreno com limite de inclinação; elipsoide no órgão; caixa nos capilares. Membranas usam opacidade (transmissão só no perfil Cinematográfico). Sem pós-processamento. Veja `QA.md` e `ASSETS.md`.
