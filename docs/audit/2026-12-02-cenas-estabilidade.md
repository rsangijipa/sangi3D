# Cenas — lote de estabilidade em 02/12/2026

Escopo integral permanece aberto: 68 cenas no catálogo. O filtro de IDs `7-cenas-3d` cobre 67 delas.

## Diagnóstico no navegador

`node Launcher/scripts/check-all-games.mjs 7-cenas-3d --wait 4000 --workers 4`: 35/67 sem problemas reportados. Falhas incluem DNS de recursos externos, duas declarações duplicadas e tempos de inicialização superiores ao limite. Esse resultado não equivale a avaliação visual ou aceite de interação.

## Implementação

- Copa & Nuvens: renomeadas as variáveis de partículas da copa para evitar conflito com o segundo sistema de partículas. Mantidos os dois efeitos.
- Cóleus: separada a geometria das pedras da geometria de seixos para corrigir declaração duplicada.
- 15 cenas r128: referência ao CDN substituída pelo vendor local da mesma versão em Sistema/shared/vendor/three-r128.min.js.
- Kit comum de 11 cenas: atalhos respeitam modificadores, repetição e edição; confirmação de foto aguarda Blob; falha de exportação recebe mensagem; foco visível, tutorial com rolagem e transições reduzidas.

## Verificação após alterações

- Copa & Nuvens: 1/1 abriu sem problemas reportados (limite 6000ms).
- Cóleus: 1/1 abriu sem problemas reportados (limite 6000ms).
- Beira do Igarapé: 1/1 abriu sem problemas reportados (limite 6000ms).
- `node --check` do kit: passou.
- Catálogo: 169 entradas, 164 prontas, zero erros e avisos antes das correções das cenas.

## Pendente

Revisão estética individual, testes de todas as ações e comparação desktop/mobile permanecem abertos. Fontes externas, Tailwind, Lucide e cenas com WebGPU ainda exigem tratamento específico. Os tempos de espera da triagem não comprovam defeitos de renderização. Não marcar todas as cenas como concluídas.
