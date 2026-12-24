/* ═════════════ Dioneia ═════════════ */
const TITULO = 'Dioneia, Dois Toques';
const DESCRICAO = 'Toque os pelos sensíveis de uma dioneia em 3D e veja a armadilha contar até dois antes de fechar.';
const OBRA = 'Plantas que reagem';
const CORES = { hot: '#ff6b57', 'hot-ink': '#2b0602', leaf: '#cfe58a', veu: '#0c1607d9', glass: '#0f1a0ae0', solid: '#142010' };

const lobos = (() => {
  const W = .98, larg = L => W * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(L), 2.7)), .56) * (1 - .1 * L);
  // s: 0 aberta (folha arqueada para fora), 1 fechada (arqueada para dentro), 2 selada
  const psi = s => { const a = clamp(s), b = clamp(s - 1); return [mix(mix(.86, .80, a), .62, b), mix(mix(.62, -1.46, a), -1.24, b)]; };
  /** Ponto da lâmina: lado ±1, L ao longo da nervura (-1..1), v da nervura à borda. fora: espessura. */
  const ponto = (lado, L, v, s, o, fora = 0) => {
    const [p0, k0] = psi(s), k = Math.abs(k0) < 1e-3 ? 1e-3 : k0, w = larg(L), a = p0 + k * v, q = .012 * v ** 5 * Math.cos(L * 54);
    let x = w * (Math.cos(p0) - Math.cos(a)) / k + .035, y = w * (Math.sin(a) - Math.sin(p0)) / k; x -= .028; x += Math.sin(a) * q; y += Math.cos(a) * q;
    if (fora) { const e = (.085 * Math.pow(1 - v, .8) + .02) * Math.min(1, w * 2.2 + .15) * fora; x += Math.cos(a) * e; y -= Math.sin(a) * e; }
    return o.set(lado * x, y - .10 * L * L * (1 - v * .5) - .02, L * (1 + .1 * v * (1 - L * L)));
  };
  const normal = (lado, L, v, s, o) => { const [p0, k] = psi(s), a = p0 + k * v; return o.set(-lado * Math.cos(a), Math.sin(a), -.18 * L).normalize(); };
  const tangente = (lado, v, s, extra, o) => { const [p0, k] = psi(s), a = p0 + k * v + extra; return o.set(lado * Math.sin(a), Math.cos(a), 0); };
  const superf = (lado, fora) => s => (u, v, o) => ponto(lado, (u * 2 - 1) * .998, v, s, o, fora);
  return { larg, psi, ponto, normal, tangente, superf };
})();

VISTAS.push({
  id: 'dioneia', aba: 'Dioneia', ao: .3,
  etapas: [
    { id: 'planta', aba: 'Planta', titulo: 'Dioneia', lead: 'Uma planta de brejo pobre em nitrogênio, que completa a dieta com insetos. Cada armadilha é uma folha.', cam: [.38, .34], alvo: [0, .95, -.3], tam: [7.4, 5.2], abre: 24,
      observar: ['O cabo é achatado e verde: ele faz a fotossíntese.', 'O vermelho por dentro e o néctar da borda atraem insetos.', 'As armadilhas estão em fases diferentes.'], ciencia: ['Dionaea muscipula só é nativa de brejos das Carolinas, nos Estados Unidos.', 'Formigas e aranhas são as presas mais comuns, mais do que moscas.'], escala: 'Armadilha real: 2 a 3 cm.' },
    { id: 'armadilha', aba: 'Armadilha', titulo: 'Dois toques', lead: 'Toque num dos pelos de dentro. Um toque só fica na memória. O segundo, em até 20 segundos, fecha a folha.', cam: [.3, .62], alvo: [0, 1.62, .95], tam: [3.5, 2.9], abre: 16,
      observar: ['Aberta, a folha é arqueada para fora. Fechada, para dentro.', 'Os cílios se cruzam como dedos e fazem uma gaiola.', 'Presa grande continua tocando os pelos, e a folha aperta até selar.'], ciencia: ['A folha inverte a curvatura de repente, como uma tampa de pote que estala.', 'Fechar leva cerca de um décimo de segundo.', 'Cada toque gera um sinal elétrico e solta cálcio. Dois sinais somados passam do limite.'], escala: 'O anel claro que corre pela folha ilustra o sinal elétrico.' },
    { id: 'gatilho', aba: 'Gatilho', titulo: 'O pelo que sente', lead: 'São três pelos por lado, em geral. Cada um dobra numa junta fina na base, onde ficam as células que percebem o toque.', cam: [-.55, .5], alvo: [.42, 1.62, .95], tam: [.95, .72], abre: 11, min: .5,
      observar: ['O pelo é rígido e só dobra na base.', 'Os pontos vermelhos são glândulas digestivas.', 'As glândulas só trabalham depois que a folha sela.'], ciencia: ['A digestão leva de 5 a 12 dias.', 'Cada armadilha costuma fechar poucas vezes na vida antes de escurecer.'], escala: 'Pelo real: cerca de 1,5 mm.' },
  ],
  monta({ cena, r, le }) {
    const solDir = V(.55, .72, -.62).normalize();
    ambiente(cena, { semente: 9, env: .58, faixas: [[0, '#dfe9b8'], [.3, '#9dbb62'], [.48, '#5f8536'], [.56, '#33521d'], [1, '#14240c']],
      manchas: [{ n: 44, y: [.2, .56], r: [30, 100], cores: ['#e9f0b0', '#b9d070', '#3f6a24', '#7da044'], a: [.15, .5] }, { n: 26, y: [.26, .5], r: [10, 34], cores: ['#fbffd8', '#eaf5a8'], a: [.2, .6], disco: true }],
      paineis: [{ az: .72, el: .8, w: 12, h: 12, k: 6, cor: '#fff6d8' }, { az: -1.3, el: .5, w: 8, h: 12, k: 1.8, cor: '#e3f0ff' }] });
    sol(cena, { de: solDir, cor: '#fff0c8', k: 3.1, raio: 5.4, centro: V(0, .8, 0), suave: .13 }); contra(cena, V(-5, 5, 6), '#dcebff', .75);
    const cubo = cena.userData.cubo, alt = (x, z) => .28 * (fbm(x * .5 + 4, z * .5 + 9) - .5) * 2 - .012 * (x * x + z * z) * .6;

    /* Chão de esfagno */
    cena.add(new THREE.Mesh(terreno(16, 16, (x, z) => alt(x, z) - .16), organico({ color: '#1b2a0c', roughness: .95, cor: 'C*=mix(.5,1.4,fbm(p*3.));' })));
    { const ps = [], us = [], ix = [], F = INTEGRADA ? 52 : 74, d = V(), lt = V(), ci = V(), ei = V();
      for (let k = 0; k < F; k++) { const f = k / F, a = k * GOLD, nasce = f * .26, el = mix(1.4, -.75, Math.pow(f, .9)), c = mix(.2, .62, Math.pow(f, .7)), w = mix(.022, .042, f), b = ps.length / 3; ei.set(Math.cos(a), 0, Math.sin(a)); lt.set(-Math.sin(a), 0, Math.cos(a)); let px = nasce, py = .12 * (1 - f), e = el;
        for (let s = 0; s <= 3; s++) { const t = s / 3, m = w * (s === 3 ? .06 : 1 - t * .5); for (const q of [-1, 1]) { ps.push(ei.x * px + lt.x * q * m, py + (q > 0 ? .0 : .012), ei.z * px + lt.z * q * m); us.push(q * .5 + .5, t); } px += Math.cos(e) * c / 3; py += Math.sin(e) * c / 3; e -= .42 + f * .25; }
        for (let s = 0; s < 3; s++) { const i = b + s * 2; ix.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ps, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(us, 2)); g.setIndex(ix); g.computeVertexNormals();
      const cs = ['#5d7a1c', '#7f9a2c', '#a9b84a', '#94a83a', '#b98a4c', '#a34a30', '#8c2f26'], L = [];
      for (let i = 0; i < denso(INTEGRADA ? 1500 : 2200); i++) { const q = Math.sqrt((i + .5) / denso(INTEGRADA ? 1500 : 2200)), a = i * GOLD, x = Math.sin(a) * q * 6 + (r() - .5) * .12, z = Math.cos(a) * q * 6 + (r() - .5) * .12, k = clamp((fbm(x * .55 + 5, z * .55) - .5) * 1.9 + .42 + (r() - .5) * .2, 0, .999);
        L.push({ m: matriz(V(x, alt(x, z) - .1 + r() * .06, z), rumo(V((r() - .5) * .5, 1, (r() - .5) * .5), r() * TAU), mix(.24, .36, r())), c: hex(cs[Math.floor(k * cs.length)]).multiplyScalar(mix(.7, 1.1, r())) }); }
      cena.add(repete(g, organico({ side: THREE.DoubleSide, roughness: .5, clearcoat: .35, clearcoatRoughness: .35, luz: '#c2cf4a', luzK: .9, cor: 'C*=mix(.18,1.18,smoothstep(.02,.42,length(p.xz)+max(p.y,0.)*.8));C*=mix(.8,1.12,vn(p*40.));' }), L)); }

    /* Materiais da folha */
    const pulso = { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 9, 0)) }, corado = { value: 1 };
    const GL = 'uniform vec4 uP[4];uniform float uCo;float gl(vec2 u){vec2 q=vec2(u.x*46.,u.y*24.);vec3 a=vor(q);return smoothstep(.36,.10,a.x);}';
    const fazDentro = uP => organico({ roughness: .42, clearcoat: .45, clearcoatRoughness: .28, color: '#ffffff', luz: '#ff3a20', luzK: .6, glsl: GL, u: { uP, uCo: corado },
      cor: `vec3 q=vec3(u.x*7.,u.y*3.5,3.);float a=fbm(q),b=smoothstep(.62,.93,u.y+a*.16-.05);vec3 rub=mix(vec3(.36,.008,.022),vec3(.62,.05,.05),a);
        C=mix(mix(vec3(.42,.50,.12),rub,uCo),vec3(.50,.60,.17),b);C=mix(C,vec3(.60,.42,.16),smoothstep(.12,.0,u.y)*.7);float g=gl(u)*(1.-b)*nit(16.);C=mix(C,vec3(.30,.004,.02),g*.75);C*=mix(.86,1.1,vn(vec3(u*vec2(150.,80.),1.)));`,
      altura: '(gl(u)*.010*(1.-smoothstep(.7,.85,u.y))+fbm(vec3(u*vec2(24.,11.),2.))*.018+sin(u.x*95.)*.002*smoothstep(.75,1.,u.y))',
      rug: 'R=mix(.42,.22,gl(u));',
      saida: 'for(int i=0;i<4;i++){float d=length((u-uP[i].xy)*vec2(2.,1.));O+=vec3(1.,.82,.5)*exp(-pow((d-uP[i].z)*13.,2.))*uP[i].w;}' });
    const mDentro = fazDentro(pulso), mDentro2 = fazDentro({ value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 9, 0)) });
    const mFora = organico({ roughness: .46, clearcoat: .3, clearcoatRoughness: .35, color: '#ffffff', luz: '#c9d84a', luzK: .6,
      cor: `float a=fbm(vec3(u*vec2(5.,3.),8.)),n=abs(fract(u.x*17.+.5)-.5);C=mix(vec3(.16,.29,.045),vec3(.36,.47,.10),a);C=mix(C,vec3(.52,.60,.22),smoothstep(.09,.0,n)*.35*smoothstep(0.,.3,u.y));C=mix(C,vec3(.45,.12,.06),smoothstep(.55,.8,fbm(vec3(u*vec2(9.,4.),1.)))*.4);C*=mix(.85,1.1,vn(vec3(u*vec2(170.,90.),3.)));`,
      altura: '(smoothstep(.12,.0,abs(fract(u.x*17.+.5)-.5))*.012+fbm(vec3(u*vec2(30.,16.),4.))*.012)' });
    const mCabo = organico({ side: THREE.DoubleSide, roughness: .44, clearcoat: .35, clearcoatRoughness: .3, color: '#ffffff', luz: '#bcd23c', luzK: .55,
      cor: `float x=abs(u.x-.5)*2.,a=fbm(p*2.2),s=abs(fract(u.y*17.-x*2.6)-.5);C=mix(vec3(.10,.23,.03),vec3(.27,.41,.07),a);C=mix(C,vec3(.47,.58,.19),max(smoothstep(.10,.0,x),smoothstep(.07,.0,s)*.4));C*=mix(.86,1.1,vn(p*60.));`,
      altura: '(-smoothstep(.12,.0,abs(u.x-.5)*2.)*.02+smoothstep(.10,.0,abs(fract(u.y*17.-abs(u.x-.5)*5.2)-.5))*.010+fbm(p*14.)*.008)' });
    const mCilio = organico({ roughness: .4, clearcoat: .3, color: '#ffffff', luz: '#e6ef8a', luzK: 1., cor: 'C=mix(vec3(.42,.54,.15),vec3(.68,.70,.34),u.y);C=mix(C,vec3(.60,.20,.11),smoothstep(.75,1.,u.y)*.5);' });
    const mNerv = organico({ roughness: .45, color: '#ffffff', luz: '#d9e25a', luzK: .6, cor: 'C=mix(vec3(.30,.42,.10),vec3(.46,.55,.17),fbm(p*5.));', altura: 'fbm(p*20.)*.01' });
    const NC = 19, posCilio = (lado, i) => -.9 + 1.8 * (i + (lado > 0 ? .5 : 0)) / (NC - .5), compr = L => .24 + .3 * Math.pow(1 - L * L, .5);
    const cilio = grade(9, 12, (u, v, o) => { const a = u * TAU, q = .034 * Math.pow(1 - v, .62) * (1 + .55 * Math.exp(-v * 14)) + .0016, e = mix(.010, .021, sstep(0, .16, v)) * Math.pow(1 - v, .6) + .0014; o.set(Math.cos(a) * q, Math.sin(a) * e, v); }, { fecha: true });
    const poeCilio = (lado, i, s, M) => { const L = posCilio(lado, i), p = lobos.ponto(lado, L, .93, s, V(), .45), d = lobos.tangente(lado, 1, s, mix(-.34, -.08, clamp(s)) + .05 * Math.sin(i * 7.3), V()); d.z += L * .32; d.normalize(); return M.compose(p, base(d, lobos.normal(lado, L, 1, s, V())), V(1, 1, compr(L) * (1 + .06 * Math.sin(i * 5.1)) + .07)); };

    /* Folha estática com armadilha em qualquer fase, para o resto da planta */
    const cabo = (L, W, arco) => { const g = lamina({ L, W, arco, dobra: .3, onda: .035, nu: 14, nv: 34, esp: .018, perfil: v => .13 + .87 * Math.pow(Math.sin(Math.PI * clamp(Math.pow(v, 1.6) * .96 + .02)), .8) * (1 - sstep(.86, 1, v) * .75) }); return g; };
    const pronta = s => { const c = []; for (const l of [1, -1]) { c.push([mergeGeometries([grade(30, 14, lobos.superf(l, 0)(s), { vira: l < 0 })]), 0], [grade(30, 14, lobos.superf(l, 1)(s), { vira: l > 0 }), 1]); } const M = new THREE.Matrix4(), t = []; for (const l of [1, -1]) for (let i = 0; i < NC; i++) t.push(cilio.clone().applyMatrix4(poeCilio(l, i, s, M)));
      return { d: mergeGeometries(c.filter(x => !x[1]).map(x => x[0])), f: mergeGeometries(c.filter(x => x[1]).map(x => x[0])), t: mergeGeometries(t) }; };
    const fases = [0, .12, 1.7].map(pronta), nerv = tubo([V(0, -.16, -1.12), V(0, -.09, -.7), V(0, -.045, 0), V(0, -.09, .7), V(0, -.125, .985)], v => .064 * (1 - v * .4) * Math.sqrt(1 - Math.pow(v, 14)), { lados: 8, seg: 20 });
    const armadilha = (s, pai) => { const g = new THREE.Group(), f = fases[s]; for (const [q, m] of [[f.d, mDentro2], [f.f, mFora], [f.t, mCilio], [nerv, mNerv]]) { const k = new THREE.Mesh(q, m); k.castShadow = k.receiveShadow = true; g.add(k); } pai.add(g); return g; };
    [[.95, 2.5, .72, 0, .32], [2.0, 2.2, .62, 1, .15], [2.95, 2.6, .8, 0, .42], [3.9, 2.1, .6, 2, .2], [4.75, 2.6, .74, 0, .36], [5.55, 2.0, .55, 2, .5], [1.5, 1.4, .42, 2, .85], [4.3, 1.3, .36, 1, .95]].forEach(([az, L, e, fase, sobe]) => {
      const f = new THREE.Group(), c = new THREE.Mesh(cabo(L, .36 * (e + .4), .05), mCabo); c.castShadow = c.receiveShadow = true; c.rotation.x = -sobe; f.add(c);
      const a = armadilha(fase, f); a.scale.setScalar(e); a.position.set(0, Math.sin(sobe) * L - .05 * L * Math.cos(sobe) + .02, Math.cos(sobe) * L + e * .98); a.position.y += .06; a.rotation.x = -.1 + (r() - .5) * .3; f.position.set(0, .12, -1.35); f.rotation.y = az; f.position.y += alt(0, -1.35); cena.add(f);
    });

    /* A armadilha viva */
    const heroi = new THREE.Group(); heroi.position.set(0, 1.42, .95); heroi.rotation.set(.16, .12, 0); cena.add(heroi);
    const partes = []; for (const l of [1, -1]) for (const f of [0, 1]) { const F = lobos.superf(l, f), nu = INTEGRADA ? 54 : 76, nv = INTEGRADA ? 24 : 32, g = grade(nu, nv, F(0), { vira: f ? l > 0 : l < 0 }), m = new THREE.Mesh(g, f ? mFora : mDentro); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; heroi.add(m); partes.push({ g, F, nu, nv }); }
    { const m = new THREE.Mesh(nerv, mNerv); m.castShadow = true; heroi.add(m);
      const c0 = heroi.localToWorld(V(0, -.16, -1.05)), b0 = V(.05, .16, -1.4), eixo = new THREE.CatmullRomCurve3([b0, V(.03, .62, -.95), V(-.02, 1.08, -.45), c0]), FF = 40, P = eixo.getSpacedPoints(FF), T = P.map((_, i) => eixo.getTangentAt(i / FF));
      const perf = v => .07 + .36 * Math.pow(Math.sin(Math.PI * clamp(Math.pow(v, 1.5) * .97 + .01)), .85) * (1 - .8 * sstep(.86, 1, v));
      const sup = s => (u, v, o, i, j) => { const x = u * 2 - 1, w = perf(v), n = V().crossVectors(T[j], V(1, 0, 0)).normalize(); o.copy(P[j]).addScaledVector(V(1, 0, 0), x * w).addScaledVector(n, Math.abs(x) * w * .34 + Math.sin(v * 16 + x * 2) * .035 * x * x + s * .02 * (1 - x * x)); };
      const cm = new THREE.Mesh(mergeGeometries([grade(18, FF, sup(1), { vira: true }), grade(18, FF, sup(-1))]), mCabo); cm.castShadow = cm.receiveShadow = true; cena.add(cm); heroi.userData.eixo = eixo; }
    const cil = new THREE.InstancedMesh(cilio, mCilio, NC * 2); cil.castShadow = cil.receiveShadow = true; cil.frustumCulled = false; heroi.add(cil);

    /* Pelos sensíveis: haste rígida sobre uma junta estreita */
    const PELOS = [1, -1].flatMap(l => [[-.36, .56], [.03, .33], [.38, .56]].map(([L, v]) => ({ l, L, v, dx: 0, dz: 0, vx: 0, vz: 0, base: V(), nn: V() })));
    const pelo = grade(9, 22, (u, v, o) => { const a = u * TAU, q = v < .14 ? mix(.024, .0085, sstep(0, .13, v)) : .0145 * Math.pow(1 - (v - .14) / .86, .62) * sstep(.12, .24, v) + .0085 * (1 - sstep(.14, .3, v)) + .0012; o.set(Math.sin(a) * q, v * .27, Math.cos(a) * q); }, { fecha: true });
    const mPelo = organico({ roughness: .3, clearcoat: .7, clearcoatRoughness: .15, color: '#ffffff', luz: '#ff9a5a', luzK: 1.1, cor: 'C=mix(vec3(.60,.30,.12),vec3(.34,.05,.035),smoothstep(.06,.3,u.y));C*=mix(.8,1.12,vn(vec3(u*vec2(8.,60.),2.)));', altura: 'sin(u.y*160.)*.0006+vn(vec3(u*vec2(12.,30.),1.))*.0012' });
    const hastes = new THREE.InstancedMesh(pelo, mPelo, 6); hastes.castShadow = true; hastes.frustumCulled = false; heroi.add(hastes);

    /* Gotas de orvalho e néctar */
    const mAgua = tracado({ cubo, solDir, solCor: '#fff3d0', solK: 3, roughness: .02, clearcoat: 1, clearcoatRoughness: .01, ior: 1.33, glsl: 'vec3 d=refract(D,N,.752),q=p+d*max(-2.*dot(p,d),.05),n=-normalize(q),o=refract(d,n,1.33);if(dot(o,o)<.1)o=reflect(d,n);O+=min(ceu(o,1.),vec3(2.))*vec3(.9,.95,.75)*.55+brilhoSol(o,40.)*.6+irr*vec3(.20,.24,.09);' });
    { const L = []; for (let i = 0; i < 46; i++) { const a = r() * TAU, d = .6 + r() * 3.6, x = Math.sin(a) * d, z = .4 + Math.cos(a) * d, q = mix(.018, .06, r() ** 2); L.push({ m: matriz(V(x, alt(x, z) + .17 + q * .3, z), undefined, q) }); }
      const g = new THREE.SphereGeometry(1, 20, 14), m = repete(g, mAgua, L); dadosInst(m, L.map(() => [0, 0, 0, 0])); cena.add(m); }
    const nectar = Array.from({ length: 26 }, () => ({ l: r() < .5 ? 1 : -1, L: mix(-.8, .8, r()), v: mix(.86, .95, r()), q: mix(.007, .016, r()) }));
    const mn = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), mAgua, nectar.length); dadosInst(mn, nectar.map(() => [0, 0, 0, 0])); mn.frustumCulled = false; heroi.add(mn);

    /* Formiga */
    const ant = formiga(organico({ roughness: .3, clearcoat: .7, clearcoatRoughness: .2, color: '#2a0f08', cor: 'C*=mix(.6,1.5,fbm(p*4.));', altura: 'vn(p*30.)*.006' }), .1); ant.visible = false; cena.add(ant);

    /* Estado: a folha é uma mola biestável; o segundo sinal acrescenta turgor e a faz virar */
    const M = new THREE.Matrix4(), t1 = V(), t2 = V(), q1 = new THREE.Quaternion(); let s = 0, vs = 0, turgor = 0, sela = 0, memoria = 0, toques = 0, lento = false, fechada = false, abreEm = 0, estado = 'Aberta, à espera', sujo = true, ondas = 0, hAnt = null, relogio = 0;
    const molda = () => { const k = clamp(s, -.06, 1.05) + sela; for (const p of partes) { const F = p.F(k), P = p.g.attributes.position, W = p.nu + 1; let i = 0; for (let v = 0; v <= p.nv; v++) for (let u = 0; u < W; u++, i++) { F(u / p.nu, v / p.nv, t1); P.setXYZ(i, t1.x, t1.y, t1.z); } P.needsUpdate = true; p.g.computeVertexNormals(); p.g.attributes.normal.needsUpdate = true; }
      for (let i = 0; i < NC; i++) { cil.setMatrixAt(i, poeCilio(1, i, k, M)); cil.setMatrixAt(NC + i, poeCilio(-1, i, k, M)); } cil.instanceMatrix.needsUpdate = true;
      nectar.forEach((n, i) => { lobos.ponto(n.l, n.L, n.v, k, t1); mn.setMatrixAt(i, M.compose(t1, q1.identity(), t2.setScalar(n.q))); }); mn.instanceMatrix.needsUpdate = true; };
    const poePelos = () => { const k = clamp(s, -.06, 1.05) + sela; PELOS.forEach((p, i) => { lobos.ponto(p.l, p.L, p.v, k, p.base); lobos.normal(p.l, p.L, p.v, k, p.nn); t1.copy(p.nn).addScaledVector(V(0, 0, 1), p.dz).addScaledVector(lobos.tangente(p.l, p.v, k, 0, t2), p.dx).normalize(); hastes.setMatrixAt(i, M.compose(p.base, rumo(t1), t2.set(1, 1, 1))); }); hastes.instanceMatrix.needsUpdate = true; };
    const sinal = p => { const u = pulso.value[ondas++ % 4]; u.set((p.L + 1) / 2, p.v, 0, .55); };
    const toca = (p, fx = 7, fz = 3) => {
      p.vx += fx; p.vz += fz; sinal(p); toques++; som.toque(520 + 60 * Math.random(), .12, .07, 'triangle', .7);
      if (fechada) { sela = Math.min(1, sela + .12); return; }
      if (memoria > 0) { turgor = 1; fechada = true; estado = 'Fechando'; memoria = 0; som.chiado(700, .3, .16, .7); som.toque(110, .4, .2); }
      else { memoria = 20; estado = 'Um toque na memória'; }
    };
    const reabre = () => { if (!fechada) return; turgor = -1; estado = 'Reabrindo (horas ou dias, acelerado)'; hAnt = null; };
    const pertoPelo = ray => { let b = null, D = .012; for (const p of PELOS) { const a = heroi.localToWorld(p.base.clone()), c = heroi.localToWorld(p.base.clone().addScaledVector(p.nn, .27)), d = ray.ray.distanceSqToSegment(a, c); if (d < D) { D = d; b = p; } } return b; };

    /* Percurso da formiga: cabo, nervura e folha, roçando dois pelos */
    const ROTA = [[-.95, .04], [-.7, .2], [-.46, .5], [-.30, .60], [-.12, .5], [-.02, .36], [.1, .3], [.3, .5], [.42, .62], [.55, .4], [.85, .1]].map(([L, v]) => V(L, v, 0)), rota = new THREE.CatmullRomCurve3(ROTA);
    const lugar = (h, p, n) => { if (h.d < 1) { heroi.userData.eixo.getPointAt(clamp(h.d), p); const T = heroi.userData.eixo.getTangentAt(clamp(h.d)); n.crossVectors(T, V(1, 0, 0)).normalize(); p.addScaledVector(n, .03); return; }
      const k = clamp(s, -.06, 1.05) + sela, c = rota.getPointAt(clamp((h.d - 1) / 1.35)); if (h.presa) { c.y = mix(c.y, .16, h.cai); } lobos.ponto(1, c.x, Math.max(.02, c.y), k, p); lobos.normal(1, c.x, c.y, k, n); heroi.localToWorld(p); n.applyQuaternion(heroi.quaternion); };
    const largaFormiga = () => { if (fechada) return; hAnt = { d: .02, f: 0, bateu: new Set(), presa: false, cai: 0, t: 0 }; ant.visible = true; ant.scale.setScalar(.1); };
    const a1 = V(), n1 = V(), a2 = V(), n2 = V(), ultimoP = V();
    const andaFormiga = dt => { const h = hAnt; h.t += dt; if (!h.presa) { h.d += dt * (h.d < 1 ? .42 : .22); h.f += dt * 17; } else { h.cai = Math.min(1, h.cai + dt * 5); h.f += dt * (sela > .7 ? 3 : 26); }
      lugar(h, a1, n1); const adiante = { ...h, d: h.d + .012 }; lugar(adiante, a2, n2); t1.subVectors(a2, a1); if (t1.lengthSq() < 1e-9) t1.set(0, 0, 1); t1.addScaledVector(n1, -t1.dot(n1)).normalize(); base(t1, n1, q1);
      if (h.presa) { const w = 1 - sstep(.5, 1, sela); q1.multiply(euler(Math.sin(h.t * 31) * .16 * w, Math.sin(h.t * 23) * .3 * w, Math.sin(h.t * 27) * .2 * w)); }
      ant.position.copy(a1); ant.quaternion.slerp(q1, h.t < .1 ? 1 : 1 - Math.exp(-dt * 12)); ant.userData.anda(h.f, h.presa ? .8 : 1);
      if (h.d > 1) for (const p of PELOS) if (p.l > 0 && !h.bateu.has(p)) { heroi.localToWorld(t2.copy(p.base).addScaledVector(p.nn, .06)); if (t2.distanceTo(a1) < .15) { h.bateu.add(p); toca(p, 5, 6); if (fechada) h.presa = true; } }
      if (h.presa && s > .9 && sela < 1 && h.t - (h.ult || 0) > 1.1) { h.ult = h.t; toca(PELOS[Math.floor(Math.random() * 3)], 3, 3); }
      if (!h.presa && h.d > 2.34) { hAnt = null; ant.visible = false; } };

    molda(); poePelos();
    return {
      controles: [{ tipo: 'linha', em: ['planta', 'armadilha', 'gatilho'], itens: [{ id: 'formiga', texto: 'Soltar formiga', principal: true, acao: () => { if (fechada) { reabre(); abreEm = -1; } else largaFormiga(); } }, { id: 'toca', texto: 'Tocar um pelo', acao: () => toca(PELOS[Math.floor(Math.random() * 6)]) }] },
        { tipo: 'linha', itens: [{ id: 'reabre', texto: 'Reabrir', acao: reabre }, { id: 'lento', texto: 'Câmera lenta', liga: false, acao: v => { lento = v; } }] }],
      leituras: [['estado', 'Estado'], ['mem', 'Memória do toque'], ['fecha', 'Fechamento']],
      rotulos: [['Cabo que faz fotossíntese', V(.18, .78, -.75), ['planta']], ['Armadilha jovem, fechada', V(-1.25, .95, -1.6), []], ['Cílios', () => heroi.localToWorld(lobos.ponto(-1, -.2, 1, clamp(s) + sela, V()).add(V(-.12, .2, 0))), ['planta', 'armadilha']], ['Pelo sensível', () => s > .5 ? null : heroi.localToWorld(PELOS[4].base.clone().addScaledVector(PELOS[4].nn, .2)), ['armadilha']], ['Nervura (dobradiça)', () => heroi.localToWorld(V(0, -.04, .86)), ['armadilha']],
        ['Haste rígida', () => heroi.localToWorld(PELOS[1].base.clone().addScaledVector(PELOS[1].nn, .2)), ['gatilho']], ['Junta que percebe o toque', () => heroi.localToWorld(PELOS[1].base.clone().addScaledVector(PELOS[1].nn, .035)), ['gatilho']], ['Glândulas digestivas', () => heroi.localToWorld(lobos.ponto(1, .3, .3, clamp(s) + sela, V())), ['gatilho']]],
      passa: ray => !!pertoPelo(ray), clica(ray) { const p = pertoPelo(ray); if (p) toca(p, 8 * (Math.random() < .5 ? -1 : 1), 5); },
      vivo: () => sujo || !!hAnt && !(hAnt.presa && sela >= 1) || memoria > 0 || Math.abs(vs) > 1e-4 || turgor !== 0 || pulso.value.some(p => p.w > .004) || PELOS.some(p => Math.abs(p.vx) + Math.abs(p.vz) + Math.abs(p.dx) > .003) || (fechada && !hAnt && abreEm >= 0),
      tick(t, dt0) {
        const dt = dt0 * (lento ? .08 : 1), n = Math.max(1, Math.ceil(dt / .002)), h = dt / n, s0 = s, e0 = sela;
        for (let i = 0; i < n; i++) {
          // Força elástica com dois repousos (s=0 e s=1); o turgor empurra além da barreira.
          let F = -900 * s * (s - .45) * (s - 1); if (turgor > 0) F += 190 * turgor; if (turgor < 0) F = (-s * 1.1 - vs) * 9; vs += (F - vs * (turgor < 0 ? 0 : 19)) * h; s += vs * h; if (s > 1.03) { s = 1.03; vs *= -.2; }
          for (const p of PELOS) { p.vx += (-900 * p.dx - 26 * p.vx) * h; p.vz += (-900 * p.dz - 26 * p.vz) * h; p.dx = clamp(p.dx + p.vx * h, -.9, .9); p.dz = clamp(p.dz + p.vz * h, -.9, .9); }
        }
        if (turgor > 0 && s > .98) { turgor = 0; estado = hAnt?.presa ? 'Presa na gaiola' : 'Fechada, sem presa'; abreEm = 6; }
        if (turgor < 0) { sela = Math.max(0, sela - dt0 * .5); if (sela > 0) { s = 1; vs = 0; } if (s < .015) { s = 0; vs = 0; turgor = 0; fechada = false; estado = 'Aberta, à espera'; if (!hAnt) ant.visible = false; if (abreEm === -1) largaFormiga(); abreEm = 0; } }
        else if (fechada && turgor === 0) { if (hAnt?.presa) { sela = Math.min(1, sela + dt * .05); if (sela >= 1) estado = 'Selada, digerindo'; } else if (abreEm > 0) { abreEm -= dt0; if (abreEm <= 0) reabre(); } }
        if (memoria > 0) { memoria = Math.max(0, memoria - dt0); if (!memoria && !fechada) estado = 'Esqueceu o toque'; }
        for (const p of pulso.value) if (p.w > 0) { p.z += dt * 1.5; p.w *= Math.exp(-dt * 1.9); if (p.w < .004) p.w = 0; }
        if (hAnt) andaFormiga(dt);
        if (sujo || Math.abs(s - s0) > 1e-6 || sela !== e0) molda(); poePelos(); sujo = false;
        le('estado', estado); le('mem', memoria > 0 ? num(memoria, 0) + ' s' : 'vazia'); le('fecha', pct(clamp(s)) + (sela > .02 ? ` · selo ${pct(sela)}` : ''));
        const b = $('c-reabre'); if (b) b.disabled = !fechada || turgor !== 0; const f = $('c-formiga'); if (f) f.disabled = !!hAnt && !(fechada && sela >= 1);
      },
      depura: () => ({ s, sela, memoria, fechada, estado, toques, formiga: hAnt && +hAnt.d.toFixed(2) }),
    };
  },
});
