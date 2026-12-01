// Usa o three instalado em dependencies (package.json), sem depender de pastas irmãs.
export default {
  base: './',
  server: { host: '127.0.0.1', port: 5180 },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1600,
  },
};
