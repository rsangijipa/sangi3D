# Teste de paridade — Cenas 3D migradas para Ambientes 3D

Data: 2026-12-01. Método: Chromium headless (WebGL por software), servidor estático que mapeia `/Sistema/` como a reescrita da Vercel. Espera de 2,5 s após o carregamento. Critério de sucesso: HTTP 200, sem erro de página nem de console, com `<canvas>`.

## Resumo
- **Jogos HTML puros (54):** 48 passam nas duas árvores, com resultado idêntico cena por cena (paridade confirmada). As 6 falhas são iguais nas duas árvores, portanto são pré-existentes e não causadas pela migração.
- **Projetos Vite (13), árvore canônica:** 11 passam. 2 com alerta.

## Jogos HTML puros: falhas (iguais nas duas árvores)
| Cena | Observação |
|---|---|
| 01-folha-em-contraluz | Passou na revisão com canvas, sem erro de rede (o 404 do primeiro lote vinha do mapeamento de `/Sistema/`). Revalidar no próximo lote. |
| 13-ipe-rosa | `computeBoundingSphere: radius NaN` — geometria com valores inválidos. A verificar. |
| 34-lago-das-vitorias-regias | Mesmo aviso de NaN. Carrega Three.js do CDN cdnjs; verificar dependência de rede. |
| 43-engrenagem-natural-da-pinha | Passou na revisão com canvas. Revalidar. |
| floresta-de-bambu-ao-amanhecer | Passou após corrigir o caminho para `dist/`. Resta 1 erro de console, provavelmente `favicon.ico`. |
| jardim-suspenso-de-bromelias | Passou após corrigir o caminho para `dist/`, sem erro. |

Observação: o teste original apontava para `index.html` nas duas cenas que só têm `dist/`; isso foi um erro do teste, já corrigido.

## Projetos Vite (canônica)
- **Passaram (11):** todos sem erro, com canvas.
- **50-anatomia-de-um-maracuja:** 1 erro de console com 404. Diagnóstico com captura de respostas não encontrou 404 de página; provavelmente `favicon.ico`. Confirmar.
- **enseada-serena-praia-das-conchas:** `THREE.WebGLProgram: Shader Error … Fragment shader` (MeshStandardMaterial). Pode ser limite do WebGL por software, mas é erro de shader. Verificar em navegador com GPU antes de descartar.

## Limites
- Headless com WebGL por software: erros de shader e de contexto gráfico podem não ocorrer em hardware real.
- Não há `dist` na árvore original para os projetos Vite; a comparação foi só na canônica.
- Dependência do builder compartilhado: os projetos usam `Sistema/scripts/build-imported-scene.mjs`, que ainda depende do `node_modules` de `quintal-ao-sol`.

## Pendências
1. Investigar NaN em `13-ipe-rosa` e `34-lago-das-vitorias-regias`.
2. Investigar o shader de `enseada-serena-praia-das-conchas` em GPU real.
3. Confirmar a origem do 404 de `50-anatomia-de-um-maracuja` e de `floresta-de-bambu`.
4. Tornar o builder independente do `quintal-ao-sol`.
5. Só depois disso avaliar a remoção de `Cenas 3D` do disco.

## Correções aplicadas (refinamento)
- **13-ipe-rosa:** `Math.pow` com base negativa (`ny`) gerava NaN nas posições. Base limitada a zero (`Math.max(0, ny)`) em três pontos. Aviso de NaN eliminado no navegador headless.
- **34-lago-das-vitorias-regias:** mesma causa (`Math.pow(ny, …)`), corrigida. Three.js passou a vir do vendor local, sem CDN cdnjs. Aviso de NaN eliminado.
- **enseada-serena-praia-das-conchas:** `geometryNormal` não existe nesta versão do Three e invalidava o shader da areia molhada. Normal guardada em `wetGeomNormal` antes do mapeamento. Projeto recompilado; erro de shader eliminado no navegador headless.
- Não revisado visualmente em GPU. Pode haver diferença sutil de iluminação na areia molhada.
