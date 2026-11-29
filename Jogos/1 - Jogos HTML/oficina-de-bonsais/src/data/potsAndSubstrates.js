// Vasos artesanais e substratos com propriedades hídricas e físicas

export const POTS = [
  { id: 'celadon-round', name: 'Cerâmica celadon', color: 0x6e8a77, shape: 'round', glaze: 'celadon', depth: 0.28, width: 0.96 },
  { id: 'gres-rect', name: 'Grés escuro oxidado', color: 0x3d3933, shape: 'rect', glaze: 'rough', depth: 0.26, width: 1.04 },
  { id: 'terracota-round', name: 'Terracota artesanal', color: 0x9e6249, shape: 'round', glaze: 'matte', depth: 0.28, width: 0.96 },
  { id: 'porcelain-rect', name: 'Porcelana marfim', color: 0xc4bca5, shape: 'rect', glaze: 'smooth', depth: 0.25, width: 1.02 },
  { id: 'cobalt-oval', name: 'Esmaltado oval cobalto', color: 0x344c63, shape: 'oval', glaze: 'celadon', depth: 0.24, width: 1.12 },
  { id: 'hex-artisan', name: 'Hexagonal artesanal', color: 0x5c4738, shape: 'hex', glaze: 'rough', depth: 0.30, width: 0.90 },
  { id: 'asym-tokonoma', name: 'Assimétrico Tokonoma', color: 0x5e6257, shape: 'asym', glaze: 'matte', depth: 0.24, width: 1.08 },
  { id: 'cascade-deep', name: 'Vaso profundo (Cascata)', color: 0x453e38, shape: 'cascade', glaze: 'rough', depth: 0.56, width: 0.72 },
  { id: 'kurama-slab', name: 'Laje de pedra (Floresta)', color: 0x6f7068, shape: 'slab', glaze: 'stone', depth: 0.12, width: 1.32 }
];

export const SUBSTRATES = [
  {
    id: 'akadama',
    name: 'Akadama',
    color: 0x8b6a48,
    granulometry: 0.65,
    drainage: 0.72,
    waterRetention: 0.78,
    compaction: 0.25,
    description: 'Argila vulcânica japonesa granular que equilibra aeração e retenção hídrica.'
  },
  {
    id: 'pumice',
    name: 'Pedra-pomes',
    color: 0xb9b09c,
    granulometry: 0.75,
    drainage: 0.86,
    waterRetention: 0.45,
    compaction: 0.12,
    description: 'Rocha porosa leve que estimula ramificação fina de raízes e drenagem rápida.'
  },
  {
    id: 'lava',
    name: 'Rocha vulcânica',
    color: 0x3b3533,
    granulometry: 0.80,
    drainage: 0.92,
    waterRetention: 0.28,
    compaction: 0.08,
    description: 'Lava escura inerte que impede compactação e garante oxigenação radicular.'
  },
  {
    id: 'sand',
    name: 'Areia grossa',
    color: 0xc2b292,
    granulometry: 0.55,
    drainage: 0.88,
    waterRetention: 0.18,
    compaction: 0.35,
    description: 'Quartzo lavado de alta drenagem para espécies mediterrâneas e coníferas.'
  },
  {
    id: 'organic',
    name: 'Matéria orgânica',
    color: 0x3a2d21,
    granulometry: 0.35,
    drainage: 0.40,
    waterRetention: 0.90,
    compaction: 0.55,
    description: 'Composto de casca de pinus e húmus rico em nutrientes para espécies tropicais.'
  },
  {
    id: 'moss',
    name: 'Musgo de superfície',
    color: 0x4f6b3b,
    granulometry: 0.15,
    drainage: 0.50,
    waterRetention: 0.85,
    compaction: 0.20,
    description: 'Cobertura viva que protege a umidade superficial e valoriza o nebari.'
  }
];

export const SEASONS = ['Primavera', 'Verão', 'Outono', 'Inverno'];
