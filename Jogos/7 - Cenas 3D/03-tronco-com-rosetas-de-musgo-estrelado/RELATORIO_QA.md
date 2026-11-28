# Relatório de QA — S3D-119 Tronco com Rosetas de Musgo Estrelado

**Data:** 2026-11-28 · **Branch:** `feat/s3d-117-folha-contraluz-piloto` · **Ambiente:** Windows 11, painel de navegador do Claude Desktop, launcher local.
**Camada comum:** `../_kit/s3d-kit.js` (tutorial pulável, Diário de campo, foto PNG local, qualidade, pausa usuário × host × aba, erro com "Tentar novamente", hook `window.__S3D__`).

## O que mudou
- Umidade com inércia (molha ~1 s, seca ~4 s) dirigindo casca, rosetas e gotículas
- Rosetas abrem/fecham no vertex shader (resposta higroscópica qualitativa) e mudam de tom
- Gotículas instanciadas (até 360) presas às rosetas, quantidade ∝ umidade
- Inspeção por toque: roseta, esporófito, líquen, almofada, casca
- Medidor de umidade aparente no diário

## Resultados
| Teste | Resultado |
|---|---|
| Smoke `check-all-games.mjs` | ✅ 1/1 |
| Console na URL direta | ✅ 0 erros |
| Sobreposição kit × UI da cena 1366×768 e 390×844 | ✅ nenhuma (`_kit/qa-overlap.js`), sem scroll horizontal |
| Umidade altera aparência | ✅ seco→úmido: rugosidade casca 0,66→0,40, rosetas 0,60→0,41, gotículas 106→312, abertura 0,44→0,89 |
| Rosetas aderem à casca | ✅ 1110 rosetas, distância máx. à superfície deslocada 0,014 u (= offset de contato) |
| PAUSE/RESUME do host | ✅ estado pausado/retomado |

## Não validado (não declarar)
- FPS real: o painel de testes estava oculto/limitado; medir p50/p95 em sessão de 10 min em desktop e celular físicos (`__S3D__.stats()`).
- Dispositivo físico (toque, pinça, safe areas), 360×640, 768×1024 e paisagem.
- Abertura via iframe do launcher (testado por URL direta + eventos do bridge).
- Falha real de WebGL/perda de contexto (caminho existe, não forçado).

**Status:** funcional no navegador de testes; **não** marcar produção antes de validar FPS e mobile em dispositivo real.
