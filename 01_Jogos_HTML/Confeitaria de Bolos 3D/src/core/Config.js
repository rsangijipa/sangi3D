export const MARCA = { nome: 'Maison Amélie', ctaURL: '' };

export const CONFIG = {
  radius: 1.04,
  maxLayers: 6,
  maxDecor: 320,
  base: 1.3,
  fillingHeight: 0.105,
  coatHeight: 0.055,
  gravity: 9.81,
  particleGravity: 98.1,
  fixedStep: 1 / 60,
  storageKey: 'amelie-cake-v2',
  legacyStorageKey: 'amelie-cake-v1',
  qualityKey: 'amelie-quality',
};

export const CAKE_SHAPES = [
  'Redondo',
  'Quadrado',
  'Retangular',
  'Coração',
  'Andares',
  'Cupcake',
  'Torta',
  'Minibolo',
];

export const MASSES = {
  Baunilha: { color: '#d5a467', crumb: '#e5bc82', crust: '#b57b3d', density: 0.48 },
  Chocolate: { color: '#6b3e26', crumb: '#7c4b30', crust: '#472515', density: 0.54 },
  'Red velvet': { color: '#9e3b35', crumb: '#b64942', crust: '#712622', density: 0.50 },
  Pistache: { color: '#9fb06c', crumb: '#b5c484', crust: '#78894c', density: 0.51 },
  Limão: { color: '#e5cf78', crumb: '#f0df96', crust: '#bfa346', density: 0.46 },
  Café: { color: '#7a583f', crumb: '#8f694e', crust: '#4f3523', density: 0.52 },
};

export const FILLINGS = {
  Morango: { color: '#b94967', roughness: 0.42, viscosity: 0.65 },
  Ganache: { color: '#4c2a23', roughness: 0.28, viscosity: 0.85 },
  Baunilha: { color: '#f1d8ab', roughness: 0.48, viscosity: 0.60 },
  Framboesa: { color: '#a52d50', roughness: 0.40, viscosity: 0.62 },
  'Doce de leite': { color: '#b8763e', roughness: 0.34, viscosity: 0.78 },
  Limão: { color: '#e8d87a', roughness: 0.36, viscosity: 0.55 },
};

export const FROSTINGS = {
  Marfim: { color: '#f6e6d0', roughness: 0.46, sheen: 0.35 },
  Rosa: { color: '#e0a4a9', roughness: 0.45, sheen: 0.35 },
  Chocolate: { color: '#794b39', roughness: 0.35, sheen: 0.25 },
  Pistache: { color: '#c4ca9d', roughness: 0.46, sheen: 0.35 },
  'Chantilly': { color: '#fcf8f0', roughness: 0.52, sheen: 0.4 },
  'Ganache Brilhante': { color: '#3b211a', roughness: 0.16, sheen: 0.2 },
};

export const FINISHES = ['Liso', 'Espatulado', 'Ondulado', 'Rústico'];

export const PIPING_TIPS = [
  'Pitanga',
  'Estrela aberta',
  'Estrela fechada',
  'Perlê',
  'Pétala',
  'Folha',
  'Babado',
  'Cesta',
  'Roseta',
  'Chuveirinho',
  'Russo floral',
  'Circular fino',
];

export const DECOR_CATEGORIES = {
  Bicos: PIPING_TIPS,
  Frutas: [
    'Morango',
    'Framboesa',
    'Mirtilo',
    'Amora',
    'Cereja',
    'Uva',
    'Limão',
    'Kiwi',
    'Pêssego',
    'Manga',
  ],
  Confeitaria: [
    'Macaron',
    'Bombom',
    'Suspiro',
    'Pérola de açúcar',
    'Confeito',
    'Placa de chocolate',
    'Raspas de chocolate',
    'Folha dourada',
  ],
  Botânicos: ['Flor comestível', 'Folha de hortelã'],
  Festa: ['Vela', 'Laço', 'Mensagem'],
};

export const QUALITY_PROFILES = {
  Cinema: { dprMax: 2.0, shadowSize: 2048, shadows: true, particlesMax: 260, envIntensity: 0.55, exposure: 1.04 },
  Alto: { dprMax: 1.75, shadowSize: 1536, shadows: true, particlesMax: 180, envIntensity: 0.50, exposure: 1.02 },
  Equilibrado: { dprMax: 1.45, shadowSize: 1024, shadows: true, particlesMax: 120, envIntensity: 0.45, exposure: 1.02 },
  Leve: { dprMax: 0.85, shadowSize: 512, shadows: false, particlesMax: 50, envIntensity: 0.38, exposure: 1.0 },
};

export const LIGHTING_MODES = {
  'Manhã ensolarada': {
    bg: '#d9c6b2',
    fog: '#d9c6b2',
    sunColor: '#fff1db',
    sunIntensity: 2.55,
    sunPos: [-4.5, 7.2, 3.6],
    hemiSky: '#ffeedc',
    hemiGround: '#8d5b4a',
    hemiIntensity: 1.15,
    fillColor: '#fff4ea',
    fillIntensity: 0.85,
    envIntensity: 0.48,
    exposure: 1.04,
  },
  'Tarde dourada': {
    bg: '#cfb090',
    fog: '#cfb090',
    sunColor: '#ffca8a',
    sunIntensity: 2.75,
    sunPos: [-6.5, 4.2, 3.2],
    hemiSky: '#ffd9b3',
    hemiGround: '#754736',
    hemiIntensity: 0.98,
    fillColor: '#ffe0c7',
    fillIntensity: 0.72,
    envIntensity: 0.42,
    exposure: 1.02,
  },
  'Dia nublado': {
    bg: '#c7c2bc',
    fog: '#c7c2bc',
    sunColor: '#eef2f7',
    sunIntensity: 1.55,
    sunPos: [-3.0, 8.5, 2.5],
    hemiSky: '#e8edf2',
    hemiGround: '#7d736a',
    hemiIntensity: 1.35,
    fillColor: '#e9eff5',
    fillIntensity: 1.05,
    envIntensity: 0.52,
    exposure: 1.0,
  },
  'Confeitaria noturna': {
    bg: '#322624',
    fog: '#322624',
    sunColor: '#ffcf99',
    sunIntensity: 1.45,
    sunPos: [1.5, 5.5, 2.0],
    hemiSky: '#8c6b5e',
    hemiGround: '#291c18',
    hemiIntensity: 0.72,
    fillColor: '#ffbe7a',
    fillIntensity: 0.92,
    envIntensity: 0.3,
    exposure: 1.12,
  },
  'Estúdio fotográfico': {
    bg: '#e5ddd5',
    fog: '#e5ddd5',
    sunColor: '#ffffff',
    sunIntensity: 2.35,
    sunPos: [-3.2, 6.2, 4.5],
    hemiSky: '#ffffff',
    hemiGround: '#a89b91',
    hemiIntensity: 1.25,
    fillColor: '#fff8f0',
    fillIntensity: 1.15,
    envIntensity: 0.62,
    exposure: 1.06,
  },
};

export const GAME_MODES = [
  { id: 'free', label: 'Ateliê livre', desc: 'Liberdade total de criação, sem metas ou limites de tempo.' },
  { id: 'school', label: 'Escola de confeitaria', desc: 'Aulas guiadas passo a passo para dominar técnicas clássicas.' },
  { id: 'orders', label: 'Modo encomendas', desc: 'Atenda clientes virtuais e receba avaliação de acabamento.' },
  { id: 'reproduce', label: 'Reprodução de receitas', desc: 'Observe a referência da casa e reproduza sua composição.' },
  { id: 'lab', label: 'Laboratório experimental', desc: 'Combine formatos, sabores, texturas e cores sem restrições.' },
  { id: 'contemplative', label: 'Modo contemplativo', desc: 'Ritmo sereno, sem pontuação ou cronômetros, com áudio suave.' },
  { id: 'therapeutic', label: 'Modo terapêutico', desc: 'Atividades opcionais de sequenciamento, coordenação e atenção.' },
];

export const PROGRESSION_LEVELS = [
  { level: 1, title: 'Aprendiz', xp: 0 },
  { level: 2, title: 'Assistente de confeitaria', xp: 120 },
  { level: 3, title: 'Confeiteiro artesanal', xp: 300 },
  { level: 4, title: 'Chef pâtissier', xp: 600 },
  { level: 5, title: 'Mestre confeiteiro', xp: 1000 },
];
