/**
 * Bonecos de madeira articulados (sem feições).
 *
 * Cada boneco é um rig de blocos com pivôs visíveis (ombro, cotovelo, quadril,
 * joelho). `criarBoneco` monta o rig, aplica a pose-chave da ação e devolve um
 * handle cujo `atualizar(fase)` anima o ciclo (fase normalizada 0..1, calculada
 * por `rooms.ts` a partir de `PalcoDef.ciclo`), de forma determinística e
 * independente do FPS.
 *
 * A cor da camisa é dinâmica (`setCamisa`), pois vem de `MapaAtributos` e não é
 * pista de resposta.
 */
import * as THREE from 'three';
import type { PoseBoneco } from '../game/types.ts';
import { madeiraLisa } from './materials.ts';

interface Rig {
  root: THREE.Group;
  tronco: THREE.Group;
  cabeca: THREE.Group;
  ombroE: THREE.Group;
  ombroD: THREE.Group;
  cotoveloE: THREE.Group;
  cotoveloD: THREE.Group;
  maoE: THREE.Group;
  maoD: THREE.Group;
  pernaE: THREE.Group;
  pernaD: THREE.Group;
  joelhoE: THREE.Group;
  joelhoD: THREE.Group;
}

export interface BonecoHandle {
  root: THREE.Group;
  /** Pivôs das mãos — permitem apoiar objetos da ação (livro, regador, baqueta...). */
  maoE: THREE.Object3D;
  maoD: THREE.Object3D;
  setCamisa(hex: string): void;
  /** fase em [0,1) dentro do ciclo da ação. */
  atualizar(fase: number): void;
}

const madeiraCorpo = '#d9b483';
const madeiraJunta = '#8a6a44';
const roupaCor = '#c9a271';

function bloco(
  parent: THREE.Object3D,
  mat: THREE.Material,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function junta(parent: THREE.Object3D, mat: THREE.Material, r: number, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

function criarRig(matCorpo: THREE.Material, matJunta: THREE.Material, matRoupa: THREE.Material, matCamisa: THREE.Material): Rig {
  const root = new THREE.Group();
  const hipY = 0.29;

  const tronco = new THREE.Group();
  tronco.position.set(0, hipY, 0);
  root.add(tronco);
  bloco(tronco, matCamisa, 0.16, 0.18, 0.1, 0, 0.09, 0);

  const cabeca = new THREE.Group();
  cabeca.position.set(0, 0.18, 0);
  tronco.add(cabeca);
  bloco(cabeca, matCorpo, 0.04, 0.035, 0.04, 0, 0.017, 0); // pescoço
  bloco(cabeca, matCorpo, 0.12, 0.12, 0.11, 0, 0.092, 0); // cabeça (sem feições)

  let ombroE!: THREE.Group;
  let ombroD!: THREE.Group;
  let cotoveloE!: THREE.Group;
  let cotoveloD!: THREE.Group;
  let maoE!: THREE.Group;
  let maoD!: THREE.Group;
  for (const lado of [-1, 1] as const) {
    const ombro = new THREE.Group();
    ombro.position.set(lado * 0.1, 0.155, 0);
    tronco.add(ombro);
    junta(ombro, matJunta, 0.03);
    bloco(ombro, matCorpo, 0.045, 0.12, 0.05, 0, -0.06, 0);
    const cotovelo = new THREE.Group();
    cotovelo.position.set(0, -0.12, 0);
    ombro.add(cotovelo);
    junta(cotovelo, matJunta, 0.026);
    bloco(cotovelo, matCorpo, 0.04, 0.1, 0.045, 0, -0.05, 0);
    const mao = new THREE.Group();
    mao.position.set(0, -0.11, 0);
    cotovelo.add(mao);
    bloco(mao, matCorpo, 0.05, 0.05, 0.05, 0, 0, 0); // mão simples
    if (lado === -1) {
      ombroE = ombro;
      cotoveloE = cotovelo;
      maoE = mao;
    } else {
      ombroD = ombro;
      cotoveloD = cotovelo;
      maoD = mao;
    }
  }

  let pernaE!: THREE.Group;
  let pernaD!: THREE.Group;
  let joelhoE!: THREE.Group;
  let joelhoD!: THREE.Group;
  for (const lado of [-1, 1] as const) {
    const perna = new THREE.Group();
    perna.position.set(lado * 0.05, hipY, 0);
    root.add(perna);
    junta(perna, matJunta, 0.028);
    bloco(perna, matRoupa, 0.05, 0.13, 0.06, 0, -0.065, 0);
    const joelho = new THREE.Group();
    joelho.position.set(0, -0.13, 0);
    perna.add(joelho);
    junta(joelho, matJunta, 0.024);
    bloco(joelho, matRoupa, 0.045, 0.12, 0.05, 0, -0.06, 0);
    bloco(joelho, matJunta, 0.06, 0.04, 0.1, 0, -0.12, 0.02); // pé
    if (lado === -1) {
      pernaE = perna;
      joelhoE = joelho;
    } else {
      pernaD = perna;
      joelhoD = joelho;
    }
  }

  return { root, tronco, cabeca, ombroE, ombroD, cotoveloE, cotoveloD, maoE, maoD, pernaE, pernaD, joelhoE, joelhoD };
}

/** Pose-chave de cada ação (rotações base, em repouso). */
function aplicarPoseChave(rig: Rig, pose: PoseBoneco): void {
  const { ombroE, ombroD, cotoveloE, cotoveloD, pernaE, pernaD, joelhoE, joelhoD, tronco } = rig;
  // Repouso: braços e pernas ao longo do corpo.
  ombroE.rotation.set(0, 0, 0);
  ombroD.rotation.set(0, 0, 0);
  cotoveloE.rotation.set(0, 0, 0);
  cotoveloD.rotation.set(0, 0, 0);
  pernaE.rotation.set(0, 0, 0);
  pernaD.rotation.set(0, 0, 0);
  joelhoE.rotation.set(0, 0, 0);
  joelhoD.rotation.set(0, 0, 0);
  tronco.rotation.set(0, 0, 0);

  switch (pose) {
    case 'regar':
      ombroD.rotation.x = -1.25;
      cotoveloD.rotation.x = -0.35;
      ombroE.rotation.z = 0.22;
      tronco.rotation.x = -0.06;
      break;
    case 'cozinhar':
      ombroD.rotation.x = -1.5;
      cotoveloD.rotation.x = -0.55;
      ombroE.rotation.z = 0.18;
      break;
    case 'ler':
      pernaE.rotation.x = -1.42;
      pernaD.rotation.x = -1.42;
      joelhoE.rotation.x = 1.42;
      joelhoD.rotation.x = 1.42;
      ombroE.rotation.x = -1.35;
      ombroD.rotation.x = -1.35;
      cotoveloE.rotation.x = -0.7;
      cotoveloD.rotation.x = -0.7;
      tronco.rotation.x = 0.1;
      break;
    case 'tambor':
      pernaE.rotation.x = -1.0;
      pernaD.rotation.x = -1.0;
      joelhoE.rotation.x = 1.05;
      joelhoD.rotation.x = 1.05;
      ombroE.rotation.x = -1.05;
      ombroD.rotation.x = -1.05;
      cotoveloE.rotation.x = -0.6;
      cotoveloD.rotation.x = -0.6;
      break;
    case 'dormir':
      // O corpo inteiro é deitado em `rooms.ts` (root rotation); aqui, braços relaxados.
      ombroE.rotation.z = 0.35;
      ombroD.rotation.z = -0.35;
      break;
    case 'escovar':
      tronco.rotation.x = 0.3;
      ombroD.rotation.x = -0.95;
      cotoveloD.rotation.x = -0.2;
      ombroE.rotation.z = 0.15;
      break;
  }
}

/** Animação cíclica por ação. `fase` em [0,1). */
function animar(rig: Rig, pose: PoseBoneco, fase: number, amp: number): void {
  const { ombroE, ombroD, tronco, cabeca } = rig;
  const s = Math.sin(fase * Math.PI * 2);

  switch (pose) {
    case 'regar': {
      // Regador inclina e "mola" (pequena oscilação).
      ombroD.rotation.x = -1.25 + s * 0.1 * amp;
      tronco.rotation.x = -0.06 + Math.sin(fase * Math.PI * 2 + 0.6) * 0.03 * amp;
      break;
    }
    case 'cozinhar': {
      // Braço mexe a colher em círculo lento.
      ombroD.rotation.x = -1.5 + Math.cos(fase * Math.PI * 2) * 0.08 * amp;
      ombroD.rotation.z = Math.sin(fase * Math.PI * 2) * 0.12 * amp;
      tronco.rotation.y = Math.sin(fase * Math.PI * 2) * 0.06 * amp;
      break;
    }
    case 'ler': {
      cabeca.rotation.x = 0.12 + Math.sin(fase * Math.PI * 2) * 0.06 * amp;
      tronco.rotation.y = Math.sin(fase * Math.PI * 2 * 0.5) * 0.04 * amp;
      break;
    }
    case 'tambor': {
      // Baquetas alternadas.
      ombroE.rotation.x = -1.05 - Math.max(0, s) * 0.3 * amp;
      ombroD.rotation.x = -1.05 - Math.max(0, -s) * 0.3 * amp;
      tronco.rotation.y = s * 0.05 * amp;
      break;
    }
    case 'dormir': {
      // Respiração suave (leve escala no tronco).
      const b = 1 + Math.sin(fase * Math.PI * 2) * 0.03 * amp;
      tronco.scale.set(1, b, 1);
      break;
    }
    case 'escovar': {
      // Escova acompanha o pelo (movimento para trás e para frente).
      ombroD.rotation.x = -0.95 + s * 0.18 * amp;
      tronco.rotation.x = 0.3 + Math.sin(fase * Math.PI * 2 + 1.0) * 0.04 * amp;
      break;
    }
  }
}

export function criarBoneco(pose: PoseBoneco, camisa: string): BonecoHandle {
  const matCorpo = madeiraLisa(madeiraCorpo, 0.62);
  const matJunta = madeiraLisa(madeiraJunta, 0.7);
  const matRoupa = madeiraLisa(roupaCor, 0.7);
  const matCamisa = madeiraLisa(camisa, 0.62);

  const rig = criarRig(matCorpo, matJunta, matRoupa, matCamisa);
  aplicarPoseChave(rig, pose);

  return {
    root: rig.root,
    maoE: rig.maoE,
    maoD: rig.maoD,
    setCamisa(hex: string) {
      matCamisa.color.set(hex);
    },
    atualizar(fase: number) {
      animar(rig, pose, fase, 1);
    },
  };
}

export { aplicarPoseChave };
