
/* ═════════════ Tema 2 · Reprodução e dispersão ═════════════ */
/** Folha palmada (figueira, bordo): cresce em +z a partir do pecíolo. lobos = [ângulo, comprimento]. */
function folhaPalmada(lobos, { fundo = .34, largura = 3.2, ponta = .8, serra = 0, nu = 72, nv = 7 } = {}) {
  const R = a => { let m = 0; for (const [b, l] of lobos) m = Math.max(m, l * Math.pow(Math.max(0, Math.cos(clamp((a - b) * largura, -1.57, 1.57))), ponta)); return (fundo + m * (1 - fundo)) * (1 + serra * Math.sin(a * 46)) * (1 - .75 * Math.pow(Math.abs(a) / Math.PI, 9)); };
  return grade(nu, nv, (u, v, o) => { const a = (u - .5) * TAU, q = R(a) * v; let n = 1; for (const [b] of lobos) n = Math.min(n, Math.abs(a - b)); o.set(Math.sin(a) * q, .1 * Math.min(n, .5) * v + .05 * Math.sin(a * 5) * v * v - .16 * v * v, .16 + Math.cos(a) * q); }, { vira: true });
}
const matFolhaT2 = o => organico({ side: THREE.DoubleSide, roughness: .46, clearcoat: .3, clearcoatRoughness: .35, luz: '#b4d84a', luzK: .9, cor: 'float x=abs(u.x-.5)*2.;float n=1.-smoothstep(0.,.14,abs(fract(u.y*13.-x*2.)-.5)*2.);C=mix(vec3(.07,.16,.03),vec3(.17,.29,.07),fbm(p*2.+vI*9.));C=mix(C,vec3(.32,.42,.16),max(1.-smoothstep(0.,.06,x),n*.3));', altura: '(1.-smoothstep(0.,.25,abs(fract(u.y*13.-abs(u.x-.5)*4.)-.5)*2.))*.01+fbm(p*14.)*.008', ...o });

/* ═════════════ Tema 2 · Vista 1 · Polinização especializada ═════════════ */
/** Flor de Ophrys speculum, frente em +z: sépalas listradas, labelo com espelho azul e coluna com polínias. */
function ophrys(pai, r, mats, esc = 1) {
  const g = new THREE.Group(); g.scale.setScalar(esc); pai.add(g); const add = poeEm(g);
  // Peças imóveis do mesmo material saem fundidas numa malha só.
  const sep = [petala(.66, .2, { cup: .32, dobra: .25, eixo: .48 }).applyMatrix4(matriz(V(0, .06, -.05), euler(.42, 0, 0), 1))], pet = [];
  for (const s of [1, -1]) { sep.push(petala(.68, .2, { cup: .12, dobra: .2, eixo: .5 }).applyMatrix4(matriz(V(s * .03, .02, -.06), euler(-.12, 0, s * -1.72), 1))); pet.push(petala(.27, .055, { cup: .2 }).applyMatrix4(matriz(V(s * .05, .06, .02), euler(.15, 0, s * -.85), 1))); }
  add(mergeGeometries(sep), mats.sep); add(mergeGeometries(pet), mats.pet);
  const larg = v => .37 * Math.pow(Math.sin(Math.PI * clamp(Math.pow(v, .82) * .97 + .015)), .55), P = (x, v, o) => { const w = larg(v); return o.set(x * w, .02 - v * .84, .1 + .2 * (1 - x * x) * Math.pow(Math.sin(Math.PI * clamp(v * .9 + .06)), .7) + .1 * v - .06 * Math.pow(Math.abs(x), 3)); };
  add(grade(22, 24, (u, v, o) => P(u * 2 - 1, v, o), { vira: true }), mats.lab);
  add(mergeGeometries([1, -1].map(s => esfera(.085, .19, .06, 0, 0, 0, 12, 9).applyMatrix4(matriz(V(s * .33, -.2, .1), euler(0, s * .4, s * .3), 1)))), mats.lobo);
  const L = [], o = V(); for (let i = 0; i < denso(330); i++) { const s = i % 2 ? 1 : -1, lado = i % 5 === 0; if (lado) { const a = r() * TAU; o.set(s * .33 + Math.cos(a) * .08, -.2 + Math.sin(a) * .18, .11); } else P(s * mix(.8, 1, r()), mix(.14, .99, Math.pow(r(), .75)), o); const d = V(s * mix(.5, 1.1, r()), -.35 - r() * .7, .35 + r() * .5); L.push({ m: matriz(o, rumo(d, r() * TAU), V(1, mix(.7, 1.5, r()), 1)), c: hex(['#6a2c12', '#8a431c', '#4a1c0c'][i % 3]) }); }
  g.add(repete(tubo([V(), V(.006, .05, 0), V(.022, .1, 0)], v => .0062 * (1 - v * .75), { lados: 3, seg: 3 }), mats.pelo, L));
  add(mergeGeometries([tubo([V(0, -.02, .02), V(0, .1, .1), V(0, .2, .2)], v => .062 + .014 * v, { lados: 12, seg: 10 }), esfera(.078, .1, .07, 0, .22, .2, 14, 10), esfera(.02, .05, .02, 0, .33, .2, 8, 6)]), mats.col);
  const pol = add(mats.polGeo, mats.pol); pol.position.set(0, .2, .265);
  return { g, pol, visc: V(0, .16, .3) };
}
VISTAS.push({
  tema: 2, id: 'polinizacao', aba: 'Polinização', titulo: 'Polinização especializada', cam: [.2, .12], alvo: [.35, 2.35, 0], tam: [8.6, 6], abre: 22, polar: .53, ao: .4,
  lead: 'A orquídea-espelho imita a fêmea de uma vespa. O macho pousa, tenta acasalar e sai com dois blocos de pólen colados à cabeça. No figo, a flor fica do lado de dentro, e a vespa entra por um furo.',
  observar: ['A vespa só leva as polínias quando a cabeça encosta na coluna. Se não houver contato, o pólen fica.', 'As polínias grudam em pé e se curvam para a frente durante o voo. Assim encontram o estigma da flor seguinte.', 'O brilho azul do labelo lembra as asas da fêmea em repouso.', 'O figo está cortado: as flores forram a parede interna. A vespa perde as asas ao passar pelo ostíolo.'],
  ciencia: ['<em>Ophrys speculum</em> é polinizada quase só por machos de <em>Dasyscolia ciliata</em>. O principal atrativo é o cheiro, que a cena não mostra.', 'Especializada não quer dizer exclusiva: outros insetos podem visitar a flor sem polinizar.', 'O tempo entre as visitas foi encurtado. A curvatura das polínias leva de segundos a minutos.', 'Cada espécie de figueira depende de uma ou poucas espécies de vespa-do-figo, que por sua vez só se reproduz ali.'],
  escala: 'As flores têm cerca de 2 cm e estão ampliadas. O figo foi reduzido à metade em relação a elas, e a vespa-do-figo, ampliada.',
  monta({ cena, r, le }) {
    ambiente(cena, { semente: 52, faixas: [[0, '#eef3e2'], [.22, '#d3dcae'], [.42, '#a9b26e'], [.53, '#7d8547'], [.64, '#47502a'], [1, '#17200e']], env: .74,
      manchas: [{ n: 54, y: [.22, .6], r: [34, 110], a: [.14, .45], cores: ['#3c5526', '#6d8038', '#b5b863', '#dfd9a0', '#8a7a3c'] }, { n: 90, y: [.2, .54], r: [7, 22], a: [.08, .36], disco: true, cores: ['#fdf9dc', '#efe9a8', '#ffe9c4', '#e2b7c8'] }],
      paineis: [{ az: 2.7, el: .7, w: 12, h: 9, k: 8, cor: '#fff2d6' }, { az: -1.2, el: .35, w: 4, h: 13, k: 5, cor: '#e6f2ff' }, { az: .9, el: .9, w: 8, h: 3, k: 3.2 }] });
    sol(cena, { de: V(-4.4, 7.5, -2.6), cor: '#fff0cf', k: 3.5, raio: 6.2, centro: V(.3, 2.2, 0) }); contra(cena, V(4, 4, 7), '#e2ecff', 1.05);
    const add = poeEm(cena), alt = (x, z) => (fbm(x * .5 + 3, z * .5 + 5) - .5) * .9 - .012 * (x * x + z * z);
    add(terreno(26, 22, alt, { cz: -3 }), organico({ roughness: .95, cor: 'float n=fbm(p*1.5);C=mix(vec3(.1,.07,.035),vec3(.24,.18,.09),n);C=mix(C,vec3(.13,.16,.045),smoothstep(.45,.65,fbm(p*.8+4.))*.7);C*=mix(.75,1.2,h31(floor(p*40.)));', altura: 'fbm(p*9.)*.06' }), cena, false);
    pedras(cena, r, { n: 26, area: [11, 7], centro: [0, -1], tam: [.08, .42], alt, cores: ['#b9ac93', '#cfc4ab', '#9a8d77'], mat: matPedra() });
    capim(cena, r, { n: denso(740), area: [12, 7.5], centro: [.2, -1.4], alt, h: [.35, 1.15], cores: ['#7f9a38', '#a8a84c', '#5c7a2c', '#c2b463'] });

    /* Orquídeas */
    const polGeo = mergeGeometries([1, -1].flatMap(s => [esfera(.024, .052, .026, s * .034, .055, 0, 9, 8), tubo([V(s * .034, .02, 0), V(s * .03, -.02, .012), V(s * .026, -.042, .03)], .007, { lados: 5, seg: 4 }), esfera(.013, .009, .013, s * .026, -.044, .032, 7, 5)]));
    const mats = {
      sep: organico({ side: THREE.DoubleSide, roughness: .48, clearcoat: .2, luz: '#d2e27a', luzK: .85, cor: 'float x=abs(u.x-.5)*2.;float s=smoothstep(.2,.08,abs(x-.42))+smoothstep(.1,.02,x);C=mix(vec3(.34,.42,.16),vec3(.52,.56,.27),fbm(p*5.));C=mix(C,vec3(.25,.07,.06),clamp(s,0.,1.)*smoothstep(1.,.35,u.y)*.75);', altura: 'fbm(p*22.)*.004' }),
      pet: organico({ side: THREE.DoubleSide, roughness: .6, sheen: .6, sheenColor: hex('#a05a48'), color: '#4a1712', luz: '#a03a20', luzK: .5 }),
      lab: organico({ side: THREE.DoubleSide, roughness: .55, clearcoat: .9, clearcoatRoughness: .12, iridescence: .7, iridescenceIOR: 1.6, iridescenceThicknessRange: [260, 420], luz: '#8a4a20', luzK: .25,
        cor: 'vec2 q=vec2(p.x/.215,(p.y+.4)/.29);float d=length(q)+(vn(p*22.)-.5)*.1;C=mix(vec3(.16,.27,.62),vec3(.3,.47,.82),smoothstep(.2,-.6,q.y+q.x*.4));C=mix(C,vec3(.62,.5,.1),smoothstep(.88,1.,d));C=mix(C,vec3(.2,.055,.02)*mix(.6,1.4,vn(p*50.)),smoothstep(1.08,1.2,d));', rug: 'vec2 q=vec2(p.x/.215,(p.y+.4)/.29);R=mix(.14,.85,smoothstep(.85,1.15,length(q)));', altura: 'smoothstep(.95,1.2,length(vec2(p.x/.215,(p.y+.4)/.29)))*vn(p*60.)*.012' }),
      lobo: organico({ roughness: .8, color: '#5a230f', sheen: .8, sheenColor: hex('#b0683a'), altura: 'vn(p*60.)*.01' }), pelo: organico({ roughness: .6, luz: '#d07a3a', luzK: .7 }),
      col: organico({ roughness: .4, clearcoat: .3, luz: '#e6e68a', luzK: .7, cor: 'C=mix(vec3(.5,.52,.16),vec3(.66,.62,.3),fbm(p*9.));C=mix(C,vec3(.16,.07,.03),smoothstep(.055,.02,length(vec2(p.x,(p.y-.1)*.9)))*step(.1,p.z));' }),
      pol: organico({ roughness: .5, clearcoat: .4, luz: '#ffd84a', luzK: .6, cor: 'C=mix(vec3(.86,.62,.08),vec3(.96,.8,.24),vn(p*70.));', altura: 'vn(p*130.)*.004' }), polGeo };
    const matHaste = organico({ roughness: .5, clearcoat: .25, luz: '#c0dc6a', luzK: .8, cor: 'C=mix(vec3(.17,.27,.07),vec3(.32,.4,.14),fbm(p*3.));', altura: 'fbm(p*22.)*.006' }), matF = matFolhaT2();
    const planta = (x, z, h, giro, alturas) => {
      const g = new THREE.Group(); g.position.set(x, alt(x, z) - .05, z); cena.add(g); const c = new THREE.CatmullRomCurve3([V(0, 0, 0), V(.06, h * .33, .02), V(-.05, h * .68, .01), V(.03, h, .05)]);
      add(tubo(c.points, v => mix(.075, .035, v), { lados: 10, seg: 30 }), matHaste, g);
      add(mergeGeometries(Array.from({ length: 6 }, (_, i) => lamina({ L: mix(1.25, .7, i / 5), W: .24, arco: .3, dobra: .3, nu: 8, nv: 18 }).applyMatrix4(matriz(V(0, .04 + i * .09, 0), euler(mix(-.28, -1.05, i / 5), i * 2.4 + giro, 0, 'YXZ'), 1)))), matF, g);
      return alturas.map(([t, a, e]) => { const p = c.getPointAt(t), f = new THREE.Group(); f.position.copy(p); f.rotation.y = a; g.add(f); add(tubo([V(0, -.12, 0), V(0, -.02, .14), V(0, .05, .3)], v => .035 + .025 * v, { lados: 8, seg: 8 }), matHaste, f); const b = add(petala(.62 * e, .13, { cup: .25 }), mats.sep, f); b.rotation.x = .25; b.position.set(0, -.14, -.04); const fl = ophrys(f, r, mats, e); fl.g.position.set(0, .06, .34); return fl; });
    };
    const [A] = planta(-1.75, .35, 3.55, .5, [[.95, .3, 1.42], [.6, -.75, 1.12]]), [B] = planta(.35, -.55, 2.95, 1.9, [[.95, -.1, 1.36], [.55, .95, 1.05]]);

    /* Figo em corte, pendurado */
    const H = 1.75, RS = curva([[0, .1], [.1, .2], [.3, .42], [.55, .66], [.75, .7], [.9, .5], [.97, .26], [1, .13]]), sic = new THREE.Group(); sic.position.set(3.05, 3.98, .35); sic.scale.setScalar(1.18); sic.rotation.y = .12; cena.add(sic);
    const a0 = .86, a1 = TAU - .72, PE = (a, t, o) => { const q = RS(t); return o.set(Math.sin(a) * q, -H * t, Math.cos(a) * q); }, PI = (a, v, o) => { const t = mix(.24, .925, v), q = Math.max(.05, (RS(t) - .15) * Math.pow(Math.sin(Math.PI * clamp(v * .93 + .035)), .3)); return o.set(Math.sin(a) * q, -H * t, Math.cos(a) * q); }, w1 = V();
    add(grade(64, 40, (u, v, o) => PE(mix(a0, a1, u), v, o), { vira: true }), organico({ roughness: .5, clearcoat: .35, clearcoatRoughness: .35, luz: '#b06a60', luzK: .4, sheen: .4, sheenColor: hex('#c9b8d8'), cor: 'float k=1.-smoothstep(0.,.35,abs(fract(u.x*20.)-.5)*2.);C=mix(vec3(.2,.27,.07),vec3(.2,.07,.13),smoothstep(-.3,-1.2,p.y+fbm(p*3.)*.7));C*=mix(.82,1.12,fbm(p*9.));C=mix(C,C*1.5+.03,k*.35);', altura: 'fbm(p*16.)*.012' }), sic);
    add(grade(56, 34, (u, v, o) => PI(mix(a0, a1, u), v, o)), organico({ side: THREE.DoubleSide, roughness: .55, luz: '#ff9a8a', luzK: .7, cor: 'C=mix(vec3(.5,.13,.12),vec3(.72,.34,.27),fbm(p*6.));', altura: 'fbm(p*20.)*.02' }), sic, false);
    add(mergeGeometries([a0, a1].map((a, k) => grade(6, 40, (u, v, o) => { PE(a, v, o); o.lerp(PI(a, clamp((v - .24) / .685), w1), u); }, { vira: k === 1 }))), organico({ side: THREE.DoubleSide, roughness: .42, clearcoat: .4, luz: '#ffe0c0', luzK: .5, cor: 'C=mix(vec3(.78,.74,.5),vec3(.86,.6,.48),smoothstep(.2,1.,u.x));C=mix(vec3(.3,.34,.12),C,smoothstep(0.,.1,u.x));C*=mix(.88,1.08,vn(p*50.));', altura: 'vn(p*60.)*.004' }), sic);
    const flo = []; for (let i = 0; i < denso(500); i++) { const a = mix(a0 + .03, a1 - .03, r()), v = mix(.04, .93, r()), o = PI(a, v, V()), c = V(0, -H * mix(.45, .75, v), 0); flo.push({ m: matriz(o, rumo(c.sub(o).normalize().add(V((r() - .5) * .5, (r() - .5) * .5, (r() - .5) * .5))), V(1, mix(.7, 1.25, r()), 1)), c: rgb(1, mix(.75, 1, r()), mix(.75, 1, r())) }); }
    sic.add(repete(mergeGeometries([tubo([V(0, -.02, 0), V(.004, .06, 0), V(.012, .1, 0)], v => .012 + .012 * v, { lados: 4, seg: 3 }), esfera(.026, .034, .026, .014, .125, 0, 6, 4), tubo([V(.014, .15, 0), V(.022, .19, 0), V(.04, .215, 0)], .005, { lados: 3, seg: 3 })]), organico({ roughness: .42, clearcoat: .5, luz: '#ffb0a0', luzK: .9, cor: 'C*=mix(vec3(.88,.62,.5),vec3(.8,.24,.24),smoothstep(.05,.14,p.y));C=mix(C,vec3(.95,.86,.62),smoothstep(.155,.18,p.y));' }), flo));
    const bra = []; for (let k = 0; k < 3; k++) for (let i = 0; i < 9; i++) { const a = (i + k * .5) / 9 * TAU, q = .15 - k * .03; bra.push({ m: matriz(V(Math.sin(a) * q, -H * (1.005 - k * .035), Math.cos(a) * q), rumo(V(-Math.sin(a) * .8, k ? .5 : -.45, -Math.cos(a) * .8), a), 1) }); }
    sic.add(repete(petala(.13, .05, { nu: 3, nv: 5, cup: .1 }), organico({ side: THREE.DoubleSide, roughness: .6, color: '#7a5a34' }), bra));
    const casca = organico({ roughness: .85, cor: 'C=mix(vec3(.2,.17,.13),vec3(.42,.38,.31),fbm(p*vec3(5.,12.,12.)));', altura: 'fbm(p*vec3(9.,20.,20.))*.03' });
    add(tubo([V(1.9, 4.55, -.5), V(3.0, 4.38, .1), V(4.4, 4.5, .1), V(6.5, 5.1, -.4)], v => mix(.06, .17, v), { lados: 12, seg: 40 }), casca); add(tubo([V(3.04, 4.36, .14), V(3.06, 4.16, .3), V(3.05, 3.9, .35)], v => .07 + .05 * v, { lados: 10, seg: 10 }), matHaste);
    const fgeo = folhaPalmada([[0, 1], [.85, .82], [-.85, .82], [1.75, .5], [-1.75, .5]], { largura: 2.4, fundo: .42, ponta: .7 }), fL = [[2.0, 4.6, -.4, -2.2, .5, 1.05], [2.45, 4.5, -.3, 2.9, .1, 1.2], [3.7, 4.5, 0, .5, .75, 1.0], [4.3, 4.55, .1, -.6, .4, 1.25], [4.9, 4.7, 0, 1.6, .5, 1.2]];
    cena.add(repete(fgeo, matFolhaT2({ cor: 'vec2 q=p.xz-vec2(0.,.16);float a=atan(q.x,q.y),l=length(q);float n=0.;for(int i=-2;i<=2;i++){float d=abs(a-float(i)*.86)*l;n=max(n,1.-smoothstep(.006,.022,d));}n=max(n,(1.-smoothstep(0.,.1,abs(fract(l*9.-abs(fract(a/.86+.5)-.5)*5.)-.5)*2.))*.4);C=mix(vec3(.08,.18,.035),vec3(.18,.3,.08),fbm(p*2.+vI*9.));C=mix(C,vec3(.42,.5,.22),n*.7);', altura: 'fbm(p*12.)*.02' }), fL.map(([x, y, z, g, q, s]) => ({ m: matriz(V(x, y, z), euler(q, g, 0, 'YXZ'), s) }))));

    /* Insetos */
    const vp = vespa({ corpo: '#1c130c', listra: '#7a5a20', pelo: '#b5722c', pelos: denso(190), esc: .5 }); cena.add(vp);
    const polV = new THREE.Mesh(polGeo, mats.pol); polV.scale.setScalar(2.6); polV.visible = false; const pivP = new THREE.Group(); pivP.position.set(0, .1, .62); polV.position.set(0, .1, 0); pivP.add(polV); vp.userData.corpo.add(pivP);
    const vf = vespa({ corpo: '#20130a', listra: '#4a3216', pelos: 0, esc: .15, fina: true }); vf.traverse(o => { o.castShadow = false; }); sic.add(vf); // milimétrica: a sombra não se vê
    cena.updateMatrixWorld(true);
    cena.traverse(o => { if (o.material === mats.pol || o.material === mats.pet) o.castShadow = false; }); // peças de milímetros: a sombra não se vê
    const rotaF = new THREE.CatmullRomCurve3([V(-1.0, -2.5, 1.3), V(-.3, -2.45, .5), V(0, -2.05, .05), V(0, -1.74, 0), V(0, -1.5, .02), V(-.1, -1.3, .0), V(-.3, -1.05, -.12), V(-.24, -.8, -.2), V(.05, -.72, -.28), V(.26, -.9, -.24), V(.2, -1.12, -.2)], false, 'centripetal');
    // Pouso no labelo: cabeça voltada para a coluna, dorso para fora.
    const pouso = f => { const q = f.g.getWorldQuaternion(new THREE.Quaternion()).multiply(base(V(0, 1, .2), V(0, -.2, 1))); return { em: (k, o) => f.g.localToWorld(o.set(0, -.3 + k, .5)), q, fora: f.g.localToWorld(V(.2, .5, 2.2)) }; }, pA = pouso(A), pB = pouso(B);
    const ESTADOS = { ronda: 'procurando', voaA: 'indo à primeira flor', pousaA: 'no labelo', voaB: 'indo à segunda flor', pousaB: 'entregando o pólen' };
    const S = { e: 'ronda', t: 0, tem: false, visitas: 0, contatos: 0, polinizada: 0, curva: 0, figo: 0, figos: 0 }, pv = V(), pw = V(), cab = V(), alvoP = V(), qA = new THREE.Quaternion(), de = V(), qd = new THREE.Quaternion();
    const ronda = (t, o) => o.set(-.6 + 1.5 * Math.sin(t * .8), 4.35 + .22 * Math.sin(t * 1.9), 1.0 + .7 * Math.cos(t * .8));
    const vai = e => { S.e = e; S.t = 0; de.copy(vp.position); qd.copy(vp.quaternion); };
    const chama = () => { S.tem = false; S.curva = 0; polV.visible = false; A.pol.visible = true; vai('voaA'); }, figo = () => { S.figo = 0; vf.userData.asas.forEach(a => { a.visible = true; }); };
    const bez = (a, c, b, k, o) => o.copy(a).multiplyScalar((1 - k) * (1 - k)).addScaledVector(c, 2 * (1 - k) * k).addScaledVector(b, k * k);
    ronda(0, vp.position);
    return {
      rotulos: [['Polínias', () => polV.visible ? polV.getWorldPosition(pw).clone() : A.g.localToWorld(V(0, .25, .27))], ['Labelo com espelho', () => A.g.localToWorld(V(.05, -.5, .3))], ['Sépala', () => A.g.localToWorld(V(-.5, .05, 0))], ['Flores internas', () => sic.localToWorld(V(-.38, -1.0, -.1))], ['Ostíolo', () => sic.localToWorld(V(0, -H, .1))]],
      leituras: [['est', 'Vespa macho'], ['pol', 'Polínias'], ['fig', 'Vespa-do-figo']],
      controles: [{ tipo: 'linha', itens: [{ id: 'chama', texto: 'Chamar a vespa', principal: true, acao: chama }, { id: 'figo', texto: 'Entrar no figo', acao: figo }] }],
      depura: () => ({ estado: S.e, tem: S.tem, visitas: S.visitas, contatos: S.contatos, polinizada: S.polinizada, figo: +S.figo.toFixed(2), figos: S.figos }),
      tick(t, dt) {
        S.t += dt; let voa = 1;
        const viaja = (P, dur, prox) => { const k = sstep(0, 1, S.t / dur); P.em(-.16, alvoP); bez(de, P.fora, alvoP, k, vp.position); pw.copy(P.fora).lerp(alvoP, k).sub(vp.position); if (k < .7 && pw.lengthSq() > 1e-4) qA.copy(base(pw, Y)); else qA.copy(P.q); vp.quaternion.slerp(qA, 1 - Math.exp(-dt * 6)); if (S.t >= dur) vai(prox); };
        const monta = (P, dur) => { const k = sstep(0, .9, S.t) - sstep(dur - .4, dur, S.t); P.em(mix(-.16, .06, k) + (CALMO ? 0 : .025 * Math.sin(S.t * 7) * k), vp.position); vp.quaternion.slerp(P.q, 1 - Math.exp(-dt * 9)); voa = 0; vp.userData.anda(S.t * 6, .35); };
        if (S.e === 'ronda') { const a = CALMO ? S.t * .35 : S.t; ronda(a, pv); ronda(a + .06, pw); vp.position.lerp(pv, 1 - Math.exp(-dt * 3)); qA.copy(base(pw.sub(pv), Y)); vp.quaternion.slerp(qA, 1 - Math.exp(-dt * 4)); }
        else if (S.e === 'voaA') viaja(pA, 2.2, 'pousaA');
        else if (S.e === 'pousaA') { monta(pA, 3); vp.updateMatrixWorld(true); // o gatilho é a distância real entre a cabeça e os viscídios
          if (!S.tem && vp.localToWorld(cab.set(0, .1, .62)).distanceTo(A.g.localToWorld(pv.copy(A.visc))) < .24) { S.tem = true; S.contatos++; A.pol.visible = false; polV.visible = true; } if (S.t >= 3) { S.visitas++; vai('voaB'); } }
        else if (S.e === 'voaB') viaja(pB, 3, 'pousaB');
        else if (S.e === 'pousaB') { monta(pB, 2.6); if (S.t > 1.6 && S.tem) { S.tem = false; S.polinizada++; polV.visible = false; } if (S.t >= 2.6) { S.visitas++; vai('ronda'); } }
        if (S.tem) S.curva = Math.min(1, S.curva + dt / 2.6); pivP.rotation.x = mix(.1, 1.35, sstep(0, 1, S.curva));
        vp.userData.bate(CALMO ? 0 : t * 70, voa * .75); if (voa) vp.userData.anda(0, .2);
        if (S.figo < 1) { S.figo = Math.min(1, S.figo + dt / 9); if (S.figo >= 1) S.figos++; }
        const kf = clamp(S.figo * .995), noAr = kf < .3; rotaF.getPointAt(kf, vf.position); rotaF.getTangentAt(kf, pv); vf.quaternion.slerp(base(pv, noAr ? V(0, 1, .4) : V(0, .4, 1)), 1 - Math.exp(-dt * 8)); vf.userData.bate(CALMO ? 0 : t * 90, noAr ? .8 : 0); vf.userData.anda(noAr ? 0 : S.figo * 160, S.figo < 1 ? 1 : .1); if (!noAr) vf.userData.asas.forEach(a => { a.visible = false; });
        le('est', ESTADOS[S.e]); le('pol', S.tem ? 'na cabeça da vespa' : S.e === 'pousaB' && S.polinizada ? 'no estigma da outra flor' : A.pol.visible ? 'na primeira flor' : 'entregues'); le('fig', noAr ? 'chegando ao ostíolo' : S.figo < .45 ? 'atravessando, sem asas' : 'pondo ovos nas flores');
      },
    };
  },
});

/* ═════════════ Tema 2 · Vista 2 · Fruto explosivo ═════════════ */
VISTAS.push({
  tema: 2, id: 'explosiva', aba: 'Fruto explosivo', titulo: 'Fruto explosivo', cam: [.16, .2], alvo: [.75, 1.35, 0], tam: [9.6, 5.4], abre: 18, polar: .52, ao: .4,
  lead: 'A cápsula madura da beijo-de-moça é uma mola armada. Basta um toque: as cinco valvas se enrolam e lançam as sementes. Dali em diante, o alcance depende da velocidade, do ar e do vento.',
  observar: ['A linha clara é a parábola sem ar. A laranja é a mesma semente, com arrasto.', 'Aumente o arrasto: a curva laranja encurta e cai mais em pé. A clara não muda.', 'Dobre a velocidade: sem ar o alcance quase quadruplica. Com ar, cresce bem menos.', 'As valvas se enrolam para dentro e continuam presas ao pedúnculo.'],
  ciencia: ['Em <em>Impatiens</em>, a energia vem da pressão da água nas células das valvas. Outros frutos, como os da mamona, explodem ao secar.', 'Escala didática de velocidade: a cena roda cerca de quatro vezes mais devagar. As distâncias em metros são as do cálculo.', 'O arrasto cresce com o quadrado da velocidade. O coeficiente é um valor escolhido, não medido.', 'O número de sementes, 42, é maior que o de uma cápsula real, que costuma ter menos de 20.'],
  escala: 'Uma unidade do chão equivale a 25 cm. A cápsula, de 2 cm, e as sementes foram ampliadas para aparecer.',
  monta({ cena, r, le }) {
    ambiente(cena, { semente: 61, faixas: [[0, '#eaf0dc'], [.24, '#c4d4a4'], [.44, '#869c62'], [.55, '#55693a'], [.66, '#2f3d20'], [1, '#10170b']], env: .74,
      manchas: [{ n: 60, y: [.22, .6], r: [34, 110], a: [.15, .45], cores: ['#2b4620', '#547436', '#a3ba68', '#d3dca8'] }, { n: 100, y: [.2, .54], r: [7, 24], a: [.08, .36], disco: true, cores: ['#fbfbdf', '#e4eeb4', '#fff0d2', '#f3c9da'] }],
      paineis: [{ az: 2.6, el: .7, w: 12, h: 9, k: 8.5, cor: '#fff4dc' }, { az: -1.2, el: .35, w: 4, h: 13, k: 5, cor: '#e8f4ff' }, { az: .9, el: .9, w: 8, h: 3, k: 3.2 }] });
    sol(cena, { de: V(-4.5, 8, -1.5), cor: '#fff1d2', k: 3.7, raio: 6.6, centro: V(.7, 1, 0) }); contra(cena, V(4, 4, 7), '#e0ebff', .95);
    const add = poeEm(cena), alt = (x, z) => (fbm(x * .5 + 2, z * .5 + 7) - .5) * .26 - .006 * z * z * (z < 0 ? 1 : .3), U = 4, K = .24;
    add(terreno(30, 20, alt, { cx: 1, cz: -3 }), organico({ roughness: .94, cor: 'float n=fbm(p*1.7);C=mix(vec3(.07,.05,.028),vec3(.2,.145,.08),n);C=mix(C,vec3(.1,.14,.04),smoothstep(.5,.68,fbm(p*.9+4.))*.75);C*=mix(.75,1.25,h31(floor(p*46.)));', altura: 'fbm(p*8.)*.07+vn(p*40.)*.01' }), cena, false);
    musgo(cena, r, { raio: 5.6, n: denso(620), alt, cores: ['#5c7a2a', '#7d9a3a', '#48662a', '#a2ac4c'], nf: 13, fora: (x, z) => z > 2.6 || fbm(x * .9 + 2, z * .9) < .46 });
    pedras(cena, r, { n: 22, area: [13, 7], centro: [1, -1], tam: [.07, .34], alt, cores: ['#8f8875', '#a89f88', '#6f6a5a'], mat: matPedra() });
    capim(cena, r, { n: denso(420), area: [15, 4], centro: [1, -4], alt, h: [.5, 1.5] });

    /* Planta: caule suculento, folhas serrilhadas, flor e cápsulas */
    const PX = -2.5, C0 = V(PX + .28, 1.62, .3), matC = organico({ roughness: .36, clearcoat: .5, clearcoatRoughness: .25, luz: '#e8a070', luzK: .8, cor: 'C=mix(vec3(.3,.36,.12),vec3(.46,.17,.13),smoothstep(.3,.7,fbm(p*vec3(3.,1.2,3.))));', altura: 'fbm(p*vec3(20.,5.,20.))*.008' });
    const caule = new THREE.CatmullRomCurve3([V(PX, -.1, 0), V(PX - .08, .9, .02), V(PX + .06, 1.9, 0), V(PX - .05, 2.9, -.05), V(PX, 3.5, -.1)]);
    add(tubo(caule.points, v => mix(.13, .045, v) * (1 + .18 * Math.pow(Math.abs(Math.sin(v * 12)), 14)), { lados: 14, seg: 60 }), matC);
    const fo = []; for (let i = 0; i < 15; i++) { const t = mix(.3, .99, i / 14), p = caule.getPointAt(t), a = i * GOLD + 2.2; if (Math.abs(Math.atan2(Math.sin(a - .75), Math.cos(a - .75))) < .5 && t < .75) continue; fo.push({ m: matriz(p, euler(mix(.15, -.55, t), a, 0, 'YXZ'), V(1, 1, 1).multiplyScalar(mix(1.15, .62, t))) }); }
    cena.add(repete(mergeGeometries([lamina({ L: 1.35, W: .3, arco: .3, dobra: .22, onda: .02, nu: 14, nv: 30, perfil: v => Math.pow(Math.sin(Math.PI * Math.pow(v, .72)), .85) * (1 + .07 * Math.sin(v * 120)) }).translate(0, .02, .25), tubo([V(), V(0, .03, .14), V(0, .02, .3)], .022, { lados: 6, seg: 6 })]), matFolhaT2(), fo));
    const flor = new THREE.Group(); flor.position.set(PX + .5, 2.95, .42); flor.rotation.set(-.1, .5, .1); cena.add(flor); add(tubo([V(-.5, -.1, -.45), V(-.25, .12, -.2), V(0, .06, -.02)], .018, { lados: 6, seg: 12 }), matC, flor);
    const mP = organico({ side: THREE.DoubleSide, roughness: .45, sheen: .5, sheenColor: hex('#ffd0e4'), luz: '#ff7ab0', luzK: 1, cor: 'float k=1.-smoothstep(0.,.25,abs(fract(u.x*11.)-.5)*2.);C=mix(vec3(.88,.62,.72),vec3(.78,.16,.4),smoothstep(0.,.75,u.y));C=mix(C,vec3(.6,.06,.26),k*.3);', altura: 'fbm(p*12.)*.01' });
    [[0, .42, .27], [2.2, .5, .25], [-2.2, .5, .25], [2.85, .56, .24], [-2.85, .56, .24]].forEach(([a, L, W], i) => { const q = add(petala(L, W, { eixo: .62, cup: .1, onda: .025 }), mP, flor); q.rotation.set(i ? -.1 : .3, 0, a); }); add(tubo([V(0, 0, -.02), V(0, -.12, -.3), V(.02, -.4, -.42), V(.02, -.6, -.3)], v => .05 * (1 - v * .85), { lados: 8, seg: 16 }), mP, flor);

    /* Cápsula de cinco valvas: perfil fechado contínuo até o enrolamento */
    const Lc = .92, Rc = v => .012 + .185 * Math.pow(Math.sin(Math.PI * clamp(Math.pow(v, 1.25) * .97 + .02)), .8), NV = 26, NU = 8, eixo = new THREE.Group(); eixo.position.copy(C0); eixo.rotation.z = -.16; cena.add(eixo);
    const geoV = grade(NU, NV, () => V()), matV = organico({ side: THREE.DoubleSide, roughness: .4, clearcoat: .4, clearcoatRoughness: .3, luz: '#d6ec7a', luzK: .9, cor: 'float x=abs(u.x-.5)*2.;C=mix(vec3(.3,.42,.12),vec3(.52,.6,.24),fbm(p*5.));C=mix(C,vec3(.62,.66,.32),1.-smoothstep(0.,.1,x));C=mix(C,vec3(.16,.22,.06),smoothstep(.86,1.,x));', altura: 'fbm(p*24.)*.008' }), cap = [];
    for (let k = 0; k < 5; k++) cap.push({ m: matriz(V(), euler(0, k * TAU / 5, 0), 1) }); eixo.add(repete(geoV, matV, cap));
    const dobra = k => { const p = geoV.attributes.position, da = Math.PI / 5; let R = Rc(0), y = 0; for (let j = 0, n = 0; j <= NV; j++) { const v = j / NV, rr = Rc(v), dr = Rc(Math.min(1, v + 1 / NV)) - rr, ds = Math.hypot(dr, Lc / NV), f = mix(Math.atan2(dr, Lc / NV), 1.25 - v * 9.4, k), nx = Math.cos(f), ny = -Math.sin(f);
      for (let i = 0; i <= NU; i++, n++) { const a = (i / NU - .5) * 2 * da, q = (Math.cos(a) - 1) * rr; p.setXYZ(n, Math.sin(a) * rr, y + ny * q, R + nx * q); } R += Math.sin(f) * ds; y += Math.cos(f) * ds; } p.needsUpdate = true; normais(geoV, 0); };
    dobra(0); add(tubo([V(PX + .02, 1.95, 0), V(PX + .1, 1.62, .18), V(PX + .2, 1.5, .28), C0.clone().add(V(0, .01, 0))], .026, { lados: 7, seg: 16 }), matC);
    for (const [x, y, z, g] of [[-.35, 2.35, .3, 2.7], [.3, 2.42, -.35, 2.95]]) { const q = add(revol([[0, .012], [.2, .08], [.5, .15], [.72, .12], [.86, .01]], 12, 14), matV); q.position.set(PX + x, y, z); q.rotation.z = g; add(tubo([V(PX, y + .35, 0), V(PX + x * .6, y + .3, z * .6), V(PX + x, y, z)], .02, { lados: 6, seg: 10 }), matC); }

    /* Balística em metros; a cena multiplica por U e corre em câmera lenta K */
    const N = 42, h = 1 / 240, g = 9.8, sorteio = rngOf(77), disp = Array.from({ length: N }, (_, i) => i ? { az: i * GOLD, el: mix(.45, 1.2, sorteio()), s: mix(.72, 1.04, sorteio()), z: sorteio() } : { az: Math.PI / 2, el: .86, s: 1, z: .5 });
    let vel = 3.2, arr = .25, vento = 0, ideal = 0, previsto = 0, guia = 0; const S = { ab: 0, tiros: 0, resto: 0, medido: 0, est: [] };
    const nasce = d => { const c = Math.cos(d.el) * d.s * vel, p = eixo.localToWorld(V(0, mix(.2, .75, d.z), 0)); return { x: p.x / U, y: p.y / U, z: p.z / U, vx: Math.sin(d.az) * c, vy: Math.sin(d.el) * d.s * vel, vz: Math.cos(d.az) * c, x0: p.x / U, z0: p.z / U, no: false, para: false, d: 0 }; };
    const passoS = e => { const a = e.vx - vento, m = Math.hypot(a, e.vy, e.vz) * arr; e.vx -= a * m * h; e.vy -= (g + e.vy * m) * h; e.vz -= e.vz * m * h; e.x += e.vx * h; e.y += e.vy * h; e.z += e.vz * h; const c = alt(e.x * U, e.z * U) / U + .012; if (e.y > c || e.vy > 0) return; e.y = c; if (!e.no) { e.no = true; e.d = Math.hypot(e.x - e.x0, e.z - e.z0); } if (e.vy < -.5) { e.vy *= -.34; e.vx *= .55; e.vz *= .55; } else e.para = true; };
    const pontos = (cor, n, q) => { const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: hex(cor) }), n); m.frustumCulled = false; m.userData.q = q; cena.add(m); return m; }, NP = 56, cI = pontos('#fff3cf', NP, .024), cA = pontos('#ff8a4a', NP, .03), M = new THREE.Matrix4(), eq = V(), pv = V(), q0 = new THREE.Quaternion();
    const traca = () => {
      cena.updateMatrixWorld(true); const a = nasce(disp[0]), x0 = a.x, y0 = a.y, T = (a.vy + Math.sqrt(a.vy ** 2 + 2 * g * Math.max(.01, y0 - alt(0, 0) / U))) / g;
      // Parábola ideal como curva de Bézier quadrática: P1 fica na tangente inicial, a meio tempo de voo.
      const P0 = V(x0, y0, a.z), P1 = V(x0 + a.vx * T / 2, y0 + a.vy * T / 2, a.z), P2 = V(x0 + a.vx * T, y0 + a.vy * T - g * T * T / 2, a.z);
      for (let i = 0; i < NP; i++) { const k = i / (NP - 1); pv.copy(P0).multiplyScalar((1 - k) ** 2).addScaledVector(P1, 2 * k * (1 - k)).addScaledVector(P2, k * k).multiplyScalar(U); cI.setMatrixAt(i, M.compose(pv, q0, eq.setScalar(cI.userData.q))); } cI.instanceMatrix.needsUpdate = true; ideal = a.vx * T;
      const tr = []; let n = 0; while (!a.no && n++ < 4000) { passoS(a); tr.push([a.x, a.y, a.z]); } guia = a.x - x0; for (let i = 0; i < NP; i++) { const p = tr[Math.round(i / (NP - 1) * (tr.length - 1))]; cA.setMatrixAt(i, M.compose(pv.set(...p).multiplyScalar(U), q0, eq.setScalar(cA.userData.q))); } cA.instanceMatrix.needsUpdate = true;
      previsto = disp.reduce((s, d) => { const e = nasce(d); let m = 0; while (!e.no && m++ < 4000) passoS(e); return s + e.d; }, 0) / N; le('alc', num(previsto, 2) + ' m'); le('ide', num(ideal, 2) + ' m'); le('gui', num(guia, 2) + ' m');
    };
    const sem = new THREE.InstancedMesh(esfera(.062, .078, .055, 0, 0, 0, 10, 8), organico({ roughness: .42, clearcoat: .4, cor: 'C=mix(vec3(.13,.07,.035),vec3(.33,.2,.1),vn(p*38.+vI*30.));', altura: 'vn(p*60.)*.008' }), N); sem.castShadow = true; sem.frustumCulled = false; sem.count = 0; cena.add(sem);
    const dispara = () => { S.ab = 1e-3; S.tiros++; S.resto = 0; S.medido = 0; S.est = disp.map(nasce); }, arma = () => { S.ab = 0; S.est = []; dobra(0); }, muda = f => v => { f(v); traca(); };
    return {
      rotulos: [['Valvas enroladas', () => S.ab > .5 ? eixo.localToWorld(V(-.25, .25, .1)) : V(0, -99, 0)], ['Cápsula armada', () => S.ab > .5 ? V(0, -99, 0) : eixo.localToWorld(V(0, .6, .15))], ['Sem ar', () => { cI.getMatrixAt(26, M); return V().setFromMatrixPosition(M); }], ['Com arrasto', () => { cA.getMatrixAt(40, M); return V().setFromMatrixPosition(M); }]],
      leituras: [['ide', 'Sem ar'], ['gui', 'Mesma semente, com ar'], ['alc', 'Média das 42'], ['vo', 'Em voo']],
      controles: [{ tipo: 'linha', itens: [{ id: 'dispara', texto: 'Tocar a cápsula', principal: true, acao: dispara }, { id: 'arma', texto: 'Nova cápsula', acao: arma }] },
        { tipo: 'faixa', id: 'vel', texto: 'Velocidade', min: 1.5, max: 4.5, passo: .1, valor: 3.2, formato: v => num(v) + ' m/s', acao: muda(v => { vel = v; }) },
        { tipo: 'faixa', id: 'arr', texto: 'Arrasto do ar', min: 0, max: 2, passo: .05, valor: .25, pontas: ['vácuo', 'semente leve'], formato: v => num(v, 2) + ' /m', acao: muda(v => { arr = v; }) },
        { tipo: 'faixa', id: 'vento', texto: 'Vento lateral', min: -3, max: 3, passo: .25, valor: 0, pontas: ['para a esquerda', 'para a direita'], formato: v => num(v, 2) + ' m/s', acao: muda(v => { vento = v; }) }],
      depura: () => ({ vel, arr, vento, ideal, guia, previsto, medido: S.medido, tiros: S.tiros, voando: S.est.filter(e => !e.no).length, aberta: +S.ab.toFixed(2), nan: S.est.some(e => !Number.isFinite(e.x + e.y + e.z)) }),
      tick(t, dt) {
        if (S.ab > 0 && S.ab < 1) { S.ab = Math.min(1, S.ab + dt * 5); dobra(1 - (1 - S.ab) ** 3); }
        S.resto += dt * K; while (S.resto >= h) { S.resto -= h; for (const e of S.est) if (!e.para) passoS(e); }
        S.est.forEach((e, i) => sem.setMatrixAt(i, M.compose(pv.set(e.x, e.y, e.z).multiplyScalar(U), euler(e.x * 40, i, e.z * 40), eq.setScalar(1)))); sem.count = S.est.length; sem.instanceMatrix.needsUpdate = true;
        const v = S.est.filter(e => !e.no).length; if (S.est.length && !v) S.medido = S.est.reduce((s, e) => s + e.d, 0) / N; le('vo', S.est.length ? `${v} de ${N}` : 'nenhuma'); flor.rotation.z = .1 + (CALMO ? 0 : .03 * Math.sin(t * 1.3) + vento * .03);
      },
    };
  },
});

/* ═════════════ Tema 2 · Vista 3 · Sâmaras e plumas ═════════════ */
VISTAS.push({
  tema: 2, id: 'samaras', aba: 'Sâmaras e plumas', titulo: 'Sâmaras e plumas', cam: [.1, .1], alvo: [.5, 2.75, 0], tam: [8.8, 6.1], abre: 20, polar: .52, ao: .35,
  lead: 'Duas soluções para cair devagar. A sâmara do bordo vira hélice e desce girando. O fruto do dente-de-leão pendura-se num paraquedas de pelos quase todo vazio, que o vento leva longe.',
  observar: ['A sâmara primeiro despenca. Só freia quando a rotação aumenta: queda e giro dependem um do outro.', 'Corte a asa e solte de novo. A mesma semente cai várias vezes mais rápido.', 'Aumente a umidade: o papus se fecha, freia menos e as plumas ficam na planta.', 'No mesmo vento, a pluma vai muito mais longe, porque fica mais tempo no ar.'],
  ciencia: ['A asa em rotação cria um vórtice estável na borda de ataque, que aumenta a sustentação. A cena não simula esse vórtice: usa uma relação simples entre queda e giro.', 'No dente-de-leão, o ar que passa entre os pelos forma um anel de vórtice separado acima do papus. Ele também não é simulado.', 'Escala didática de velocidade: uma sâmara real gira perto de mil vezes por minuto, rápido demais para acompanhar aqui.', 'O papus se fecha no ar úmido e se abre no seco, o que concentra a dispersão em dias favoráveis.'],
  escala: 'A sâmara tem cerca de 4 cm e o fruto do dente-de-leão, 1,5 cm. Os dois foram ampliados em proporções diferentes.',
  monta({ cena, r, le }) {
    ambiente(cena, { semente: 73, faixas: [[0, '#a9cbe4'], [.26, '#cfe0e6'], [.42, '#e9e6cf'], [.5, '#b9c08a'], [.56, '#7f9654'], [.7, '#48602f'], [1, '#1c2712']], env: .8,
      manchas: [{ n: 22, y: [.3, .42], r: [50, 130], a: [.12, .35], cores: ['#ffffff', '#f7eed8'] }, { n: 46, y: [.44, .54], r: [20, 60], a: [.2, .55], cores: ['#5d7a3a', '#7d9448', '#46632f', '#a59a4e'] }, { n: 46, y: [.5, .62], r: [6, 20], a: [.12, .4], disco: true, cores: ['#ffe071', '#fff3b4', '#ffffff'] }],
      paineis: [{ az: 2.6, el: .6, w: 10, h: 8, k: 10, cor: '#fff0cf' }, { az: -1.2, el: .4, w: 4, h: 13, k: 5, cor: '#e4f1ff' }] });
    sol(cena, { de: V(-5, 6.4, -4), cor: '#ffeccb', k: 3.8, raio: 6.4, centro: V(.4, 2.6, 0) }); contra(cena, V(3, 4, 7), '#dfecff', 1.1);
    const add = poeEm(cena), alt = (x, z) => (fbm(x * .3 + 6, z * .3 + 1) - .5) * .7 - .35 - .004 * z * z;
    add(terreno(34, 26, alt, { cz: -5 }), organico({ roughness: .95, cor: 'C=mix(vec3(.07,.1,.03),vec3(.17,.22,.07),fbm(p*1.4));', altura: 'fbm(p*7.)*.08' }), cena, false);
    capim(cena, r, { n: denso(1500), area: [15, 9], centro: [.4, -2], alt, h: [.4, 1.2], cores: ['#6f9438', '#8fae4c', '#54792c', '#b3b45c'], larg: .03 });
    /* flores amarelas ao fundo */
    const am = []; for (let i = 0; i < 26; i++) { const x = (r() - .5) * 13, z = -1.8 - r() * 5; am.push({ m: matriz(V(x, alt(x, z) + mix(.6, 1.2, r()), z), euler((r() - .5) * .5, r() * 6, (r() - .5) * .5), mix(.13, .2, r())) }); }
    cena.add(repete(grade(28, 7, (u, v, o) => { const a = u * TAU, q = v * (1 + .08 * Math.cos(a * 14)); o.set(Math.sin(a) * q, .45 * (1 - v * v) + .05 * Math.cos(a * 14 + v * 9), Math.cos(a) * q); }, { fecha: true, vira: true }), organico({ side: THREE.DoubleSide, roughness: .6, luz: '#ffd020', luzK: .8, cor: 'C=mix(vec3(.9,.62,.03),vec3(.95,.76,.1),u.y);', altura: 'sin(u.x*88.)*.03' }), am));

    /* Sâmara de bordo: núcula inchada, borda de ataque espessa e asa com nervuras em leque */
    const corda = v => .16 + .46 * Math.pow(Math.sin(Math.PI * clamp(Math.pow(v, 1.35) * .9 + .06)), .75) * sstep(0, .25, v), PA = (u, v, s, o) => { const c = corda(v), ps = mix(.42, .08, v), z = (u - .16) * c, borda = Math.exp(-u * 9) * .035 * (1 - v * .6), y = s * (borda + .006 * (1 - u)) + .035 * Math.sin(Math.PI * u) + .012 * Math.sin(v * 26 + u * 9) * u * v, x = v * 1.95 - .14 * u * u; return o.set(x, y * Math.cos(ps) + z * Math.sin(ps), z * Math.cos(ps) - y * Math.sin(ps) - .1 * v * v); };
    const asaG = mergeGeometries([grade(16, 44, (u, v, o) => PA(u, v, 1, o)), grade(16, 44, (u, v, o) => PA(u, v, -1, o), { vira: true })]), nucG = grade(20, 16, (u, v, o) => { const a = u * TAU, t = Math.PI * v, q = Math.sin(t); o.set(-.12 - Math.cos(t) * .3, Math.cos(a) * q * .15, Math.sin(a) * q * .2 + .02); }, { fecha: true, vira: true });
    const NERV = 'float f=pow(clamp(u.x,0.,1.),.62);float w=u.y*17.-f*6.5+vn(vec3(u*5.,1.))*1.1;float n=(1.-smoothstep(0.,.13,abs(fract(w)-.5)*2.))*smoothstep(.02,.12,u.x);float n2=(1.-smoothstep(0.,.2,abs(fract(w*2.+vn(vec3(u*22.,3.))*1.2)-.5)*2.))*smoothstep(.25,.6,u.x)*.5;float nv=max(n,n2);';
    const matAsa = organico({ side: THREE.DoubleSide, roughness: .42, clearcoat: .25, clearcoatRoughness: .3, sheen: .4, sheenColor: hex('#f2dfa8'), luz: '#ffd27a', luzK: 1.25, cor: `${NERV}C=mix(vec3(.5,.32,.12),vec3(.74,.55,.27),smoothstep(0.,.5,u.x)+(fbm(p*5.)-.5)*.6);C=mix(C,vec3(.42,.42,.14),smoothstep(.3,0.,u.y)*.6);C=mix(C,vec3(.3,.15,.05),nv*.65);C=mix(C,vec3(.36,.18,.06),smoothstep(.09,.0,u.x)*.7);`, altura: 'pow(1.-abs(fract(u.y*17.-pow(clamp(u.x,0.,1.),.62)*6.5+vn(vec3(u*5.,1.))*1.1)-.5)*2.,4.)*-.012' });
    const matNuc = organico({ roughness: .5, clearcoat: .3, luz: '#d8b04a', luzK: .4, cor: 'C=mix(vec3(.28,.2,.07),vec3(.5,.37,.15),fbm(p*7.));C*=mix(.7,1.1,smoothstep(.0,.3,abs(fract(atan(p.y,p.z)*2.2+vn(p*6.))-.5)));', altura: 'fbm(p*vec3(9.,26.,26.))*.02' });
    const sam = new THREE.Group(), inc = new THREE.Group(); cena.add(sam); sam.add(inc); const asa = add(asaG, matAsa, inc); add(nucG, matNuc, inc); const toco = add(mergeGeometries([grade(10, 5, (u, v, o) => PA(u, v * .16, 1, o)), grade(10, 5, (u, v, o) => PA(u, v * .16, -1, o), { vira: true })]), matAsa, inc);

    /* Ramo de bordo com folhas e pares de sâmaras */
    add(tubo([V(-5.2, 6.3, -.8), V(-3.4, 5.75, -.35), V(-1.6, 5.62, -.1), V(.2, 5.85, -.3), V(1.6, 6.2, -.7)], v => mix(.15, .035, v), { lados: 12, seg: 40 }), organico({ roughness: .85, cor: 'C=mix(vec3(.15,.11,.08),vec3(.36,.29,.22),fbm(p*vec3(4.,12.,12.)));C=mix(C,vec3(.45,.47,.38),smoothstep(.62,.75,fbm(p*3.+8.))*.6);', altura: 'fbm(p*vec3(8.,24.,24.))*.03' }));
    const matB = matFolhaT2({ luz: '#e8d23a', cor: 'vec2 q=p.xz-vec2(0.,.16);float a=atan(q.x,q.y),l=length(q);float n=0.;for(int i=-2;i<=2;i++){n=max(n,1.-smoothstep(.005,.02,abs(a-float(i)*.72)*l));}n=max(n,(1.-smoothstep(0.,.1,abs(fract(l*10.-abs(fract(a/.72+.5)-.5)*5.)-.5)*2.))*.35);C=mix(vec3(.12,.21,.04),vec3(.3,.32,.06),fbm(p*2.+vI*9.));C=mix(C,vec3(.52,.3,.05),smoothstep(.5,.75,fbm(p*1.6+vI*23.))*.7);C=mix(C,vec3(.5,.5,.22),n*.6);', altura: 'fbm(p*12.)*.02' });
    const folB = [], hb = []; for (const [x, y, z, g, s] of [[-3.9, 5.85, -.4, 2.6, 1.15], [-3.2, 5.7, -.2, .5, 1.1], [-2.5, 5.6, -.2, -2.4, 1], [-1.0, 5.65, -.1, 2.9, .95], [-.3, 5.72, -.2, .3, 1.05], [.6, 5.9, -.4, -.8, .95], [1.3, 6.1, -.6, 1.4, .9]]) { const d = V(Math.sin(g), 0, Math.cos(g)), b = V(x, y, z), e = b.clone().addScaledVector(d, .4).add(V(0, -.12, 0)); hb.push(tubo([b, b.clone().lerp(e, .5).add(V(0, .05, 0)), e], .014, { lados: 5, seg: 5 })); folB.push({ m: matriz(e, euler(.75, g, 0, 'YXZ'), s) }); }
    cena.add(repete(folhaPalmada([[0, 1], [.72, .86], [-.72, .86], [1.5, .55], [-1.5, .55]], { largura: 3.6, fundo: .3, ponta: .95, serra: .05, nu: 90 }), matB, folB));
    const cachos = [], CB = V(-1.75, 5.55, .0); for (let i = 0; i < 4; i++) { const b = V(CB.x + (i - 1.5) * .5, 5.6, -.05 + (i % 2) * .15), e = b.clone().add(V((r() - .5) * .2, -.55 - r() * .25, .1)), g = r() * 6; hb.push(tubo([b, b.clone().lerp(e, .5).add(V(.05, 0, .05)), e], .01, { lados: 5, seg: 6 })); for (const s of [0, Math.PI]) cachos.push({ m: matriz(e, euler(0, g + s, 0).multiply(euler(0, 0, -.95)), .42) }); }
    add(mergeGeometries(hb), organico({ color: '#8a5a34', roughness: .6, luz: '#d08040' })); cena.add(repete(asaG, matAsa, cachos), repete(nucG, matNuc, cachos));

    /* Dente-de-leão: capítulo, haste e aquênios com papus que abre e fecha */
    const D = V(2.55, 2.35, .35), base0 = V(2.75, alt(2.75, .2) - .1, .2), matH = organico({ roughness: .5, luz: '#d8d890', luzK: .8, clearcoat: .2, cor: 'C=mix(vec3(.34,.4,.17),vec3(.5,.34,.22),smoothstep(.2,.8,fbm(p*2.)));' });
    add(tubo([base0, V(2.86, .7, .22), V(2.66, 1.6, .3), D.clone().add(V(0, -.14, 0))], v => .06 - .012 * v, { lados: 10, seg: 30 }), matH); add(esfera(.15, .13, .15, D.x, D.y, D.z, 18, 14), organico({ color: '#c9c39a', roughness: .8, altura: 'vn(p*60.)*.02' }));
    const br = []; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; br.push({ m: matriz(V(D.x + Math.sin(a) * .07, D.y - .12, D.z + Math.cos(a) * .07), euler(2.5 + (i % 2) * .2, a, 0, 'YXZ'), V(1, mix(.8, 1.1, r()), 1)) }); } cena.add(repete(petala(.4, .04, { nu: 3, nv: 8, cup: .2 }), matH, br));
    const NF = NIVEL ? 30 : 18, NS = 2, papG = tubo([V(), V(0, .5, 0), V(0, 1, 0)], .1, { lados: 3, seg: NS }), papus = mergeGeometries(Array.from({ length: NF }, () => papG.clone())), nVert = papG.attributes.position.count; papG.dispose();
    const abre = k => { const p = papus.attributes.position, d = V(), l = V(), n = V(), c = V(); let i = 0; for (let f = 0; f < NF; f++) { const a = f * GOLD, th = mix(.1, 1.32, k) * (.72 + .28 * ((f * .618) % 1)), L = .4 * (.88 + .12 * ((f * .381) % 1)); l.set(Math.cos(a), 0, -Math.sin(a)); for (let s = 0; s <= NS; s++) { const t = s / NS, q = th * mix(.75, 1.08, t); d.set(Math.sin(a) * Math.sin(q), Math.cos(q), Math.cos(a) * Math.sin(q)); n.crossVectors(l, d); c.copy(d).multiplyScalar(L * t); for (let v = 0; v <= 3; v++, i++) { const e = v / 3 * TAU, w = .0036 * (1 - t * .55); p.setXYZ(i, c.x + (l.x * Math.cos(e) + n.x * Math.sin(e)) * w, .52 + c.y + n.y * Math.sin(e) * w, c.z + (l.z * Math.cos(e) + n.z * Math.sin(e)) * w); } } } p.needsUpdate = true; papus.computeVertexNormals(); };
    if (nVert !== 4 * (NS + 1)) throw new Error('papus: malha inesperada');
    const aqG = mergeGeometries([revol([[-.03, .004], [.02, .02], [.09, .027], [.15, .012]], 7, 6), tubo([V(0, .14, 0), V(.004, .33, 0), V(0, .52, 0)], .0045, { lados: 4, seg: 4 })]), matAq = organico({ roughness: .55, cor: 'C=mix(vec3(.36,.24,.12),vec3(.75,.7,.55),smoothstep(.13,.2,p.y));C*=mix(.75,1.15,vn(p*vec3(50.,120.,50.)));' }), matPp = organico({ roughness: .5, color: '#fbfaf2', luz: '#ffffff', luzK: 1.1, sheen: .5, sheenColor: hex('#ffffff') });
    const NC = 96, NV2 = 9, dirs = Array.from({ length: NC }, (_, i) => { const y = 1 - 1.72 * (i + .5) / NC, k = Math.sqrt(1 - y * y), a = i * GOLD; return V(Math.sin(a) * k, y, Math.cos(a) * k); }).filter(d => !(d.x > .5 && d.y > -.2 && d.z > -.2)), presos = dirs.map(d => ({ m: matriz(D.clone().addScaledVector(d, .13), rumo(d), 1) }));
    const pPres = repete(papus, matPp, presos), aPres = repete(aqG, matAq, presos); cena.add(pPres, aPres); const livres = Array.from({ length: NV2 }, () => ({ m: new THREE.Matrix4() })), pLiv = repete(papus, matPp, livres), aLiv = repete(aqG, matAq, livres); cena.add(pLiv, aLiv);

    let vento = .8, umid = 0, abertura = 1; const S = { y: 5.05, v: 0, w: 0, ang: 0, x: CB.x, z: .5, chao: false, t: 0, dur: 0, inteira: true, soltas: 0 }, vP = () => mix(1.15, .3, abertura), PL = livres.map((_, i) => ({ p: V(), a: i / NV2, viva: false, f: r() * 6, s: 0 })), M = new THREE.Matrix4(), q = new THREE.Quaternion(), pv = V(), um = V(1, 1, 1);
    const solta = () => { Object.assign(S, { y: 5.05, v: 0, w: 0, x: CB.x, z: .5, chao: false, t: 0 }); S.soltas++; };
    // A pluma sai do capítulo; na primeira volta já nasce espalhada pelo caminho.
    const nasceP = (p, k = 0) => { const s = (vento < 0 ? -1 : 1); p.p.set(D.x + s * .5 + s * k * 3.2, D.y + .35 + r() * .5 + k * 1.4 * (r() - .1), D.z + (r() - .35) * .9 * (1 + k * 2)); p.viva = true; p.s = 0; }; PL.forEach(p => nasceP(p, p.a * 1.0));
    abre(1);
    const umidade = v => { umid = v / 100; abertura = 1 - sstep(.35, .95, umid); abre(abertura); le('ab', pct(abertura)); };
    return {
      rotulos: [['Núcula', () => inc.localToWorld(V(-.15, 0, 0))], ['Asa da sâmara', () => S.inteira ? inc.localToWorld(V(1.2, 0, .1)) : V(0, -99, 0)], ['Papus', () => D.clone().add(V(-.35, .55, .2))], ['Aquênio', () => D.clone().add(V(-.17, -.14, .25))]],
      leituras: [['vs', 'Queda da sâmara'], ['gi', 'Giro'], ['vp', 'Queda da pluma'], ['ab', 'Papus aberto']],
      controles: [{ tipo: 'linha', itens: [{ id: 'solta', texto: 'Soltar sâmara', principal: true, acao: solta }, { id: 'corta', texto: 'Asa cortada', liga: false, acao: v => { S.inteira = !v; asa.visible = !v; solta(); } }] },
        { tipo: 'faixa', id: 'vento', texto: 'Vento', min: -3, max: 3, passo: .1, valor: .8, pontas: ['para a esquerda', 'para a direita'], formato: v => num(v) + ' m/s', acao: v => { vento = v; } },
        { tipo: 'faixa', id: 'umid', texto: 'Umidade do ar', min: 0, max: 100, passo: 1, valor: 0, pontas: ['seco', 'saturado'], formato: v => v + '%', acao: umidade }],
      depura: () => ({ vento, umid, abertura: +abertura.toFixed(3), vPluma: +vP().toFixed(3), v: +S.v.toFixed(3), giro: +S.w.toFixed(2), y: +S.y.toFixed(3), duracao: +S.dur.toFixed(2), inteira: S.inteira, soltas: S.soltas, xs: +S.x.toFixed(2) }),
      tick(t, dt) {
        toco.visible = !S.inteira; S.t += dt; const chaoY = alt(S.x, S.z) + .5;
        if (!S.chao) { // queda e giro acoplados: o giro só cresce com a velocidade, e só o giro freia a queda
          const c = S.inteira ? 1 : .04, s = clamp((S.w / 13) ** 2), vt = mix(4.4, 1.0, s); S.v += 5 * (1 - (S.v / vt) ** 2) * dt; S.v = Math.max(0, S.v); S.w += (13 * c * S.v - S.w) / .32 * dt; S.y -= S.v * dt; S.x += vento * .32 * dt; S.ang += S.w * dt * (CALMO ? .3 : 1);
          if (S.y < chaoY) { S.y = chaoY; S.chao = true; S.dur = S.t; S.t = 0; S.v = 0; }
        } else { S.w *= Math.exp(-dt * 9); if (S.t > 1.6) solta(); }
        const s = S.chao ? 1 : clamp((S.w / 11) ** 2); sam.position.set(S.x, S.y, S.z); sam.rotation.y = S.ang; inc.rotation.z = mix(S.inteira ? 1.25 : .3 + S.t * 3, S.chao ? .05 : .24, S.inteira ? s : S.chao ? 1 : 0); inc.rotation.x = mix(.5, .06, s);
        const kt = CALMO ? 0 : t;
        PL.forEach((p, i) => { if (!p.viva) { p.s += dt; if (abertura > .5 && p.s > p.a * 1.5) nasceP(p); } else { p.p.x += (vento * .95 + .12 * Math.sin(kt * .9 + p.f)) * dt; p.p.y += (-vP() + Math.abs(vento) * .16 + .16 * Math.sin(kt * .7 + p.f * 2)) * dt; p.p.z += .1 * Math.sin(kt * .5 + p.f) * dt; if (Math.abs(p.p.x - .5) > 7 || p.p.y < alt(p.p.x, p.p.z) || p.p.y > 7.5) { p.viva = false; p.s = 0; } }
          q.copy(euler(.12 * Math.sin(kt * 1.1 + p.f), p.f + kt * .2, -vento * .1 + .1 * Math.sin(kt * .8 + p.f))); M.compose(p.viva ? p.p : pv.set(0, -50, 0), q, um); pLiv.setMatrixAt(i, M); aLiv.setMatrixAt(i, M); }); pLiv.instanceMatrix.needsUpdate = aLiv.instanceMatrix.needsUpdate = true;
        le('vs', num(S.v) + ' m/s'); le('gi', num(S.w / TAU) + ' voltas/s'); le('vp', num(vP(), 2) + ' m/s');
      },
    };
  },
});

/* ═════════════ Tema 2 · Vista 4 · Água e animais ═════════════ */
VISTAS.push({
  tema: 2, id: 'agua', aba: 'Água e animais', titulo: 'Água e animais', cam: [.12, .24], alvo: [.95, .62, 0], tam: [10.2, 6.5], abre: 18, polar: .5, ao: .45,
  lead: 'Um coco cruza o mar porque a casca fibrosa prende ar. O carrapicho viaja de carona, enganchado em pelo. E a formiga leva a semente para casa por causa de um petisco grudado nela.',
  observar: ['O coco para de afundar quando a parte submersa desloca o seu próprio peso em água.', 'Aumente a densidade: ele flutua mais baixo. Acima da densidade da água, vai ao fundo.', 'O pelo passa e o carrapicho vai junto. São ganchos, não cola.', 'A formiga carrega a semente pelo elaiossomo, a parte clara. No ninho, come só isso.'],
  ciencia: ['O empuxo usa o volume submerso de uma esfera equivalente, com atrito da água. As ondas são didáticas.', 'Carrapicho e formiga são transporte externo. Na zoocoria interna, o animal engole o fruto e a semente sai inteira nas fezes. Ela não aparece nesta cena.', 'Cocos flutuam por meses, mas boa parte da distribuição atual dos coqueiros se deve a pessoas.', 'Os ganchos do carrapicho-bardana inspiraram o velcro.'],
  escala: 'Coco com 25 cm. A formiga, a semente e o carrapicho foram ampliados cerca de 15 vezes.',
  monta({ cena, r, le }) {
    ambiente(cena, { semente: 84, faixas: [[0, '#6fb0dc'], [.26, '#a9d3e6'], [.43, '#e3eee6'], [.49, '#8fc4cc'], [.53, '#3f8f9c'], [.62, '#2a6672'], [1, '#0f2b33']], env: .85,
      manchas: [{ n: 24, y: [.3, .44], r: [40, 120], a: [.2, .6], cores: ['#ffffff', '#fdf6e6'] }, { n: 40, y: [.5, .6], r: [10, 40], a: [.1, .3], cores: ['#bfe6e4', '#ffffff', '#2b6f7c'] }],
      paineis: [{ az: 2.4, el: .8, w: 8, h: 8, k: 13, cor: '#fff3d8' }, { az: -1.2, el: .4, w: 5, h: 12, k: 4.5, cor: '#e0f2ff' }] });
    sol(cena, { de: V(-4.5, 8, 3.2), cor: '#fff0d4', k: 4, raio: 6.6, centro: V(.8, 0, 0) }); contra(cena, V(4, 4, -6), '#d6ecff', 1);
    const add = poeEm(cena), ZF = 1.55, alt = (x, z) => -2.1 + 2.5 * sstep(-.9, 2.7, x + .35 * Math.sin(z * .8 + 1) + (fbm(x * .5, z * .5) - .5) * .9) + (fbm(x * .7 + 4, z * .7) - .5) * .22 + .05 * Math.max(0, x - 2.6);
    const AREIA = 'float n=fbm(p*1.6);C=mix(vec3(.5,.39,.25),vec3(.72,.6,.43),n);float g=h31(floor(p*64.));C*=mix(.8,1.18,mix(.5,g,nit(64.)));C=mix(C,vec3(.2,.13,.09),step(.985,h31(floor(p*31.)))*.7*nit(31.));float um=smoothstep(.16,-.05,p.y);C*=mix(1.,.5,um);';
    const matAreia = organico({ roughness: .95, cor: AREIA, rug: 'R=mix(R,.38,smoothstep(.14,-.02,p.y)*.8);', altura: 'fbm(p*5.)*.05+sin(p.x*13.+fbm(p*2.)*7.)*.012+vn(p*50.)*.008' });
    add(grade(110, 46, (u, v, o) => { const x = -8 + u * 17, z = ZF - v * 11; o.set(x, alt(x, z), z); }), matAreia, cena, false);
    // Face cortada do bloco: estratos de areia, raízes e fragmentos.
    add(grade(110, 10, (u, v, o) => { const x = -8 + u * 17; o.set(x, mix(-6, alt(x, ZF), v), ZF); }), organico({ roughness: .97, cor: 'float n=fbm(p*vec3(1.2,5.,1.)+2.);C=mix(vec3(.25,.18,.115),vec3(.46,.35,.22),n);C=mix(C,vec3(.15,.11,.08),smoothstep(.55,.7,fbm(p*vec3(.7,3.2,1.)+9.))*.6);C*=mix(.8,1.2,h31(floor(p*48.)));C*=mix(.5,1.,smoothstep(-4.4,-1.6,p.y));', altura: 'fbm(p*9.)*.05' }), cena, false);

    /* Água em corte: superfície e face frontal acompanham as mesmas ondas */
    let amp = .35, dens = .55; const onda = (x, z, t) => amp * (.13 * Math.sin(x * 1.35 + t * 1.35) + .06 * Math.sin(z * 1.9 - t * 1.05 + x * .5) + .035 * Math.sin((x * .8 + z) * 3.3 + t * 2.3)) * sstep(3.2, .4, x);
    const NX = 84, NZ = 34, supG = grade(NX, NZ, (u, v, o) => o.set(-8 + u * 11, 0, ZF - .001 - v * 10)), frG = grade(NX, 8, (u, v, o) => o.set(-8 + u * 11, 0, ZF)), sp = supG.attributes.position, fp = frG.attributes.position, xz = sp.array.slice();
    const matAg = liquido({ cor: '#e8fbfb', turvo: '#3aa0a8', dist: 2.6, espessura: .35, opaco: .5, roughness: .05 }), matFr = liquido({ cor: '#dff6f6', turvo: '#2f98a4', dist: 2.2, espessura: 1.9, opaco: .42, roughness: .02 }); if (NIVEL < 2) matAg.side = THREE.DoubleSide;
    add(supG, matAg, cena, false).renderOrder = 3; add(frG, matFr, cena, false).renderOrder = 4;
    // A face frontal nasce achatada (altura zero); sem esta normal o shader divide por zero e estoura em branco.
    const nf = frG.attributes.normal; for (let i = 0; i < nf.count; i++) nf.setXYZ(i, 0, 0, 1);
    const ondula = t => { for (let i = 0; i < sp.count; i++) sp.array[i * 3 + 1] = onda(xz[i * 3], xz[i * 3 + 2], t); sp.needsUpdate = true; supG.computeVertexNormals(); for (let j = 0, n = 0; j <= 8; j++) for (let i = 0; i <= NX; i++, n++) { const x = fp.array[n * 3], f = alt(x, ZF); fp.array[n * 3 + 1] = mix(Math.min(f, onda(x, ZF, t)), onda(x, ZF, t), j / 8); } fp.needsUpdate = true; };
    const espu = []; for (let i = 0; i < denso(420); i++) { const z = ZF - .1 - r() * 8; let x = 0; for (let k = 0; k < 40; k++) { x = mix(0, 3, k / 39); if (alt(x, z) > -.01) break; } espu.push({ m: matriz(V(x - .12 + (r() - .5) * .2 - r() ** 3 * .5, .015, z), euler(0, r() * 6, 0), V(mix(.02, .07, r() ** 2), .012, mix(.02, .07, r() ** 2))) }); } cena.add(repete(new THREE.SphereGeometry(1, 5, 3), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .5, transparent: true, opacity: .8 }), espu, false));
    /* seixos, conchas e vegetação de restinga */
    pedras(cena, r, { n: 34, area: [12, 6], centro: [0, -1.6], tam: [.05, .26], alt, cores: ['#8a8378', '#b7ab98', '#6d6a66', '#c9b79c'], mat: matPedra(), fora: (x, z) => z > ZF - .3 });
    capim(cena, r, { n: denso(520), area: [6, 4], centro: [5.4, -4], alt, h: [.6, 1.7], cores: ['#7e9a4a', '#a3ad62', '#5e7e3a', '#c0b878'], fora: x => x < 3 });
    const conc = []; for (let i = 0; i < 12; i++) { const x = mix(1.6, 5, r()), z = mix(-2, 1.3, r()); conc.push({ m: matriz(V(x, alt(x, z) + .015, z), euler((r() - .5) * .4, r() * 6, 0), mix(.06, .12, r())), c: hex(['#f3e4d2', '#e9c3ac', '#d9b49a'][i % 3]) }); } cena.add(repete(grade(22, 5, (u, v, o) => { const a = (u - .5) * 2.7; o.set(Math.sin(a) * v, .42 * Math.sin(Math.PI * v * .8) * (1 + .1 * Math.cos(a * 22)), Math.cos(a) * v); }, { vira: true }), organico({ side: THREE.DoubleSide, roughness: .4, clearcoat: .4, cor: 'C*=mix(.75,1.08,.5+.5*cos(u.x*60.));C=mix(C,C*.75,.5+.5*sin(u.y*24.));' }), conc));

    /* Coco com casca fibrosa e três faces */
    const RC = .74, cocoG = grade(48, 34, (u, v, o) => { const a = u * TAU, t = Math.PI * (v - .5), c = Math.cos(t), k = 1 + .05 * Math.cos(a * 3) * c; o.set(Math.sin(a) * c * k * .93, Math.sin(t) * 1.12, Math.cos(a) * c * k * .93).multiplyScalar(RC); }, { fecha: true });
    const coco = new THREE.Group(), cor = new THREE.Group(); cena.add(coco); coco.add(cor); cor.rotation.z = 1.15; add(cocoG, organico({ roughness: .82, sheen: .5, sheenColor: hex('#e0c9a0'), cor: 'float a=atan(p.x,p.z);float f=vn(vec3(a*34.,p.y*3.,1.));float f2=vn(vec3(a*90.,p.y*5.,4.));C=mix(vec3(.27,.17,.085),vec3(.55,.39,.22),f*.6+f2*.4);C=mix(C,vec3(.36,.33,.15),smoothstep(.45,.75,fbm(p*2.+3.))*.55);C=mix(C,vec3(.16,.1,.055),smoothstep(.55,.8,abs(p.y)));', altura: 'vn(vec3(atan(p.x,p.z)*34.,p.y*3.,1.))*.035+vn(vec3(atan(p.x,p.z)*90.,p.y*5.,4.))*.014' }), cor);
    const cal = []; for (let i = 0; i < 6; i++) cal.push({ m: matriz(V(0, RC * 1.07, 0), euler(1.15 + (i % 2) * .15, i * TAU / 6, 0, 'YXZ'), V(1, 1, 1)) }); cor.add(repete(petala(.42, .2, { nu: 6, nv: 8, cup: -.2, eixo: .4 }), organico({ side: THREE.DoubleSide, roughness: .8, cor: 'C=mix(vec3(.2,.14,.07),vec3(.42,.32,.17),fbm(p*vec3(20.,5.,20.)));', altura: 'fbm(p*vec3(30.,6.,30.))*.02' }), cal));
    const fib = []; for (let i = 0; i < denso(170); i++) { const y = 1 - 2 * r(), a = r() * TAU, k = Math.sqrt(1 - y * y), d = V(Math.sin(a) * k * .93, y * 1.12, Math.cos(a) * k * .93); fib.push({ m: matriz(d.clone().multiplyScalar(RC * .98), rumo(V(d.x * .5, y > 0 ? -.8 : .8, d.z * .5).add(V((r() - .5) * .9, 0, (r() - .5) * .9))), V(1, mix(.6, 1.8, r()), 1)) }); } cor.add(repete(tubo([V(), V(.02, .08, 0), V(.07, .15, .01)], v => .0055 * (1 - v * .7), { lados: 3, seg: 4 }), organico({ color: '#b08a58', roughness: .8, luz: '#e0b070' }), fib));

    /* Bardana: haste com capítulos de ganchos; flanco de pelo que passa */
    const BX = 3.3, BZ = -1.75, YB = alt(BX, BZ), burrs = [V(BX - .5, YB + 2.35, BZ + .42), V(BX + .42, YB + 2.75, BZ + .1), V(BX - .1, YB + 3.2, BZ + .1), V(BX + .5, YB + 1.85, BZ + .35)], matHB = organico({ roughness: .7, luz: '#c0a060', luzK: .6, cor: 'C=mix(vec3(.24,.22,.1),vec3(.4,.26,.15),fbm(p*vec3(9.,2.,9.)));', altura: 'fbm(p*vec3(24.,3.,24.))*.02' });
    add(mergeGeometries([tubo([V(BX, YB - .1, BZ), V(BX + .06, YB + 1.2, BZ), V(BX - .1, YB + 2.95, BZ + .05)], v => mix(.085, .035, v), { lados: 9, seg: 26 }), ...burrs.map((b, i) => tubo([V(BX + .02, YB + [1.6, 1.9, 2.8, 1.1][i], BZ), V(mix(BX, b.x, .6), b.y - .35, mix(BZ, b.z, .6)), b.clone().add(V(0, -.2, 0))], .026, { lados: 6, seg: 12 }))]), matHB);
    const fB = []; for (let i = 0; i < 4; i++) fB.push({ m: matriz(V(BX, YB + .35 + i * .32, BZ), euler(-.25 - i * .1, i * 2.1 + .6, 0, 'YXZ'), mix(1.15, .7, i / 3)) }); cena.add(repete(lamina({ L: 1.5, W: .56, arco: .3, dobra: .2, onda: .07, nu: 14, nv: 22, perfil: v => Math.pow(Math.sin(Math.PI * Math.pow(v, .55)), .7) }), matFolhaT2(), fB));
    const gan = []; for (let i = 0; i < 130; i++) { const y = 1 - 2 * (i + .5) / 130, k = Math.sqrt(1 - y * y), a = i * GOLD, d = V(Math.cos(a) * k, y, Math.sin(a) * k); gan.push({ m: matriz(d.clone().multiplyScalar(.14), rumo(d, r() * 6), V(1, mix(.85, 1.2, r()), 1)) }); }
    const ganG = tubo([V(), V(0, .1, 0), V(.004, .17, 0), V(.03, .195, 0), V(.045, .17, 0)], v => .0085 * (1 - v * .6), { lados: 3, seg: 6 }), matG = organico({ roughness: .5, luz: '#e8b070', luzK: .7, cor: 'C=mix(vec3(.3,.26,.1),vec3(.55,.36,.18),smoothstep(.02,.16,p.y));' }), matM = organico({ roughness: .8, color: '#5e4a2a', altura: 'vn(p*50.)*.03' }), mFl = organico({ color: '#a4458e', roughness: .6, luz: '#e070c8' });
    const flG = mergeGeometries(Array.from({ length: 16 }, (_, i) => tubo([V(Math.sin(i * GOLD) * .03, .12, Math.cos(i * GOLD) * .03), V(Math.sin(i * GOLD) * .09, .27, Math.cos(i * GOLD) * .09)], .01, { lados: 4, seg: 2 }))), corpoB = esfera(.15, .15, .15, 0, 0, 0, 14, 10);
    const BU = burrs.map(p => { const g = new THREE.Group(); g.position.copy(p); add(corpoB, matM, g); g.add(repete(ganG, matG, gan)); add(flG, mFl, g); cena.add(g); return { g, p: p.clone(), preso: false }; });
    const flanco = new THREE.Group(); flanco.position.set(9.5, YB + 1.95, BZ - .75); cena.add(flanco); const FE = [2.3, 1.25, .95]; add(esfera(...FE, 0, 0, 0, 30, 20), organico({ roughness: .95, cor: 'C=mix(vec3(.2,.11,.055),vec3(.4,.25,.13),fbm(p*2.));' }), flanco);
    const pel = []; for (let i = 0; i < denso(2850); i++) { const y = mix(-.9, .98, r()), k = Math.sqrt(1 - y * y), a = mix(-1.75, 1.75, r()), d = V(Math.sin(a) * k, y, Math.cos(a) * k), n = V(d.x / FE[0], d.y / FE[1], d.z / FE[2]).normalize(); pel.push({ m: matriz(V(d.x * FE[0], d.y * FE[1], d.z * FE[2]), rumo(n.multiplyScalar(.75).add(V(.8, -.3, 0)).add(V((r() - .5) * .35, (r() - .5) * .35, 0))), V(1, mix(.7, 1.4, r()), 1)), c: hex(['#8a5a30', '#a87444', '#6a4222', '#c49a66'][Math.floor(fbm(d.x * 4, d.y * 4 + 3) * 3.99)]).multiplyScalar(mix(.75, 1.15, r())) }); }
    flanco.add(repete(tubo([V(), V(.01, .17, 0), V(.05, .33, 0)], v => .013 * (1 - v * .85), { lados: 3, seg: 2 }), organico({ roughness: .55, luz: '#e0a868', luzK: .7, cor: 'C*=mix(.4,1.15,smoothstep(0.,.2,p.y));' }), pel, false));

    /* Sementes com elaiossomo, formiga e ninho */
    const matSe = organico({ roughness: .25, clearcoat: .8, cor: 'float k=smoothstep(.075,.1,p.z);C=mix(vec3(.13,.06,.03)*mix(.7,1.4,fbm(p*14.)),vec3(.86,.8,.62),k);', rug: 'R=mix(R,.55,smoothstep(.075,.1,p.z));', altura: 'vn(p*60.)*.006*smoothstep(.07,.1,p.z)' }), semG = mergeGeometries([esfera(.085, .08, .125, 0, 0, 0, 16, 12), grade(12, 10, (u, v, o) => { const a = u * TAU, q = .062 * Math.sin(Math.PI * clamp(v * .92 + .06)) * (1 + .15 * Math.cos(a * 4)); o.set(Math.sin(a) * q + .02 * v, Math.cos(a) * q + .05 * v * v, .09 + v * .16); }, { fecha: true, vira: true })]);
    const pt = (x, z) => V(x, alt(x, z), z), NI = pt(4.75, .75), origem = [pt(2.25, .95), pt(2.5, .45), pt(2.05, .35)], SE = origem.map((p, i) => { const g = new THREE.Group(); g.position.copy(p).add(V(0, .075, 0)); g.rotation.y = i * 2 + .4; add(semG, matSe, g); cena.add(g); return g; });
    const monte = []; for (let i = 0; i < denso(620); i++) { const a = r() * TAU, d = .16 + Math.pow(r(), .8) * .62, y = .2 * Math.exp(-(((d - .3) / .2) ** 2)); monte.push({ m: matriz(NI.clone().add(V(Math.sin(a) * d, y * r() - .02 + (alt(NI.x + Math.sin(a) * d, NI.z + Math.cos(a) * d) - NI.y), Math.cos(a) * d)), euler(r() * 6, r() * 6, 0), mix(.018, .045, r())), c: hex(['#8a6a44', '#b08e62', '#6a4e32'][i % 3]) }); } cena.add(repete(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: .95 }), monte)); add(new THREE.CircleGeometry(.17, 20).rotateX(-Math.PI / 2).translate(NI.x, NI.y + .05, NI.z), new THREE.MeshBasicMaterial({ color: 0x0a0604 }), cena, false);
    const fo = formiga(organico({ color: '#5a1c0c', roughness: .28, clearcoat: .8, clearcoatRoughness: .15, luz: '#d04a18', luzK: .35, cor: 'C*=mix(.6,1.2,vn(p*6.));' }), .125); cena.add(fo);
    const F = { alvo: 0, leva: false, t: 0, espera: .6, entregues: 0, p: NI.clone() }; fo.position.copy(pt(3.6, .8));

    const S = { y: 0, v: 0, x: -1.55, z: .25, t: 0, passa: 0, presos: 0, sub: 0 }; const lanca = () => { S.y = 2.3; S.v = 0; S.t = 0; };
    // Altura submersa s (0..1) em que a fração de volume 3s²−2s³ iguala a densidade relativa.
    const equil = () => { if (dens >= 1) return 1; let a = 0, b = 1; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; 3 * m * m - 2 * m ** 3 < dens ? a = m : b = m; } return a; }; S.y = RC - 2 * RC * equil(); const pv = V(), qa = new THREE.Quaternion(), dv = V();
    return {
      rotulos: [['Casca fibrosa', () => coco.localToWorld(V(-.2, .55, .3))], ['Ganchos', () => BU[0].g.getWorldPosition(V()).add(V(-.18, .05, .1))], ['Elaiossomo', () => { const i = F.leva ? F.alvo : SE.findIndex(g => g.visible); return i < 0 ? V(0, -99, 0) : SE[i].localToWorld(V(.02, .04, .2)); }], ['Ninho', () => NI.clone().add(V(0, .1, 0))]],
      leituras: [['sub', 'Volume submerso'], ['est', 'Coco'], ['car', 'Carrapichos no pelo'], ['form', 'Sementes no ninho']],
      controles: [{ tipo: 'linha', itens: [{ id: 'lanca', texto: 'Soltar o coco', principal: true, acao: lanca }, { id: 'passa', texto: 'Passar o pelo', acao: () => { if (S.passa) return; BU.forEach(b => { cena.add(b.g); b.g.position.copy(b.p); b.g.rotation.set(0, 0, 0); b.preso = false; }); S.presos = 0; S.passa = 1e-3; } }] },
        { tipo: 'faixa', id: 'dens', texto: 'Densidade do fruto', min: 25, max: 115, passo: 1, valor: 55, pontas: ['leve', 'afunda'], formato: v => num(v / 100, 2) + ' da água', acao: v => { dens = v / 100; } },
        { tipo: 'faixa', id: 'ondas', texto: 'Ondas', min: 0, max: 100, passo: 1, valor: 35, pontas: ['calmaria', 'agitado'], formato: v => v + '%', acao: v => { amp = v / 100; } }],
      depura: () => ({ dens, amp, y: +S.y.toFixed(4), vy: +S.v.toFixed(5), submerso: +S.sub.toFixed(4), equilibrio: +(RC - 2 * RC * equil()).toFixed(4), fundo: dens >= 1, presos: S.presos, passando: S.passa > 0, entregues: F.entregues }),
      tick(t, dt) {
        S.t += dt; ondula(t); const n = Math.max(1, Math.ceil(dt / .01)), h = dt / n, chao = alt(S.x, S.z) + RC * .9;
        for (let i = 0; i < n; i++) { const w = onda(S.x, S.z, t), s = clamp((w - (S.y - RC)) / (2 * RC)); S.sub = 3 * s * s - 2 * s ** 3; S.v += (6.5 * (S.sub / dens - 1) - (2.6 * S.sub + .05) / dens * S.v * (1 + Math.abs(S.v))) * h; S.y += S.v * h; if (S.y < chao) { S.y = chao; S.v = Math.max(0, S.v) * .2; } }
        const nx = onda(S.x + .4, S.z, t) - onda(S.x - .4, S.z, t); coco.position.set(S.x + (CALMO ? 0 : .12 * amp * Math.sin(t * .7)), S.y, S.z); coco.rotation.set(.12 * amp * Math.sin(t * 1.1), .3 + .1 * Math.sin(t * .13), nx * 1.1);
        if (S.passa) { S.passa += dt / 5; const k = S.passa; flanco.position.x = mix(9.5, -9, sstep(0, 1, k)); flanco.position.y = YB + 1.95 + .06 * Math.sin(k * 40); BU.forEach((b, i) => { if (b.preso || i === 2) return; if (Math.abs(flanco.position.x - b.p.x) < .35) { b.preso = true; S.presos++; flanco.attach(b.g); } }); if (k >= 1) S.passa = 0; }
        /* formiga: busca, agarra pelo elaiossomo, leva ao ninho */
        F.t += dt; const vel = F.leva ? .62 : .95; if (F.espera > 0) { F.espera -= dt; fo.userData.anda(0, 0); } else { const dest = F.leva ? NI : origem[F.alvo]; dv.copy(dest).sub(fo.position).setY(0); const d = dv.length(), lim = F.leva ? .12 : .46; if (d > lim) { dv.normalize(); const x = fo.position.x + dv.x * vel * dt, z = fo.position.z + dv.z * vel * dt; fo.position.set(x, alt(x, z), z); const e = .15, up = pv.set(alt(x - e, z) - alt(x + e, z), 2 * e, alt(x, z - e) - alt(x, z + e)).normalize().clone(); fo.quaternion.slerp(base(dv.addScaledVector(up, -dv.dot(up)), up, qa), 1 - Math.exp(-dt * 8)); fo.userData.anda(F.t * vel * 17, 1); }
          else if (F.leva) { F.leva = false; F.entregues++; SE[F.alvo].visible = false; F.alvo = (F.alvo + 1) % 3; if (F.alvo === 0) SE.forEach((g, i) => { g.visible = true; g.position.copy(origem[i]).add(V(0, .075, 0)); g.rotation.set(0, i * 2 + .4, 0); }); F.espera = .9; } else { F.leva = true; F.espera = .5; } }
        if (F.leva && F.espera <= .1) { const g = SE[F.alvo]; fo.updateMatrixWorld(); fo.localToWorld(g.position.set(0, 4.6, 3.1).multiplyScalar(.75)); g.quaternion.copy(fo.quaternion).multiply(euler(.35, Math.PI, 0)); }
        le('sub', pct(S.sub)); le('est', dens >= 1 ? 'afunda' : Math.abs(S.v) < .05 ? 'em equilíbrio' : S.y > RC ? 'caindo' : 'oscilando'); le('car', `${S.presos} de 4`); le('form', String(F.entregues));
      },
    };
  },
});
