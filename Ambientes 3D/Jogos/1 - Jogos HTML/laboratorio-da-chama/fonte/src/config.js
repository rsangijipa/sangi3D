// Unidades da cena: 1 unidade = 1 cm. Mesa em y = 0.
export const CANDLE = { radius: 1.05, height: 7.0 };          // vela de 21 mm de diâmetro (Hamins et al., 2005)
export const FLAME = { baseY: 7.28, height: 4.2, radius: 0.64 }; // altura de chama 42 mm (idem)
export const SPINE_N = 16, SPINE_TOP = 1.5;                    // nós do "eixo" da chama, em alturas de chama
export const PUFF_HZ = 10;                                     // ordem de grandeza da oscilação de feixe de pavios
export const EXTINGUISH_LIMIT = 1.3;                           // limiar da simulação (ficcional, não é dado físico)

// Nível gráfico definido por s3d-ajustes.js (leve, medio, alto, ultra); 'alto' é a cena de referência.
export const NIVEL = (typeof window !== 'undefined' && window.S3D && window.S3D.nivel) || 'alto';
const DETAIL = { leve: .6, medio: .8, alto: 1, ultra: 2 }[NIVEL] || 1;
export const seg = (n) => Math.max(6, Math.round(n * DETAIL));
export const TEX_SCALE = { leve: .5, ultra: 2 }[NIVEL] || 1;
export const SHADOW_EVERY = { leve: 4, medio: 2 }[NIVEL] || 1; // quadros entre atualizações de sombra

export const QUALITY = {
  baixa: { dpr: 0.85, steps: 36, flameScale: 0.6,  shadow: 512,  lights: 1, smoke: 450,  mirror: 384,  cube: 64,  cubeEvery: 8, bloom: 4, dofTaps: 12 },
  media: { dpr: 1.0,  steps: 56, flameScale: 0.75, shadow: 1024, lights: 1, smoke: 900,  mirror: 640,  cube: 128, cubeEvery: 4, bloom: 5, dofTaps: 18 },
  alta:  { dpr: 1.5,  steps: 80, flameScale: 0.85, shadow: 1024, lights: 3, smoke: 1600, mirror: 1024, cube: 256, cubeEvery: 2, bloom: 6, dofTaps: 28 },
  ultra: {dpr:2,steps:128,flameScale:.8,shadow:2048,lights:3,smoke:4000,mirror:1536,cube:512,cubeEvery:2,bloom:7,dofTaps:36,maxPx:4.2e6},
};
if (NIVEL === 'leve') Object.assign(QUALITY.baixa, {steps:32,flameScale:.55,shadow:256,mirror:256,cube:32,cubeEvery:24,dofTaps:8});
export const ORDER = ['baixa', 'media', 'alta', 'ultra'];

// Regiões ILUSTRATIVAS. Valores de fontes de divulgação científica, que divergem entre si.
export const ZONES = [
  { id: 'escura',   nome: 'Zona escura',           t: '≈ 600 °C junto ao pavio', texto: 'Vapor de parafina com pouco oxigênio; começa a decompor-se (pirólise).', u: 0.18, side: -0.25, color: '#8f6cff' },
  { id: 'azul',     nome: 'Base azul',             t: 'fontes divergem',         texto: 'Zona de reação com mais acesso a ar. A cor vem de moléculas excitadas, não de fuligem.', u: 0.04, side: 1.0, color: '#4ea8ff' },
  { id: 'luminosa', nome: 'Zona luminosa',         t: '≈ 1200 °C',               texto: 'Partículas de fuligem incandescentes emitem a maior parte da luz amarela.', u: 0.56, side: -0.55, color: '#ffc44d' },
  { id: 'veu',      nome: 'Véu externo (tênue)',   t: 'até ≈ 1400 °C',           texto: 'Borda de reação quase invisível, em contato com o ar.', u: 0.70, side: 1.05, color: '#ff6a5a' },
];
