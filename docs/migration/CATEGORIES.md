# Proposta de categorias e pastas

Organização solicitada: **Temas**, **Objetos 3D**, **Educativos**, **Jogos** e **Kids**.

Use a categoria principal para colocar cada projeto em uma única pasta; registre cruzamentos com tags. `Kids` identifica público e pode receber tags `jogo` ou `educativo`. Assim o mesmo projeto não precisa ser copiado em várias categorias.

## Pastas propostas

```text
Temas/<tema>/<projeto>/
Objetos 3D/<projeto>/
Educativos/<projeto>/
Jogos/<projeto>/
Kids/<projeto>/
```

Para diretórios técnicos futuros, usar kebab-case sem espaços. Títulos comerciais permanecem nos metadados. Dentro de cada categoria, manter a estrutura própria existente de cada projeto; não forçar um formato único para HTMLs independentes e projetos com dependências próprias.

## Classificação preliminar

A classificação atual do catálogo produziu: 25 Temas, 57 Objetos 3D, 12 Educativos, 26 Jogos e 23 Kids. Esses números são candidatos baseados nos metadados existentes, não decisões finais. Os 8 HTMLs independentes em `Novos/` foram propostos para `Objetos 3D` e precisam receber IDs/manifestos e entradas catalogadas antes de qualquer mudança de localização.

A lista por projeto, com ID, caminho e motivo, está em `category-proposal.json`.

## Migração física

Nenhuma pasta foi movida nesta etapa. Existem alterações locais do usuário em projetos, catálogo e conteúdo removido. Além disso, `.git` está somente leitura, então não é possível criar a branch solicitada para isolar e reverter movimentos. Antes da migração física, o `path-map.json` deverá registrar cada caminho, preservar IDs e atualizar URLs, imports e configurações de deploy em uma alteração isolada.
