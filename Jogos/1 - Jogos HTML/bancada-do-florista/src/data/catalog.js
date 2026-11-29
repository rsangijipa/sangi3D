// Catálogo botânico, presets de marca, materiais de embalagem, fitas, recipientes, modos e desafios.
// Preserva integralmente os IDs originais de v1 para compatibilidade retroativa.

export const PRESETS = {
  ipe: {
    id: 'ipe',
    nome: 'Flor de Ipê Floricultura',
    logoTexto: 'Flor de Ipê',
    cores: {
      primaria: '#355244',
      secundaria: '#a66b50',
      fundo: '#f5eddf',
      texto: '#253c31',
      destaque: '#d4ad55',
    },
    fontes: { titulo: 'Georgia, serif', texto: 'Nunito, system-ui, sans-serif' },
    cta: { texto: 'Encomendar buquê', link: '' },
    textos: {
      titulo: 'Monte seu buquê.',
      apoio: 'Escolha com calma. Combine flores, texturas e cores em um arranjo que é só seu.',
      passos: ['Escolha as flores', 'Monte em espiral', 'Embrulhe', 'Amarre e envie'],
    },
  },
  neutro: {
    id: 'neutro',
    nome: 'Ateliê Botânico',
    logoTexto: 'Ateliê Botânico',
    cores: {
      primaria: '#49565e',
      secundaria: '#82736c',
      fundo: '#f1ece6',
      texto: '#303b42',
      destaque: '#ad9a82',
    },
    fontes: { titulo: 'Georgia, serif', texto: 'system-ui, sans-serif' },
    cta: { texto: 'Solicitar arranjo', link: '' },
    textos: {
      titulo: 'Crie seu arranjo.',
      apoio: 'Explore formas, cores e texturas. Crie uma composição à sua maneira.',
      passos: ['Escolha as flores', 'Monte em espiral', 'Embrulhe', 'Amarre e envie'],
    },
  },
};

// 43 espécies botânicas organizadas em: flores principais (20), complementares (6), folhagens (9), ornamentais (8)
export const CATALOG = [
  // --- Flores Principais (20) ---
  { id: 'rosa', nome: 'Rosa rosada', grupo: 'flores', subgrupo: 'principais', cor: '#c66a81', versoCor: '#b4586f', variedades: ['#c66a81', '#a82c3e', '#f3e5dc', '#e5a398', '#d9a441'], stiffness: 0.72, headMass: 0.24, stemRadius: 0.0085, defaultLength: 0.44, hasThorns: true, hydrationRate: 0.85, season: 'todas', style: 'classico', anatomy: 'rose' },
  { id: 'peonia', nome: 'Peônia', grupo: 'flores', subgrupo: 'principais', cor: '#e39aa8', versoCor: '#d38394', variedades: ['#e39aa8', '#f5dce0', '#b53f5b', '#f2e8dc'], stiffness: 0.62, headMass: 0.34, stemRadius: 0.0095, defaultLength: 0.42, hasThorns: false, hydrationRate: 0.78, season: 'primavera', style: 'romantico', anatomy: 'peony' },
  { id: 'girassol', nome: 'Girassol', grupo: 'flores', subgrupo: 'principais', cor: '#e5b029', versoCor: '#c9931c', variedades: ['#e5b029', '#d88820', '#964723'], stiffness: 0.90, headMass: 0.45, stemRadius: 0.014, defaultLength: 0.50, hasThorns: false, hydrationRate: 0.90, season: 'verao', style: 'campestre', anatomy: 'sunflower' },
  { id: 'tulipa', nome: 'Tulipa', grupo: 'flores', subgrupo: 'principais', cor: '#d45a68', versoCor: '#c34b59', variedades: ['#d45a68', '#ebbf49', '#f2e7dc', '#7d3a6b', '#e27d4e'], stiffness: 0.52, headMass: 0.20, stemRadius: 0.008, defaultLength: 0.38, hasThorns: false, hydrationRate: 0.82, season: 'primavera', style: 'minimalista', anatomy: 'tulip' },
  { id: 'gerbera', nome: 'Gérbera', grupo: 'flores', subgrupo: 'principais', cor: '#e06c4b', versoCor: '#cc593a', variedades: ['#e06c4b', '#e7b63a', '#d76b88', '#f1e4d6'], stiffness: 0.68, headMass: 0.25, stemRadius: 0.009, defaultLength: 0.43, hasThorns: false, hydrationRate: 0.84, season: 'verao', style: 'alegre', anatomy: 'gerbera' },
  { id: 'lirio', nome: 'Lírio', grupo: 'flores', subgrupo: 'principais', cor: '#f2ece1', versoCor: '#e4dac9', variedades: ['#f2ece1', '#e290a2', '#e5a846'], stiffness: 0.80, headMass: 0.32, stemRadius: 0.011, defaultLength: 0.48, hasThorns: false, hydrationRate: 0.88, season: 'verao', style: 'escultural', anatomy: 'lily' },
  { id: 'orquidea', nome: 'Orquídea Phalaenopsis', grupo: 'flores', subgrupo: 'principais', cor: '#e9dce5', versoCor: '#d9c6d4', variedades: ['#e9dce5', '#b9598d', '#f2efe9', '#d8be64'], stiffness: 0.58, headMass: 0.22, stemRadius: 0.0075, defaultLength: 0.46, hasThorns: false, hydrationRate: 0.92, season: 'todas', style: 'escultural', anatomy: 'orchid' },
  { id: 'hortensia', nome: 'Hortênsia', grupo: 'flores', subgrupo: 'principais', cor: '#7e9ec9', versoCor: '#6a8ab6', variedades: ['#7e9ec9', '#b594c7', '#e6ece4', '#d89ab0'], stiffness: 0.78, headMass: 0.38, stemRadius: 0.011, defaultLength: 0.41, hasThorns: false, hydrationRate: 0.68, season: 'verao', style: 'romantico', anatomy: 'hydrangea' },
  { id: 'lisianthus', nome: 'Lisianthus', grupo: 'flores', subgrupo: 'principais', cor: '#eee2d5', versoCor: '#ded0bf', variedades: ['#eee2d5', '#b89bc2', '#d79da8', '#a3b593'], stiffness: 0.64, headMass: 0.18, stemRadius: 0.007, defaultLength: 0.42, hasThorns: false, hydrationRate: 0.89, season: 'todas', style: 'delicado', anatomy: 'lisianthus' },
  { id: 'dalia', nome: 'Dália', grupo: 'flores', subgrupo: 'principais', cor: '#b94558', versoCor: '#9f3446', variedades: ['#b94558', '#e38d67', '#ebcb7b', '#f0dde0'], stiffness: 0.74, headMass: 0.35, stemRadius: 0.010, defaultLength: 0.43, hasThorns: false, hydrationRate: 0.80, season: 'outono', style: 'classico', anatomy: 'dahlia' },
  { id: 'camelia', nome: 'Camélia', grupo: 'flores', subgrupo: 'principais', cor: '#d76b7c', versoCor: '#c4596a', variedades: ['#d76b7c', '#f3eae4', '#a83344'], stiffness: 0.75, headMass: 0.24, stemRadius: 0.0085, defaultLength: 0.39, hasThorns: false, hydrationRate: 0.83, season: 'inverno', style: 'classico', anatomy: 'camellia' },
  { id: 'magnolia', nome: 'Magnólia', grupo: 'flores', subgrupo: 'principais', cor: '#efe5dc', versoCor: '#d6a4b0', variedades: ['#efe5dc', '#df9eb2', '#c36888'], stiffness: 0.84, headMass: 0.30, stemRadius: 0.011, defaultLength: 0.45, hasThorns: false, hydrationRate: 0.76, season: 'primavera', style: 'ikebana', anatomy: 'magnolia' },
  { id: 'crisantemo', nome: 'Crisântemo', grupo: 'flores', subgrupo: 'principais', cor: '#d9a84c', versoCor: '#c3933a', variedades: ['#d9a84c', '#efe5d8', '#b85c6b', '#8d5b86'], stiffness: 0.77, headMass: 0.28, stemRadius: 0.009, defaultLength: 0.44, hasThorns: false, hydrationRate: 0.91, season: 'outono', style: 'classico', anatomy: 'chrysanthemum' },
  { id: 'anemona', nome: 'Anêmona', grupo: 'flores', subgrupo: 'principais', cor: '#dcd4df', versoCor: '#c7bdd0', variedades: ['#dcd4df', '#9c3448', '#5669a3', '#d98399'], stiffness: 0.55, headMass: 0.19, stemRadius: 0.0075, defaultLength: 0.37, hasThorns: false, hydrationRate: 0.81, season: 'primavera', style: 'moderno', anatomy: 'anemone' },
  { id: 'ranunculo', nome: 'Ranúnculo', grupo: 'flores', subgrupo: 'principais', cor: '#e39874', versoCor: '#cf825f', variedades: ['#e39874', '#e8c468', '#d96e84', '#f2e8dc'], stiffness: 0.56, headMass: 0.22, stemRadius: 0.0075, defaultLength: 0.39, hasThorns: false, hydrationRate: 0.84, season: 'primavera', style: 'romantico', anatomy: 'ranunculus' },
  { id: 'cravo', nome: 'Cravo', grupo: 'flores', subgrupo: 'principais', cor: '#c95c6e', versoCor: '#b44a5c', variedades: ['#c95c6e', '#eee0d8', '#d8a6a8', '#993448'], stiffness: 0.71, headMass: 0.21, stemRadius: 0.008, defaultLength: 0.42, hasThorns: false, hydrationRate: 0.93, season: 'todas', style: 'classico', anatomy: 'carnation' },
  { id: 'lavanda', nome: 'Lavanda', grupo: 'flores', subgrupo: 'principais', cor: '#8373ad', versoCor: '#6f6099', variedades: ['#8373ad', '#998bc2', '#685994'], stiffness: 0.38, headMass: 0.11, stemRadius: 0.005, defaultLength: 0.38, hasThorns: false, hydrationRate: 0.86, season: 'verao', style: 'campestre', anatomy: 'lavender' },
  { id: 'copo_de_leite', nome: 'Copo-de-leite', grupo: 'flores', subgrupo: 'principais', cor: '#f4efe6', versoCor: '#e4ddd0', variedades: ['#f4efe6', '#d998a4', '#e5c15d', '#5d3448'], stiffness: 0.66, headMass: 0.24, stemRadius: 0.011, defaultLength: 0.46, hasThorns: false, hydrationRate: 0.87, season: 'inverno', style: 'minimalista', anatomy: 'calla' },
  { id: 'ipe', nome: 'Ipê-amarelo', grupo: 'flores', subgrupo: 'principais', cor: '#eac04b', versoCor: '#d3a837', variedades: ['#eac04b', '#d989a4', '#f1ece4'], stiffness: 0.82, headMass: 0.23, stemRadius: 0.009, defaultLength: 0.45, hasThorns: false, hydrationRate: 0.80, season: 'inverno', style: 'botanico', anatomy: 'ipe' },
  { id: 'anturio', nome: 'Antúrio', grupo: 'flores', subgrupo: 'principais', cor: '#b93f42', versoCor: '#9f3336', variedades: ['#b93f42', '#e8ded2', '#6a8e64', '#4e2730'], stiffness: 0.85, headMass: 0.26, stemRadius: 0.010, defaultLength: 0.47, hasThorns: false, hydrationRate: 0.94, season: 'todas', style: 'escultural', anatomy: 'anthurium' },

  // --- Flores Complementares (6) ---
  { id: 'mosquitinho', nome: 'Mosquitinho (Gypsophila)', grupo: 'flores', subgrupo: 'complementares', cor: '#f4f0ea', versoCor: '#e6e0d6', variedades: ['#f4f0ea', '#edd3d8'], stiffness: 0.48, headMass: 0.10, stemRadius: 0.0055, defaultLength: 0.42, hasThorns: false, hydrationRate: 0.85, season: 'todas', style: 'delicado', anatomy: 'gypsophila' },
  { id: 'astromelia', nome: 'Astromélia', grupo: 'flores', subgrupo: 'complementares', cor: '#df7b88', versoCor: '#cc6875', variedades: ['#df7b88', '#e6b84c', '#efe5dc', '#a96aa8'], stiffness: 0.65, headMass: 0.16, stemRadius: 0.007, defaultLength: 0.43, hasThorns: false, hydrationRate: 0.90, season: 'todas', style: 'alegre', anatomy: 'alstroemeria' },
  { id: 'statice', nome: 'Statice', grupo: 'flores', subgrupo: 'complementares', cor: '#7d62a4', versoCor: '#6a518f', variedades: ['#7d62a4', '#e5c962', '#d7849e', '#ece6dd'], stiffness: 0.72, headMass: 0.14, stemRadius: 0.007, defaultLength: 0.41, hasThorns: false, hydrationRate: 0.92, season: 'todas', style: 'campestre', anatomy: 'statice' },
  { id: 'solidago', nome: 'Solidago (Tango)', grupo: 'flores', subgrupo: 'complementares', cor: '#dfc044', versoCor: '#c9aa34', variedades: ['#dfc044'], stiffness: 0.68, headMass: 0.15, stemRadius: 0.0065, defaultLength: 0.43, hasThorns: false, hydrationRate: 0.88, season: 'verao', style: 'campestre', anatomy: 'solidago' },
  { id: 'margarida', nome: 'Margarida', grupo: 'flores', subgrupo: 'complementares', cor: '#f4efe6', versoCor: '#e6dfd3', variedades: ['#f4efe6', '#e7c44b', '#d999aa'], stiffness: 0.58, headMass: 0.14, stemRadius: 0.006, defaultLength: 0.37, hasThorns: false, hydrationRate: 0.86, season: 'primavera', style: 'campestre', anatomy: 'daisy' },
  { id: 'flores_campo', nome: 'Flores do campo', grupo: 'flores', subgrupo: 'complementares', cor: '#d789a4', versoCor: '#c37590', variedades: ['#d789a4', '#e5c158', '#8e9fd1', '#efe7da'], stiffness: 0.46, headMass: 0.12, stemRadius: 0.0055, defaultLength: 0.38, hasThorns: false, hydrationRate: 0.83, season: 'primavera', style: 'campestre', anatomy: 'wildflower' },

  // --- Folhagens (9) ---
  { id: 'eucalipto', nome: 'Eucalipto', grupo: 'folhas', subgrupo: 'folhagens', cor: '#769c84', versoCor: '#638771', variedades: ['#769c84', '#60826d', '#86a797'], stiffness: 0.70, headMass: 0.16, stemRadius: 0.0075, defaultLength: 0.46, hasThorns: false, hydrationRate: 0.92, season: 'todas', style: 'botanico', anatomy: 'eucalyptus' },
  { id: 'folhagem', nome: 'Folhagem verde', grupo: 'folhas', subgrupo: 'folhagens', cor: '#416d44', versoCor: '#345836', variedades: ['#416d44', '#507c4f'], stiffness: 0.72, headMass: 0.15, stemRadius: 0.0075, defaultLength: 0.44, hasThorns: false, hydrationRate: 0.90, season: 'todas', style: 'classico', anatomy: 'foliage' },
  { id: 'samambaia', nome: 'Samambaia', grupo: 'folhas', subgrupo: 'folhagens', cor: '#4f7f47', versoCor: '#3f6a39', variedades: ['#4f7f47', '#639356'], stiffness: 0.42, headMass: 0.14, stemRadius: 0.006, defaultLength: 0.45, hasThorns: false, hydrationRate: 0.75, season: 'todas', style: 'botanico', anatomy: 'fern' },
  { id: 'ruscus', nome: 'Ruscus', grupo: 'folhas', subgrupo: 'folhagens', cor: '#355c3c', versoCor: '#2b4a30', variedades: ['#355c3c', '#45714c'], stiffness: 0.78, headMass: 0.15, stemRadius: 0.007, defaultLength: 0.46, hasThorns: false, hydrationRate: 0.95, season: 'todas', style: 'classico', anatomy: 'ruscus' },
  { id: 'costela_adao', nome: 'Costela-de-adão', grupo: 'folhas', subgrupo: 'folhagens', cor: '#335d3b', versoCor: '#2a4c30', variedades: ['#335d3b', '#417049'], stiffness: 0.85, headMass: 0.30, stemRadius: 0.011, defaultLength: 0.48, hasThorns: false, hydrationRate: 0.94, season: 'verao', style: 'escultural', anatomy: 'monstera' },
  { id: 'hera', nome: 'Hera pendente', grupo: 'folhas', subgrupo: 'folhagens', cor: '#456f45', versoCor: '#375a37', variedades: ['#456f45', '#688a5e'], stiffness: 0.35, headMass: 0.14, stemRadius: 0.0055, defaultLength: 0.48, hasThorns: false, hydrationRate: 0.88, season: 'outono', style: 'cascata', anatomy: 'ivy' },
  { id: 'oliveira', nome: 'Ramo de Oliveira', grupo: 'folhas', subgrupo: 'folhagens', cor: '#6c856d', versoCor: '#92a592', variedades: ['#6c856d', '#7c947d'], stiffness: 0.76, headMass: 0.16, stemRadius: 0.007, defaultLength: 0.45, hasThorns: false, hydrationRate: 0.92, season: 'todas', style: 'minimalista', anatomy: 'olive' },
  { id: 'murta', nome: 'Murta', grupo: 'folhas', subgrupo: 'folhagens', cor: '#3b6440', versoCor: '#2f5234', variedades: ['#3b6440'], stiffness: 0.74, headMass: 0.15, stemRadius: 0.007, defaultLength: 0.43, hasThorns: false, hydrationRate: 0.90, season: 'todas', style: 'classico', anatomy: 'myrtle' },
  { id: 'folhas_tropicais', nome: 'Folha tropical (Palmeira)', grupo: 'folhas', subgrupo: 'folhagens', cor: '#436e42', versoCor: '#345834', variedades: ['#436e42', '#5b8249'], stiffness: 0.80, headMass: 0.24, stemRadius: 0.010, defaultLength: 0.50, hasThorns: false, hydrationRate: 0.93, season: 'verao', style: 'escultural', anatomy: 'palm' },

  // --- Elementos Ornamentais & Secos (8) ---
  { id: 'ramos_secos', nome: 'Ramos secos', grupo: 'ornamentais', subgrupo: 'secos', cor: '#8b6f56', versoCor: '#765c45', variedades: ['#8b6f56', '#a4876c'], stiffness: 0.92, headMass: 0.14, stemRadius: 0.008, defaultLength: 0.49, hasThorns: false, hydrationRate: 1.0, season: 'outono', style: 'ikebana', anatomy: 'branch' },
  { id: 'capim_pampas', nome: 'Capim-dos-pampas', grupo: 'ornamentais', subgrupo: 'secos', cor: '#d9cbb3', versoCor: '#c8b89d', variedades: ['#d9cbb3', '#d4b5a7', '#e5dcc9'], stiffness: 0.65, headMass: 0.18, stemRadius: 0.008, defaultLength: 0.52, hasThorns: false, hydrationRate: 1.0, season: 'outono', style: 'boho', anatomy: 'pampas' },
  { id: 'trigo_seco', nome: 'Trigo seco', grupo: 'ornamentais', subgrupo: 'secos', cor: '#cbb078', versoCor: '#b89c65', variedades: ['#cbb078', '#d9c698'], stiffness: 0.72, headMass: 0.11, stemRadius: 0.005, defaultLength: 0.44, hasThorns: false, hydrationRate: 1.0, season: 'outono', style: 'campestre', anatomy: 'wheat' },
  { id: 'sementes', nome: 'Cápsulas e Sementes', grupo: 'ornamentais', subgrupo: 'ornamentais', cor: '#7e6c54', versoCor: '#6a5943', variedades: ['#7e6c54', '#988164'], stiffness: 0.84, headMass: 0.18, stemRadius: 0.007, defaultLength: 0.42, hasThorns: false, hydrationRate: 0.98, season: 'outono', style: 'botanico', anatomy: 'seedpod' },
  { id: 'galhos', nome: 'Galhos retorcidos', grupo: 'ornamentais', subgrupo: 'ornamentais', cor: '#6e523e', versoCor: '#5a4230', variedades: ['#6e523e', '#856750'], stiffness: 0.94, headMass: 0.22, stemRadius: 0.0095, defaultLength: 0.52, hasThorns: false, hydrationRate: 1.0, season: 'inverno', style: 'ikebana', anatomy: 'branch' },
  { id: 'frutos', nome: 'Frutos ornamentais (Hypericum)', grupo: 'ornamentais', subgrupo: 'ornamentais', cor: '#b94c48', versoCor: '#a03d3a', variedades: ['#b94c48', '#d99848', '#79995a'], stiffness: 0.76, headMass: 0.19, stemRadius: 0.0075, defaultLength: 0.42, hasThorns: false, hydrationRate: 0.90, season: 'outono', style: 'botanico', anatomy: 'berries' },
  { id: 'fibras_naturais', nome: 'Fibras naturais', grupo: 'ornamentais', subgrupo: 'ornamentais', cor: '#cbb48e', versoCor: '#b59d78', variedades: ['#cbb48e', '#dfd0b4'], stiffness: 0.45, headMass: 0.10, stemRadius: 0.006, defaultLength: 0.40, hasThorns: false, hydrationRate: 1.0, season: 'todas', style: 'boho', anatomy: 'fiber' },
  { id: 'musgo', nome: 'Musgo preservado', grupo: 'ornamentais', subgrupo: 'ornamentais', cor: '#537345', versoCor: '#415c35', variedades: ['#537345', '#678856'], stiffness: 0.50, headMass: 0.16, stemRadius: 0.008, defaultLength: 0.28, hasThorns: false, hydrationRate: 0.96, season: 'todas', style: 'botanico', anatomy: 'moss' },
  { id: 'flores_desidratadas', nome: 'Sempre-vivas desidratadas', grupo: 'ornamentais', subgrupo: 'secos', cor: '#c9886b', versoCor: '#b27458', variedades: ['#c9886b', '#d9b56f', '#9c789a', '#ded0bc'], stiffness: 0.70, headMass: 0.13, stemRadius: 0.006, defaultLength: 0.40, hasThorns: false, hydrationRate: 1.0, season: 'todas', style: 'boho', anatomy: 'dried' },
];

// 13 tipos de papéis e tecidos de embrulho
export const PAPERS = [
  { id: 'kraft', nome: 'Kraft natural', cor: '#ba8958', stiffness: 0.78, roughness: 0.88, opacity: 1.0, crease: 0.90, friction: 0.75, pattern: 'kraft' },
  { id: 'seda', nome: 'Seda marfim', cor: '#eee2cd', stiffness: 0.28, roughness: 0.65, opacity: 0.92, crease: 0.45, friction: 0.40, pattern: 'silk' },
  { id: 'rosa', nome: 'Seda rosada', cor: '#dca4a6', stiffness: 0.28, roughness: 0.65, opacity: 0.92, crease: 0.45, friction: 0.40, pattern: 'silk' },
  { id: 'vegetal', nome: 'Papel vegetal translúcido', cor: '#ebe7de', stiffness: 0.62, roughness: 0.42, opacity: 0.62, crease: 0.82, friction: 0.35, pattern: 'vellum' },
  { id: 'metalizado', nome: 'Papel metalizado champanhe', cor: '#cbb286', stiffness: 0.72, roughness: 0.26, opacity: 1.0, crease: 0.92, friction: 0.30, pattern: 'metallic' },
  { id: 'texturizado', nome: 'Papel texturizado linho', cor: '#ddd3c2', stiffness: 0.75, roughness: 0.84, opacity: 1.0, crease: 0.75, friction: 0.68, pattern: 'textured' },
  { id: 'artesanal', nome: 'Papel artesanal fibroso', cor: '#e3d5bf', stiffness: 0.56, roughness: 0.94, opacity: 0.96, crease: 0.70, friction: 0.82, pattern: 'handmade' },
  { id: 'impermeavel', nome: 'Papel coreano impermeável', cor: '#3c5449', stiffness: 0.66, roughness: 0.36, opacity: 0.96, crease: 0.78, friction: 0.32, pattern: 'waterproof' },
  { id: 'celofane', nome: 'Celofane cristal', cor: '#f2f6f8', stiffness: 0.54, roughness: 0.08, opacity: 0.32, crease: 0.86, friction: 0.22, pattern: 'cellophane' },
  { id: 'estampado', nome: 'Papel estampado botânico', cor: '#e7decb', stiffness: 0.70, roughness: 0.72, opacity: 1.0, crease: 0.80, friction: 0.60, pattern: 'botanical' },
  { id: 'reciclado', nome: 'Papel reciclado', cor: '#a99781', stiffness: 0.76, roughness: 0.92, opacity: 1.0, crease: 0.88, friction: 0.78, pattern: 'recycled' },
  { id: 'juta', nome: 'Juta tramada', cor: '#9f825b', stiffness: 0.60, roughness: 0.96, opacity: 0.94, crease: 0.55, friction: 0.92, pattern: 'jute' },
  { id: 'linho', nome: 'Tecido de linho cru', cor: '#dfd5c3', stiffness: 0.42, roughness: 0.85, opacity: 0.98, crease: 0.35, friction: 0.76, pattern: 'linen' },
  { id: 'tule', nome: 'Tule delicado', cor: '#f1eae3', stiffness: 0.18, roughness: 0.55, opacity: 0.46, crease: 0.15, friction: 0.45, pattern: 'tulle' },
];

// 9 materiais de fitas e cordões
export const RIBBONS = [
  { id: 'verde', nome: 'Cetim verde', cor: '#3d6250', material: 'satin', width: 0.024, roughness: 0.24, sheen: 0.85 },
  { id: 'rosa', nome: 'Cetim rosa', cor: '#bb7487', material: 'satin', width: 0.024, roughness: 0.24, sheen: 0.85 },
  { id: 'ouro', nome: 'Cetim dourado', cor: '#c99f43', material: 'satin', width: 0.024, roughness: 0.22, sheen: 0.90 },
  { id: 'marfim', nome: 'Cetim marfim', cor: '#e9dbc4', material: 'satin', width: 0.024, roughness: 0.24, sheen: 0.85 },
  { id: 'veludo_terracota', nome: 'Veludo terracota', cor: '#9e5c45', material: 'velvet', width: 0.026, roughness: 0.90, sheen: 0.95 },
  { id: 'organza_champanhe', nome: 'Organza champanhe', cor: '#ebd8c3', material: 'organza', width: 0.030, roughness: 0.35, opacity: 0.65 },
  { id: 'renda_creme', nome: 'Renda creme', cor: '#efe6d5', material: 'lace', width: 0.028, roughness: 0.78, opacity: 0.86 },
  { id: 'algodao_cru', nome: 'Fita de algodão cru', cor: '#dfd4be', material: 'cotton', width: 0.022, roughness: 0.82 },
  { id: 'barbante', nome: 'Barbante de algodão', cor: '#d7cab2', material: 'twine', width: 0.008, roughness: 0.94 },
  { id: 'sisal', nome: 'Cordão de sisal', cor: '#b49464', material: 'sisal', width: 0.010, roughness: 0.96 },
  { id: 'juta_fita', nome: 'Fita de juta', cor: '#9a7b54', material: 'jute', width: 0.032, roughness: 0.95 },
];

// 12 recipientes e suportes tridimensionais
export const CONTAINERS = [
  { id: 'suporte_bancada', nome: 'Suporte de bancada (sem vaso)', tipo: 'holder', cor: '#7d5a42', material: 'wood', radius: 0.14, height: 0.18, hasWater: false },
  { id: 'vidro_transparente', nome: 'Vaso de vidro transparente', tipo: 'vase', cor: '#e8f2f0', material: 'glass', radius: 0.14, height: 0.34, hasWater: true },
  { id: 'vidro_ambar', nome: 'Vaso de vidro âmbar', tipo: 'vase', cor: '#b87638', material: 'tinted_glass', radius: 0.13, height: 0.32, hasWater: true },
  { id: 'ceramica_esmaltada', nome: 'Cerâmica esmaltada verde', tipo: 'vase', cor: '#496b5b', material: 'glazed_ceramic', radius: 0.15, height: 0.30, hasWater: true },
  { id: 'ceramica_rustica', nome: 'Cerâmica rústica bege', tipo: 'vase', cor: '#cbbba6', material: 'rustic_ceramic', radius: 0.16, height: 0.28, hasWater: true },
  { id: 'porcelana', nome: 'Porcelana branca', tipo: 'vase', cor: '#f4f0e8', material: 'porcelain', radius: 0.13, height: 0.31, hasWater: true },
  { id: 'terracota', nome: 'Vaso de terracota', tipo: 'vase', cor: '#a66b50', material: 'terracotta', radius: 0.17, height: 0.26, hasWater: true },
  { id: 'cesta', nome: 'Cesta trançada com espuma', tipo: 'basket', cor: '#b38b5d', material: 'wicker', radius: 0.19, height: 0.18, hasWater: false, hasFoam: true },
  { id: 'caixa_madeira', nome: 'Caixa de madeira artesanal', tipo: 'box', cor: '#7f5b40', material: 'wood', radius: 0.18, height: 0.16, hasWater: false, hasFoam: true },
  { id: 'cachepo', nome: 'Cachepô de latão escovado', tipo: 'cachepot', cor: '#b89b5e', material: 'metal', radius: 0.16, height: 0.22, hasWater: false, hasFoam: true },
  { id: 'garrafa', nome: 'Garrafa botânica decorativa', tipo: 'bottle', cor: '#6d8c7b', material: 'tinted_glass', radius: 0.09, height: 0.36, hasWater: true },
  { id: 'ikebana_suiban', nome: 'Recipiente Ikebana (Suiban + Kenzan)', tipo: 'ikebana', cor: '#2e3336', material: 'rustic_ceramic', radius: 0.22, height: 0.08, hasWater: true, hasKenzan: true },
];

export const COMPOSITION_MODES = [
  { id: 'espiral', nome: 'Espiral clássica', desc: 'Hastes cruzadas em ângulo contínuo formando cúpula equilibrada.' },
  { id: 'radial', nome: 'Radial', desc: 'Raios partindo do ponto central de amarração.' },
  { id: 'paralela', nome: 'Paralela', desc: 'Hastes verticais alinhadas lado a lado.' },
  { id: 'assimetrica', nome: 'Assimétrica', desc: 'Equilíbrio dinâmico com massas deslocadas e espaço negativo.' },
  { id: 'cascata', nome: 'Cascata', desc: 'Fluxo descendente suave ideal para heras, orquídeas e lírios.' },
  { id: 'circular', nome: 'Circular (Biedermeier)', desc: 'Anéis concêntricos compactos e simétricos.' },
  { id: 'vertical', nome: 'Vertical escultural', desc: 'Silhueta esguia enfatizando altura e linha.' },
  { id: 'horizontal', nome: 'Centro de mesa horizontal', desc: 'Baixo e amplo para mesas de jantar e eventos.' },
  { id: 'escultural', nome: 'Escultural contemporâneo', desc: 'Contrastes marcantes de formas, galhos e pontos focais.' },
  { id: 'ikebana', nome: 'Ikebana (Shin-Soe-Hikae)', desc: 'Tríade assimétrica contemplativa: céu, homem e terra.' },
  { id: 'livre', nome: 'Livre manual', desc: 'Sem guias automáticas; posicionamento totalmente livre.' },
];

export const LIGHT_PRESETS = [
  { id: 'morning', nome: 'Manhã delicada', sunPos: [-4.5, 6.2, 4.2], sunColor: '#fff1d9', sunIntensity: 2.3, ambColor: '#dce6df', ambIntensity: 0.72, exposure: 1.05, bg: '#d7e2db' },
  { id: 'golden', nome: 'Tarde dourada', sunPos: [-6.0, 2.8, 3.6], sunColor: '#ffcf8f', sunIntensity: 2.6, ambColor: '#cbbba8', ambIntensity: 0.58, exposure: 1.10, bg: '#decbb4' },
  { id: 'overcast', nome: 'Dia nublado', sunPos: [-2.0, 7.5, 2.5], sunColor: '#eef3f5', sunIntensity: 1.35, ambColor: '#d0d9dc', ambIntensity: 0.95, exposure: 1.0, bg: '#cfd8db' },
  { id: 'studio_editorial', nome: 'Estúdio editorial', sunPos: [2.4, 5.2, 3.8], sunColor: '#fffaf2', sunIntensity: 2.1, ambColor: '#e8e4de', ambIntensity: 0.85, exposure: 1.08, bg: '#e6e0d5' },
  { id: 'diffused', nome: 'Luz difusa', sunPos: [0.5, 6.8, 4.0], sunColor: '#f7f4ee', sunIntensity: 1.6, ambColor: '#e0dcd5', ambIntensity: 0.92, exposure: 1.02, bg: '#dedad2' },
  { id: 'dramatic_side', nome: 'Luz lateral dramática', sunPos: [-6.5, 3.0, 0.8], sunColor: '#ffe0b8', sunIntensity: 2.8, ambColor: '#7b8783', ambIntensity: 0.34, exposure: 0.95, bg: '#3e4844' },
  { id: 'dark_bg', nome: 'Fundo escuro', sunPos: [2.8, 4.8, 3.4], sunColor: '#fff2de', sunIntensity: 2.4, ambColor: '#5c6460', ambIntensity: 0.32, exposure: 0.96, bg: '#1e2421' },
  { id: 'catalog_white', nome: 'Fundo branco de catálogo', sunPos: [1.8, 6.0, 4.5], sunColor: '#ffffff', sunIntensity: 2.0, ambColor: '#f2f2f2', ambIntensity: 1.1, exposure: 1.12, bg: '#f6f5f2' },
];

export const EXPERIENCE_MODES = [
  { id: 'atelie_livre', nome: 'Ateliê Livre', desc: 'Criação contemplativa sem pontuação ou deterioração.' },
  { id: 'curso', nome: 'Curso de Design Floral', desc: 'Lições guiadas de espiral, corte, embrulho e laço.' },
  { id: 'floricultura', nome: 'Floricultura (Encomendas)', desc: 'Atenda pedidos com espécies, cores e estilos definidos.' },
  { id: 'eventos', nome: 'Decoração de Eventos', desc: 'Centros de mesa, cerimônias e vitrines temáticas.' },
  { id: 'jardim_botanico', nome: 'Jardim Botânico', desc: 'Explore anatomia, família e morfologia das espécies.' },
  { id: 'conservacao', nome: 'Conservação Floral', desc: 'Simulação educativa de hidratação, corte e troca de água.' },
  { id: 'estudio_foto', nome: 'Estúdio Fotográfico', desc: 'Iluminação editorial, tripé virtual e exportação.' },
  { id: 'sandbox', nome: 'Sandbox Completo', desc: 'Acesso irrestrito a propriedades, física e ferramentas.' },
];

export const CHALLENGES = [
  { id: 'mono', nome: 'Buquê Monocromático', desc: 'Crie um arranjo com ao menos 5 hastes em variações de uma mesma família cromática.', check: (s) => s.stems.length >= 5 },
  { id: 'espiral_classica', nome: 'Arranjo em Espiral', desc: 'Monte ao menos 6 hastes no modo Espiral e finalize com corte nivelado.', check: (s) => s.stems.length >= 6 && s.trim },
  { id: 'complementares', nome: 'Harmonia Complementar', desc: 'Combine flores de cores opostas na roda cromática (ex: roxo e amarelo).', check: (s) => s.stems.length >= 4 },
  { id: 'assimetrico', nome: 'Arranjo Assimétrico', desc: 'Componha no modo Assimétrico usando galhos ou folhagem escultural.', check: (s) => s.stems.length >= 4 },
  { id: 'orcamento', nome: 'Buquê com Orçamento', desc: 'Monte um arranjo completo respeitando o teto configurado na loja.', check: (s) => s.stems.length >= 3 },
  { id: 'referencia', nome: 'Composição de Referência', desc: 'Reproduza o clássico Flor de Ipê: 3 rosas, 2 ipês, 2 eucaliptos e kraft.', check: (s) => s.stems.filter((x) => x.id === 'rosa').length >= 3 && s.stems.filter((x) => x.id === 'ipe').length >= 2 && s.paper === 'kraft' },
  { id: 'campo', nome: 'Buquê de Campo', desc: 'Use apenas flores do campo, margaridas, lavandas, solidago ou trigo seco.', check: (s) => s.stems.length >= 5 && s.stems.every((x) => ['flores_campo', 'margarida', 'lavanda', 'solidago', 'trigo_seco', 'eucalipto'].includes(x.id)) },
  { id: 'centro_mesa', nome: 'Centro de Mesa', desc: 'Use um recipiente baixo/cesta no modo Horizontal com 6+ elementos.', check: (s) => s.stems.length >= 6 && s.container !== 'suporte_bancada' },
  { id: 'ikebana', nome: 'Composição Ikebana', desc: 'Use o recipiente Suiban no modo Ikebana com 3 a 5 elementos.', check: (s) => s.container === 'ikebana_suiban' && s.stems.length >= 3 && s.stems.length <= 5 },
  { id: 'embalagem', nome: 'Embalagem Artesanal', desc: 'Embrulhe com papel artesanal ou kraft, amarre fita e adicione cartão.', check: (s) => Boolean(s.paper && s.ribbon && s.card) },
  { id: 'foto_final', nome: 'Ensaio Fotográfico', desc: 'Fotografe um arranjo finalizado no Estúdio Fotográfico.', check: (s) => s.stems.length >= 3 },
];
