# Registro de Alterações e Limitações — Oficina de Bonsais 2.0

## Principais Evoluções (v1 → v2)
1. **Arquitetura Modular Offline:** separação em módulos ES (`data/`, `sim/`, `render/`, `audio/`, `state/`) com Three.js r160.0 local em `vendor/three/`.
2. **Correções Críticas no Grafo:** validação completa (ciclos, autorreferências, nós órfãos, conectividade, limites numéricos), traversal independente de ordem, transações atômicas em `commit()` e migração automática `v1 → v2`.
3. **11 Espécies e 12 Estilos Desacoplados:** adição de Ficus, Azaleia Satsuki, Glicínia, Jabuticabeira, Ulmeiro chinês, Oliveira, Bougainvillea e Ginkgo, além dos 12 estilos clássicos (*Chokkan* a *Ikadabuki*).
4. **Modelagem Orgânica e Folhagem Específica:** tubos com seções transversais irregulares e nebari basal, além de geometrias próprias para agulhas pareadas, folhas palmadas, escamas, flores, cachos pendentes e frutos caulifloros.
5. **Física, Aramação, Madeira Morta e Raízes:** física de queda em passo fixo (`1/60s`), preview contínuo de flexão por arraste 3D, Jin/Shari localizados e grafo radicular com corte transparente e sequência de transplante.
6. **Complexo 3D, Clima, Áudio e Coleção:** viveiro, estufa, lago ornamental, Tokonoma, ateliê de cerâmica, casa de chá, relógio solar, clima dinâmico, 10 modos de experiência e coleção multi-bonsai.

## Limitações Conhecidas
- A simulação botânica e os valores de tensão de aramação são modelos heurísticos educacionais/artísticos, não validados cientificamente.
- A abertura direta via protocolo `file://` em alguns navegadores bloqueia ES Modules por CORS; recomenda-se servir via servidor HTTP local (ex: `npx serve` ou launcher Sangi3D).
- Em dispositivos sem aceleração por hardware (software WebGL), recomenda-se o perfil `Leve` ou `Equilibrado`.
