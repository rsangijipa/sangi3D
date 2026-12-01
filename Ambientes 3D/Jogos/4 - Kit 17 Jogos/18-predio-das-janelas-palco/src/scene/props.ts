/**
 * Mobiliário e utensílios dos seis palcos — formas autoradas (não apenas caixas).
 *
 * Cada móvel é montado com primitivas combinadas e receber o material certo
 * (madeira, metal, cerâmica, tecido, folha, papel), para que madeira, metal,
 * tecido e folha não virem o mesmo material recolorido.
 */
import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import type { Materiais } from './materials.ts';

export interface PropAnimado {
  /** Atualiza o prop dentro do ciclo da ação (fase normalizada 0..1). */
  atualizar(fase: number): void;
}

function grupo(nome: string): THREE.Group {
  const g = new THREE.Group();
  g.name = nome;
  return g;
}

function caixa(
  p: THREE.Object3D,
  mat: THREE.Material,
  w: number,
  h: number,
  d: number,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  p.add(m);
  return m;
}

function caixaArredondada(
  p: THREE.Object3D,
  mat: THREE.Material,
  w: number,
  h: number,
  d: number,
  r: number,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const shape = new THREE.Shape();
  const hw = w / 2 - r;
  const hh = h / 2 - r;
  shape.moveTo(-hw, -h / 2);
  shape.lineTo(hw, -h / 2);
  shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -hh);
  shape.lineTo(w / 2, hh);
  shape.quadraticCurveTo(w / 2, h / 2, hw, h / 2);
  shape.lineTo(-hw, h / 2);
  shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, hh);
  shape.lineTo(-w / 2, -hh);
  shape.quadraticCurveTo(-w / 2, -h / 2, -hw, -h / 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, d - r * 2),
    bevelEnabled: true,
    bevelThickness: r,
    bevelSize: r,
    bevelSegments: 2,
  });
  geo.center();
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  p.add(m);
  return m;
}

function cilindro(
  p: THREE.Object3D,
  mat: THREE.Material,
  rt: number,
  rb: number,
  h: number,
  x = 0,
  y = 0,
  z = 0,
  seg = 18,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  p.add(m);
  return m;
}

/* ------------------------------------------------------------ regador --- */

export function criarRegador(mats: Materiais): THREE.Group {
  const g = grupo('regador');
  // Corpo: um bloco com ombro arredondado e bico.
  caixaArredondada(g, mats.metal, 0.1, 0.09, 0.07, 0.018, 0, 0, 0);
  // Bico: cilindro inclinado + abertura.
  const bico = cilindro(g, mats.metal, 0.008, 0.012, 0.09, 0.07, 0.02, 0);
  bico.rotation.z = -0.9;
  const boca = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.014, 0.014, 14), mats.metalQuente);
  boca.position.set(0.105, 0.055, 0);
  boca.rotation.z = -0.9;
  boca.castShadow = true;
  g.add(boca);
  // Alça.
  const alca = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.007, 8, 18, Math.PI), mats.metal);
  alca.position.set(-0.055, 0.03, 0);
  alca.rotation.set(Math.PI / 2, 0, 0);
  alca.castShadow = true;
  g.add(alca);
  return g;
}

/* ------------------------------------------------------------- panela --- */

export function criarPanela(mats: Materiais): THREE.Group {
  const g = grupo('panela');
  const corpo = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, 0),
        new THREE.Vector2(0.06, 0.004),
        new THREE.Vector2(0.075, 0.03),
        new THREE.Vector2(0.078, 0.075),
        new THREE.Vector2(0.072, 0.08),
      ],
      24,
    ),
    mats.metalQuente,
  );
  corpo.castShadow = true;
  corpo.receiveShadow = true;
  g.add(corpo);
  const tampa = cilindro(g, mats.brass, 0.074, 0.074, 0.012, 0, 0.086, 0);
  tampa.visible = false;
  const alca = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 8, 14), mats.metal);
  alca.position.set(0.082, 0.045, 0);
  alca.rotation.y = Math.PI / 2;
  alca.castShadow = true;
  g.add(alca);
  return g;
}

/** Colher de cozinha (haste + concavidade). */
export function criarColher(mats: Materiais): THREE.Group {
  const g = grupo('colher');
  const haste = caixa(g, mats.metal, 0.008, 0.11, 0.006, 0, 0, 0);
  haste.rotation.z = 0.2;
  const concave = new THREE.Mesh(new THREE.SphereGeometry(0.018, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), mats.metal);
  concave.position.set(0.022, -0.062, 0);
  concave.rotation.x = Math.PI;
  concave.scale.set(1, 0.5, 0.8);
  concave.castShadow = true;
  g.add(concave);
  return g;
}

/* -------------------------------------------------------------- fogão --- */

export function criarFogao(mats: Materiais): THREE.Group {
  const g = grupo('fogao');
  caixaArredondada(g, mats.metalQuente, 0.3, 0.16, 0.22, 0.014, 0, 0.08, 0);
  // Tampo.
  caixa(g, mats.metal, 0.31, 0.014, 0.23, 0, 0.168, 0);
  // Bocas: discos escuros + grelha.
  for (const x of [-0.075, 0.075]) {
    const boca = cilindro(g, mats.metal, 0.042, 0.042, 0.008, x, 0.178, 0, 16);
    boca.receiveShadow = true;
    const grelha = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.005, 6, 20), mats.metalQuente);
    grelha.position.set(x, 0.184, 0);
    grelha.rotation.x = Math.PI / 2;
    g.add(grelha);
  }
  // Botões e porta do forno.
  for (const x of [-0.09, -0.03, 0.03, 0.09]) {
    const botao = cilindro(g, mats.brass, 0.012, 0.012, 0.008, x, 0.09, 0.112, 12);
    botao.rotation.x = Math.PI / 2;
  }
  caixa(g, mats.metal, 0.26, 0.09, 0.01, 0, 0.045, 0.112);
  // Chaminé curta.
  caixa(g, mats.metalQuente, 0.05, 0.07, 0.05, 0, 0.21, -0.06);
  return g;
}

/* ------------------------------------------------------------ cadeira --- */

export function criarCadeira(mats: Materiais): THREE.Group {
  const g = grupo('cadeira');
  // Assento e encosto estofrados.
  caixaArredondada(g, mats.couro, 0.2, 0.06, 0.18, 0.022, 0, 0.13, 0);
  caixaArredondada(g, mats.couro, 0.2, 0.22, 0.05, 0.02, 0, 0.24, -0.08);
  // Braços em madeira.
  for (const x of [-0.1, 0.1]) {
    caixaArredondada(g, mats.madeiraClara, 0.035, 0.05, 0.17, 0.012, x, 0.2, -0.01);
  }
  // Pernas.
  for (const x of [-0.08, 0.08]) {
    for (const z of [-0.07, 0.07]) {
      caixa(g, mats.madeiraClara, 0.022, 0.13, 0.022, x, 0.065, z);
    }
  }
  return g;
}

/* -------------------------------------------------------------- livro --- */

export function criarLivro(mats: Materiais): THREE.Group {
  const g = grupo('livro');
  caixa(g, mats.papel, 0.115, 0.008, 0.15, 0, 0, 0);
  // Capa (duas partes).
  const capaE = caixa(g, mats.couro, 0.058, 0.006, 0.155, -0.031, 0.007, 0);
  capaE.rotation.z = 0.06;
  const capaD = caixa(g, mats.couro, 0.058, 0.006, 0.155, 0.031, 0.007, 0);
  capaD.rotation.z = -0.06;
  // Lombada.
  caixa(g, mats.couro, 0.008, 0.016, 0.155, 0, 0.004, 0);
  return g;
}

/* ------------------------------------------------------------- tambor --- */

export function criarTambor(mats: Materiais): THREE.Group {
  const g = grupo('tambor');
  // Tambor em pé: eixo vertical (Y), como no palco.
  const corpo = cilindro(g, mats.couro, 0.082, 0.082, 0.09, 0, 0.045, 0, 20);
  // Aro superior e inferior em metal.
  for (const y of [0.0, 0.09]) {
    const aro = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.007, 8, 22), mats.brass);
    aro.position.set(0, y, 0);
    aro.rotation.x = Math.PI / 2;
    aro.castShadow = true;
    g.add(aro);
  }
  // Cordas (tensionadores verticais).
  for (let i = 0; i < 6; i += 1) {
    const ang = (i / 6) * Math.PI * 2;
    const corda = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0022, 0.0022, 0.09, 6),
      mats.papel,
    );
    corda.position.set(Math.cos(ang) * 0.079, 0.045, Math.sin(ang) * 0.079);
    g.add(corda);
  }
  // Pele superior (membrana).
  const pele = cilindro(g, mats.papel, 0.08, 0.08, 0.006, 0, 0.092, 0, 20);
  pele.receiveShadow = true;
  return g;
}

export function criarBaqueta(mats: Materiais): THREE.Group {
  const g = grupo('baqueta');
  const haste = cilindro(g, mats.madeiraClara, 0.004, 0.006, 0.12, 0, 0, 0, 8);
  haste.rotation.z = Math.PI / 2;
  const ponta = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), mats.papel);
  ponta.position.set(0.07, 0, 0);
  ponta.scale.set(1.4, 1, 1);
  ponta.castShadow = true;
  g.add(ponta);
  return g;
}

/* --------------------------------------------------------------- cama --- */

export function criarCama(mats: Materiais): THREE.Group {
  const g = grupo('cama');
  // Estrutura de madeira.
  caixaArredondada(g, mats.madeiraClara, 0.42, 0.05, 0.62, 0.014, 0, 0.11, 0);
  // Cabeceira e pés.
  caixaArredondada(g, mats.madeiraClara, 0.42, 0.16, 0.035, 0.012, 0, 0.2, -0.29);
  for (const x of [-0.18, 0.18]) {
    for (const z of [-0.26, 0.26]) {
      caixa(g, mats.madeiraClara, 0.03, 0.11, 0.03, x, 0.055, z);
    }
  }
  // Colchão + travesseiro + edredom.
  caixaArredondada(g, mats.papel, 0.38, 0.05, 0.56, 0.018, 0, 0.155, 0);
  const travesseiro = caixaArredondada(g, mats.papel, 0.24, 0.055, 0.13, 0.022, 0, 0.2, -0.19);
  travesseiro.rotation.x = -0.12;
  const edredom = caixaArredondada(g, mats.couro, 0.38, 0.045, 0.34, 0.016, 0, 0.19, 0.08);
  edredom.rotation.x = 0.03;
  return g;
}

/* -------------------------------------------------------------- escova --- */

export function criarEscova(mats: Materiais): THREE.Group {
  const g = grupo('escova');
  caixaArredondada(g, mats.madeiraClara, 0.045, 0.022, 0.09, 0.01, 0, 0, 0);
  // Cerdas.
  for (let i = 0; i < 5; i += 1) {
    for (let j = 0; j < 3; j += 1) {
      const cerda = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0022, 0.0022, 0.018, 5),
        mats.papel,
      );
      cerda.position.set(-0.016 + i * 0.008, -0.018, -0.03 + j * 0.03);
      g.add(cerda);
    }
  }
  return g;
}

/* ------------------------------------------------------------ cachorro --- */

export function criarCachorro(mats: Materiais): THREE.Group {
  const g = grupo('cachorro');
  const pelo = new MeshStandardNodeMaterial();
  pelo.color = new THREE.Color('#b98b57');
  pelo.roughness = 0.82;

  const corpo = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.09, 6, 12), pelo);
  corpo.rotation.z = Math.PI / 2;
  corpo.position.set(0, 0.075, 0);
  corpo.castShadow = true;
  corpo.receiveShadow = true;
  g.add(corpo);

  const cabeca = new THREE.Mesh(new THREE.SphereGeometry(0.042, 14, 12), pelo);
  cabeca.position.set(0.085, 0.1, 0);
  cabeca.castShadow = true;
  g.add(cabeca);

  // Focinho.
  const focinho = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.03, 4, 10), pelo);
  focinho.rotation.z = Math.PI / 2;
  focinho.position.set(0.125, 0.088, 0);
  g.add(focinho);

  // Orelhas caídas.
  for (const z of [-0.028, 0.028]) {
    const orelha = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), pelo);
    orelha.scale.set(0.6, 1.3, 0.5);
    orelha.position.set(0.078, 0.128, z);
    orelha.castShadow = true;
    g.add(orelha);
  }

  // Patas.
  for (const x of [-0.05, 0.05]) {
    for (const z of [-0.028, 0.028]) {
      const pata = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.03, 4, 8), pelo);
      pata.position.set(x, 0.025, z);
      pata.castShadow = true;
      g.add(pata);
    }
  }

  // Cauda curvada.
  const cauda = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.008, 6, 14, Math.PI * 1.1), pelo);
  cauda.position.set(-0.085, 0.1, 0);
  cauda.rotation.set(Math.PI / 2, 0, 0.6);
  cauda.castShadow = true;
  g.add(cauda);

  return g;
}

/* --------------------------------------------------------------- vaso --- */

export function criarVaso(mats: Materiais): THREE.Group {
  const g = grupo('vaso');
  const vaso = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, 0),
        new THREE.Vector2(0.042, 0),
        new THREE.Vector2(0.05, 0.02),
        new THREE.Vector2(0.058, 0.07),
        new THREE.Vector2(0.062, 0.085),
        new THREE.Vector2(0.055, 0.088),
      ],
      20,
    ),
    mats.ceramica,
  );
  vaso.castShadow = true;
  vaso.receiveShadow = true;
  g.add(vaso);
  // Terra.
  const terra = cilindro(g, mats.terra, 0.052, 0.05, 0.012, 0, 0.084, 0, 16);
  terra.receiveShadow = true;
  // Folhas.
  for (let i = 0; i < 6; i += 1) {
    const ang = (i / 6) * Math.PI * 2;
    const folha = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), mats.folha);
    folha.scale.set(0.45, 1.6, 0.22);
    folha.position.set(Math.cos(ang) * 0.028, 0.125, Math.sin(ang) * 0.028);
    folha.rotation.set(Math.cos(ang) * 0.35, ang, Math.sin(ang) * 0.35);
    folha.castShadow = true;
    g.add(folha);
  }
  return g;
}

/* -------------------------------------------------------------- tapete --- */

export function criarTapete(mats: Materiais): THREE.Group {
  const g = grupo('tapete');
  const mat = new MeshStandardNodeMaterial();
  mat.color = new THREE.Color('#9c6b52');
  mat.roughness = 0.95;
  const plano = new THREE.Mesh(new THREE.CircleGeometry(0.14, 24), mat);
  plano.rotation.x = -Math.PI / 2;
  plano.position.y = 0.004;
  plano.receiveShadow = true;
  g.add(plano);
  return g;
}
