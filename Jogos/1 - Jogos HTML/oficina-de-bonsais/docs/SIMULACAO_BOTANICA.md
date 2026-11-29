# Documentação da Simulação Botânica (`src/sim/graph.js`, `src/sim/growth.js`, `src/sim/roots.js`)

> **Aviso de Escopo:** Este modelo utiliza heurísticas computacionais educacionais e artísticas inspiradas na fisiologia vegetal. **Não se trata de uma simulação fisiológica cientificamente validada** nem substitui recomendações agronômicas reais.

## 1. Estrutura do Grafo (`graph.js`)
Cada árvore é representada por um grafo acíclico direcionado (floresta enraizada para estilos de múltiplos troncos como *Yose-ue*, *Sokan* e *Ikadabuki*) com:
- Validação rigorosa (`validate`): verificação de IDs inteiros únicos, existência de pais, detecção de ciclos em 3 cores por DFS, conectividade, dimensões positivas (`len > 0`, `radius > 0`), limites angulares e sanitização de textos importados.
- Migração versionada (`migrateProject`): converte projetos do esquema `v1` para `v2`, preservando nós e adicionando grafo radicular, substrato e diário.
- Ordenação topológica (`topoOrder`) e busca de descendentes (`descendants`) independentes da ordem do array.

## 2. Regras de Crescimento (`growth.js`)
- **Estágios:** `Muda` → `Pré-bonsai` → `Formação` → `Refinamento` → `Maturidade`.
- **Dominância Apical:** `apicalDominance` por espécie controla o alongamento dos brotos terminais versus brotação lateral.
- **Modelo de Tubos (Pipe Model aproximado):** o raio de cada segmento é recalculado de baixo para cima em função da carga de subárvore e da idade.
- **Ciclo Climático e Dormência:** espécies temperadas caducifólias (*Ácer*, *Glicínia*, *Ginkgo*, *Ulmeiro*) perdem folhas e entram em dormência no inverno; espécies tropicais (*Ficus*, *Jabuticabeira*, *Bougainvillea*) mantêm atividade vegetativa contínua.
- **Energia, Água e Cicatrização:** podas redistribuem energia para o nó pai estimulando brotação adventícia e criam cicatrizes (`scar`) que cicatrizam ao longo das estações.

## 3. Sistema Radicular (`roots.js`)
Grafo independente composto por raízes primárias (Nebari), secundárias e finas (*feeder*), com suporte a desembaraçamento, poda radicular e sequência de transplante em 10 etapas.
