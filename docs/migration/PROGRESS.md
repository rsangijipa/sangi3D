# Progresso da migração

## Estado

- PASS 00 — baseline e segurança: concluído parcialmente. Commit de referência registrado e alterações locais preservadas. Criação de branch bloqueada porque `.git` é somente leitura no ambiente; nenhum arquivo de produto foi sobrescrito.
- PASS 01 — auditoria automatizada: primeira varredura estática concluída. Relatórios refletem working tree e têm limitações de classificação/referências descritas no baseline.
- PASS 02 em diante: não iniciados; nenhuma migração ou reconstrução de launcher foi feita.

## Artefatos desta etapa

- `docs/migration/baseline.md`
- `docs/audit/inventory.json`
- `docs/audit/inventory.md`
- `docs/audit/duplicates.json`
- `docs/audit/dependencies.json`
- `docs/audit/broken-references.json`

## Validação

- Verify do catálogo: passou (143 itens; sem ausências/avisos).
- Smoke HTTP do catálogo: passou (139/139 rotas executáveis; endpoints 200).
- Teste de navegador completo: inconclusivo, runner sem resposta/porta 5299 indisponível na repetição.
- Catálogo não regenerado para preservar alterações locais existentes.

## Próximo passo

Revisar o inventário de diretórios com classificação semântica baseada em manifestos/catálogos; separar referências quebradas verdadeiras de falsos positivos e completar a cobertura de `Novos/`, experiências independentes e formatos de dependência antes de propor qualquer movimento.

### Complemento após definição das categorias

- O usuário confirmou a taxonomia principal: Temas, Objetos 3D, Educativos, Jogos e Kids.
- Criada proposta de pastas e classificação preliminar em `docs/migration/CATEGORIES.md` e `docs/migration/category-proposal.json`.
- Classificação atual do catálogo (143 entradas): 25 Temas, 57 Objetos 3D, 12 Educativos, 26 Jogos e 23 Kids. Heurística, pendente revisão semântica.
- Os 8 HTMLs de `Novos/` foram sugeridos para Objetos 3D.
- Nenhuma movimentação foi feita: alterações locais existentes e `.git` somente leitura impedem isolar movimentação estrutural nesta sessão sem risco aos trabalhos em andamento.

## Aplicação das páginas de categoria (2026-11-30)

- Adicionadas rotas `/objetos-3d`, `/educativos`, `/temas` e `/adultos`, servidas pela página reutilizável `Launcher/web/explorar.html`.
- A página inicial ganhou links para essas categorias. As páginas existentes `/jogos`, `/infantil` (Kids) e `/cenas` foram preservadas.
- As novas páginas consultam `/api/apps`, não iniciam experiências até o usuário abrir um card e carregam capas com `loading="lazy"`.
- Temas são filtros transversais; um item pode surgir em diferentes temas sem cópia física.
- Os filtros dependem de correspondência por termos do título, descrição, caminho e coleção; são uma primeira curadoria e podem exigir ajustes item a item.
- Nenhuma pasta de experiência foi movida e nenhum ID/URL existente foi alterado.
- `Novos/` não é atualmente uma raiz do catálogo; seus 8 HTMLs seguem fora dessas páginas até receberem entradas/manifestos e validação adequados.

### Verificações desta alteração

- `node --check Launcher/server.mjs`: passou.
- `node Launcher/scripts/verify-catalog.mjs`: passou (143 entradas, 0 ausências, 0 avisos).
- `node Launcher/scripts/smoke-test.mjs`: passou (139/139 rotas executáveis e endpoints HTTP 200).
- Servidor local iniciado sem prebuild; `/`, `/jogos`, `/infantil`, `/objetos-3d`, `/educativos`, `/temas` e `/adultos` responderam HTTP 200.
