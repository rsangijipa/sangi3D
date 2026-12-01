# Psicodelia — QA da implementação (Ambientes 3D/Jogos/1 - Jogos HTML)

Data: 2026-12-01. Chromium headless com WebGL por software (swiftshader). Servidor local que mapeia `/Sistema/` como a Vercel.

## O que foi feito
- Three.js 0.160.1 carregado do projeto (`Sistema/shared/vendor/three-0.160.1`) em vez do CDN jsDelivr. A ativação continua opt-in pelo botão, agora com rótulo "(local)".
- Favicon inline (`data:,`), eliminando o 404 do navegador.
- Botão "Restaurar" renomeado para "Padrão": ele redefine para os valores padrão, e não restaura um estado salvo. Estados salvos são restaurados pela coleção.
- Hint inferior sobreposto ao status em telas estreitas corrigido (hint sobe 24 px no mobile).

## Testes realizados (headless, WebGL)
| Teste | Metamorfose | Máquina |
|---|---|---|
| Carregamento sem erro de página ou console | OK | OK |
| Ativar Three.js local (engine ativa, sem erro) | OK | OK |
| Nova combinação altera parâmetros | OK | OK |
| Salvar → nova combinação → restaurar pela coleção reproduz o estado salvo | OK | OK |
| Estado salvo sobrevive a recarregar a página (localStorage) | OK | OK |
| Padrão difere do estado aleatório | OK | OK |
| Pausar alterna o rótulo | OK | OK |
| Sem scroll horizontal em 390×844, 844×390, 1366×768 | OK | OK |
| Hint e status não se sobrepõem nos três viewports | OK | OK |

## Não testado (declarado)
- GPU real, perfis de desempenho, FPS e memória em hardware físico.
- Toque real, exportação PNG, perda de contexto WebGL, reabertura do launcher.
- Os itens P2 e P3 dos prompts (refinamento de malha, áudio, materiais avançados, integração completa com o launcher). Este trabalho cobre P0 e a parte de P1 que já existia (salvar/restaurar, persistência).
- Modo de compatibilidade CPU não foi reexecutado nesta rodada; o teste anterior o registrou como funcional.

## Riscos
- Dependência de `localStorage`: em navegadores que bloqueiam armazenamento, o estado não persiste (o código já trata a exceção com aviso).
- Versão do Three.js fixa em 0.160.1; qualquer atualização exige reteste.

## P2 — capturas (Metamorfose Infinita)
Capturas de 5 estágios (`e0` a `e4`) e 4 transições (`t01`, `t12`, `t23`, `t30`) em `capturas-metamorfose/`, geradas em WebGL headless com `state.phase` fixado. Folha de contato: `capturas-metamorfose/sheet.png`.

Observações visuais (revisão humana pendente, em GPU real):
- Estágios de forma (botânica, íris, medusa, cristal) são reconhecíveis e a rotulagem acompanha a fase.
- Transições `t12`, `t23` e `t30` mostram cortes e superfícies abertas: a interseção entre formas ainda não é contínua. É o principal alvo do P2 (continuidade espacial, pedido nos prompts).
- Não houve alteração de shader nesta rodada. Refinamento de malha, materiais e áudio continuam pendentes.
