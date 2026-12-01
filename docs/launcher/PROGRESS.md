# Sangi3D Launcher — progresso

## Implementado nesta etapa

- Novo shell central em `Launcher/web/index.html` com sidebar recolhível, histórico voltar/avançar, breadcrumb, busca, navegação por categorias e barra inferior móvel.
- Interface modular sem framework ou dependências instaladas: `Launcher/web/src/` divide carregamento do catálogo, taxonomia, busca, armazenamento e apresentação; `Launcher/web/styles/` centraliza tokens e componentes.
- Home montada com dados disponíveis do catálogo: destaque, histórico local, favoritos, atualizações por mtime catalogado, natureza/botânica e cenas. Não apresenta métricas inventadas.
- Biblioteca com busca, filtros combináveis, URL compartilhável, paginação de 40 itens, grade, grade compacta, lista, galeria e tabela técnica.
- Busca local com normalização de acentos, sinônimos curtos, tolerância de um caractere e Command Palette em Ctrl/Cmd+K. Resultados da palette iniciam projetos quando há URL executável.
- Rotas de conteúdo para Jogos, Cenas 3D, Kids, Objetos 3D, Educativos, Temas, Adultos e marcas, Laboratório, Favoritos, Recentes e Coleções.
- Detalhe acessível em `/experiencia/:id`, com endereço permanente baseado no ID; aliases antigos são redirecionados para o ID atual no cliente.
- Favoritos e histórico migrados de chaves locais anteriores quando disponíveis; coleções pessoais e preferências no localStorage; importação/exportação JSON.
- Player `/ver` preservado com opções de reiniciar e abrir em nova aba.
- Rotas locais, rewrites Vercel e pacote de build atualizados para enviar o novo shell e seus módulos. A home anterior está disponível em `/home-classica`.
- Diagnóstico público é somente leitura. Não há endpoint web que modifique arquivos ou regenere o catálogo.

## Validação realizada

- `node --check` nos módulos JS, servidor e script de preparação: passou.
- JSON do Vercel e configurações de Kids analisados: válidos.
- `node Launcher/scripts/verify-catalog.mjs`: passou para o catálogo estático local (143 itens; 0 ausências; 0 avisos).
- `node Launcher/scripts/smoke-test.mjs`: passou (139/139 URLs executáveis no catálogo estático e endpoints HTTP 200).
- Navegador Chromium local: home carregou sem erros JavaScript; favoritos persistiram; paginação navegou; busca de `orquidea` encontrou resultados; Command Palette respondeu a `chuva`; coleção pessoal foi criada e recebeu item; ID legado abriu a experiência canônica; barra móvel apareceu a 390 px.
- Screenshot de auditoria salvo temporariamente em `.tmp/launcher-desktop.png` e `.tmp/launcher-mobile.png`; não foi criado artefato permanente de captura.
- A build de publicação não foi executada: `prepare-online-build.mjs` também sincroniza arquivos compartilhados e gera catálogos. Isso poderia alterar os arquivos locais em trabalho; a publicação na Vercel não foi feita.

## Limites e próximo passo

- A taxonomia usa regras textuais sobre título, descrição, coleção, caminho e IDs conhecidos. Deve ser revisada com curadoria; não é uma classificação editorial ou clínica confirmada.
- `Novos/` permanece fora de `CONTENT_ROOTS` e seus HTMLs não aparecem no catálogo central. Integrá-los corretamente exige ampliar o scanner e a cópia de publicação, atribuindo IDs estáveis e estado de validação; essa alteração não foi feita aqui.
- Há classificação por tema, mas ainda faltam metadados explícitos para tecnologia, acessibilidade, plataforma, controles e qualidade. Esses campos não são inventados.
- Coleções pessoais podem ser criadas, preenchidas e removidas; renomear e reordenar ainda não está implementado.
- A administração fica em diagnóstico somente leitura. Importação de manifestos e regeneração permanecem nos scripts locais existentes.
- O player usa o wrapper antigo e adiciona reinício/aba nova; pausa, áudio e qualidade dependem de suporte real da experiência e não foram generalizados.
- As experiências legadas e seus caminhos físicos não foram movidos.
