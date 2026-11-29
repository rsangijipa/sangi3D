# Registro de Melhorias e Limitações Remanescentes

## Principais Melhorias Implementadas
- **Arquitetura Modular + HTML Autônomo**: Código dividido em 29 arquivos organizados sob `src/`, compilado em `index.html` autônomo com `<!DOCTYPE html>` corrigido e preservação integral do motor offline Three.js r168.
- **Cenário Completo de Confeitaria Francesa**: Adicionados forno interativo com porta articulada e massa dinâmica, batedeira planetária funcional com batedor giratório, vitrine refrigerada, balança digital com visor LCD em canvas, tábua com faca, cesta de frutas, frascos transparentes e estúdio fotográfico.
- **Sistemas Culinários Reais**: Preparação de ingredientes, simulação de mistura/aeração, modelo térmico de forno com douramento e umidade, física de empilhamento/compressão de recheio, campo de altura deformável para cobertura com espátula, corte em fatia/divisão de camadas e extrusão contínua procedural para 12 bicos de confeitar.
- **Modos de Jogo, Áudio e Persistência**: 7 modos de jogo, 5 níveis de progressão, sistema de encomendas com avaliação, paisagem sonora Web Audio com mixer independente, galeria IndexedDB com miniaturas e compatibilidade retroativa com JSON v1.

## Limitações Remanescentes Conhecidas
- **Operações Booleanas de Corte**: O corte de fatias utiliza parametrização angular em geometrias de revolução (`LatheGeometry` / `BufferGeometry` radial); em formatos não radiais (`Quadrado`, `Retangular`, `Coração`), a exposição em fatia angular é simplificada.
- **Física Deformável**: A deformação de cremes e compressão de recheios usa modelos analíticos e campos de altura parametrizados em vez de simulação FEM/XPBD completa de partículas líquidas para preservar a taxa de quadros em navegadores e dispositivos móveis.
- **Texturas e Materiais**: Todos os materiais são gerados proceduralmente via Canvas2D/PBR sem mapas externos de normal/roughness em alta resolução (4K), priorizando carregamento instantâneo e funcionamento 100% offline.
