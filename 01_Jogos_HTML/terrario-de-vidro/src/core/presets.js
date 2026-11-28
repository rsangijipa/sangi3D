/**
 * Brand Presets, Containers, Biomes, Granular Materials, Species, Decor, Tools & Modes.
 */
export const MARCA_PRESETS = {
  verdeMiudo: {
    id: 'verdeMiudo',
    nome: 'Verde Miúdo Plantas',
    logoTexto: 'Verde Miúdo Plantas',
    kicker: 'Ateliê Botânico 3D',
    cores: {
      primaria: '#355E42',
      secundaria: '#6E8F6A',
      fundo: '#F8F4EC',
      texto: '#1E2921',
      destaque: '#B8683E',
      acento3D: {
        tecidoSaco: '#C9B596',
        fitaSaco: '#355E42',
        vernizCeramica: '#C14D36',
        luzDestaque: '#FFF1D9'
      }
    },
    fontes: {
      titulo: "'Fraunces', Georgia, serif",
      texto: "'Nunito Sans', system-ui, -apple-system, sans-serif"
    },
    cta: {
      texto: 'Montar o meu',
      link: 'https://example.com/verde-miudo/kit-terrario'
    },
    textos: {
      titulo: 'Um mundo num pote.',
      apoio: 'Monte camadas reais, plante espécies vivas e observe o microclima ganhar vida sob a luz da janela.',
      passos: [
        'Escolha o pote',
        'Faça as camadas',
        'Plante e decore',
        'Feche e veja o ciclo'
      ]
    }
  },
  neutro: {
    id: 'neutro',
    nome: 'Ateliê Terrário',
    logoTexto: 'Ateliê Terrário',
    kicker: 'Estúdio Interativo',
    cores: {
      primaria: '#2D3A40',
      secundaria: '#6A7B80',
      fundo: '#F4F4F2',
      texto: '#1B2022',
      destaque: '#9E734A',
      acento3D: {
        tecidoSaco: '#D4CFC7',
        fitaSaco: '#2D3A40',
        vernizCeramica: '#9E734A',
        luzDestaque: '#F5F7FA'
      }
    },
    fontes: {
      titulo: "'Fraunces', Georgia, serif",
      texto: "'Nunito Sans', system-ui, -apple-system, sans-serif"
    },
    cta: {
      texto: 'Personalizar kit',
      link: 'https://example.com/atelier-terrario/kit'
    },
    textos: {
      titulo: 'Um ecossistema em vidro.',
      apoio: 'Construa cada camada mineral, organize espécies botânicas e acompanhe o ciclo diário de condensação.',
      passos: [
        'Selecione o recipiente',
        'Monte o substrato',
        'Adicione plantas e peças',
        'Observe o microclima'
      ]
    }
  }
};

export const CONTAINERS = [
  { id: 'gota', nome: 'Gota', desc: 'Vidro soprado clássico', capacityMl: 1800 },
  { id: 'garrafa', nome: 'Garrafa', desc: 'Gargalo alto botânico', capacityMl: 1650 },
  { id: 'cupula', nome: 'Cúpula', desc: 'Redoma em base de madeira', capacityMl: 2200 },
  { id: 'cilindro', nome: 'Cilíndrico', desc: 'Vaso reto de laboratório', capacityMl: 1900 },
  { id: 'esfera', nome: 'Esférico', desc: 'Orbe panorâmico aberto', capacityMl: 2100 },
  { id: 'aquario', nome: 'Aquário', desc: 'Retangular geométrico', capacityMl: 2600 }
];

export const LAYER_MATERIALS = [
  { id: 'pedriscos', nome: 'Pedriscos', cor: '#E5E0D5', maxThick: 0.24, reposeAngle: 0.42, compaction: 0.12, waterRetention: 0.08, tip: 'Drenagem mineral' },
  { id: 'areia', nome: 'Areia Colorida', cor: '#D9C29C', maxThick: 0.14, reposeAngle: 0.56, compaction: 0.25, waterRetention: 0.18, tip: 'Modelagem e textura' },
  { id: 'carvao', nome: 'Carvão Ativado', cor: '#2C2F2D', maxThick: 0.12, reposeAngle: 0.62, compaction: 0.20, waterRetention: 0.24, tip: 'Filtragem biológica' },
  { id: 'substrato', nome: 'Substrato Orgânico', cor: '#4B3728', maxThick: 0.30, reposeAngle: 0.72, compaction: 0.38, waterRetention: 0.75, tip: 'Nutrição radicular' },
  { id: 'materia_organica', nome: 'Cascas & Fibras', cor: '#6E4B32', maxThick: 0.12, reposeAngle: 0.68, compaction: 0.30, waterRetention: 0.55, tip: 'Aeração e húmus' },
  { id: 'musgo', nome: 'Musgo Vivo', cor: '#4A7A3B', maxThick: 0.15, reposeAngle: 0.85, compaction: 0.35, waterRetention: 0.82, tip: 'Tapete de umidade' }
];

export const SPECIES_CATALOG = [
  { id: 'echeveria', nome: 'Echeveria Roseta', cor: '#6FA37A', biomeType: 'arid', waterDemand: 0.25, lightPref: 0.82, tempPref: 24, maxAgeDays: 180 },
  { id: 'haworthia', nome: 'Haworthia', cor: '#477651', biomeType: 'arid', waterDemand: 0.22, lightPref: 0.65, tempPref: 23, maxAgeDays: 200 },
  { id: 'samambaia', nome: 'Samambaia', cor: '#4E8A3E', biomeType: 'tropical', waterDemand: 0.78, lightPref: 0.48, tempPref: 21, maxAgeDays: 160 },
  { id: 'fitonia', nome: 'Fitônia', cor: '#356B45', biomeType: 'tropical', waterDemand: 0.74, lightPref: 0.42, tempPref: 22, maxAgeDays: 140 },
  { id: 'selaginela', nome: 'Selaginela', cor: '#5E994B', biomeType: 'tropical', waterDemand: 0.82, lightPref: 0.38, tempPref: 20, maxAgeDays: 150 },
  { id: 'peperomia', nome: 'Peperômia', cor: '#427A54', biomeType: 'tropical', waterDemand: 0.58, lightPref: 0.55, tempPref: 22, maxAgeDays: 170 },
  { id: 'bromelia', nome: 'Mini Bromélia', cor: '#C1554D', biomeType: 'tropical', waterDemand: 0.68, lightPref: 0.66, tempPref: 23, maxAgeDays: 190 }
];

export const DECOR_CATALOG = [
  { id: 'pedra', nome: 'Pedra de Rio', cor: '#8E8B82' },
  { id: 'pedra_vulcanica', nome: 'Rocha Vulcânica', cor: '#4A3E3D' },
  { id: 'quartzo', nome: 'Quartzo Branco', cor: '#ECE7DF' },
  { id: 'tronco', nome: 'Tronco Miniatura', cor: '#6F523B' },
  { id: 'casca', nome: 'Casca de Árvore', cor: '#5C402C' },
  { id: 'folha_seca', nome: 'Folhas Secas', cor: '#9A7245' },
  { id: 'cogumelo', nome: 'Cogumelo Cerâmico', cor: '#C14D36' },
  { id: 'ponte', nome: 'Ponte Artesanal', cor: '#9E7B56' }
];

export const BIOMES = [
  {
    id: 'tropical',
    nome: 'Floresta Tropical',
    desc: 'Alta umidade, musgo denso, samambaias, fitônias e bromélias.',
    layers: { pedriscos: 0.85, areia: 0.0, carvao: 0.85, substrato: 0.90, materia_organica: 0.65, musgo: 0.90 },
    humidityInit: 74,
    lidClosed: true,
    plants: [
      { type: 'samambaia', x: -0.14, z: -0.26 },
      { type: 'fitonia', x: 0.28, z: 0.16 },
      { type: 'bromelia', x: -0.26, z: 0.22 },
      { type: 'selaginela', x: 0.08, z: 0.34 }
    ],
    decors: [
      { type: 'tronco', x: 0.34, z: -0.22 },
      { type: 'pedra', x: -0.42, z: -0.08 }
    ]
  },
  {
    id: 'deserto',
    nome: 'Jardim Desértico',
    desc: 'Recipiente aberto, areia dourada, pedras vulcânicas e suculentas.',
    layers: { pedriscos: 0.95, areia: 0.85, carvao: 0.65, substrato: 0.65, materia_organica: 0.0, musgo: 0.0 },
    humidityInit: 28,
    lidClosed: false,
    plants: [
      { type: 'echeveria', x: -0.20, z: 0.14 },
      { type: 'haworthia', x: 0.28, z: 0.18 },
      { type: 'echeveria', x: 0.06, z: -0.26 }
    ],
    decors: [
      { type: 'pedra_vulcanica', x: -0.38, z: -0.22 },
      { type: 'quartzo', x: 0.38, z: -0.16 }
    ]
  },
  {
    id: 'japones',
    nome: 'Jardim Japonês',
    desc: 'Equilíbrio zen com areia clara, ponte artesanal, musgo e rochas.',
    layers: { pedriscos: 0.80, areia: 0.55, carvao: 0.75, substrato: 0.75, materia_organica: 0.20, musgo: 0.78 },
    humidityInit: 56,
    lidClosed: false,
    plants: [
      { type: 'selaginela', x: -0.32, z: -0.18 },
      { type: 'peperomia', x: 0.32, z: 0.18 }
    ],
    decors: [
      { type: 'ponte', x: 0.02, z: 0.04 },
      { type: 'pedra', x: -0.34, z: 0.24 },
      { type: 'pedra', x: 0.36, z: -0.24 }
    ]
  },
  {
    id: 'paludario',
    nome: 'Paludário',
    desc: 'Zona drenante saturada, musgos exuberantes e espécies higrófilas.',
    layers: { pedriscos: 1.0, areia: 0.35, carvao: 0.90, substrato: 0.80, materia_organica: 0.55, musgo: 0.95 },
    humidityInit: 86,
    lidClosed: true,
    plants: [
      { type: 'samambaia', x: -0.22, z: -0.22 },
      { type: 'selaginela', x: 0.26, z: 0.14 },
      { type: 'fitonia', x: -0.18, z: 0.26 }
    ],
    decors: [
      { type: 'tronco', x: 0.18, z: -0.24 },
      { type: 'pedra', x: -0.38, z: 0.06 }
    ]
  },
  {
    id: 'encantada',
    nome: 'Floresta Encantada',
    desc: 'Cogumelos cerâmicos, folhas secas, peperômias e musgo aveludado.',
    layers: { pedriscos: 0.85, areia: 0.0, carvao: 0.80, substrato: 0.88, materia_organica: 0.75, musgo: 0.92 },
    humidityInit: 68,
    lidClosed: true,
    plants: [
      { type: 'peperomia', x: -0.24, z: 0.12 },
      { type: 'samambaia', x: 0.04, z: -0.30 },
      { type: 'fitonia', x: 0.30, z: 0.20 }
    ],
    decors: [
      { type: 'cogumelo', x: 0.36, z: -0.14 },
      { type: 'folha_seca', x: -0.32, z: 0.26 },
      { type: 'casca', x: -0.28, z: -0.22 }
    ]
  },
  {
    id: 'montanhas',
    nome: 'Montanhas em Miniatura',
    desc: 'Relevo acidentado com rochas vulcânicas, quartzo e haworthias.',
    layers: { pedriscos: 0.92, areia: 0.45, carvao: 0.78, substrato: 0.82, materia_organica: 0.25, musgo: 0.45 },
    humidityInit: 44,
    lidClosed: false,
    plants: [
      { type: 'haworthia', x: -0.28, z: 0.20 },
      { type: 'echeveria', x: 0.28, z: 0.16 },
      { type: 'bromelia', x: 0.0, z: -0.28 }
    ],
    decors: [
      { type: 'pedra_vulcanica', x: -0.10, z: -0.05 },
      { type: 'quartzo', x: 0.22, z: -0.22 }
    ]
  }
];

export const TOOLS_CATALOG = [
  { id: 'orbita', nome: 'Mover/Girar', icon: '✋', desc: 'Selecione, arraste e rotacione plantas ou decorações.' },
  { id: 'pa', nome: 'Pá', icon: '⛏', desc: 'Escava ou deposita substrato localmente no pote.' },
  { id: 'pinca', nome: 'Pinça', icon: '🥢', desc: 'Planta espécies com precisão no local escolhido.' },
  { id: 'espatula', nome: 'Espátula', icon: '🔪', desc: 'Nivela suavemente a superfície ao redor do toque.' },
  { id: 'rastelo', nome: 'Rastelo', icon: '🔱', desc: 'Cria sulcos zen na areia ou no substrato.' },
  { id: 'socador', nome: 'Socador', icon: '🔨', desc: 'Compacta localmente o solo para firmar raízes.' },
  { id: 'pincel', nome: 'Pincel', icon: '🖌', desc: 'Limpa grãos das folhas e alisa bordas internas.' },
  { id: 'borrifador', nome: 'Borrifador', icon: '💦', desc: 'Adiciona névoa fina sobre folhas e musgo.' },
  { id: 'pipeta', nome: 'Pipeta', icon: '🧪', desc: 'Goteja água localizada junto à raiz escolhida.' },
  { id: 'regador', nome: 'Regador', icon: '🚿', desc: 'Adiciona volume maior de água ao substrato.' },
  { id: 'tesoura', nome: 'Tesoura', icon: '✂', desc: 'Poda folhas antigas e estimula brotação.' },
  { id: 'lupa', nome: 'Lupa', icon: '🔍', desc: 'Inspeciona saúde, raízes e microclima da planta.' }
];

export const EXPERIENCE_MODES = [
  { id: 'criativo', nome: 'Criativo', desc: 'Construção livre de biomas, camadas e decorações.' },
  { id: 'aprendizado', nome: 'Aprendizado', desc: 'Guia passo a passo e explicações botânicas.' },
  { id: 'laboratorio', nome: 'Laboratório', desc: 'Gráficos de balanço hídrico e variáveis climáticas.' },
  { id: 'cultivo', nome: 'Cultivo', desc: 'Acompanhamento de dias, regas, podas e saúde.' },
  { id: 'contemplacao', nome: 'Contemplação', desc: 'Oculta menus para observar luz, chuva e gotículas.' },
  { id: 'fotografia', nome: 'Fotografia Macro', desc: 'Enquadramento macro, profundidade de campo e cartão PNG.' }
];
