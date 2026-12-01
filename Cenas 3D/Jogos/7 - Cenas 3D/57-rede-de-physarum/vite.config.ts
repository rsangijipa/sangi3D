import path from 'node:path';

// O projeto reaproveita o toolchain compartilhado da coleção (sem instalar dependências).
// A configuração é exportada como objeto simples para não depender da resolução
// do pacote 'vite' a partir deste diretório.
const SHARED = path.resolve(__dirname, '..', 'quintal-ao-sol', 'node_modules');
const three = path.join(SHARED, 'three');

export default {
  base: './',
  resolve: {
    alias: [
      { find: /^three\/addons\//, replacement: three.replaceAll('\\', '/') + '/examples/jsm/' },
      { find: /^three\/examples\//, replacement: three.replaceAll('\\', '/') + '/examples/' },
      { find: 'three', replacement: path.join(three, 'build/three.module.js') },
    ],
  },
  server: { host: '127.0.0.1', port: 5180 },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1600,
  },
};
