# Relatório de Melhorias — Estufa das Borboletas 3.0

1. **Arquitetura modular**: Separação limpa entre núcleo de simulação (`src/sim/`), dados biológicos (`src/data/`), renderização 3D (`src/render/`), sistemas de apoio (`src/systems/`) e interface (`src/ui/`).
2. **Preservação e migração**: Mantidos os 12 canteiros, presets, undo/redo, JSON import/export, localStorage, fallback sem WebGL, `window.estufa` e adicionada migração automática `schemaVersion: 1 -> 2`.
3. **Conservatório tropical detalhado**: Estrutura metálica com tesouras, chapas de junção e parafusos instanciados, vidros com condensação dinâmica, venezianas articuladas, portas duplas, caminho de pedras sinuoso, passarelas, bancos, jardins verticais, treliças, fonte com cascata e espelho d'água, estações de fruta, viveiro de crisálidas, laboratório de observação, área de germinação e floresta externa.
4. **Botânica e anatomia 3D**: 9 espécies vegetais com geometrias foliares e florais próprias, marcas de herbivoria e gotas de orvalho; 8 espécies de borboletas com 4 asas articuladas, corpo segmentado, olhos compostos, antenas, 6 pernas e espiritromba retrátil.
5. **Comportamento e física de voo**: Máquina de estados com 13 comportamentos, memória espacial, sequência de pouso/alimentação em 10 etapas, separação e desvio de obstáculos.
6. **Fotografia, áudio e laboratório**: Câmera fotográfica com captura real do canvas e álbum em IndexedDB, paisagem sonora Web Audio em múltiplas camadas e microscópio virtual interativo.
7. **Compatibilidade Sangi3D e offline**: Uso exclusivo de Three.js r187 local (`shared/vendor/`) e integração completa com `shared/sangi-bridge.js`.
