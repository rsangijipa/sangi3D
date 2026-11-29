# Manifesto de Assets e Licenças

Todos os recursos visuais, texturas, geometrias e camadas sonoras da **Estufa das Borboletas 3.0** são gerados proceduralmente em tempo de execução ou utilizam bibliotecas locais já incluídas no repositório Sangi3D:

- **Three.js r187 (`../../shared/vendor/three.module.js`, `three.core.js`, `OrbitControls.js`)**: Licença MIT.
- **Texturas PBR (solo, madeira, pedra, musgo, metal, casca, condensação, nervuras foliares, padrões alares)**: Geradas proceduralmente via HTML5 Canvas em `src/render/Textures.js` (código próprio do projeto, sem ativos externos).
- **Áudio espacial procedural (vento, água, chuva, pássaros, interface)**: Sintetizado em tempo real via Web Audio API em `src/systems/AudioSystem.js`.
