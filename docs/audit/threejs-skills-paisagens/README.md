# Threejs-skills — paisagens

Aplicados os princípios de lighting e tsl-materials através das APIs WebGL/r128 existentes, sem migração de renderizador, versão ou inserção de TSL.

## 38 — Deserto que Floresce
- Tailwind CDN era dependência de execução da interface: com fontes externas bloqueadas a UI inicial perde layout. Agora ui-local.css contém o subconjunto estático das classes realmente usadas no HTML e estados dinâmicos (inclusive modos plantio/rega), sem compilador remoto.
- Solo mineral sem metalness; umidade escurece o albedo existente e reduz roughness até 0,68, evitando aspecto de plástico liso.
- Rebote do chão fica frio ao anoitecer. Mantida luz solar/sistema de clima e shader existentes.
- Painel fechado recebe inert e botão comunica aria-expanded. Pointercancel encerra arraste. Painel mobile ocupa até 48dvh e dock rola sem comprimir os botões.

## 39 — Jardim Zen
- Luz diurna mais oblíqua e fill contido para leitura dos sulcos e composição das pedras.
- Microrelevo da areia reduzido de 0,018 para 0,012 para preservar escala dos grãos. Materiais não metálicos (madeira, pedra e água) com metalness zero.
- Botões de toque 44px, painéis com limite e rolagem, barra superior quebra linha, subdock alcançável por rolagem, safe areas e foco visível.

## QA e evidências
Playwright Chromium/SwiftShader, uma página por vez, desktop 1440×900 e retrato 390×844; aguarda loader invisível. Comandos:

- node docs/audit/threejs-skills-paisagens/qa.mjs before
- node docs/audit/threejs-skills-paisagens/qa.mjs after
- node docs/audit/threejs-skills-paisagens/qa.mjs after 38 (revalidação final do dock CSS)

As duas cenas abriram nas duas dimensões antes e depois com canvas presente, sem pageerror e sem overflow horizontal. Depois: cliques reais em painel, aba Ciclo e floração rápida no Deserto; modo Pedras, adicionar pedra plana e luz Tarde no Zen. Capturas depois mostram esses estados, portanto não são comparação pixel a pixel da mesma iluminação. Backups before.html guardam o estado local recebido; screenshots e resultados JSON estão neste diretório.

## Limites
Origem virtual servida por page.route a partir dos arquivos locais, devido falha de loopback no ambiente; requisições externas bloqueadas. Isso demonstra interface independente de Tailwind CDN, sem verificar transporte HTTP real do launcher. Sem teste de aparelho físico, Safari ou benchmark FPS. As capturas comprovam renderização/aparência e cliques, não eficácia sensorial ou precisão física. Sem commits/publicação; nenhum shared, launcher ou catálogo alterado.

Resultado final adicional: dock do Deserto revalidado após ajuste flex-shrink, desktop e retrato passaram; after-38-results.json. Parse de todos os scripts inline das duas cenas passou com node:vm. Browsers de QA encerrados.

