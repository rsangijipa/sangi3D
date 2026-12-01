# Relatório de QA — S3D-120 Santuário Zen

**Data:** 2026-11-28 · **Branch:** `feat/s3d-117-folha-contraluz-piloto` · **Ambiente:** Windows 11, painel de navegador do Claude Desktop, launcher local.
**Camada comum:** `../_kit/s3d-kit.js` (tutorial pulável, Diário de campo, foto PNG local, qualidade, pausa usuário × host × aba, erro com "Tentar novamente", hook `window.__S3D__`).

## O que mudou
- Seletor de estação (Verão, Outono, Inverno, Primavera): cor/intensidade do sol, névoa e céu
- Modo calmo: sem fumaça animada, fita de fumaça congelada, sem cintilação de chamas (liga sozinho com prefers-reduced-motion)
- Relógio da cena congela na pausa (antes usava o relógio de parede)
- Mute do host não apaga mais a preferência de som do usuário; tigela fica muda quando mutado
- Bug corrigido: retomar mutado e depois desmutar deixava o áudio suspenso

## Resultados
| Teste | Resultado |
|---|---|
| Smoke `check-all-games.mjs` | ✅ 1/1 |
| Console na URL direta | ✅ 0 erros |
| Sobreposição kit × UI da cena 1366×768 e 390×844 | ✅ nenhuma (`_kit/qa-overlap.js`), sem scroll horizontal |
| Pausa/mute param estímulos | ✅ PAUSE: AudioContext suspenso e tempo da fumaça congelado; MUTE: ganho 0,0001; RESUME+UNMUTE: running/0,36 |
| Modo reduzido elimina fumaça animada | ✅ partículas ocultas e tempo da fita congelado |
| PAUSE/RESUME do host | ✅ estado pausado/retomado |

## Não validado (não declarar)
- FPS real: o painel de testes estava oculto/limitado; medir p50/p95 em sessão de 10 min em desktop e celular físicos (`__S3D__.stats()`).
- Dispositivo físico (toque, pinça, safe areas), 360×640, 768×1024 e paisagem.
- Abertura via iframe do launcher (testado por URL direta + eventos do bridge).
- Falha real de WebGL/perda de contexto (caminho existe, não forçado).

**Status:** funcional no navegador de testes; **não** marcar produção antes de validar FPS e mobile em dispositivo real.
