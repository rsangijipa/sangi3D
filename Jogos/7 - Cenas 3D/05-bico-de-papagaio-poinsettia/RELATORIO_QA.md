# Relatório de QA — S3D-121 Bico-de-papagaio (Poinsettia)

**Data:** 2026-11-28 · **Branch:** `feat/s3d-117-folha-contraluz-piloto` · **Ambiente:** Windows 11, painel de navegador do Claude Desktop, launcher local.
**Camada comum:** `../_kit/s3d-kit.js` (tutorial pulável, Diário de campo, foto PNG local, qualidade, pausa usuário × host × aba, erro com "Tentar novamente", hook `window.__S3D__`).

## O que mudou
- Diário integrado à inspeção existente (bráctea, folha, ciátio, macro, 3 luzes, rega, foto)
- Pausa do usuário + mute do host sem desligar a preferência de som
- Mantidos: qualidade, retry e perda de contexto originais da cena

## Resultados
| Teste | Resultado |
|---|---|
| Smoke `check-all-games.mjs` | ✅ 1/1 |
| Console na URL direta | ✅ 0 erros |
| Sobreposição kit × UI da cena 1366×768 e 390×844 | ✅ nenhuma (`_kit/qa-overlap.js`), sem scroll horizontal |
| Estruturas diferenciadas por geometria e legenda | ✅ bráctea (50 geometrias), folha (25), ciátio, caule, substrato, vaso; 6 legendas |
| Câmera macro utilizável | ✅ preset Macro ciátios centrado em (0; 3,65; 0); toque no centro identifica "Ciátio"; zoom mínimo 0,65 |
| PAUSE/RESUME do host | ✅ estado pausado/retomado |

## Não validado (não declarar)
- FPS real: o painel de testes estava oculto/limitado; medir p50/p95 em sessão de 10 min em desktop e celular físicos (`__S3D__.stats()`).
- Dispositivo físico (toque, pinça, safe areas), 360×640, 768×1024 e paisagem.
- Abertura via iframe do launcher (testado por URL direta + eventos do bridge).
- Falha real de WebGL/perda de contexto (caminho existe, não forçado).

**Status:** funcional no navegador de testes; **não** marcar produção antes de validar FPS e mobile em dispositivo real.
