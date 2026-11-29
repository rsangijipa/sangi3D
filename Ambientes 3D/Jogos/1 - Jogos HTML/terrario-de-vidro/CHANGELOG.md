# Registro de Alterações e Limitações (v2.0)

## Alterações Principais
- Separação modular em `src/core/`, `src/physics/`, `src/graphics/`, `src/audio/` e `src/ui/`, mantendo o arquivo original `terr_rio_de_vidro_verde_mi_do_plantas.html` preservado.
- Substituição de dependências CDN por Three.js local (`../../shared/vendor/`), `createRoundedBoxGeometry` e `createStudioEnvironment` locais.
- Expansão para 6 recipientes, 6 biomas, 6 materiais granulares, 7 espécies botânicas com raízes 3D, 8 decorações, 11+ ferramentas e 6 modos de experiência.
- Implementação de desfazer/refazer, salvamento multi-terrário, importação/exportação JSON com validação de esquema v2 e cartão postal PNG.

## Limitações Conhecidas
- O modelo hídrico e ecológico é uma aproximação simplificada para fins educacionais e visuais, não substituindo modelagem agronômica ou científica.
- O efeito de profundidade de campo no modo Fotografia Macro utiliza vinheta ótica leve para manter desempenho estável em dispositivos móveis sem passes extras de pós-processamento.
