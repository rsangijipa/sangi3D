/**
 * Config.js — Central configuration, biological constants, species catalog,
 * castes, cell states, weather profiles, and explicit scientific simplifications.
 */

export const SIM_CONFIG = {
  dt: 1 / 60,
  maxFrames: 3,
  cellsPerFrame: 48,
  maxPlots: 18,
  initialPlots: 12,
  defaultBeeCount: 24,
  maxBees: 60,
  hiveCenter: [-1.8, 1.35, 0],
  hiveEntry: [-1.8, 0.72, 0.66],
  dayDurationSeconds: 180,
  targetHiveTemp: 34.5,
  targetHiveHumidity: 55,
  harvestThreshold: 24,
  jarSize: 18,
};

export const PLANT_SPECIES = [
  { id: 0, name: 'Lavanda', scientific: 'Lavandula angustifolia', color: 0x8f6fc0, accent: 0x6b4f99, stemColor: 0x5f7d52, height: 0.48, nectarYield: 1.35, pollenYield: 0.7, maxNectar: 5.5, maxPollen: 4.0, waterNeed: 0.35, tempOpt: [16, 30], shape: 'spike', desc: 'Espigas aromáticas ricas em néctar, muito visitadas por campeiras em dias ensolarados.' },
  { id: 1, name: 'Margarida', scientific: 'Bellis perennis', color: 0xfff3d1, accent: 0xe6a828, stemColor: 0x527839, height: 0.34, nectarYield: 1.0, pollenYield: 1.2, maxNectar: 4.5, maxPollen: 5.0, waterNeed: 0.45, tempOpt: [12, 26], shape: 'daisy', desc: 'Capítulos abertos que oferecem pouso estável e pólen abundante de fácil acesso.' },
  { id: 2, name: 'Calêndula', scientific: 'Calendula officinalis', color: 0xf09b28, accent: 0xc86414, stemColor: 0x587c3b, height: 0.40, nectarYield: 1.6, pollenYield: 1.1, maxNectar: 6.0, maxPollen: 4.5, waterNeed: 0.45, tempOpt: [14, 28], shape: 'daisy', desc: 'Flores alaranjadas de alto rendimento energético e floração prolongada.' },
  { id: 3, name: 'Girassol', scientific: 'Helianthus annuus', color: 0xf7c927, accent: 0x4b3216, stemColor: 0x4d7334, height: 0.88, nectarYield: 1.85, pollenYield: 1.75, maxNectar: 7.5, maxPollen: 7.5, waterNeed: 0.55, tempOpt: [18, 34], shape: 'sunflower', desc: 'Inflorescência de grande porte com centenas de flósculos produtores de pólen e néctar.' },
  { id: 4, name: 'Alecrim', scientific: 'Salvia rosmarinus', color: 0x7b9ce0, accent: 0x526fa8, stemColor: 0x4a6943, height: 0.46, nectarYield: 1.3, pollenYield: 0.8, maxNectar: 5.0, maxPollen: 3.5, waterNeed: 0.25, tempOpt: [15, 33], shape: 'shrub', desc: 'Arbusto mediterrâneo resistente à seca, fonte constante de néctar claro.' },
  { id: 5, name: 'Manjericão', scientific: 'Ocimum basilicum', color: 0xf2ecf7, accent: 0xb99bc9, stemColor: 0x4a8238, height: 0.42, nectarYield: 1.25, pollenYield: 0.9, maxNectar: 5.0, maxPollen: 4.0, waterNeed: 0.6, tempOpt: [18, 30], shape: 'spike', desc: 'Erva aromática de floração delicada que atrai abelhas durante o calor da tarde.' },
  { id: 6, name: 'Trevo', scientific: 'Trifolium pratense', color: 0xd9689a, accent: 0xa63f6f, stemColor: 0x4f7d3a, height: 0.25, nectarYield: 1.45, pollenYield: 1.3, maxNectar: 5.5, maxPollen: 5.0, waterNeed: 0.5, tempOpt: [12, 27], shape: 'clover', desc: 'Leguminosa rasteira fundamental para fixação de nitrogênio e forrageamento.' },
  { id: 7, name: 'Cosmos', scientific: 'Cosmos bipinnatus', color: 0xe87ab5, accent: 0xf2c83b, stemColor: 0x5b8241, height: 0.64, nectarYield: 1.35, pollenYield: 1.25, maxNectar: 5.2, maxPollen: 5.0, waterNeed: 0.35, tempOpt: [16, 31], shape: 'daisy', desc: 'Flores leves e abertas que balançam ao vento, excelentes para polinização cruzada.' },
  { id: 8, name: 'Zínia', scientific: 'Zinnia elegans', color: 0xe3554b, accent: 0xf4c542, stemColor: 0x527a39, height: 0.52, nectarYield: 1.4, pollenYield: 1.15, maxNectar: 5.4, maxPollen: 4.5, waterNeed: 0.4, tempOpt: [18, 33], shape: 'zinnia', desc: 'Pétalas em camadas vibrantes que atraem abelhas, borboletas e outros polinizadores.' },
  { id: 9, name: 'Camomila', scientific: 'Matricaria chamomilla', color: 0xfdf9eb, accent: 0xeab824, stemColor: 0x628a46, height: 0.30, nectarYield: 0.95, pollenYield: 1.1, maxNectar: 4.2, maxPollen: 4.5, waterNeed: 0.4, tempOpt: [12, 26], shape: 'daisy', desc: 'Pequenas flores medicinais que florescem em grupos densos.' },
  { id: 10, name: 'Hortelã', scientific: 'Mentha spicata', color: 0xb79ee0, accent: 0x7e64ad, stemColor: 0x457d45, height: 0.36, nectarYield: 1.2, pollenYield: 0.85, maxNectar: 4.8, maxPollen: 3.8, waterNeed: 0.65, tempOpt: [14, 28], shape: 'spike', desc: 'Planta vigorosa de áreas úmidas com espigas ricas em néctar aromático.' },
  { id: 11, name: 'Ipê-mirim', scientific: 'Tecoma stans', color: 0xf5cf27, accent: 0xd18c15, stemColor: 0x5a4c32, height: 0.78, nectarYield: 1.7, pollenYield: 1.4, maxNectar: 6.8, maxPollen: 5.5, waterNeed: 0.35, tempOpt: [17, 34], shape: 'bell', desc: 'Arbusto regional de cachos tubulares amarelos, muito procurado por polinizadores.' },
];

export const ROLES = {
  queen:    { label: 'Rainha',       color: '#d48a1c', scale: [1.18, 1.15, 1.38], roleDesc: 'Postura de ovos e emissão de feromônios reguladores da colônia.' },
  forager:  { label: 'Coletora',     color: '#c98e27', scale: [1.0, 1.0, 1.0],   roleDesc: 'Busca néctar, pólen e água nas flores do jardim.' },
  nurse:    { label: 'Nutriz',       color: '#e0b052', scale: [0.96, 0.96, 0.96],roleDesc: 'Alimenta larvas com geleia real, mel e pólen.' },
  builder:  { label: 'Construtora',  color: '#d9a441', scale: [0.98, 0.98, 0.98],roleDesc: 'Secreta escamas de cera e molda alvéolos hexagonais.' },
  receiver: { label: 'Receptora',    color: '#c49033', scale: [0.98, 0.98, 0.98],roleDesc: 'Recebe néctar das coletoras, adiciona enzimas e reduz umidade.' },
  fanner:   { label: 'Ventiladora',  color: '#88a862', scale: [0.98, 0.98, 0.98],roleDesc: 'Bate as asas na entrada ou favos para regular temperatura e evaporar água.' },
  guard:    { label: 'Guardiã',      color: '#a35d2a', scale: [1.02, 1.02, 1.02],roleDesc: 'Inspeciona a entrada da colmeia contra intrusos.' },
  scout:    { label: 'Exploradora',  color: '#6b8ec2', scale: [1.0, 1.0, 1.0],   roleDesc: 'Procura novas manchas florais e comunica via dança do requebrado.' },
  drone:    { label: 'Zangão',       color: '#7a5c3a', scale: [1.15, 1.15, 1.12],roleDesc: 'Macho haploide sem ferrão; função reprodutiva.' },
};

export const CELL_STATES = {
  empty:          { label: 'Vazia',             color: '#d9bc7a' },
  building:       { label: 'Em construção',     color: '#f0dfae' },
  egg:            { label: 'Com ovo',           color: '#fff6dc' },
  larva:          { label: 'Com larva',         color: '#f7ecc8' },
  pupa:           { label: 'Com pupa',          color: '#e5c88a' },
  capped_brood:   { label: 'Cria operculada',   color: '#b88b4a' },
  pollen:         { label: 'Com pólen',         color: '#e6a020' },
  nectar:         { label: 'Com néctar',        color: '#f5d469' },
  ripening_honey: { label: 'Mel em maturação',  color: '#ebad28' },
  capped_honey:   { label: 'Mel operculado',    color: '#f7e5b4' },
  cleaning:       { label: 'Em limpeza',        color: '#cbb074' },
};

export const WEATHER_TYPES = {
  clear:      { label: 'Céu limpo',        rain: 0,   clouds: 0.1, windBase: 0.8,  tempDelta: 2,   humDelta: -5,  forageMult: 1.0 },
  cloudy:     { label: 'Nublado',          rain: 0,   clouds: 0.7, windBase: 1.2,  tempDelta: -1,  humDelta: 8,   forageMult: 0.82 },
  light_rain: { label: 'Chuva leve',       rain: 0.4, clouds: 0.85,windBase: 1.8,  tempDelta: -3,  humDelta: 22,  forageMult: 0.25 },
  heavy_rain: { label: 'Chuva intensa',    rain: 1.0, clouds: 1.0, windBase: 3.4,  tempDelta: -5,  humDelta: 32,  forageMult: 0.05 },
  windy:      { label: 'Vento forte',      rain: 0,   clouds: 0.35,windBase: 4.2,  tempDelta: -1,  humDelta: -8,  forageMult: 0.55 },
  foggy:      { label: 'Névoa',            rain: 0,   clouds: 0.6, windBase: 0.4,  tempDelta: -2,  humDelta: 26,  forageMult: 0.45 },
  heatwave:   { label: 'Calor intenso',    rain: 0,   clouds: 0.05,windBase: 1.0,  tempDelta: 9,   humDelta: -20, forageMult: 0.65 },
  drought:    { label: 'Escassez hídrica', rain: 0,   clouds: 0.1, windBase: 1.5,  tempDelta: 6,   humDelta: -25, forageMult: 0.55 },
};

export const GRAPHIC_PROFILES = {
  'Econômico':  { dprMax: 1.0, shadows: false, shadowSize: 512,  post: false, bloom: false, particles: 0.35, grassCount: 350,  beeDetail: 0 },
  'Equilibrado':{ dprMax: 1.5, shadows: true,  shadowSize: 1024, post: true,  bloom: true,  particles: 0.75, grassCount: 900,  beeDetail: 1 },
  'Alto':       { dprMax: 1.8, shadows: true,  shadowSize: 2048, post: true,  bloom: true,  particles: 1.0,  grassCount: 1500, beeDetail: 2 },
  'Cinema':     { dprMax: 2.0, shadows: true,  shadowSize: 2048, post: true,  bloom: true,  particles: 1.3,  grassCount: 2200, beeDetail: 2 },
  'Automático': { dprMax: 1.5, shadows: true,  shadowSize: 1024, post: true,  bloom: true,  particles: 0.8,  grassCount: 1000, beeDetail: 1 },
};

export const SCIENTIFIC_SIMPLIFICATIONS = [
  'Escala populacional: cada agente 3D representa um indivíduo observável de uma subamostra didática (12–60 abelhas visíveis), enquanto colônias reais de Apis mellifera possuem de 20.000 a 60.000 indivíduos.',
  'Escala temporal: o ciclo biológico ovo → larva → pupa → adulto (21 dias reais para operárias) é comprimido para minutos observáveis conforme o multiplicador de velocidade.',
  'Produção de mel: a desidratação do néctar (~80% para ~18% de umidade) e ação enzimática da invertase são modeladas por equações diferenciais simplificadas de evaporação em função de temperatura, umidade e abelhas ventiladoras.',
  'Dança do requebrado: o ângulo e duração representam direção e distância relativas à entrada da colmeia de forma educativa, sem simular polarização da luz ultravioleta.',
  'Termorregulação e física de voo: a aerodinâmica dos batimentos (~230 Hz reais) é aproximada por forças inerciais, arrasto, vento e separação espacial; os resultados têm fins educativos e não constituem previsões empíricas validadas.',
];
