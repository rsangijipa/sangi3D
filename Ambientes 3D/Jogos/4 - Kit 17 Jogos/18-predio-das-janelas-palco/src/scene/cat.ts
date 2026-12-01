/**
 * Gato de brinquedo da base + alpendre de dois apoios.
 *
 * O gato é um alvo espacial fora das janelas: precisa ler inequivocamente como
 * gato (orelhas triangulares, focinho, cauda curvada) mesmo na escala da base.
 */
import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import type { Materiais } from './materials.ts';

export interface GatoHandle {
  grupo: THREE.Group;
  /** Proxy invisível para clique (o "alvo espacial"). */
  proxy: THREE.Mesh;
  atualizar(fase: number): void;
}

function materialCor(hex: string, roughness = 0.72): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial();
  m.color = new THREE.Color(hex);
  m.roughness = roughness;
  m.metalness = 0.02;
  return m;
}

/** Alpendre de madeira: telhado + DOIS apoios visíveis + painel de fundo. */
export function criarAlpendre(_mats: Materiais): THREE.Group {
  const g = new THREE.Group();
  g.name = 'alpendre';

  const madeira = new MeshStandardNodeMaterial();
  madeira.color = new THREE.Color('#8a6a4a');
  madeira.roughness = 0.78;
  const madeiraClara = new MeshStandardNodeMaterial();
  madeiraClara.color = new THREE.Color('#c69a6b');
  madeiraClara.roughness = 0.72;

  // Telhado: duas águas, claramente inclinadas.
  const telhadoA = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.028, 0.3), madeiraClara);
  telhadoA.position.set(0, 0.34, 0.08);
  telhadoA.rotation.x = 0.32;
  telhadoA.castShadow = true;
  telhadoA.receiveShadow = true;
  g.add(telhadoA);
  const telhadoB = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.028, 0.3), madeiraClara);
  telhadoB.position.set(0, 0.34, -0.08);
  telhadoB.rotation.x = -0.32;
  telhadoB.castShadow = true;
  telhadoB.receiveShadow = true;
  g.add(telhadoB);

  // Dois apoios visíveis (esquerda e direita), com base assentada no plinto.
  for (const x of [-0.14, 0.14]) {
    const poste = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.3, 0.035), madeira);
    poste.position.set(x, 0.15, 0.1);
    poste.castShadow = true;
    poste.receiveShadow = true;
    g.add(poste);

    const pe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.06), madeira);
    pe.position.set(x, 0.01, 0.1);
    pe.receiveShadow = true;
    g.add(pe);
  }

  // Painel de fundo e tabua de descanso.
  const fundo = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.02), madeira);
  fundo.position.set(0, 0.11, -0.13);
  fundo.castShadow = true;
  fundo.receiveShadow = true;
  g.add(fundo);

  const tábua = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.22), madeiraClara);
  tábua.position.set(0, 0.05, -0.02);
  tábua.castShadow = true;
  tábua.receiveShadow = true;
  g.add(tábua);

  return g;
}

/** Gato de brinquedo em madeira pintada. */
export function criarGato(mats: Materiais): GatoHandle {
  const g = new THREE.Group();
  g.name = 'gato';

  const pelo = materialCor('#a87f52', 0.8);
  const claro = materialCor('#e3cba4', 0.78);

  // Corpo.
  const corpo = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.1, 6, 14), pelo);
  corpo.rotation.z = Math.PI / 2;
  corpo.position.set(0, 0.085, 0);
  corpo.castShadow = true;
  corpo.receiveShadow = true;
  g.add(corpo);

  // Peito claro.
  const peito = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), claro);
  peito.scale.set(0.7, 1, 0.9);
  peito.position.set(0.028, 0.082, 0);
  g.add(peito);

  // Cabeça.
  const cabeca = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), pelo);
  cabeca.position.set(0.1, 0.115, 0);
  cabeca.castShadow = true;
  g.add(cabeca);

  // Focinho.
  const focinho = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.028, 4, 10), claro);
  focinho.rotation.z = Math.PI / 2;
  focinho.position.set(0.15, 0.1, 0);
  g.add(focinho);

  // Nariz.
  const nariz = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), materialCor('#7a4f3a', 0.6));
  nariz.position.set(0.168, 0.103, 0);
  g.add(nariz);

  // Orelhas triangulares (cone achatado).
  for (const z of [-0.032, 0.032]) {
    const orelha = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.062, 4), pelo);
    orelha.position.set(0.093, 0.162, z);
    orelha.rotation.z = -0.18;
    orelha.rotation.x = z > 0 ? 0.16 : -0.16;
    orelha.castShadow = true;
    g.add(orelha);
  }

  // Patas (quatro, com base firme).
  for (const x of [-0.058, 0.062]) {
    for (const z of [-0.032, 0.032]) {
      const pata = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.026, 4, 8), pelo);
      pata.position.set(x, 0.028, z);
      pata.castShadow = true;
      g.add(pata);
    }
  }

  // Cauda curvada (arco de toro).
  const cauda = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.011, 8, 18, Math.PI * 1.15), pelo);
  cauda.position.set(-0.1, 0.115, 0);
  cauda.rotation.set(Math.PI / 2, 0, 0.7);
  cauda.castShadow = true;
  g.add(cauda);

  // Sombra de contato sob o gato.
  const sombra = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.2), mats.sombraContato);
  sombra.rotation.x = -Math.PI / 2;
  sombra.position.set(0, 0.004, 0);
  sombra.receiveShadow = false;
  g.add(sombra);

  // Proxy invisível de clique (o "alvo espacial" do gato).
  const proxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.26, 0.22),
    new THREE.MeshBasicMaterial(),
  );
  proxy.position.set(0.02, 0.11, 0);
  proxy.visible = false;
  proxy.name = 'proxy-gato';
  proxy.userData.alvo = 'gato';
  g.add(proxy);

  const orelhas = g.children.filter((c) => c instanceof THREE.Mesh && c.geometry instanceof THREE.ConeGeometry) as THREE.Mesh[];

  return {
    grupo: g,
    proxy,
    atualizar(fase: number) {
      // Fiapos de cauda e orelhas animam de leve (vida de brinquedo).
      const s = Math.sin(fase * Math.PI * 2);
      orelhas.forEach((o, i) => {
        o.rotation.z = -0.18 + s * 0.04 * (i === 0 ? 1 : -1);
      });
      cauda.rotation.z = 0.7 + s * 0.12;
    },
  };
}
