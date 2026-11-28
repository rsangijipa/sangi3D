# Relatório de QA — S3D-122 Copa e Nuvens

**Data:** 2026-11-28 · **Branch:** `feat/s3d-117-folha-contraluz-piloto` · **Ambiente:** Windows 11, painel de navegador do Claude Desktop, launcher local.
**Camada comum:** `../_kit/s3d-kit.js` (tutorial pulável, Diário de campo, foto PNG local, qualidade, pausa usuário × host × aba, erro com "Tentar novamente", hook `window.__S3D__`).

## O que mudou
- Foto passou a usar cópia síncrona do canvas (antes `toBlob` sem preserveDrawingBuffer podia sair preta)
- Diário: rajada, horários, tempo fechado, enquadramento, foto
- Pausa arbitrada pelo kit; mute do host não altera preferência

## Resultados
| Teste | Resultado |
|---|---|
| Smoke `check-all-games.mjs` | ✅ 1/1 |
| Console na URL direta | ✅ 0 erros |
| Sobreposição kit × UI da cena 1366×768 e 390×844 | ✅ nenhuma (`_kit/qa-overlap.js`), sem scroll horizontal |
| Folhas movem-se com ramos | ✅ desvio máx. base-da-folha × casca-do-ramo 0,011 u para deslocamento de vento até 0,75 u (mesmo shader e mesmo flex) |
| Nuvens sem deriva de câmera | ✅ domo centrado na câmera (distância 0) antes/depois de orbitar; nuvens dependem só da direção |
| PAUSE/RESUME do host | ✅ estado pausado/retomado |

## Não validado (não declarar)
- FPS real: o painel de testes estava oculto/limitado; medir p50/p95 em sessão de 10 min em desktop e celular físicos (`__S3D__.stats()`).
- Dispositivo físico (toque, pinça, safe areas), 360×640, 768×1024 e paisagem.
- Abertura via iframe do launcher (testado por URL direta + eventos do bridge).
- Falha real de WebGL/perda de contexto (caminho existe, não forçado).

**Status:** funcional no navegador de testes; **não** marcar produção antes de validar FPS e mobile em dispositivo real.
