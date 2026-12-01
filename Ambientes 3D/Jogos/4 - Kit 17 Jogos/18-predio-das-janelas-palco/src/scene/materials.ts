/**
 * Materiais TSL procedurais do Prédio das Janelas-Palco (Three.js 0.187.0 · WebGPU).
 *
 * Regras de cor: todas as cores autorais são passadas em sRGB (`color('#rrggbb')`
 * ou `new THREE.Color(hex)`), ficando a conversão para o espaço de trabalho linear
 * por conta do ColorManagement do Three.
 *
 * Onde a cor precisa mudar em tempo de execução (cor da cortina, cor da camisa do
 * boneco, intensidade da luz interna) o material usa propriedades simples
 * (`material.color`, `material.emissiveIntensity`, `material.opacity`) em vez de
 * `colorNode`, para permitir `set()`/atribuição sem recompilar o shader.
 */
import * as THREE from 'three';
import { MeshStandardNodeMaterial, MeshBasicNodeMaterial } from 'three/webgpu';
import type { Node } from 'three/webgpu';
import {
  color,
  float,
  vec2,
  vec3,
  mix,
  smoothstep,
  fract,
  abs,
  oneMinus,
  pow,
  mx_noise_float,
  mx_fractal_noise_float,
  positionLocal,
  uv,
  length,
} from 'three/tsl';

export type Half = readonly [number, number, number];

type FloatNode = Node<'float'>;

/** smoothstep com tipagem estrita (o proxy TSL devolve um tipo largo). */
function smoothstepF(low: number, high: number, x: FloatNode): FloatNode {
  return x.smoothstep(low, high) as unknown as FloatNode;
}

/** Proximidade (0..1) às arestas/cantos de uma caixa em espaço local — para desgaste. */
function proximidadeBorda(half: Half, k = 0.16): FloatNode {
  const p = positionLocal.abs();
  const limiar = 1 - k;
  const ex = smoothstepF(limiar, 1, p.x.div(half[0]).clamp(0, 1));
  const ey = smoothstepF(limiar, 1, p.y.div(half[1]).clamp(0, 1));
  const ez = smoothstepF(limiar, 1, p.z.div(half[2]).clamp(0, 1));
  return ex.add(ey).add(ez).clamp(0, 1);
}

/**
 * Madeira pintada (petróleo/terracota/oliva/mostarda) com variação em três escalas
 * (macro/meso/micro) e desgaste discreto nas arestas (`half` informa as meias-dimensões
 * da caixa onde o desgaste deve aparecer).
 */
export function madeiraPintada(
  hex: string,
  opts: { half?: Half; wear?: number; roughness?: number } = {},
): MeshStandardNodeMaterial {
  const mat = new MeshStandardNodeMaterial();
  const base = color(hex).rgb;

  const macro = mx_fractal_noise_float(positionLocal.mul(0.8), 3).mul(0.5).add(0.5);
  const meso = mx_noise_float(positionLocal.mul(6.5)).mul(0.5).add(0.5);
  const micro = mx_fractal_noise_float(positionLocal.mul(34.0), 2).mul(0.5).add(0.5);

  // Variação tonal de pintura (mais escura/mais clara), dirigida por macro+meso.
  const tom = mix(base.mul(0.85), base.mul(1.07), macro).mul(mix(float(0.95), float(1.04), meso));
  // Granulação fina (micro).
  let cor = tom.mul(micro.mul(0.05).add(0.978));
  let aspereza = float(opts.roughness ?? 0.58).add(macro.mul(0.08)).add(meso.mul(0.04));

  if (opts.half) {
    const borda = proximidadeBorda(opts.half);
    const desgaste = borda.mul(opts.wear ?? 0.16);
    // Imprimação clara aparecendo onde a tinta gastou.
    cor = mix(cor, mix(cor, color('#f4ecdc').rgb, 0.62), desgaste);
    aspereza = aspereza.add(desgaste.mul(0.3));
  }

  mat.colorNode = cor;
  mat.roughnessNode = aspereza.clamp(0.24, 0.96);
  mat.metalnessNode = float(0.02);
  return mat;
}

/** Madeira lisa pintada (corpo de bonecos/props). Cor dinâmica via `material.color`. */
export function madeiraLisa(hex: string, roughness = 0.6): MeshStandardNodeMaterial {
  const mat = new MeshStandardNodeMaterial();
  mat.color = new THREE.Color(hex);
  mat.roughnessNode = float(roughness);
  mat.metalnessNode = float(0.02);
  return mat;
}

/** Base/alpendre: madeira escura encerada com veio. */
export function madeiraBase(): MeshStandardNodeMaterial {
  const mat = new MeshStandardNodeMaterial();
  const base = color('#5b4230').rgb;
  const veio = mx_fractal_noise_float(
    vec3(positionLocal.x.mul(3.0), positionLocal.y.mul(42.0), positionLocal.z.mul(3.0)),
    3,
  )
    .mul(0.5)
    .add(0.5);
  mat.colorNode = mix(base.mul(0.78), base.mul(1.18), veio);
  mat.roughnessNode = float(0.68).add(veio.mul(0.1));
  mat.metalnessNode = float(0.03);
  return mat;
}

/** Piso interno de tábuas — grão distinto do piso externo. */
export function pisoInterno(hex: string): MeshStandardNodeMaterial {
  const mat = new MeshStandardNodeMaterial();
  const base = color(hex).rgb;
  const u = uv();
  const tabua = fract(u.y.mul(7.0));
  const junta = smoothstepF(0.0, 0.05, tabua); // 0 na junta
  const grao = mx_fractal_noise_float(vec3(u.x.mul(2.0), u.y.mul(26.0), 0.0), 3).mul(0.5).add(0.5);
  mat.colorNode = base
    .mul(mix(float(0.72), float(1.06), grao))
    .mul(mix(float(0.42), float(1.0), junta));
  mat.roughnessNode = float(0.72).add(grao.mul(0.12));
  mat.metalnessNode = float(0.02);
  return mat;
}

/**
 * Parede interna de fundo — gradiente mais escuro nos cantos (vinheta) e grão fino.
 * A luz interna é aplicada por `emissiveIntensity` (dinâmico).
 */
export function paredeInterna(hex: string): MeshStandardNodeMaterial {
  const mat = new MeshStandardNodeMaterial();
  const base = color(hex).rgb;
  const u = uv();
  const d = length(u.sub(vec2(0.5, 0.5)));
  const vinheta = oneMinus(smoothstepF(0.16, 0.74, d).mul(0.72));
  const grao = mx_fractal_noise_float(vec3(u.x.mul(26.0), u.y.mul(26.0), 0.0), 2).mul(0.5).add(0.5);
  mat.colorNode = base.mul(vinheta).mul(mix(float(0.96), float(1.03), grao));
  mat.roughnessNode = float(0.92);
  mat.metalnessNode = float(0.0);
  mat.emissive = new THREE.Color('#ffb066');
  mat.emissiveIntensity = 0.1;
  return mat;
}

/** Piso do estúdio — bege neutro, levemente granulado. */
export function pisoEstudio(): MeshStandardNodeMaterial {
  const mat = new MeshStandardNodeMaterial();
  const base = color('#e7ddca').rgb;
  const grao = mx_fractal_noise_float(positionLocal.mul(52.0), 2).mul(0.5).add(0.5);
  mat.colorNode = base.mul(mix(float(0.965), float(1.025), grao));
  mat.roughnessNode = float(0.96);
  mat.metalnessNode = float(0.0);
  return mat;
}

/** Tecido de cortina, com trama sutil. Cor dinâmica; leve spill quente por emissivo. */
export function tecidoCortina(hex: string): MeshStandardNodeMaterial {
  const mat = new MeshStandardNodeMaterial();
  mat.color = new THREE.Color(hex);
  const u = uv();
  const trama = mx_noise_float(vec3(u.x.mul(140.0), u.y.mul(180.0), 0.0)).mul(0.5).add(0.5);
  mat.roughnessNode = float(0.86).add(trama.mul(0.1));
  mat.metalnessNode = float(0.0);
  mat.side = THREE.DoubleSide;
  mat.emissive = new THREE.Color('#ffd0a0');
  mat.emissiveIntensity = 0.07;
  return mat;
}

/**
 * Poça de luz quente projetada no piso interno (aditivo, sem escrever profundidade).
 * A intensidade é ajustada por `material.opacity` em tempo de execução.
 */
export function luzQuentePool(hex = '#ffce8a'): MeshBasicNodeMaterial {
  const mat = new MeshBasicNodeMaterial();
  const u = uv();
  const d = length(u.sub(vec2(0.5, 0.5))).mul(2.0);
  const fall = pow(oneMinus(smoothstepF(0.05, 0.95, d)), 1.6);
  mat.colorNode = color(hex).rgb.mul(fall).mul(1.5);
  mat.transparent = true;
  mat.blending = THREE.AdditiveBlending;
  mat.depthWrite = false;
  mat.opacity = 0.5;
  return mat;
}

/** Overlay de destaque (usado por `destacar`). Opacidade animada em tempo de execução. */
export function destacavel(hex = '#ffd27a'): MeshBasicNodeMaterial {
  const mat = new MeshBasicNodeMaterial();
  mat.colorNode = color(hex).rgb;
  mat.transparent = true;
  mat.opacity = 0.0;
  mat.depthWrite = false;
  mat.blending = THREE.AdditiveBlending;
  return mat;
}

/** Madeira do gato de brinquedo. */
export function gatoMadeira(hex = '#6b5843'): MeshStandardNodeMaterial {
  const mat = new MeshStandardNodeMaterial();
  mat.color = new THREE.Color(hex);
  mat.roughnessNode = float(0.6);
  mat.metalnessNode = float(0.02);
  return mat;
}

export interface Materiais {
  base: MeshStandardNodeMaterial;
  estudio: MeshStandardNodeMaterial;
  destacavel: MeshBasicNodeMaterial;
  metal: MeshStandardNodeMaterial;
  metalQuente: MeshStandardNodeMaterial;
  ceramica: MeshStandardNodeMaterial;
  brass: MeshStandardNodeMaterial;
  couro: MeshStandardNodeMaterial;
  folha: MeshStandardNodeMaterial;
  terra: MeshStandardNodeMaterial;
  papel: MeshStandardNodeMaterial;
  gato: MeshStandardNodeMaterial;
  sombraContato: MeshBasicNodeMaterial;
  madeiraClara: MeshStandardNodeMaterial;
}

/** Materiais compartilhados (cores fixas) reutilizados por toda a cena. */
export function criarMateriais(): Materiais {
  const base = madeiraBase();
  const estudio = pisoEstudio();
  const destacavelMat = destacavel();
  const gato = gatoMadeira();

  const metal = new MeshStandardNodeMaterial();
  metal.color = new THREE.Color('#3a352e');
  metal.roughnessNode = float(0.42);
  metal.metalnessNode = float(0.68);

  const metalQuente = new MeshStandardNodeMaterial();
  metalQuente.color = new THREE.Color('#4a4038');
  metalQuente.roughnessNode = float(0.5);
  metalQuente.metalnessNode = float(0.55);

  const ceramica = new MeshStandardNodeMaterial();
  ceramica.color = new THREE.Color('#e9e2d4');
  ceramica.roughnessNode = float(0.32);
  ceramica.metalnessNode = float(0.04);

  const brass = new MeshStandardNodeMaterial();
  brass.color = new THREE.Color('#c9a35e');
  brass.roughnessNode = float(0.3);
  brass.metalnessNode = float(0.85);

  const couro = new MeshStandardNodeMaterial();
  couro.color = new THREE.Color('#8a6a4a');
  couro.roughnessNode = float(0.82);
  couro.metalnessNode = float(0.02);

  const folha = new MeshStandardNodeMaterial();
  folha.color = new THREE.Color('#4f7d3e');
  folha.roughnessNode = float(0.6);
  folha.metalnessNode = float(0.02);

  const terra = new MeshStandardNodeMaterial();
  terra.color = new THREE.Color('#4a3524');
  terra.roughnessNode = float(0.95);
  terra.metalnessNode = float(0.0);

  const papel = new MeshStandardNodeMaterial();
  papel.color = new THREE.Color('#f2ead6');
  papel.roughnessNode = float(0.9);
  papel.metalnessNode = float(0.0);

  const sombraContato = new MeshBasicNodeMaterial();
  {
    const u = uv();
    const d = length(u.sub(vec2(0.5, 0.5))).mul(2.0);
    const fall = oneMinus(smoothstepF(0.0, 1.0, d));
    sombraContato.colorNode = color('#000000').rgb.mul(fall);
    sombraContato.transparent = true;
    sombraContato.opacity = 0.32;
    sombraContato.depthWrite = false;
  }

  const madeiraClara = madeiraLisa('#c9a271', 0.62);

  return {
    base,
    estudio,
    destacavel: destacavelMat,
    metal,
    metalQuente,
    ceramica,
    brass,
    couro,
    folha,
    terra,
    papel,
    gato,
    sombraContato,
    madeiraClara,
  };
}
