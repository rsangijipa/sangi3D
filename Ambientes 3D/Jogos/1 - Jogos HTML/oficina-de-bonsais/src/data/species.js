// Catálogo botânico de espécies para Oficina de Bonsais 2.0
// Nota: Os parâmetros fisiológicos são heurísticas educacionais/artísticas, não modelos científicos validados.

export const SPECIES = [
  {
    id: 'pinus-thunbergii',
    name: 'Pinheiro negro',
    latin: 'Pinus thunbergii',
    defaultStyle: 'moyogi',
    climate: 'temperate',
    seed: 71,
    foliageType: 'pine_paired',
    barkType: 'fissured_plates',
    barkColor: 0x4d3c30,
    deadwoodColor: 0xc9c1b2,
    foliageColors: {
      spring: [0x3d5c28, 0x527332, 0x6c8c3e],
      summer: [0x2b421c, 0x3b5726, 0x4e6b32],
      autumn: [0x2a3e1c, 0x395125, 0x4b6330],
      winter: [0x283a1d, 0x364924, 0x45582d]
    },
    flowerSeason: null,
    fruitSeason: null,
    deciduous: false,
    growth: {
      apicalDominance: 0.86,
      internodeLen: 0.14,
      radialRate: 0.014,
      flexibility: 0.62,
      stiffness: 0.68,
      maxBend: 0.58,
      dormancyInWinter: true,
      waterNeed: 0.48
    },
    description: 'Casca fissurada em placas, agulhas em pares, brotações em velas e copa em patamares.'
  },
  {
    id: 'acer-palmatum',
    name: 'Ácer japonês',
    latin: 'Acer palmatum',
    defaultStyle: 'hokidachi',
    climate: 'temperate',
    seed: 219,
    foliageType: 'palmate',
    barkType: 'smooth_grey',
    barkColor: 0x796a5c,
    deadwoodColor: 0xbcb4a6,
    foliageColors: {
      spring: [0x769445, 0x98ad4d, 0xb5684a],
      summer: [0x4c6e32, 0x62853e, 0x3a5926],
      autumn: [0xb83724, 0xd4622a, 0xdca033],
      winter: [0x6e5f50, 0x6e5f50, 0x6e5f50]
    },
    flowerSeason: null,
    fruitSeason: null,
    deciduous: true,
    growth: {
      apicalDominance: 0.65,
      internodeLen: 0.11,
      radialRate: 0.011,
      flexibility: 0.74,
      stiffness: 0.45,
      maxBend: 0.62,
      dormancyInWinter: true,
      waterNeed: 0.68
    },
    description: 'Folhas palmadas com nervuras, ramificação fina, brotos primaveris e outono carmesim.'
  },
  {
    id: 'juniperus-chinensis',
    name: 'Junípero',
    latin: 'Juniperus chinensis',
    defaultStyle: 'shakan',
    climate: 'temperate',
    seed: 410,
    foliageType: 'scale',
    barkType: 'stringy_twisted',
    barkColor: 0x6e4736,
    deadwoodColor: 0xd9d2c5,
    foliageColors: {
      spring: [0x3b694e, 0x4f7f5a, 0x6a9665],
      summer: [0x2d543e, 0x3d684a, 0x568055],
      autumn: [0x2f523d, 0x416348, 0x52754f],
      winter: [0x384d3c, 0x475a45, 0x566950]
    },
    flowerSeason: null,
    fruitSeason: null,
    deciduous: false,
    growth: {
      apicalDominance: 0.72,
      internodeLen: 0.10,
      radialRate: 0.010,
      flexibility: 0.85,
      stiffness: 0.42,
      maxBend: 0.75,
      dormancyInWinter: true,
      waterNeed: 0.44
    },
    description: 'Tronco retorcido, folhagem escamiforme e contraste dramático entre veia viva e madeira morta.'
  },
  {
    id: 'ficus-retusa',
    name: 'Ficus',
    latin: 'Ficus microcarpa',
    defaultStyle: 'moyogi',
    climate: 'tropical',
    seed: 512,
    foliageType: 'glossy_oval',
    barkType: 'smooth_lenticels',
    barkColor: 0x7b7166,
    deadwoodColor: 0xb7afa3,
    foliageColors: {
      spring: [0x3c7032, 0x4e853e, 0x679c4c],
      summer: [0x2b5924, 0x3a6b2e, 0x4b7d39],
      autumn: [0x2e5e26, 0x3d6e31, 0x51803e],
      winter: [0x2d5827, 0x3b6730, 0x4b763b]
    },
    flowerSeason: null,
    fruitSeason: null,
    deciduous: false,
    aerialRoots: true,
    growth: {
      apicalDominance: 0.68,
      internodeLen: 0.12,
      radialRate: 0.018,
      flexibility: 0.78,
      stiffness: 0.48,
      maxBend: 0.65,
      dormancyInWinter: false,
      waterNeed: 0.65
    },
    description: 'Raízes aéreas pendentes, folhas brilhantes e tronco volumoso de vigor tropical.'
  },
  {
    id: 'azalea-satsuki',
    name: 'Azaleia Satsuki',
    latin: 'Rhododendron indicum',
    defaultStyle: 'moyogi',
    climate: 'subtropical',
    seed: 633,
    foliageType: 'small_oval',
    barkType: 'flaky_grey',
    barkColor: 0x6a5b4e,
    deadwoodColor: 0xc2b9aa,
    foliageColors: {
      spring: [0x456e35, 0x598241, 0x6d964d],
      summer: [0x345928, 0x446c32, 0x567f3f],
      autumn: [0x4f612d, 0x6e592d, 0x7f442c],
      winter: [0x3d4d2c, 0x4c5834, 0x5b5d3a]
    },
    flowerSeason: 0,
    flowerColors: [0xe6688d, 0xf6c2d2, 0xfaf5f2, 0xc93b6b],
    fruitSeason: null,
    deciduous: false,
    growth: {
      apicalDominance: 0.42, // Dominância basal típica de azaleias
      internodeLen: 0.08,
      radialRate: 0.009,
      flexibility: 0.56,
      stiffness: 0.64,
      maxBend: 0.50,
      dormancyInWinter: true,
      waterNeed: 0.74
    },
    description: 'Floração primaveril exuberante com botões florais e variações cromáticas em rosa e branco.'
  },
  {
    id: 'wisteria-floribunda',
    name: 'Glicínia',
    latin: 'Wisteria floribunda',
    defaultStyle: 'kengai',
    climate: 'temperate',
    seed: 744,
    foliageType: 'pinnate_soft',
    barkType: 'sinewy_grey',
    barkColor: 0x6c6358,
    deadwoodColor: 0xbdb5a8,
    foliageColors: {
      spring: [0x6b8f42, 0x82a651, 0x98b863],
      summer: [0x466d2e, 0x588239, 0x6c9647],
      autumn: [0xbfa03b, 0xd4b64c, 0x997c2f],
      winter: [0x6a6156, 0x6a6156, 0x6a6156]
    },
    flowerSeason: 0,
    flowerType: 'raceme',
    flowerColors: [0x9f84d6, 0xb8a1e8, 0xd7c7f5],
    fruitSeason: null,
    deciduous: true,
    growth: {
      apicalDominance: 0.78,
      internodeLen: 0.15,
      radialRate: 0.013,
      flexibility: 0.88,
      stiffness: 0.34,
      maxBend: 0.78,
      dormancyInWinter: true,
      waterNeed: 0.76
    },
    description: 'Cachos florais pendentes em cascata violácea, ramos sinuosos e balanço delicado.'
  },
  {
    id: 'plinia-cauliflora',
    name: 'Jabuticabeira',
    latin: 'Plinia cauliflora',
    defaultStyle: 'hokidachi',
    climate: 'tropical',
    seed: 855,
    foliageType: 'lance_glossy',
    barkType: 'peeling_mottled',
    barkColor: 0x8c6d56,
    deadwoodColor: 0xc5b8a8,
    foliageColors: {
      spring: [0x587e36, 0x739944, 0x9c6644],
      summer: [0x355e28, 0x457232, 0x598740],
      autumn: [0x3a632c, 0x4a7536, 0x5c8844],
      winter: [0x395e2c, 0x486e35, 0x577e40]
    },
    flowerSeason: 0,
    flowerColors: [0xf7f4eb, 0xede6d5],
    fruitSeason: 1,
    fruitType: 'cauliflory',
    fruitColor: 0x24132b,
    deciduous: false,
    growth: {
      apicalDominance: 0.62,
      internodeLen: 0.10,
      radialRate: 0.014,
      flexibility: 0.64,
      stiffness: 0.58,
      maxBend: 0.56,
      dormancyInWinter: false,
      waterNeed: 0.78
    },
    description: 'Frutificação cauliflora diretamente sobre troncos e galhos, casca marmorizada e ciclo tropical.'
  },
  {
    id: 'ulmus-parvifolia',
    name: 'Ulmeiro chinês',
    latin: 'Ulmus parvifolia',
    defaultStyle: 'moyogi',
    climate: 'subtropical',
    seed: 966,
    foliageType: 'serrated_oval',
    barkType: 'exfoliating_bark',
    barkColor: 0x6b5c4d,
    deadwoodColor: 0xc0b7a8,
    foliageColors: {
      spring: [0x5d8739, 0x739c47, 0x87ad55],
      summer: [0x3d692a, 0x4d7b35, 0x5d8c41],
      autumn: [0xa67c32, 0xc4953d, 0x8c5527],
      winter: [0x6e5c45, 0x7d6b52, 0x5c4f3d]
    },
    flowerSeason: null,
    fruitSeason: null,
    deciduous: true,
    growth: {
      apicalDominance: 0.66,
      internodeLen: 0.08,
      radialRate: 0.013,
      flexibility: 0.72,
      stiffness: 0.48,
      maxBend: 0.60,
      dormancyInWinter: true,
      waterNeed: 0.60
    },
    description: 'Ramificação fina muito densa, pequenas folhas serrilhadas e casca escamosa.'
  },
  {
    id: 'olea-europaea',
    name: 'Oliveira',
    latin: 'Olea europaea',
    defaultStyle: 'bunjingi',
    climate: 'mediterranean',
    seed: 1077,
    foliageType: 'lance_silver',
    barkType: 'gnarled_ancient',
    barkColor: 0x7a7368,
    deadwoodColor: 0xd3ccc0,
    foliageColors: {
      spring: [0x647a5b, 0x778d6c, 0x8ca080],
      summer: [0x586e51, 0x6b8062, 0x7f9475],
      autumn: [0x576b50, 0x697d60, 0x7b8f71],
      winter: [0x55684f, 0x65785d, 0x74876c]
    },
    flowerSeason: null,
    fruitSeason: 2,
    fruitType: 'branch_berry',
    fruitColor: 0x2c2b22,
    deciduous: false,
    growth: {
      apicalDominance: 0.64,
      internodeLen: 0.09,
      radialRate: 0.008,
      flexibility: 0.48,
      stiffness: 0.76,
      maxBend: 0.46,
      dormancyInWinter: false,
      waterNeed: 0.35
    },
    description: 'Tronco retorcido milenar, folhas verde-prateadas resistentes e madeira morta natural.'
  },
  {
    id: 'bougainvillea-spectabilis',
    name: 'Bougainvillea',
    latin: 'Bougainvillea spectabilis',
    defaultStyle: 'shakan',
    climate: 'tropical',
    seed: 1188,
    foliageType: 'small_oval',
    barkType: 'fibrous_tan',
    barkColor: 0x7d6c57,
    deadwoodColor: 0xc9beae,
    foliageColors: {
      spring: [0x4b7832, 0x5c8b3d, 0x6f9e4b],
      summer: [0x3d6a28, 0x4d7c33, 0x5e8e3f],
      autumn: [0x46712e, 0x568238, 0x679444],
      winter: [0x4c6f33, 0x5c7f3d, 0x6d8e4a]
    },
    flowerSeason: 1,
    flowerColors: [0xc72b6c, 0xd94183, 0xe86aa2],
    fruitSeason: null,
    deciduous: false,
    growth: {
      apicalDominance: 0.76,
      internodeLen: 0.13,
      radialRate: 0.014,
      flexibility: 0.68,
      stiffness: 0.54,
      maxBend: 0.60,
      dormancyInWinter: false,
      waterNeed: 0.45
    },
    description: 'Brácteas vibrantes em magenta, brotações vigorosas sob sol pleno e ciclo tropical.'
  },
  {
    id: 'ginkgo-biloba',
    name: 'Ginkgo',
    latin: 'Ginkgo biloba',
    defaultStyle: 'chokkan',
    climate: 'temperate',
    seed: 1299,
    foliageType: 'fan_bilobed',
    barkType: 'furrowed_cork',
    barkColor: 0x73695e,
    deadwoodColor: 0xc4bcb0,
    foliageColors: {
      spring: [0x6f9845, 0x84ad53, 0x9ac166],
      summer: [0x4d7b36, 0x5f8f43, 0x72a351],
      autumn: [0xe0b428, 0xefc83a, 0xd49d1e],
      winter: [0x6d6459, 0x6d6459, 0x6d6459]
    },
    flowerSeason: null,
    fruitSeason: null,
    deciduous: true,
    growth: {
      apicalDominance: 0.88,
      internodeLen: 0.13,
      radialRate: 0.012,
      flexibility: 0.52,
      stiffness: 0.66,
      maxBend: 0.48,
      dormancyInWinter: true,
      waterNeed: 0.55
    },
    description: 'Folhas em leque bilobadas que se transformam em ouro puro no outono.'
  }
];
