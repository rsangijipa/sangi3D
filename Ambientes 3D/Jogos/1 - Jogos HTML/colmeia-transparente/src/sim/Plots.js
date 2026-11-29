/**
 * Plots.js — 18 naturalistic garden plot positions with sunlight & moisture microclimates.
 */
export const GARDEN_PLOTS = [
  // Inner sun-drenched botanical beds (12 classic + 6 extended)
  { id: 0,  pos: [1.25, 0, -1.15], sun: 1.0,  shade: 0.0, zone: 'Canteiro Norte' },
  { id: 1,  pos: [1.95, 0, -1.10], sun: 1.0,  shade: 0.0, zone: 'Canteiro Norte' },
  { id: 2,  pos: [2.65, 0, -1.18], sun: 0.95, shade: 0.05,zone: 'Canteiro Norte' },
  { id: 3,  pos: [3.35, 0, -1.05], sun: 0.9,  shade: 0.1, zone: 'Canteiro Norte' },

  { id: 4,  pos: [1.20, 0, -0.22], sun: 1.0,  shade: 0.0, zone: 'Canteiro Central' },
  { id: 5,  pos: [1.92, 0, -0.18], sun: 1.0,  shade: 0.0, zone: 'Canteiro Central' },
  { id: 6,  pos: [2.68, 0, -0.24], sun: 0.95, shade: 0.05,zone: 'Canteiro Central' },
  { id: 7,  pos: [3.42, 0, -0.15], sun: 0.85, shade: 0.15,zone: 'Canteiro Central' },

  { id: 8,  pos: [1.30, 0,  0.72], sun: 0.95, shade: 0.05,zone: 'Canteiro Sul' },
  { id: 9,  pos: [2.02, 0,  0.76], sun: 0.95, shade: 0.05,zone: 'Canteiro Sul' },
  { id: 10, pos: [2.74, 0,  0.68], sun: 0.9,  shade: 0.1, zone: 'Canteiro Sul' },
  { id: 11, pos: [3.45, 0,  0.75], sun: 0.8,  shade: 0.2, zone: 'Canteiro Sul' },

  // Extended meadow & shaded border plots
  { id: 12, pos: [4.25, 0, -0.85], sun: 0.7,  shade: 0.3, zone: 'Borda do Prado' },
  { id: 13, pos: [4.30, 0,  0.15], sun: 0.75, shade: 0.25,zone: 'Borda do Prado' },
  { id: 14, pos: [4.15, 0,  1.15], sun: 0.65, shade: 0.35,zone: 'Área Sombreada' },
  { id: 15, pos: [0.45, 0,  1.65], sun: 0.85, shade: 0.15,zone: 'Próximo à Fonte' },
  { id: 16, pos: [1.55, 0,  1.78], sun: 0.9,  shade: 0.1, zone: 'Próximo à Fonte' },
  { id: 17, pos: [2.85, 0,  1.72], sun: 0.8,  shade: 0.2, zone: 'Canteiro Silvestre' },
];
