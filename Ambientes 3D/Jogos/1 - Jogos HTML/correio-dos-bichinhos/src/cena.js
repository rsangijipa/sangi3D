// src/cena.js — cena 3D de O Correio dos Bichinhos.
// Geometria 100% procedural, materiais PBR (MeshStandardMaterial), sombras e rota real.

import { ANIMAIS } from './estado.js';

const PALETA = {
  grama: '#8cc96a',
  gramaEscura: '#6fae54',
  terra: '#c9a678',
  caminho: '#e6d3ac',
  madeira: '#b07c4f',
  madeiraClara: '#d6a877',
  telhado: '#d96a5c',
  telhado2: '#5b8ac9',
  parede: '#f6ead6',
  parede2: '#fdf7ea',
  poste: '#8a6a4a',
  metal: '#b9c3cc',
  borracha: '#4b4a52',
  posteCor: '#f7f3e6',
};

function material(THREE, cor, opcoes = {}) {
  const { roughness = 0.75, metalness = 0.0, emissive = null, emissiveIntensity = 0, transparent = false, opacity = 1 } = opcoes;
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cor),
    roughness,
    metalness,
    transparent,
    opacity,
  });
  if (emissive) {
    m.emissive = new THREE.Color(emissive);
    m.emissiveIntensity = emissiveIntensity;
  }
  return m;
}

function caixaArredondada(THREE, largura, altura, profundidade, raio = 0.08) {
  const r = Math.min(raio, largura / 2 - 0.001, altura / 2 - 0.001, profundidade / 2 - 0.001);
  const forma = new THREE.Shape();
  const x = -largura / 2;
  const y = -altura / 2;
  forma.moveTo(x + r, y);
  forma.lineTo(x + largura - r, y);
  forma.quadraticCurveTo(x + largura, y, x + largura, y + r);
  forma.lineTo(x + largura, y + altura - r);
  forma.quadraticCurveTo(x + largura, y + altura, x + largura - r, y + altura);
  forma.lineTo(x + r, y + altura);
  forma.quadraticCurveTo(x, y + altura, x, y + altura - r);
  forma.lineTo(x, y + r);
  forma.quadraticCurveTo(x, y, x + r, y);
  const b = Math.min(r * 0.5, profundidade / 2 - 0.001);
  const geo = new THREE.ExtrudeGeometry(forma, {
    depth: Math.max(0.001, profundidade - 2 * b),
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.translate(0, 0, -(profundidade - 2 * b) / 2);
  geo.computeVertexNormals();
  return geo;
}

/* ------------------------------------------------------------------ símbolos */

export function formaSimbolo(THREE, id) {
  switch (id) {
    case 'coracao': {
      const s = new THREE.Shape();
      s.moveTo(0, -0.5);
      s.bezierCurveTo(-0.6, -0.05, -0.55, 0.5, -0.25, 0.5);
      s.bezierCurveTo(-0.05, 0.5, 0, 0.3, 0, 0.2);
      s.bezierCurveTo(0, 0.3, 0.05, 0.5, 0.25, 0.5);
      s.bezierCurveTo(0.55, 0.5, 0.6, -0.05, 0, -0.5);
      return new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 12 });
    }
    case 'estrela': {
      const s = new THREE.Shape();
      const n = 5;
      for (let i = 0; i < n * 2; i++) {
        const r = i % 2 === 0 ? 0.52 : 0.22;
        const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
      }
      s.closePath();
      return new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 });
    }
    case 'gota': {
      const s = new THREE.Shape();
      s.moveTo(0, 0.55);
      s.bezierCurveTo(0.38, 0.1, 0.45, -0.2, 0.28, -0.4);
      s.bezierCurveTo(0.1, -0.6, -0.1, -0.6, -0.28, -0.4);
      s.bezierCurveTo(-0.45, -0.2, -0.38, 0.1, 0, 0.55);
      return new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 12 });
    }
    case 'folha': {
      const s = new THREE.Shape();
      s.moveTo(0, -0.55);
      s.bezierCurveTo(0.5, -0.25, 0.5, 0.25, 0, 0.55);
      s.bezierCurveTo(-0.5, 0.25, -0.5, -0.25, 0, -0.55);
      return new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 12 });
    }
    case 'losango': {
      const s = new THREE.Shape();
      s.moveTo(0, 0.55);
      s.lineTo(0.45, 0);
      s.lineTo(0, -0.55);
      s.lineTo(-0.45, 0);
      s.closePath();
      return new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 });
    }
    case 'circulo':
    default: {
      const s = new THREE.Shape();
      s.absarc(0, 0, 0.45, 0, Math.PI * 2, false);
      return new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 28 });
    }
  }
}

/* ------------------------------------------------------------------ casas */

function criarCasa(THREE, tipo, materiais) {
  const grupo = new THREE.Group();
  const parede = materiais.parede;
  const telhado = materiais.telhado;

  const adicionar = (geo, mat, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.castShadow = true;
    m.receiveShadow = true;
    grupo.add(m);
    return m;
  };

  if (tipo === 'sobrado') {
    adicionar(caixaArredondada(THREE, 1.8, 1.5, 1.6, 0.1), parede, 0, 0.75, 0);
    adicionar(caixaArredondada(THREE, 1.4, 1.1, 1.3, 0.1), parede, 0, 2.05, 0);
    adicionar(new THREE.ConeGeometry(1.05, 0.8, 4), telhado, 0, 2.95, 0, Math.PI / 4);
  } else if (tipo === 'domo') {
    adicionar(new THREE.CylinderGeometry(0.95, 1.0, 1.4, 20), parede, 0, 0.7, 0);
    const cupula = new THREE.Mesh(new THREE.SphereGeometry(0.95, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), telhado);
    cupula.position.y = 1.4;
    cupula.castShadow = true;
    grupo.add(cupula);
  } else if (tipo === 'torre') {
    adicionar(caixaArredondada(THREE, 1.2, 2.6, 1.2, 0.08), parede, 0, 1.3, 0);
    adicionar(new THREE.ConeGeometry(0.95, 0.9, 4), telhado, 0, 3.0, 0, Math.PI / 4);
  } else if (tipo === 'redonda') {
    adicionar(new THREE.CylinderGeometry(1.0, 1.05, 1.5, 22), parede, 0, 0.75, 0);
    adicionar(new THREE.ConeGeometry(1.25, 1.0, 22), telhado, 0, 2.0, 0);
  } else if (tipo === 'tenda') {
    adicionar(new THREE.CylinderGeometry(1.05, 1.05, 1.1, 18), parede, 0, 0.55, 0);
    adicionar(new THREE.ConeGeometry(1.3, 1.3, 18), telhado, 0, 1.75, 0);
  } else {
    adicionar(caixaArredondada(THREE, 1.9, 1.5, 1.7, 0.12), parede, 0, 0.75, 0);
    adicionar(new THREE.ConeGeometry(1.5, 1.0, 4), telhado, 0, 2.0, 0, Math.PI / 4);
  }

  // porta e janela
  const porta = new THREE.Mesh(caixaArredondada(THREE, 0.5, 0.8, 0.08, 0.05), materiais.porta);
  porta.position.set(0, 0.42, tipo === 'domo' || tipo === 'redonda' || tipo === 'tenda' ? 0.92 : 0.87);
  porta.castShadow = true;
  grupo.add(porta);
  const janela = new THREE.Mesh(caixaArredondada(THREE, 0.42, 0.42, 0.07, 0.06), materiais.janela);
  janela.position.set(tipo === 'torre' ? 0 : 0.62, tipo === 'torre' ? 1.9 : 1.05, tipo === 'torre' ? 0.62 : 0.87);
  grupo.add(janela);
  return grupo;
}

/* ------------------------------------------------------------------ caixas de correio */

function criarCaixaCorreio(THREE, forma, cor, materiais) {
  const grupo = new THREE.Group();
  const corpo = new THREE.MeshStandardMaterial({ color: new THREE.Color(cor), roughness: 0.55, metalness: 0.05 });
  const metal = materiais.metal;

  const malote = new THREE.Group();
  malote.position.y = 1.15;
  if (forma === 'barril') {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.62, 20), corpo);
    m.rotation.z = Math.PI / 2;
    malote.add(m);
    const tampa = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.07, 20), metal);
    tampa.rotation.z = Math.PI / 2;
    tampa.position.x = 0.3;
    malote.add(tampa);
  } else if (forma === 'caixote') {
    const m = new THREE.Mesh(caixaArredondada(THREE, 0.62, 0.48, 0.5, 0.09), corpo);
    malote.add(m);
    const fresta = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 0.03), metal);
    fresta.position.set(0, 0.12, 0.26);
    malote.add(fresta);
  } else if (forma === 'arco') {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.55, 18, 1, false, 0, Math.PI), corpo);
    m.rotation.z = Math.PI / 2;
    malote.add(m);
  } else if (forma === 'fuso') {
    const perfil = [new THREE.Vector2(0.02, -0.3), new THREE.Vector2(0.3, -0.18), new THREE.Vector2(0.34, 0), new THREE.Vector2(0.22, 0.2), new THREE.Vector2(0.02, 0.3)];
    const m = new THREE.Mesh(new THREE.LatheGeometry(perfil, 20), corpo);
    m.rotation.z = Math.PI / 2;
    malote.add(m);
  } else if (forma === 'gota') {
    const perfil = [new THREE.Vector2(0.02, -0.34), new THREE.Vector2(0.3, -0.16), new THREE.Vector2(0.32, 0.06), new THREE.Vector2(0.14, 0.28), new THREE.Vector2(0.02, 0.36)];
    const m = new THREE.Mesh(new THREE.LatheGeometry(perfil, 20), corpo);
    m.rotation.z = Math.PI / 2;
    malote.add(m);
  } else {
    const perfil = [new THREE.Vector2(0.02, -0.3), new THREE.Vector2(0.33, -0.22), new THREE.Vector2(0.33, 0.12), new THREE.Vector2(0.2, 0.3), new THREE.Vector2(0.02, 0.34)];
    const m = new THREE.Mesh(new THREE.LatheGeometry(perfil, 20), corpo);
    m.rotation.z = Math.PI / 2;
    malote.add(m);
  }

  malote.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  malote.scale.setScalar(1.28);
  grupo.add(malote);

  const poste = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 2.05, 12), materiais.poste);
  poste.position.y = 1.02;
  poste.castShadow = true;
  grupo.add(poste);

  // placa com o símbolo, inclinada para cima: a silhueta é legível de cima
  const suporte = new THREE.Group();
  suporte.position.set(0, 2.12, 0);
  suporte.rotation.x = 0.62;
  const placa = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.07, 28), materiais.placa);
  placa.castShadow = true;
  suporte.add(placa);
  const aro = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.055, 8, 28), materiais.metal);
  aro.rotation.x = Math.PI / 2;
  aro.position.y = 0.02;
  suporte.add(aro);
  grupo.add(suporte);
  grupo.userData.placa = placa;
  grupo.userData.suporte = suporte;

  return { grupo, malote, corpo, suporte };
}

/* ------------------------------------------------------------------ bichinhos */

function criarBichinho(THREE, especie, cor) {
  const grupo = new THREE.Group();
  const pelo = material(THREE, cor, { roughness: 0.9 });
  const claro = material(THREE, '#fff6e6', { roughness: 0.95 });
  const escuro = material(THREE, '#3b3340', { roughness: 0.5 });
  const rosa = material(THREE, '#f49ab0', { roughness: 0.8 });

  const corpo = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.42, 6, 14), pelo);
  corpo.position.y = 0.55;
  corpo.castShadow = true;
  grupo.add(corpo);

  const cabeca = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 14), pelo);
  cabeca.position.y = 1.12;
  cabeca.castShadow = true;
  grupo.add(cabeca);

  const barriga = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), claro);
  barriga.position.set(0, 0.55, 0.2);
  barriga.scale.set(1, 1.1, 0.5);
  grupo.add(barriga);

  const olhos = [];
  for (const lado of [-1, 1]) {
    const olho = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), escuro);
    olho.position.set(lado * 0.12, 1.18, 0.28);
    grupo.add(olho);
    olhos.push(olho);
    const brilho = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), material(THREE, '#ffffff', { roughness: 0.2 }));
    brilho.position.set(lado * 0.135, 1.2, 0.325);
    grupo.add(brilho);
  }

  const nariz = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), rosa);
  nariz.position.set(0, 1.06, 0.32);
  nariz.scale.set(1.3, 0.8, 0.8);
  grupo.add(nariz);

  const bracos = [];
  for (const lado of [-1, 1]) {
    const braco = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.22, 4, 10), pelo);
    braco.position.set(lado * 0.36, 0.66, 0.05);
    braco.rotation.z = lado * 0.35;
    braco.castShadow = true;
    grupo.add(braco);
    bracos.push(braco);
  }

  const pernas = [];
  for (const lado of [-1, 1]) {
    const perna = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.12, 4, 10), pelo);
    perna.position.set(lado * 0.17, 0.18, 0.05);
    perna.castShadow = true;
    grupo.add(perna);
    pernas.push(perna);
  }

  switch (especie) {
    case 'Coelha': {
      for (const lado of [-1, 1]) {
        const orelha = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.44, 4, 10), pelo);
        orelha.position.set(lado * 0.14, 1.55, -0.02);
        orelha.rotation.z = lado * 0.22;
        orelha.castShadow = true;
        grupo.add(orelha);
        const interna = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.32, 4, 8), rosa);
        interna.position.set(lado * 0.14, 1.55, 0.06);
        interna.rotation.z = lado * 0.22;
        grupo.add(interna);
      }
      break;
    }
    case 'Gato': {
      for (const lado of [-1, 1]) {
        const orelha = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.26, 4), pelo);
        orelha.position.set(lado * 0.2, 1.4, -0.02);
        orelha.rotation.z = lado * 0.18;
        orelha.castShadow = true;
        grupo.add(orelha);
      }
      break;
    }
    case 'Patinho': {
      const bico = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), material(THREE, '#f7b733', { roughness: 0.6 }));
      bico.position.set(0, 1.04, 0.36);
      bico.scale.set(1, 0.7, 1.4);
      grupo.add(bico);
      break;
    }
    case 'Esquilo': {
      const cauda = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), pelo);
      cauda.position.set(0, 0.62, -0.38);
      cauda.scale.set(0.7, 1.5, 0.6);
      cauda.castShadow = true;
      grupo.add(cauda);
      for (const lado of [-1, 1]) {
        const orelha = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), pelo);
        orelha.position.set(lado * 0.22, 1.34, -0.02);
        grupo.add(orelha);
      }
      break;
    }
    case 'Tatu': {
      const casco = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), material(THREE, '#9b8b78', { roughness: 0.85 }));
      casco.position.set(0, 0.62, -0.06);
      casco.scale.set(1, 0.8, 1.15);
      casco.castShadow = true;
      grupo.add(casco);
      break;
    }
    case 'Raposa': {
      for (const lado of [-1, 1]) {
        const orelha = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.3, 4), pelo);
        orelha.position.set(lado * 0.22, 1.4, -0.02);
        orelha.castShadow = true;
        grupo.add(orelha);
      }
      const peito = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), claro);
      peito.position.set(0, 0.6, 0.22);
      peito.scale.set(1, 1.1, 0.5);
      grupo.add(peito);
      break;
    }
    default:
      break;
  }

  grupo.userData = { corpo, cabeca, bracos, pernas, olhos, especie, faseAgradecimento: 0 };
  return grupo;
}

/* ------------------------------------------------------------------ cena */

export function criarCena({ THREE, container, qualidade = 'equilibrado', movimentoReduzido = false, callbacks = {} }) {
  const cena = new THREE.Scene();
  cena.background = new THREE.Color('#cdeaf7');
  cena.fog = new THREE.Fog('#cdeaf7', 46, 95);

  const renderer = new THREE.WebGLRenderer({ antialias: qualidade !== 'leve', powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', 'Vila tridimensional do Correio dos Bichinhos');
  renderer.domElement.style.touchAction = 'none';
  container.appendChild(renderer.domElement);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  const alvo = new THREE.Vector3(0, 0.9, 0);
  let azimute = 0.62;
  let elevacao = 0.74;
  let distancia = 27;
  let azimuteAlvo = 0.62;
  let elevacaoAlvo = 0.74;
  let distanciaAlvo = 27;

  const materiais = {
    parede: material(THREE, PALETA.parede, { roughness: 0.85 }),
    telhado: material(THREE, PALETA.telhado, { roughness: 0.6 }),
    porta: material(THREE, PALETA.madeira, { roughness: 0.7 }),
    janela: material(THREE, '#bfe4f2', { roughness: 0.2, metalness: 0.1, emissive: '#ffe9b0', emissiveIntensity: 0.35 }),
    poste: material(THREE, PALETA.poste, { roughness: 0.8 }),
    metal: material(THREE, PALETA.metal, { roughness: 0.35, metalness: 0.55 }),
    placa: material(THREE, PALETA.posteCor, { roughness: 0.7 }),
    chao: material(THREE, PALETA.grama, { roughness: 0.95 }),
    caminho: material(THREE, PALETA.caminho, { roughness: 0.9 }),
    terra: material(THREE, PALETA.terra, { roughness: 0.95 }),
  };

  // chão
  const chao = new THREE.Mesh(new THREE.CircleGeometry(18, 64), materiais.chao);
  chao.rotation.x = -Math.PI / 2;
  chao.receiveShadow = true;
  cena.add(chao);

  const borda = new THREE.Mesh(new THREE.TorusGeometry(18, 0.35, 10, 64), materiais.terra);
  borda.rotation.x = Math.PI / 2;
  borda.position.y = -0.12;
  borda.receiveShadow = true;
  cena.add(borda);

  // rota em curva fechada
  const pontosRota = [];
  const N = 18;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const r = 8.4 + Math.sin(a * 3) * 1.1;
    pontosRota.push(new THREE.Vector3(Math.cos(a) * r, 0.06, Math.sin(a) * r));
  }
  const curva = new THREE.CatmullRomCurve3(pontosRota, true, 'catmullrom', 0.4);

  const trilha = new THREE.Mesh(
    new THREE.TubeGeometry(curva, 180, 0.62, 10, true),
    materiais.caminho,
  );
  trilha.position.y = 0.02;
  trilha.receiveShadow = true;
  cena.add(trilha);

  // posto de correio (partida do carrinho)
  const posto = new THREE.Group();
  const corpoPosto = new THREE.Mesh(caixaArredondada(THREE, 2.6, 1.7, 2.0, 0.14), materiais.parede);
  corpoPosto.position.y = 0.85;
  corpoPosto.castShadow = true;
  corpoPosto.receiveShadow = true;
  posto.add(corpoPosto);
  const telhadoPosto = new THREE.Mesh(new THREE.ConeGeometry(2.1, 1.0, 4), material(THREE, PALETA.telhado2, { roughness: 0.6 }));
  telhadoPosto.position.y = 2.3;
  telhadoPosto.rotation.y = Math.PI / 4;
  telhadoPosto.castShadow = true;
  posto.add(telhadoPosto);
  const torre = new THREE.Mesh(caixaArredondada(THREE, 0.7, 1.3, 0.7, 0.08), materiais.parede);
  torre.position.set(0.85, 2.1, -0.2);
  torre.castShadow = true;
  posto.add(torre);
  const cupulaTorre = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.6, 4), material(THREE, PALETA.telhado2, { roughness: 0.6 }));
  cupulaTorre.position.set(0.85, 3.0, -0.2);
  cupulaTorre.rotation.y = Math.PI / 4;
  posto.add(cupulaTorre);
  const sino = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), materiais.metal);
  sino.position.set(0.85, 2.55, -0.2);
  posto.add(sino);

  // placa do correio gerada em canvas (sem arquivo externo)
  const texturaPlaca = (() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff6e2';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#e4573f';
    ctx.lineWidth = 14;
    ctx.strokeRect(18, 18, 476, 220);
    ctx.fillStyle = '#3a2b45';
    ctx.font = 'bold 78px Nunito, Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CORREIO', 256, 120);
    ctx.font = '600 40px Nunito, Segoe UI, sans-serif';
    ctx.fillStyle = '#e4573f';
    ctx.fillText('entregas expressas', 256, 194);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  })();
  const placaPosto = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 1.15, 0.12),
    [materiais.placa, materiais.placa, materiais.placa, materiais.placa,
      new THREE.MeshStandardMaterial({ map: texturaPlaca, roughness: 0.75 }),
      new THREE.MeshStandardMaterial({ map: texturaPlaca, roughness: 0.75 })],
  );
  placaPosto.position.set(0, 1.05, 1.05);
  posto.add(placaPosto);
  posto.position.set(-2.6, 0, 3.4);
  posto.rotation.y = 0.62;
  cena.add(posto);

  // casas + caixas de correio + bichinhos
  const mailboxes = new Map();
  const bichinhos = new Map();
  const simbolosGeometria = new Map();
  ANIMAIS.forEach((animal, i) => {
    const t = (i / ANIMAIS.length + 0.06) % 1;
    const pos = curva.getPointAt(t);
    const tangente = curva.getTangentAt(t);
    const normal = new THREE.Vector3(-tangente.z, 0, tangente.x).normalize();
    const fora = pos.clone().add(normal.clone().multiplyScalar(4.4));
    const casa = criarCasa(THREE, animal.casa, materiais);
    casa.position.set(fora.x, 0, fora.z);
    casa.rotation.y = Math.atan2(-normal.x, -normal.z);
    casa.scale.setScalar(1.15);
    cena.add(casa);

    // a caixa de correio fica no lado de dentro da trilha: sempre visível da câmera
    const caixaPos = pos.clone().add(normal.clone().multiplyScalar(-1.15));
    const { grupo, corpo } = criarCaixaCorreio(THREE, animal.caixa, animal.cor, materiais);
    grupo.position.set(caixaPos.x, 0, caixaPos.z);
    grupo.rotation.y = Math.atan2(normal.x, normal.z);
    // em telas de toque as caixas e placas ficam maiores para o dedinho
    grupo.scale.setScalar(window.innerWidth < 700 ? 1.35 : 1);
    cena.add(grupo);

    let simboloGeo = simbolosGeometria.get(animal.simbolo);
    if (!simboloGeo) {
      simboloGeo = formaSimbolo(THREE, animal.simbolo);
      simbolosGeometria.set(animal.simbolo, simboloGeo);
    }
    const simbolo = new THREE.Mesh(simboloGeo, material(THREE, '#d1495b', { roughness: 0.35 }));
    simbolo.position.set(0, 0.09, 0);
    simbolo.rotation.x = -Math.PI / 2;
    simbolo.scale.setScalar(0.8);
    simbolo.castShadow = true;
    grupo.userData.suporte.add(simbolo);

    const bichinho = criarBichinho(THREE, animal.especie, animal.cor);
    const animalPos = pos.clone().add(normal.clone().multiplyScalar(2.35));
    bichinho.position.set(animalPos.x, 0, animalPos.z);
    bichinho.rotation.y = Math.atan2(-normal.x, -normal.z);
    bichinho.scale.setScalar(1.15);
    cena.add(bichinho);

    mailboxes.set(animal.id, {
      id: animal.id,
      grupo,
      simbolo,
      malote: grupo.userData.malote,
      alvo: simbolo.material,
      materialOriginal: simbolo.material,
      maloteMaterial: corpo,
      t,
      pos: caixaPos,
      bichinho,
      animal,
    });
    bichinhos.set(animal.id, bichinho);
  });

  // decoração: árvores, flores, arbustos
  const troncoMat = material(THREE, '#8a6a4a', { roughness: 0.9 });
  const folhaMat = material(THREE, '#4f9e52', { roughness: 0.9 });
  const florMat = [material(THREE, '#ff8fa3', { roughness: 0.7 }), material(THREE, '#ffd166', { roughness: 0.7 }), material(THREE, '#9d8df1', { roughness: 0.7 })];
  const flores = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + 0.18;
    const r = 13.4 + ((i * 7) % 5) * 0.7;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const tronco = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.0, 8), troncoMat);
    tronco.position.set(x, 0.5, z);
    tronco.castShadow = true;
    cena.add(tronco);
    const copa = new THREE.Mesh(
      i % 3 === 0
        ? new THREE.ConeGeometry(0.78, 1.8, 9)
        : new THREE.SphereGeometry(0.78, 12, 9),
      folhaMat,
    );
    copa.position.set(x, i % 3 === 0 ? 1.5 : 1.4, z);
    copa.castShadow = true;
    cena.add(copa);
  }

  // colinas distantes dão profundidade sem pesar no orçamento
  const colinaMat = material(THREE, '#a9cf95', { roughness: 1 });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r = 42 + (i % 3) * 7;
    const colina = new THREE.Mesh(new THREE.SphereGeometry(8 + (i % 4) * 1.5, 14, 8), colinaMat);
    colina.position.set(Math.cos(a) * r, -5.2, Math.sin(a) * r);
    colina.scale.set(1, 0.4 + (i % 3) * 0.1, 1);
    cena.add(colina);
  }
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2 * 3.7;
    const r = 6 + ((i * 13) % 7) * 1.4;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.3, 6), folhaMat);
    haste.position.set(x, 0.15, z);
    cena.add(haste);
    const flor = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), florMat[i % 3]);
    flor.position.set(x, 0.34, z);
    flor.castShadow = true;
    cena.add(flor);
    flores.push({ mesh: flor, fase: i * 0.6 });
  }

  // carrinho
  const carrinho = new THREE.Group();
  const corpoCarrinho = new THREE.Mesh(caixaArredondada(THREE, 1.15, 0.62, 0.9, 0.1), material(THREE, '#e4573f', { roughness: 0.6 }));
  corpoCarrinho.position.y = 0.66;
  corpoCarrinho.castShadow = true;
  carrinho.add(corpoCarrinho);
  const faixa = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.1, 0.95), material(THREE, '#fff3dd', { roughness: 0.6 }));
  faixa.position.y = 0.9;
  carrinho.add(faixa);
  const rodas = [];
  for (const [x, z] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) {
    const roda = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 16), materiais.borracha);
    roda.rotation.z = Math.PI / 2;
    roda.position.set(x, 0.24, z);
    roda.castShadow = true;
    carrinho.add(roda);
    const eixo = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.14, 10), materiais.metal);
    eixo.rotation.z = Math.PI / 2;
    eixo.position.copy(roda.position);
    carrinho.add(eixo);
    rodas.push(roda);
  }
  const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 8), materiais.metal);
  haste.position.set(0.62, 0.9, 0);
  haste.rotation.z = Math.PI / 2.6;
  carrinho.add(haste);
  const carga = new THREE.Group();
  carga.position.set(0, 0.98, 0);
  carrinho.add(carga);
  cena.add(carrinho);

  const pacoteBase = new THREE.Mesh(caixaArredondada(THREE, 0.42, 0.3, 0.3, 0.05), material(THREE, '#f6dfae', { roughness: 0.8 }));

  // luzes
  const hemi = new THREE.HemisphereLight('#fff6e2', '#8fb98a', 0.85);
  cena.add(hemi);
  const sol = new THREE.DirectionalLight('#fff1d0', 1.15);
  sol.position.set(9, 14, 7);
  sol.castShadow = true;
  sol.shadow.mapSize.set(1024, 1024);
  sol.shadow.camera.left = -22;
  sol.shadow.camera.right = 22;
  sol.shadow.camera.top = 22;
  sol.shadow.camera.bottom = -22;
  sol.shadow.camera.near = 1;
  sol.shadow.camera.far = 45;
  sol.shadow.bias = -0.0006;
  sol.shadow.normalBias = 0.02;
  cena.add(sol);
  const preenchimento = new THREE.DirectionalLight('#d8ecff', 0.35);
  preenchimento.position.set(-8, 6, -6);
  cena.add(preenchimento);

  // estado do movimento
  let parametroRota = 0.02;
  let parametroAlvo = 0.02;
  let emViagem = false;
  let callbackChegada = null;
  let tempo = 0;
  let reduzido = movimentoReduzido;
  const confetes = [];
  const coracoes = [];
  const destaque = { id: null, intensidade: 0 };
  const envelopesCarregados = [];

  function definirQualidade(q) {
    qualidade = q;
    if (q === 'leve') {
      renderer.setPixelRatio(1);
      renderer.shadowMap.enabled = false;
      sol.castShadow = false;
    } else if (q === 'equilibrado') {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.shadowMap.enabled = true;
      sol.castShadow = true;
      sol.shadow.mapSize.set(1024, 1024);
    } else {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      sol.castShadow = true;
      sol.shadow.mapSize.set(2048, 2048);
    }
    renderer.shadowMap.needsUpdate = true;
    redimensionar();
  }

  const DISTANCIA_BASE = 27;
  let zoom = 1;

  function fatorVertical() {
    // em telas estreitas a vila precisa caber: afasta a câmera proporcionalmente
    return camera.aspect < 1 ? Math.min(1.62, 1 / Math.max(0.42, camera.aspect)) : 1;
  }

  function redimensionar() {
    const largura = container.clientWidth || window.innerWidth;
    const altura = container.clientHeight || window.innerHeight;
    camera.aspect = largura / Math.max(1, altura);
    camera.updateProjectionMatrix();
    renderer.setSize(largura, altura, false);
    distanciaAlvo = DISTANCIA_BASE * zoom * fatorVertical();
  }

  function atualizarCamera(dt) {
    const k = reduzido ? 1 : Math.min(1, dt * 5);
    azimute += (azimuteAlvo - azimute) * k;
    elevacao += (elevacaoAlvo - elevacao) * k;
    distancia += (distanciaAlvo - distancia) * k;
    const ce = Math.cos(elevacao);
    camera.position.set(
      alvo.x + distancia * ce * Math.sin(azimute),
      alvo.y + distancia * Math.sin(elevacao),
      alvo.z + distancia * ce * Math.cos(azimute),
    );
    camera.lookAt(alvo);
  }

  function posNoCaminho(t) {
    return curva.getPointAt(((t % 1) + 1) % 1);
  }

  function andarAte(tDestino, aoChegar) {
    emViagem = true;
    parametroAlvo = ((tDestino % 1) + 1) % 1;
    callbackChegada = aoChegar ?? null;
  }

  function carregarEnvelopes(lista) {
    for (const item of envelopesCarregados) carga.remove(item);
    envelopesCarregados.length = 0;
    (lista ?? []).forEach((envelope, i) => {
      const p = pacoteBase.clone();
      p.material = pacoteBase.material.clone();
      p.material.color.set(envelope?.cor ?? '#f6dfae');
      p.position.set((i % 2) * 0.42 - 0.2, Math.floor(i / 2) * 0.32, (i % 3) * 0.08 - 0.08);
      p.rotation.y = i * 0.4;
      p.castShadow = true;
      carga.add(p);
      envelopesCarregados.push(p);
    });
  }

  function soltarEnvelope(destinatarioId) {
    const mb = mailboxes.get(destinatarioId);
    if (!mb) return null;
    const simbolo = mb.simbolo;
    simbolo.visible = false;
    mb.simboloEntregue = true;
    return simbolo;
  }

  function animarAgradecimento(destinatarioId) {
    const mb = mailboxes.get(destinatarioId);
    if (!mb) return;
    mb.bichinho.userData.faseAgradecimento = 1;
    const coracao = new THREE.Mesh(formaSimbolo(THREE, 'coracao'), material(THREE, '#ff7f9a', { roughness: 0.5, emissive: '#ff4d74', emissiveIntensity: 0.25 }));
    coracao.scale.setScalar(0.5);
    coracao.position.copy(mb.bichinho.position).add(new THREE.Vector3(0, 1.9, 0));
    cena.add(coracao);
    coracoes.push({ mesh: coracao, vida: 0 });
  }

  function soltarConfete() {
    if (qualidade === 'leve') return;
    const cores = ['#ff6f9c', '#ffc23d', '#43d1a8', '#5fb3ff', '#9d86ff'];
    for (let i = 0; i < 26; i++) {
      const pedaco = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.02), material(THREE, cores[i % cores.length], { roughness: 0.5 }));
      const mb = mailboxes.get(lastEntregaId);
      const base = mb ? mb.pos : new THREE.Vector3();
      pedaco.position.set(base.x, 1.6, base.z);
      cena.add(pedaco);
      confetes.push({ mesh: pedaco, vel: new THREE.Vector3((Math.random() - 0.5) * 2, 2.2 + Math.random() * 1.6, (Math.random() - 0.5) * 2), vida: 0 });
    }
  }

  let lastEntregaId = null;

  function registrarAgradecimento(destinatarioId) {
    lastEntregaId = destinatarioId;
    soltarEnvelope(destinatarioId);
    animarAgradecimento(destinatarioId);
    soltarConfete();
    callbacks.aoEntregar?.(destinatarioId);
  }

  function destacar(id) {
    destaque.id = id;
    destaque.intensidade = 1;
  }

  function limparDestaques() {
    destaque.id = null;
    for (const mb of mailboxes.values()) {
      mb.materialOriginal.emissive = new THREE.Color('#000000');
      mb.materialOriginal.emissiveIntensity = 0;
      mb.materialOriginal.color.set('#d1495b');
    }
  }

  function atualizar(dt) {
    tempo += dt;
    atualizarCamera(dt);

    // movimento do carrinho: percorre a rota fechada no sentido mais curto
    if (emViagem) {
      const alvo = ((parametroAlvo % 1) + 1) % 1;
      let delta = alvo - parametroRota;
      if (delta > 0.5) delta -= 1;
      if (delta < -0.5) delta += 1;
      const passo = dt * 0.055;
      if (Math.abs(delta) <= passo) {
        parametroRota = alvo;
        emViagem = false;
        const cb = callbackChegada;
        callbackChegada = null;
        cb?.();
      } else {
        parametroRota = ((parametroRota + Math.sign(delta) * passo) % 1 + 1) % 1;
      }
    }
    const pos = posNoCaminho(parametroRota);
    const prox = posNoCaminho(parametroRota + 0.004);
    carrinho.position.copy(pos);
    carrinho.position.y += Math.sin(tempo * 6) * 0.015;
    carrinho.lookAt(prox.x, carrinho.position.y, prox.z);
    for (const roda of rodas) roda.rotation.x += dt * 9;

    // bichinhos
    for (const mb of mailboxes.values()) {
      const b = mb.bichinho;
      const dados = b.userData;
      if (dados.faseAgradecimento > 0) {
        dados.faseAgradecimento = Math.max(0, dados.faseAgradecimento - dt * 0.75);
        const f = dados.faseAgradecimento;
        const salto = Math.sin(f * Math.PI) * 0.35;
        b.position.y = salto;
        b.rotation.z = Math.sin(tempo * 14) * 0.08 * f;
        dados.bracos.forEach((braco, i) => {
          braco.rotation.z = (i === 0 ? 1 : -1) * (0.4 + Math.sin(tempo * 12) * 0.5) * f;
        });
      } else {
        b.position.y = Math.sin(tempo * 1.8 + mb.t * 10) * 0.03;
        b.rotation.z = 0;
        dados.bracos.forEach((braco, i) => {
          braco.rotation.z = (i === 0 ? 1 : -1) * 0.28 + Math.sin(tempo * 2 + i) * 0.06;
        });
      }
    }

    // destaque de caixa focada
    for (const mb of mailboxes.values()) {
      const alvo = mb.id === destaque.id ? 1 : 0;
      mb.materialOriginal.emissive.set(alvo ? '#ffd166' : '#000000');
      mb.materialOriginal.emissiveIntensity = alvo ? 0.55 : 0;
    }

    // corações
    for (let i = coracoes.length - 1; i >= 0; i--) {
      const c = coracoes[i];
      c.vida += dt;
      c.mesh.position.y += dt * 0.7;
      c.mesh.scale.setScalar(0.5 * Math.max(0.2, 1 - c.vida * 0.4));
      c.mesh.rotation.z += dt * 1.2;
      if (c.vida > 2.2) {
        cena.remove(c.mesh);
        c.mesh.geometry.dispose();
        c.mesh.material.dispose();
        coracoes.splice(i, 1);
      }
    }

    // confetes
    for (let i = confetes.length - 1; i >= 0; i--) {
      const c = confetes[i];
      c.vida += dt;
      c.vel.y -= dt * 5.2;
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += dt * 5;
      c.mesh.rotation.z += dt * 3;
      if (c.vida > 2.6) {
        cena.remove(c.mesh);
        c.mesh.geometry.dispose();
        c.mesh.material.dispose();
        confetes.splice(i, 1);
      }
    }

    // flores balançam
    for (const f of flores) {
      f.mesh.rotation.z = Math.sin(tempo * 1.2 + f.fase) * 0.12;
    }
  }

  function girarCamera(dx, dy) {
    azimuteAlvo -= dx * 0.006;
    elevacaoAlvo = Math.max(0.32, Math.min(1.15, elevacaoAlvo + dy * 0.005));
  }

  function aproximarCamera(delta) {
    zoom = Math.max(0.55, Math.min(1.8, zoom + delta / DISTANCIA_BASE));
    distanciaAlvo = DISTANCIA_BASE * zoom * fatorVertical();
  }

  function focarCasa(id) {
    const mb = mailboxes.get(id);
    if (!mb) return;
    alvo.set(mb.pos.x, 1.2, mb.pos.z);
    zoom = 0.62;
    distanciaAlvo = DISTANCIA_BASE * zoom * fatorVertical();
  }

  function redimensionarPublico() { redimensionar(); }

  function dispose() {
    cena.traverse((o) => {
      if (o.isMesh) {
        o.geometry?.dispose?.();
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material?.dispose?.();
      }
    });
    renderer.dispose();
    renderer.domElement.remove();
  }

  definirQualidade(qualidade);
  redimensionar();
  parametroRota = 0.02;
  carrinho.position.copy(posNoCaminho(parametroRota));

  return {
    THREE,
    cena,
    camera,
    renderer,
    mailboxes,
    bichinhos,
    carrinho,
    curva,
    definirQualidade,
    definirMovimentoReduzido(v) { reduzido = !!v; },
    redimensionar: redimensionarPublico,
    atualizar,
    girarCamera,
    aproximarCamera,
    focarCasa,
    andarAte,
    carregarEnvelopes,
    registrarAgradecimento,
    soltarEnvelope,
    destacar,
    limparDestaques,
    parametroRotaAtual: () => parametroRota,
    dispose,
  };
}
