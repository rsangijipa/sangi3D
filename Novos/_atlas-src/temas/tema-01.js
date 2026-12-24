
/* ═════════════ Vista 1 · Armadilhas passivas ═════════════ */
/** Jarro: parede dupla com corte opcional, boca oblíqua e perístoma estriado. */
function jarro(o) {
  const R = curva(o.perfil), C = curva(o.eixo || [[0, 0], [1, 0]]), esp = o.esp ?? .045;
  const [g0, g1] = o.corte || [0, 0], a0 = g1, a1 = g0 + TAU, th = u => mix(a0, a1, u), cheio = !o.corte;
  const boca = a => o.tomba * -Math.cos(a) + o.nuca * Math.pow(Math.max(0, -Math.cos(a)), 6);
  const P = (a, t, d, q) => { const r = Math.max(.004, R(t) + d); return q.set(Math.sin(a) * r, o.H * t + sstep(.5, 1, t) * boca(a), Math.cos(a) * r + C(t)); };
  const N = o.voltas || 120, SG = o.seg || 54;
  const fora = grade(N, SG, (u, v, q) => P(th(u), v, 0, q), { fecha: cheio });
  const dentro = grade(N, SG, (u, v, q) => P(th(u), v, -esp, q), { fecha: cheio, vira: true });
  const bordas = cheio ? null : mergeGeometries([g0, g1].map((a, k) => grade(2, 70, (u, v, q) => P(a, v, -esp * u, q), { vira: k === 0 })));
  // Perfil do perístoma no plano radial: dentes internos, crista e aba externa enrolada.
  const pc = new THREE.CatmullRomCurve3(o.labio.map(([x, y]) => V(x, y, 0)), false, 'centripetal'), M = o.nLabio || 16;
  const Q = pc.getSpacedPoints(M), QN = Q.map((_, i) => { const t = pc.getTangentAt(i / M); return V(-t.y, t.x, 0); });
  const larg = a => 1 + (o.labioLat || 0) * Math.pow(Math.abs(Math.sin(a)), 1.5) + (o.labioNuca || 0) * Math.pow(Math.max(0, -Math.cos(a)), 3), b = V();
  const labioEm = (a, v, q, est = true) => {
    P(a, 1, -esp * .5, b); const f = v * M, i = Math.min(M - 1, Math.floor(f)), k = f - i, w = larg(a);
    const x = mix(Q[i].x, Q[i + 1].x, k), y = mix(Q[i].y, Q[i + 1].y, k), nx = mix(QN[i].x, QN[i + 1].x, k), ny = mix(QN[i].y, QN[i + 1].y, k);
    const c = est ? Math.pow(.5 + .5 * Math.cos(a * o.estrias), .7) : .6, d = o.relevo * (c - .5), dente = est ? o.dente * Math.pow(c, 2) * Math.pow(1 - v, 9) : 0;
    const rr = (x + nx * d) * w - dente * .35;
    return q.set(b.x + Math.sin(a) * rr, b.y + (y + ny * d) * w - dente, b.z + Math.cos(a) * rr);
  };
  const labio = grade(o.estrias * (o.fino || 5), M, (u, v, q) => labioEm(th(u), v, q), { fecha: cheio, vira: true });
  const tampas = cheio ? null : mergeGeometries([g0, g1].map((a, k) => { const c = V(); for (let i = 0; i <= 8; i++) c.add(labioEm(a, i / 8, V(), false)); c.multiplyScalar(1 / 9);
    return grade(M, 1, (u, v, q) => { labioEm(a, u, q, false); if (v > .5) q.lerp(c, .96); }, { vira: k === 1 }); }));
  return { P, R, C, labioEm, fora, dentro, bordas, labio, tampas, esp, H: o.H };
}

VISTAS.push({
  tema: 1, id: 'armadilhas', aba: 'Armadilhas', titulo: 'Armadilhas passivas', cam: [.42, .3], alvo: [.1, 2.6, 0], tam: [7.4, 6.7], abre: 24,
  lead: 'Nada aqui se move para caçar. A borda do jarro é uma escada úmida: a formiga vem pelo néctar, perde o apoio, cai na parede cerosa e termina no fluido digestivo.',
  observar: ['As estrias do perístoma conduzem a água para dentro. Molhado, ele vira pista de aquaplanagem.', 'O jarro central está em corte para mostrar a parede dupla, a zona cerosa e o nível do líquido.', 'Desligue a umidade: a mesma formiga dá a volta completa sem cair.', 'Em Sarracenia o capuz claro deixa a luz entrar e desorienta o inseto. Em Cephalotus, janelas translúcidas na tampa fazem algo parecido.'],
  ciencia: ['SLIPS é um material sintético inspirado no perístoma de Nepenthes. Não é o nome da estrutura da planta.', 'A queda usa gravidade e colisão reais no modelo, com tempo reduzido para dar para ver.', 'O tempo de digestão, que leva dias, foi comprimido.'],
  escala: 'Os três gêneros não estão na mesma escala: Sarracenia foi reduzida cerca de três vezes.',
  monta({ cena, r, le }) {
    ambiente(cena, { semente: 11, faixas: [[0, '#e9efd6'], [.2, '#c3d19f'], [.42, '#8fa468'], [.53, '#64783f'], [.62, '#3a4a26'], [1, '#141c0e']], env: .72,
      manchas: [{ n: 60, y: [.2, .6], r: [34, 110], a: [.15, .5], cores: ['#26401c', '#4a6a2b', '#9db65f', '#2f4a24', '#c6cf8c'] }, { n: 110, y: [.2, .54], r: [7, 24], a: [.1, .42], disco: true, cores: ['#fbfbdc', '#e2efab', '#fff2cc', '#b9d27a'] }, { n: 26, y: [.55, .95], r: [50, 120], a: [.2, .5], cores: ['#0e170a', '#1d2a12', '#2f2412'] }],
      paineis: [{ az: 2.7, el: .75, w: 12, h: 9, k: 9, cor: '#fff4dc' }, { az: -1.2, el: .35, w: 4, h: 13, k: 5, cor: '#e8f4ff' }, { az: .9, el: .9, w: 8, h: 3, k: 3.5 }] });
    sol(cena, { de: V(-4.5, 8, -4.2), cor: '#fff0cf', k: 3.6, raio: 6.4, centro: V(0, 2, 0) });
    contra(cena, V(5, 4, 7), '#dfeaff', .75);
    const alt = (x, z) => (fbm(x * .55 + 3, z * .55 + 9) - .5) * 1.1 + (fbm(x * 2.2, z * 2.2) - .5) * .28 - .02 * (x * x + z * z) * .35 - Math.max(0, z - 2.2) * .1;

    /* Nepenthes */
    const A = .55, N = jarro({ H: 4.1, corte: [A - .72, A + .72], voltas: 96, seg: 40, fino: 3, tomba: .34, nuca: .42, esp: .06, estrias: 96, relevo: .026, dente: .085, labioLat: .3, labioNuca: .25,
      perfil: [[0, .03], [.035, .2], [.1, .52], [.2, .84], [.32, .93], [.43, .83], [.52, .7], [.62, .67], [.8, .72], [.94, .79], [1, .82]], eixo: [[0, -.5], [.1, -.28], [.25, -.04], [.45, .03], [1, 0]],
      labio: [[-.17, -.3], [-.18, -.12], [-.12, .03], [0, .1], [.13, .085], [.23, .0], [.27, -.11], [.23, -.2], [.16, -.21]] });
    const nep = new THREE.Group(); nep.position.set(0, alt(0, 0) - .16, 0); cena.add(nep);
    const malha = (g, m, pai = nep, c = true) => { const q = new THREE.Mesh(g, m); q.castShadow = c; q.receiveShadow = true; pai.add(q); return q; };
    const VEIO = 'float vl=u.x*150.+vn(p*3.)*1.4;float veio=(1.-smoothstep(.0,.16,abs(fract(vl/6.)-.5)*2.))*nit(6.);';
    const matFora = organico({ roughness: .42, clearcoat: .35, clearcoatRoughness: .35, luz: '#c4c84a', luzK: .55, sheen: .3, sheenRoughness: .5, sheenColor: hex('#d8e0a0'),
      cor: `float n=fbm(p*vec3(2.4,.8,2.4)+3.);float m=smoothstep(.47,.6,n+(u.y-.45)*.12);vec3 g=mix(vec3(.19,.27,.045),vec3(.46,.5,.13),fbm(p*1.1+4.));g=mix(g,vec3(.5,.42,.12),smoothstep(.75,1.,u.y)*.5);
        vec3 v=mix(vec3(.22,.018,.02),vec3(.36,.05,.022),fbm(p*6.));C=mix(g,v,m*.9);${VEIO}C*=1.-veio*.28;C*=mix(.82,1.1,vn(p*38.));C=mix(C,vec3(.16,.09,.03),smoothstep(.09,.0,u.y));`,
      altura: `fbm(p*vec3(20.,13.,20.))*.012+(1.-smoothstep(0.,.3,abs(fract((u.x*150.+vn(p*3.)*1.4)/6.)-.5)*2.))*.012*nit(6.)+vn(p*62.)*.0022*nit(62.)`, rug: 'R+=(vn(p*30.)-.5)*.16;' });
    const matDentro = organico({ roughness: .5, luz: '#d6d27a', luzK: .75, clearcoat: .15,
      cor: `float cera=smoothstep(.5,.56,u.y);vec3 b=mix(vec3(.36,.42,.13),vec3(.52,.56,.3),cera);float s=smoothstep(.55,.63,fbm(p*vec3(4.,2.2,4.)+9.));C=mix(b,vec3(.3,.05,.055),s*mix(.35,.75,cera));
        vec3 q=vor(vec2(u.x*70.,p.y*9.));float gl=(1.-smoothstep(.16,.24,q.x))*(1.-cera)*nit(9.);C=mix(C,vec3(.2,.05,.03),gl*.85);C*=mix(1.,.8,cera*vn(p*50.));`,
      altura: `(u.y<.53?(1.-smoothstep(.1,.32,vor(vec2(u.x*70.,p.y*9.)).x))*.022:vn(p*vec3(70.,26.,70.))*.004)`, rug: 'R=mix(.24,.78,smoothstep(.5,.56,u.y));' });
    const matCorte = organico({ side: THREE.DoubleSide, roughness: .38, clearcoat: .5, luz: '#e0ea90', luzK: .6, cor: 'vec3 q=vor(p.xy*46.+p.z*21.);C=mix(vec3(.5,.6,.24),vec3(.72,.78,.45),smoothstep(.05,.3,q.y-q.x));C=mix(C,vec3(.24,.3,.06),smoothstep(.36,.5,abs(u.x-.5)));', altura: 'smoothstep(.0,.25,vor(p.xy*46.+p.z*21.).y-vor(p.xy*46.+p.z*21.).x)*.008' });
    const matLabio = organico({ roughness: .2, clearcoat: 1, clearcoatRoughness: .06, luz: '#ff7a3c', luzK: .5, side: THREE.DoubleSide,
      cor: `float e=.5+.5*cos(u.x*6.2832*96.*${((TAU - 1.44) / TAU).toFixed(4)}+${((A + .72) * 96).toFixed(3)});float k=fbm(vec3(u.x*34.,u.y*.7,2.));C=mix(vec3(.5,.032,.018),vec3(.62,.16,.05),smoothstep(.48,.62,k));C=mix(C,vec3(.72,.52,.2),smoothstep(.62,.72,k)*.75);C*=mix(.42,1.12,e);C=mix(C,vec3(.24,.02,.012),smoothstep(.75,1.,u.y)*.5);`, altura: 'sin(u.y*95.+vn(p*30.)*2.)*.0012' });
    const u01 = { value: 1 }; matLabio.userData.u.uMol = u01;
    malha(N.fora, matFora); malha(N.dentro, matDentro); malha(N.bordas, matCorte); malha(N.labio, matLabio); malha(N.tampas, matCorte);
    // Alas frontais franjadas
    const q = V(), q2 = V(), pelos = [];
    const matAla = organico({ side: THREE.DoubleSide, roughness: .45, luz: '#d8d060', luzK: .9, cor: 'C=mix(vec3(.32,.38,.08),vec3(.34,.05,.03),smoothstep(.3,.9,u.x+vn(p*8.)*.4));' });
    for (const s of [-1, 1]) {
      const a = -.62 + s * .3 - .25, dir = V(Math.sin(a + s * .25), 0, Math.cos(a + s * .25)), bd = (v, w, o) => { N.P(a + Math.sin(v * 9) * .03, mix(.12, .97, v), -.01, o); return o.addScaledVector(dir, w * .17 * Math.sin(Math.PI * Math.min(1, v * 1.12 + .06)) ).addScaledVector(V(dir.z, 0, -dir.x), Math.sin(v * 30) * .025 * w); };
      malha(grade(3, 48, (u, v, o) => bd(v, u, o)), matAla);
      for (let i = 0; i < 44; i++) { const v = .03 + i / 46; bd(v, 1, q); pelos.push({ m: matriz(q, rumo(dir.clone().add(V((r() - .5) * .5, (r() - .5) * .6 + .1, (r() - .5) * .5))), V(1, mix(.8, 1.35, r()), 1)) }); }
    }
    nep.add(repete(tubo([V(), V(.006, .06, 0), V(.025, .12, .004), V(.055, .165, 0)], v => .011 * (1 - v * .85), { lados: 4, seg: 4 }), organico({ color: '#7c2a16', roughness: .5, luz: '#e08040', luzK: .7 }), pelos));
    // Tampa com nervuras, nectários e esporão
    N.P(Math.PI, 1, 0, q); const tampa = new THREE.Group(); tampa.position.copy(q).add(V(0, .06, -.02)); tampa.rotation.x = -.42; nep.add(tampa);
    const ov = f => 1.02 * (1 - .12 * Math.cos(f)) * (1 - .16 * Math.pow(Math.max(0, -Math.cos(f)), 3)), tp = s => (u, v, o) => { const a = u * TAU, k = ov(a) * v; const x = Math.sin(a) * k * .84, z = .93 - Math.cos(a) * k * .98; o.set(x, .16 - .3 * x * x - .13 * (z - .9) ** 2 + Math.sin(a * 5 + 1) * .03 * v ** 4 - Math.abs(x) * .03 + s * .016 * (1 - v ** 6), z); };
    const NT = 'float an=atan(p.x,p.z+.1);float nv=(1.-smoothstep(0.,.05,abs(fract(an*3.2+.5)-.5)))*smoothstep(.1,.35,length(p.xz))+(1.-smoothstep(0.,.02,abs(p.x)));vec3 qv=vor(p.xz*8.);nv=max(nv*.8,(1.-smoothstep(.0,.09,qv.y-qv.x))*.2);';
    const matTampa = cor => organico({ side: THREE.DoubleSide, roughness: .4, clearcoat: .4, clearcoatRoughness: .3, luz: '#e6c04a', luzK: .95, cor: `${NT}C=mix(${cor},vec3(.34,.035,.025),smoothstep(.45,.66,fbm(p*3.2+2.))*.85);C=mix(C,vec3(.3,.07,.03),nv*.5);`, altura: '(1.-smoothstep(.0,.14,vor(p.xz*8.).y-vor(p.xz*8.).x))*.005+fbm(p*24.)*.006' });
    malha(mergeGeometries([grade(40, 10, tp(1), { fecha: true, vira: false }), grade(40, 10, tp(-1), { fecha: true, vira: true })]), matTampa('vec3(.44,.46,.12)'), tampa);
    malha(tubo([V(0, .1, .06), V(0, .12, -.1), V(.02, .3, -.22), V(.05, .5, -.2)], v => .035 * (1 - v * .85)), matFora, tampa);
    // Gavinha e folha
    const b0 = N.P(0, 0, 0, V()).clone(); b0.x = 0;
    malha(tubo([V(0, .16, -.42), V(0, .02, -.6), V(-.08, -.06, -1), V(-.45, .18, -1.5), V(-.95, 1.2, -1.75), V(-1.25, 2.6, -1.75), V(-1.55, 3.7, -1.9), V(-2.0, 4.35, -2.1)], v => mix(.085, .045, v), { lados: 10, seg: 56 }), matFora);
    const matFolha = organico({ side: THREE.DoubleSide, roughness: .38, clearcoat: .45, clearcoatRoughness: .28, luz: '#9fc83a', luzK: .9,
      cor: 'float x=abs(u.x-.5)*2.;float v2=1.-smoothstep(0.,.12,abs(fract(u.y*15.-x*2.2)-.5)*2.);C=mix(vec3(.075,.17,.028),vec3(.17,.29,.06),fbm(p*2.));C=mix(C,vec3(.32,.42,.14),max(1.-smoothstep(.0,.05,x),v2*.35));', altura: '(1.-smoothstep(0.,.25,abs(fract(u.y*15.-abs(u.x-.5)*4.4)-.5)*2.))*.014-(1.-smoothstep(.0,.07,abs(u.x-.5)*2.))*.03+fbm(p*14.)*.01' });
    const f1 = malha(lamina({ L: 4.2, W: .78, arco: .32, nu: 12, nv: 26 }), matFolha); f1.position.set(-2, 4.35, -2.1); f1.rotation.set(-.1, -2.3, 0);
    const f2 = malha(lamina({ L: 5, W: .9, arco: .35, nu: 12, nv: 26 }), matFolha); f2.position.set(1.4, 3.1, -4.6); f2.rotation.set(-.55, 1.1, .2);
    // Fluido
    const nivel = 1.42, tn = nivel / N.H, rN = N.R(tn) - .07, cN = N.C(tn);
    const matFl = liquido({ cor: '#f3efc4', turvo: '#c9b04a', dist: 1.7, espessura: 1.1, opaco: .5 });
    const corpoFl = grade(48, 26, (u, v, o) => { const a = u * TAU, t = mix(.012, tn, v), rr = Math.max(.002, N.R(t) - .066); o.set(Math.sin(a) * rr, N.H * t, Math.cos(a) * rr + N.C(t)); }, { fecha: true });
    const sup = grade(48, 20, (u, v, o) => { const a = u * TAU; o.set(Math.sin(a) * v * rN, nivel + .02 * v ** 14, Math.cos(a) * v * rN + cN); }, { fecha: true, vira: false }), supY = sup.attributes.position.array.slice();
    const mFl = malha(corpoFl, matFl, nep, false), mSup = malha(sup, liquido({ cor: '#f7f4d6', turvo: '#d8c564', dist: 3, espessura: .2, opaco: .45, side: THREE.DoubleSide }), nep, false); mFl.renderOrder = 1; mSup.renderOrder = 2;
    // Restos de presas no fundo
    const matResto = organico({ color: '#1d0f07', roughness: .6 }); const restos = [];
    for (let i = 0; i < 26; i++) { const a = r() * TAU, d = Math.sqrt(r()) * .27; restos.push({ m: matriz(V(Math.sin(a) * d, .42 + r() * .16, Math.cos(a) * d - .27), rumo(V(r() - .5, r() * .4, r() - .5), r() * 6), V(.05 + r() * .05, .06 + r() * .1, .04 + r() * .04)) }); }
    nep.add(repete(new THREE.SphereGeometry(1, 7, 5), matResto, restos));

    /* Sarracenia: três trombetas com capuz reticulado */
    const matSar = organico({ side: THREE.DoubleSide, roughness: .5, clearcoat: .2, luz: '#ffe9c8', luzK: .95, mascara: 'smoothstep(2.2,4.,p.y)*.85+.15',
      cor: `float a=u.x*30.;float al=smoothstep(2.5,3.9,p.y+fbm(p*2.)*.7);vec2 g=vec2(a+vn(p*4.)*.7,p.y*2.6+vn(p*3.+5.)*.5);vec3 q=vor(g);float w=fwidth(g.x)*1.2;float rede=1.-smoothstep(.03+w*.4,.13+w,q.y-q.x);
        float pr=1.-smoothstep(.05,.16+w,abs(fract(a/3.+vn(p*2.)*.22)-.5));vec3 vd=mix(vec3(.13,.24,.045),vec3(.24,.36,.08),fbm(p*2.));vec3 br=mix(vec3(.86,.85,.72),vec3(.72,.8,.5),fbm(p*3.)*.6);
        C=mix(vd,br,al);C=mix(C,vec3(.42,.02,.035),max(rede*.95*al,pr*mix(.35,.8,al)));`, altura: 'fbm(p*vec3(9.,3.,9.))*.02+fbm(p*30.)*.004' });
    const trombeta = (H, x, z, giro, e) => {
      const g = new THREE.Group(); g.position.set(x, alt(x, z) - .05, z); g.rotation.set(0, giro, 0); g.scale.setScalar(e); cena.add(g);
      const R = curva([[0, .09], [.15, .12], [.45, .2], [.75, .34], [.93, .47], [1, .55]]), C = curva([[0, 0], [.5, -.12], [1, .1]]);
      const p = (a, t, d, o) => { const rr = R(t) + d; return o.set(Math.sin(a) * rr * .95, H * t - Math.cos(a) * .12 * sstep(.8, 1, t) + C(t) * .2, Math.cos(a) * rr + C(t)); };
      malha(grade(32, 34, (u, v, o) => p(u * TAU, v, 0, o), { fecha: true }), matSar, g); malha(grade(24, 14, (u, v, o) => p(u * TAU, .45 + v * .55, -.03, o), { fecha: true, vira: true }), matSar, g);
      const bd = []; for (let i = 0; i <= 26; i++) bd.push(p(mix(-2.35, 2.35, i / 26), 1, .015, V()));
      malha(tubo(bd, v => .05 * Math.pow(Math.sin(Math.PI * clamp(v, .015, .985)), .35), { lados: 7, seg: 36 }), organico({ roughness: .25, clearcoat: .9, color: '#8f1f24', luz: '#ff8060', luzK: .5 }), g);
      const eixo = new THREE.CatmullRomCurve3([V(0, H - .42, -.33), V(0, H - .02, -.45), V(0, H + .4, -.58), V(0, H + .86, -.5), V(0, H + 1.14, 0), V(0, H + 1.1, .62), V(0, H + .86, 1.02)]), larg = curva([[0, .3], [.14, .38], [.3, .33], [.46, .56], [.68, .94], [.84, .86], [.95, .5], [1, .16]]), pt = V(), tg = V();
      malha(grade(26, 30, (u, v, o) => { const s = u * 2 - 1, w = larg(v); eixo.getPointAt(v, pt); eixo.getTangentAt(v, tg); const nx = V(0, -tg.z, tg.y); // para dentro da curva
        const c = mix(.55, .3, sstep(0, .5, v)), on = Math.sin(v * 24 + s * 3) * .1 * Math.abs(s) ** 3 * sstep(.35, .65, v) + Math.sin(v * 51) * .02 * s ** 4;
        o.copy(pt).add(V(s * w * (1 - .14 * s * s), 0, 0)).addScaledVector(nx, s * s * w * c + on); }), matSar, g);
      malha(grade(3, 42, (u, v, o) => { p(0, mix(.05, .97, v), 0, o); o.z += u * .16 * Math.sin(Math.PI * v) + .005; o.x += Math.sin(v * 12) * .02 * u; }), matSar, g);
      return g;
    };
    const s1 = trombeta(3.9, -2.55, -.95, .75, 1); trombeta(3.0, -3.25, .1, .35, .92); trombeta(3.5, -1.75, -2.4, .5, .95);

    /* Cephalotus: jarros baixos e pilosos */
    const matCep = organico({ roughness: .5, clearcoat: .3, luz: '#d07a3a', luzK: .55, cor: 'float n=fbm(p*vec3(5.,3.,5.)+1.);C=mix(vec3(.2,.27,.05),vec3(.27,.028,.03),smoothstep(.38,.58,n+u.y*.18));C*=mix(.7,1.15,vn(p*40.));', altura: 'fbm(p*22.)*.02' });
    const matCepL = organico({ side: THREE.DoubleSide, roughness: .24, clearcoat: .9, clearcoatRoughness: .12, color: '#5e0c12', luz: '#ff5030', luzK: .5, cor: 'C*=mix(.5,1.5,vn(p*14.));' });
    const matJan = organico({ side: THREE.DoubleSide, roughness: .35, clearcoat: .5, luz: '#fff0d0', luzK: 1.3, cor: 'float an=atan(p.x,p.z+.06);float f=abs(fract(an*2.6+.5+vn(p*9.)*.12)-.5)*2.;float jn=smoothstep(.36,.6,f)*smoothstep(.12,.3,length(p.xz))*(1.-smoothstep(.62,.74,length(p.xz)));C=mix(vec3(.34,.03,.035),vec3(.82,.8,.62),jn);', altura: 'fbm(p*18.)*.015' });
    const cerdas = [], ceph = (x, z, giro, e) => {
      const g = new THREE.Group(); g.position.set(x, alt(x, z) - .02, z); g.rotation.set(-.12, giro, 0); g.scale.setScalar(e); cena.add(g);
      const J = jarro({ H: 1.25, voltas: 32, seg: 18, fino: 4, tomba: .16, nuca: .06, esp: .05, estrias: 22, relevo: .05, dente: .17, labioLat: .1, nLabio: 10, perfil: [[0, .06], [.08, .34], [.25, .56], [.5, .6], [.78, .5], [1, .45]], eixo: [[0, -.06], [1, 0]], labio: [[-.12, -.14], [-.1, .02], [0, .1], [.1, .05], [.13, -.05]] });
      malha(J.fora, matCep, g); malha(J.dentro, organico({ roughness: .3, clearcoat: .6, cor: 'C=mix(vec3(.5,.55,.25),vec3(.12,.01,.015),smoothstep(.85,.4,u.y));' }), g); malha(J.labio, matCepL, g);
      const w = V(), al = (a, v, k, o) => { J.P(a + (k - .5) * .1, mix(.1, .95, v), 0, o); const h = Math.sin(Math.PI * clamp(v * 1.05)) * .11 * Math.sin(Math.PI * k); o.x += Math.sin(a) * h; o.z += Math.cos(a) * h; return o; };
      for (const a of [0, .75, -.75]) { malha(grade(4, 16, (u, v, o) => al(a, v, u, o)), matCep, g); g.updateMatrixWorld(true);
        for (let i = 0; i < 26; i++) { al(a, .04 + r() * .92, .2 + r() * .6, w); const d = V(Math.sin(a) + (r() - .5) * .9, (r() - .3) * .7, Math.cos(a) + (r() - .5) * .9).transformDirection(g.matrixWorld); cerdas.push({ m: matriz(w.clone().applyMatrix4(g.matrixWorld), rumo(d), V(.6, mix(.7, 1.4, r()), .6)) }); } }
      const l = new THREE.Group(); J.P(Math.PI, 1, 0, w); l.position.copy(w).add(V(0, .07, 0)); l.rotation.x = -.62; g.add(l);
      const dm = s => (u, v, o) => { const a = u * TAU, k = v * .58; o.set(Math.sin(a) * k * 1.05, .22 * (1 - v * v) + s * .02 * (1 - v ** 4) + .012 * Math.cos(a * 22) * v ** 3, .56 - Math.cos(a) * k); };
      malha(mergeGeometries([grade(40, 6, dm(1), { fecha: true }), grade(40, 6, dm(-1), { fecha: true, vira: true })]), matJan, l);
    };
    ceph(2.35, 1.0, .1, 1.05); ceph(3.35, .25, -.35, .8); ceph(3.0, 1.75, -.5, .62);
    cena.add(repete(tubo([V(), V(.004, .08, 0), V(.03, .17, 0)], v => .0085 * (1 - v * .85), { lados: 4, seg: 3 }), organico({ color: '#f1e6d4', roughness: .4, luz: '#ffe6c0', luzK: 1 }), cerdas));

    /* Chão */
    const chao = malha(grade(44, 44, (u, v, o) => { const x = (u - .5) * 26, z = (.5 - v) * 26; o.set(x, alt(x, z) - .03, z); }), organico({ roughness: .9, cor: 'C=mix(vec3(.018,.012,.006),vec3(.06,.05,.018),fbm(p*3.));', altura: 'fbm(p*9.)*.09' }), cena, false); chao.receiveShadow = true;
    musgo(cena, r, { raio: 7, n: denso(1700), nf: 12, alt, cores: ['#40561a', '#667f24', '#8fa63a', '#b0b552', '#8d5a34', '#a24a37'], fora: (x, z) => Math.hypot(x, z + .4) < .22 });
    // Capim e folhas fora de foco, para dar profundidade
    const relva = []; for (let i = 0; i < 46; i++) { const a = mix(1.9, 5.0, r()), D = mix(5.5, 10, r()), x = Math.sin(a) * D, z = Math.cos(a) * D; relva.push({ m: matriz(V(x, alt(x, z) - .2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + mix(.1, .5, r()), 0, r() * TAU, 'YXZ')).premultiply(new THREE.Quaternion().setFromAxisAngle(Y, r() * TAU)), V(mix(.6, 1.6, r()), 1, mix(.8, 1.9, r()))), c: hex(['#7f9a3c', '#a4b452', '#5f7f35', '#b9a45a'][i % 4]) }); }
    cena.add(repete(lamina({ L: 3, W: .13, arco: .3, nu: 4, nv: 8, onda: 0 }), organico({ side: THREE.DoubleSide, roughness: .5, luz: '#b8d050', luzK: 1 }), relva));
    const casca = organico({ roughness: .85, cor: 'C=mix(vec3(.05,.028,.014),vec3(.2,.13,.07),fbm(p*vec3(16.,3.,16.)));', altura: 'fbm(p*vec3(22.,4.,22.))*.05' });
    [[-1.1, 2.0, 2.3, .4, .07], [1.0, 2.5, 1.7, 2.2, .05], [-3.6, 1.8, 1.9, 1.2, .06]].forEach(([x, z, L, a, e]) => { const p = []; for (let i = 0; i <= 6; i++) { const k = i / 6 - .5, X = x + Math.cos(a) * L * k, Z = z + Math.sin(a) * L * k; p.push(V(X + (r() - .5) * .12, alt(X, Z) + .1 + e, Z + (r() - .5) * .12)); } malha(tubo(p, v => e * (1 - v * .5) * (.9 + .2 * Math.sin(v * 25)), { lados: 9, seg: 36 }), casca, cena); });

    /* Formiga: contorna, escorrega, cai, se debate, afunda */
    const matF = organico({ color: '#30140a', roughness: .3, clearcoat: .7, clearcoatRoughness: .2, cor: 'C*=mix(.6,1.3,vn(p*7.));', altura: 'vn(p*36.)*.012' });
    const fo = formiga(matF, .098); nep.add(fo);
    const resp = gotas(nep, liquido({ cor: '#f3efc4', turvo: '#d8c564', opaco: .7 }), 24, { g: -7, chao: p => Math.hypot(p.x, p.z - cN) < rN ? nivel : -1e4, some: .25 });
    const S = { e: 'anda', a: A + .95, v: .5, dv: 0, t: 0, p: V(), vel: V(), w: V(), f: 0, onda: 0, ox: 0, oz: 0, ciclos: 0, fuga: 0 };
    const pp = V(), pn = V(), cima = V(), tq = new THREE.Quaternion(), ALVO = A + Math.PI - .1, raioIn = y => N.R(clamp(y / N.H)) - N.esp - .1;
    let molhado = true;
    const nova = () => { S.e = 'anda'; S.a = A + .95; S.v = .5; S.dv = 0; S.t = 0; fo.visible = true; fo.scale.setScalar(.098); };
    const naBorda = (a, v) => { N.labioEm(a, v, pp, false); N.labioEm(a + .02, v, pn, false); q.copy(pn).sub(pp).normalize(); N.labioEm(a, Math.min(1, v + .03), pn, false); q2.copy(pn).sub(pp); cima.crossVectors(q2, q).normalize(); if (cima.y < 0 && v > .3) cima.negate(); };
    const estado = { anda: 'contornando a borda', seco: 'borda seca: apoio firme', escorrega: 'perdendo o apoio', cai: 'em queda livre', debate: 'debatendo-se no fluido', afunda: 'afundando' };
    const mudaSup = (dt, t) => {
      S.onda *= Math.exp(-dt * 1.3); const p = sup.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = supY[i * 3], z = supY[i * 3 + 2], d = Math.hypot(x - S.ox, z - S.oz); p.array[i * 3 + 1] = supY[i * 3 + 1] + S.onda * Math.exp(-d * 1.6) * Math.cos(d * 17 - t * 13) + Math.sin(x * 5 + t) * .0025; }
      p.needsUpdate = true; normais(sup, 48);
    };
    compacta(cena);
    return {
      rotulos: [['Perístoma estriado', () => N.labioEm(A + 2.35, .62, V(), false).add(nep.position)], ['Zona cerosa', () => N.P(A + Math.PI, .74, -.06, V()).add(nep.position)], ['Fluido digestivo', () => V(.45, .95, .6).add(nep.position)], ['Tampa (opérculo)', () => tampa.localToWorld(V(.3, .1, 1.5))],
        ['<em>Nepenthes</em>', () => V(.6, .45, .55).add(nep.position)], ['<em>Sarracenia</em>: capuz', () => s1.localToWorld(V(0, 5, .3))], ['<em>Cephalotus</em>', V(2.4, 1.15, 1.45)]],
      leituras: [['est', 'Formiga'], ['cic', 'Quedas']],
      controles: [{ tipo: 'linha', itens: [{ id: 'solta', texto: 'Soltar formiga', principal: true, acao: nova }, { id: 'umid', texto: 'Borda molhada', liga: true, acao: v => { molhado = v; u01.value = +v; matLabio.clearcoat = v ? 1 : .1; matLabio.roughness = v ? .2 : .55; if (S.e === 'escorrega' && !v) S.e = 'anda'; } }] }],
      depura: () => ({ estado: S.e, ciclos: S.ciclos, fuga: S.fuga }), prova: v => { molhado = v; },
      tick(t, dt) {
        S.t += dt; const an = fo.userData.anda;
        if (S.e === 'anda') {
          const alvo = !molhado || S.a < ALVO, vel = CALMO ? .4 : .55; S.a += alvo ? vel * dt : 0; S.f += dt * 13; naBorda(S.a, .5 + .06 * Math.sin(t * 1.7));
          fo.position.copy(pp).addScaledVector(cima, .004); fo.quaternion.slerp(base(q, cima, tq), 1 - Math.exp(-dt * 12)); an(S.f, alvo ? 1 : .25);
          const visivel = (S.a - (A + .72)) % TAU; if (molhado && S.a >= ALVO) { S.e = 'escorrega'; S.v = .5; S.dv = .02; S.t = 0; }
          else if (S.a > A - .82 + TAU) S.a = A + .82; // salta o trecho removido pelo corte
        } else if (S.e === 'escorrega') {
          S.dv += dt * (.35 + S.t * 1.5); S.v -= S.dv * dt; S.a += dt * .1; naBorda(S.a, Math.max(S.v, .02)); S.f += dt * 26;
          fo.position.copy(pp).addScaledVector(cima, .004); base(q.clone().multiplyScalar(Math.cos(S.t * 1.6)).add(q2.clone().normalize().multiplyScalar(-Math.sin(S.t * 1.6))), cima, tq); fo.quaternion.slerp(tq, 1 - Math.exp(-dt * 8)); an(S.f, 1.5, 1);
          if (S.v <= .03) { S.e = 'cai'; S.t = 0; S.p.copy(fo.position); S.p.y -= .06; S.vel.set(-Math.sin(S.a) * .5, -.7, -Math.cos(S.a) * .5); S.w.set(4 + r() * 3, r() * 3, 3); }
        } else if (S.e === 'cai' || S.e === 'debate' || S.e === 'afunda') {
          const dentro = S.p.y < nivel, cz = N.C(clamp(S.p.y / N.H));
          if (S.e === 'cai') { S.vel.y -= 5.2 * dt; S.f += dt * 30; tq.setFromEuler(new THREE.Euler(S.w.x * dt, S.w.y * dt, S.w.z * dt)); fo.quaternion.multiply(tq); an(S.f, 1.6, 1);
            if (dentro) { S.e = 'debate'; S.t = 0; S.onda = .075; S.ox = S.p.x; S.oz = S.p.z; for (let i = 0; i < 12; i++) resp.lanca(V(S.p.x, nivel + .03, S.p.z), V((r() - .5) * 1.4, 1.2 + r() * 1.5, (r() - .5) * 1.4), .012 + r() * .02); S.vel.multiplyScalar(.25); } }
          else if (S.e === 'debate') {
            // Empuxo pelo volume submerso, com arrasto viscoso
            const sub = clamp((nivel - S.p.y + .05) / .1); S.vel.y += (-5.2 + 11 * sub) * dt; S.vel.multiplyScalar(Math.exp(-3.4 * dt * sub)); const vai = Math.exp(-S.t * .22);
            S.vel.x += (noise(t * 2.2, 3) - .5) * 5 * vai * dt; S.vel.z += (noise(t * 2.2, 9) - .5) * 5 * vai * dt; S.f += dt * 24 * vai; an(S.f, 1.5 * vai, 1); if (r() < dt * 3 * vai) { S.onda = Math.max(S.onda, .02); S.ox = S.p.x; S.oz = S.p.z; }
            base(V(Math.sin(t * .8), .15 * Math.sin(t * 5), Math.cos(t * .8)), V(.25 * Math.sin(t * 4), 1, .2 * Math.cos(t * 3.3)), tq); fo.quaternion.slerp(tq, 1 - Math.exp(-dt * 5)); if (S.t > 7) { S.e = 'afunda'; S.t = 0; } }
          else { S.vel.y = mix(S.vel.y, -.24, dt * 2); S.vel.x *= Math.exp(-dt * 2); S.vel.z *= Math.exp(-dt * 2); an(S.f, .3); fo.scale.setScalar(.098 * (1 - sstep(4.5, 6.5, S.t))); if (S.t > 6.6) { S.ciclos++; nova(); return; } }
          S.p.addScaledVector(S.vel, dt); const lim = Math.max(.02, raioIn(S.p.y)), dx = S.p.x, dz = S.p.z - cz, d = Math.hypot(dx, dz);
          if (d > lim) { const nx = dx / d, nz = dz / d, vn = S.vel.x * nx + S.vel.z * nz; S.p.x = nx * lim; S.p.z = cz + nz * lim; if (vn > 0) { S.vel.x -= nx * vn * 1.3; S.vel.z -= nz * vn * 1.3; } }
          if (S.p.y < .42) { S.p.y = .42; S.vel.y = 0; }
          S.fuga = Math.max(S.fuga, Math.hypot(S.p.x, S.p.z - cz) - lim); fo.position.copy(S.p);
        }
        mudaSup(dt, t); resp.tick(dt);
        le('est', estado[S.e === 'anda' && !molhado ? 'seco' : S.e]); le('cic', String(S.ciclos));
      },
    };
  },
});

/* ═════════════ Vista 2 · Tricoma urticante ═════════════ */
VISTAS.push({
  tema: 1, id: 'tricomas', aba: 'Tricomas', titulo: 'Tricoma urticante', cam: [.5, .16], alvo: [.2, 3.9, 0], tam: [6.4, 8.2], abre: 26, polar: .56, ao: .4,
  lead: 'Cada pelo da urtiga é uma célula só: base inchada, haste rígida como vidro e uma ponta feita para quebrar. O toque transforma o pelo em agulha.',
  observar: ['A ponta se parte num plano inclinado e deixa um bisel, como o de uma agulha hipodérmica.', 'O bulbo é comprimido e perde volume enquanto o conteúdo passa para a pele.', 'Ao afastar o dedo, as gotas restantes caem em trajetória balística.', 'Em volta há pelos simples, sem veneno, e células da epiderme encaixadas como quebra-cabeça.'],
  ciencia: ['A haste é endurecida por sílica perto da ponta e por cálcio mais abaixo.', 'O líquido de Urtica dioica contém histamina, acetilcolina e serotonina, entre outros compostos.', 'A variação de volume do bulbo é ilustrativa, sem valor medido.'],
  escala: 'Pelo real: 1 a 2 mm. A curva no alto da cena é a ponta de um dedo.',
  monta({ cena, r, le }) {
    ambiente(cena, { semente: 5, faixas: [[0, '#f3f6ea'], [.25, '#cfdcc0'], [.45, '#8fae7c'], [.58, '#4f7343'], [.75, '#23381f'], [1, '#0f190e']], env: .85,
      manchas: [{ n: 40, y: [.25, .7], r: [60, 150], a: [.15, .45], cores: ['#2f5428', '#5b8447', '#b7cf97', '#dbe5c4'] }, { n: 40, y: [.25, .6], r: [14, 40], a: [.06, .24], disco: true, cores: ['#ffffff', '#e9f5cf'] }],
      paineis: [{ az: 2.5, el: .5, w: 7, h: 12, k: 13, cor: '#fffaf0' }, { az: -1.1, el: .3, w: 3, h: 16, k: 9, cor: '#eaf4ff' }, { az: 1.3, el: .15, w: 1.6, h: 14, k: 9 }] });
    sol(cena, { de: V(-4, 7, -5), cor: '#fff3dc', k: 3.3, raio: 7.5, centro: V(0, 3, 0) }); contra(cena, V(6, 5, 7), '#e4eeff', .9);
    const add = (g, m, s = true) => { const q = new THREE.Mesh(g, m); q.castShadow = s; q.receiveShadow = true; cena.add(q); return q; };
    const alt = (x, z) => (fbm(x * .16 + 3, z * .16 + 1) - .5) * 1.5 - .012 * (x * x + z * z) + .34 * Math.exp(-(x * x + z * z) / 5);

    /* Epiderme: células encaixadas em contorno sinuoso */
    const CEL = 'vec2 cel(vec3 p){vec2 q=p.xz*1.05;q+=.1*vec2(sin(p.z*6.2+sin(p.x*3.1)),sin(p.x*6.6+sin(p.z*2.7)));vec3 v=vor(q);return vec2(v.y-v.x,v.z);}';
    const matEp = organico({ roughness: .42, clearcoat: .3, clearcoatRoughness: .32, luz: '#8fc046', luzK: .6, glsl: CEL,
      cor: 'vec2 c=cel(p);float b=smoothstep(.02,.16,c.x);vec3 g=mix(vec3(.075,.17,.028),vec3(.15,.27,.05),c.y);C=mix(vec3(.23,.34,.1),g,b);C*=mix(.82,1.12,fbm(p*1.6));float cl=smoothstep(.62,.7,vn(p*9.))*b*nit(9.);C=mix(C,vec3(.05,.15,.015),cl*.6);',
      altura: 'smoothstep(0.,.34,cel(p).x)*.055+fbm(p*2.2)*.05+vn(p*24.)*.003', rug: 'R+=(fbm(p*5.)-.5)*.2;' });
    add(grade(76, 76, (u, v, o) => { const x = (u - .5) * 34, z = (.5 - v) * 34; o.set(x, alt(x, z), z); }), matEp, false);
    // Estômatos
    const lab = [], poro = []; for (let i = 0; i < 34; i++) { const a = r() * TAU, d = 1.9 + r() * 8, x = Math.sin(a) * d, z = Math.cos(a) * d, y = alt(x, z) + .075, g = r() * TAU; for (const s of [0, Math.PI]) lab.push({ m: matriz(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(Y, g + s), V(.27, .15, .3)) }); poro.push({ m: matriz(V(x, y - .005, z), new THREE.Quaternion().setFromAxisAngle(Y, g), V(.018, .012, .15)) }); }
    cena.add(repete(tubo([V(0, 0, .95), V(.3, .06, .62), V(.42, .08, 0), V(.3, .06, -.62), V(0, 0, -.95)], v => .1 + .13 * Math.sin(Math.PI * v), { lados: 10, seg: 16 }), organico({ color: '#5d8f2e', roughness: .4, clearcoat: .3, luz: '#a8d45a', luzK: .5 }), lab));
    cena.add(repete(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshStandardMaterial({ color: 0x0a1206, roughness: .9 }), poro, false));

    /* Tricoma principal */
    const TOPO = 6.35, dx = y => .16 * Math.pow(clamp((y - 1.6) / 4.8), 2);
    const perf = k => [[.72, .12], [.95, mix(.3, .27, k)], [1.3, mix(.6, .45, k)], [1.62, mix(.68, .5, k)], [1.95, mix(.55, .45, k)], [2.3, .36], [2.9, .255], [3.9, .17], [5.1, .1], [6.0, .058], [TOPO, .05]];
    const corpo = k => { const R = curva(perf(k)); return grade(44, 72, (u, v, o) => { const a = u * TAU, y = mix(.72, TOPO, v), q = R(y), cort = sstep(.93, 1, v) * Math.cos(a - .6) * .13; o.set(Math.sin(a) * q + dx(y), y + cort, Math.cos(a) * q); }, { fecha: true }); };
    const morfa = (a, b) => { a.morphAttributes.position = [b.attributes.position]; a.morphAttributes.normal = [b.attributes.normal]; return a; };
    // Parede hialina: quase invisível de frente, densa e brilhante no contorno, como sílica
    const HIA = (a, b) => organico({ transparent: true, roughness: .07, clearcoat: 1, clearcoatRoughness: .02, ior: 1.46, color: '#eef6e4', envMapIntensity: 1.5, luz: '#f4ffe0', luzK: .9, altura: 'vn(p*vec3(9.,2.,9.))*.006', saida: `float fr=pow(1.-saturate(abs(dot(normal,geometryViewDir))),1.7);float br=max(O.r,max(O.g,O.b));A=clamp(mix(${a},${b},fr)+smoothstep(.75,1.6,br)*.7,0.,1.);O*=mix(.85,1.15,fr);` }), vidro = HIA('.16', '.97');
    const haste = add(morfa(corpo(0), corpo(1)), vidro); haste.renderOrder = 3;
    // Conteúdo: coluna interna que recua quando o líquido sai
    const uNiv = { value: 6.2 }, matSuco = organico({ transparent: true, opacity: .8, depthWrite: false, roughness: .12, luz: '#e8e27a', luzK: .8, u: { uNiv }, cor: 'C=mix(vec3(.55,.62,.2),vec3(.8,.8,.42),smoothstep(1.,3.4,p.y));', saida: 'if(p.y>uNiv)discard;A*=mix(.75,1.,vn(p*5.));', glsl: 'uniform float uNiv;' });
    const dent = k => { const R = curva(perf(k)); return grade(26, 50, (u, v, o) => { const a = u * TAU, y = mix(.85, TOPO - .06, v), q = R(y) * .74; o.set(Math.sin(a) * q + dx(y), y, Math.cos(a) * q); }, { fecha: true }); };
    const suco = add(morfa(dent(0), dent(1)), matSuco, false); suco.renderOrder = 1;
    const nuc = add(esfera(.12, .09, .1, .17, 1.36, .22), organico({ color: '#b9a94c', roughness: .4, luz: '#e6d060' }), false); nuc.renderOrder = 0;
    // Pedestal multicelular
    const PED = 'vec3 pc(vec3 p,vec2 u){return vor(vec2(u.x*13.,p.y*2.7+sin(u.x*44.)*.12));}';
    const Rp = curva([[-.4, 2.5], [-.1, 1.85], [.2, 1.32], [.6, .98], [1.0, .84], [1.28, .78], [1.42, .7]]);
    add(mergeGeometries([grade(72, 30, (u, v, o) => { const a = u * TAU, y = mix(-.4, 1.42, v), q = Rp(y) * (1 + .014 * Math.sin(a * 13 + y * 2)); o.set(Math.sin(a) * q, y + .05 * Math.sin(a * 13) * v ** 6, Math.cos(a) * q); }, { fecha: true }), grade(72, 8, (u, v, o) => { const a = u * TAU, q = mix(.7, .5, v); o.set(Math.sin(a) * q, 1.42 + .05 * Math.sin(a * 13) * (1 - v) + .05 * Math.sin(v * Math.PI) - v * .3, Math.cos(a) * q); }, { fecha: true })]),
      organico({ roughness: .4, clearcoat: .35, clearcoatRoughness: .3, luz: '#a6d152', luzK: .85, glsl: PED, cor: 'vec3 c=pc(p,u);C=mix(vec3(.3,.42,.13),mix(vec3(.12,.24,.035),vec3(.2,.32,.07),c.z),smoothstep(.02,.16,c.y-c.x));C=mix(C,vec3(.4,.22,.13),smoothstep(.9,1.42,p.y)*.45);', altura: 'smoothstep(0.,.42,pc(p,u).y-pc(p,u).x)*.04' }));
    // Ponta destacável
    const ponta = add(mergeGeometries([esfera(.088, .1, .088, .03, .2, 0, 20, 14), tubo([V(0, 0, 0), V(.008, .07, 0), V(.025, .15, 0)], v => .05 - .012 * v, { lados: 14, seg: 8 })]), liquido({ cor: '#ffffff', turvo: '#f0f6e4', dist: 4, ior: 1.46, espessura: .15, opaco: .42 })); ponta.material.dispose(); ponta.material = HIA('.4', '1.'); const P0 = V(dx(TOPO), TOPO - .02, 0); ponta.renderOrder = 4;

    /* Outros pelos, desfocados em volta */
    const pouco = curva(perf(0)), gH = grade(12, 24, (u, v, o) => { const a = u * TAU, y = mix(.72, TOPO + .1, v); let q = pouco(y); if (v > .96) q *= 1.5 * Math.sqrt(Math.max(0, 1 - (v - .97) / .03 * .9)); o.set(Math.sin(a) * q + dx(y), y, Math.cos(a) * q); }, { fecha: true });
    const gP = grade(18, 9, (u, v, o) => { const a = u * TAU, y = mix(-.4, 1.42, v); o.set(Math.sin(a) * Rp(y), y, Math.cos(a) * Rp(y)); }, { fecha: true }), outros = [[-3.9, -3.4, .9], [4.6, -4.6, 1], [-6.6, -7.5, 1.05], [1.4, -8.6, .95], [7.6, -9.5, 1.1], [-2.4, -11.5, 1], [-9.5, -3, .9], [8.2, -1.6, .85]].map(([x, z, s]) => ({ m: matriz(V(x, alt(x, z) - .05, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - .5) * .3, r() * 6, (r() - .5) * .3)), s) }));
    cena.add(repete(gH, organico({ transparent: true, color: '#e9f3da', roughness: .3, clearcoat: .5, clearcoatRoughness: .3, luz: '#f2ffd8', luzK: 1, saida: 'A=mix(.3,.92,pow(1.-saturate(abs(dot(normal,geometryViewDir))),1.6));' }), outros)); cena.add(repete(gP, organico({ color: '#5f8a34', roughness: .5, luz: '#a6d152', luzK: .8 }), outros));
    const simples = []; for (let i = 0; i < denso(150); i++) { const a = r() * TAU, d = 1.9 + Math.pow(r(), .7) * 12, x = Math.sin(a) * d, z = Math.cos(a) * d; if (z > 6) continue; simples.push({ m: matriz(V(x, alt(x, z), z), new THREE.Quaternion().setFromAxisAngle(Y, r() * TAU), mix(.7, 1.5, r())) }); }
    cena.add(repete(tubo([V(), V(.03, .4, 0), V(.2, .85, .02), V(.52, 1.18, .04)], v => .04 * (1 - v * .93), { lados: 7, seg: 10 }), organico({ transparent: true, color: '#e4eed2', roughness: .2, clearcoat: .8, luz: '#f2ffd8', luzK: 1, saida: 'A=mix(.38,.95,pow(1.-saturate(abs(dot(normal,geometryViewDir))),1.5));' }), simples));

    /* Ponta do dedo: cristas papilares, poros de suor e vermelhidão no ponto da picada */
    const uP = { value: 0 }, CR = 'float cri(vec3 p){vec2 q=p.xz;q+=.5*vec2(vn(p*.42+3.),vn(p*.42+9.));return length((q-vec2(2.4,-.9))*vec2(1.,.82))*6.2832/.98;}';
    const criJS = (x, z) => { const a = x + .5 * noise(x * .42 + 3, 3, z * .42 + 3), b = z + .5 * noise(x * .42 + 9, 9, z * .42 + 9); return Math.hypot(a - 2.4, (b + .9) * .82) * TAU / .98; };
    const pele = organico({ roughness: .46, sheen: .25, sheenRoughness: .4, sheenColor: hex('#ffd9c4'), clearcoat: .16, clearcoatRoughness: .45, luz: '#ff5a34', luzK: .55, u: { uP }, glsl: 'uniform float uP;' + CR,
      cor: 'float c=.5+.5*sin(cri(p));C=mix(vec3(.4,.165,.098),vec3(.62,.335,.225),smoothstep(.05,.8,c));C*=mix(.88,1.08,fbm(p*1.2));float d=length(p.xz);C=mix(C,vec3(.62,.07,.045),uP*exp(-d*d/2.6)*.8);C=mix(C,vec3(.8,.42,.33),uP*exp(-d*d/.28)*.6);C=mix(C,vec3(.2,.02,.02),uP*exp(-d*d/.006));',
      altura: 'vn(p*13.)*.016+fbm(p*34.)*.007-.05*smoothstep(.75,.95,sin(cri(p)))*smoothstep(.75,.97,vn(vec3(p.x*2.6,3.,p.z*2.6)))', rug: 'R-=.12*smoothstep(.4,1.,.5+.5*sin(cri(p)));' });
    const RD = 8.6, dedo = add(grade(130, 86, (u, v, o) => { const a = u * TAU, d = .02 + v * v * 1.0 * 7.6 + v * .3, x = Math.sin(a) * d, z = Math.cos(a) * d * 1.15; const y = RD - Math.sqrt(Math.max(0, RD * RD - x * x - z * z * .62)); o.set(x, y - .055 * Math.sin(criJS(x, z)) * (1 - .5 * v), z); }, { fecha: true, vira: true }), pele);
    dedo.rotation.z = -.05;

    /* Sequência */
    const gm = liquido({ cor: '#fdfbe6', turvo: '#e6dc86', dist: 1.6, ior: 1.34, espessura: .18, opaco: .7 }), G = gotas(cena, gm, 40, { g: -9.8, arrasto: .25, chao: p => alt(p.x, p.z) + .1, some: 9 });
    const pend = add(new THREE.SphereGeometry(1, 20, 16), gm, false); pend.visible = false;
    const S = { e: 'pronto', t: 0, vol: 1, y: 11.5, pv: V(), pp: P0.clone(), pw: V(), solta: false, saiu: 0, picadas: 0 }, alto = 11.5, toque = TOPO + .24, bt = { el: null };
    const repoe = () => { Object.assign(S, { e: 'repondo', t: 0, solta: false, saiu: 0 }); S.v0 = S.vol; };
    const tocar = () => { if (S.e === 'pronto') { S.e = 'desce'; S.t = 0; } else if (S.e === 'fim') { repoe(); S.depois = true; } };
    const itens = [{ id: 'toca', texto: 'Tocar no pelo', principal: true, acao: tocar }, { id: 'repoe', texto: 'Repor o pelo', acao: () => { S.depois = false; if (S.e !== 'pronto') repoe(); } }];
    const nome = { pronto: 'íntegro', desce: 'dedo se aproxima', quebra: 'ponta partida', injeta: 'injetando na pele', sobe: 'dedo se afasta', fim: 'vazio e aberto', repondo: 'recompondo' };
    const boca = V(dx(TOPO), TOPO, 0);
    return {
      rotulos: [['Ponta frágil', () => ponta.position.clone().add(V(.03, .2, 0))], ['Haste silicificada', V(dx(4.4) + .13, 4.4, 0)], ['Bulbo com veneno', V(.5, 1.75, .3)], ['Pedestal de células', V(-.85, .75, .4)], ['Estômato', () => { const m = new THREE.Matrix4().fromArray(cena.children.find(o => o.isInstancedMesh).instanceMatrix.array, 0); return V().setFromMatrixPosition(m); }], ['Pele do dedo', () => V(-1.2, dedo.position.y + .25, .9)]],
      leituras: [['est', 'Pelo'], ['vol', 'Volume do bulbo'], ['got', 'Gotas no ar']], controles: [{ tipo: 'linha', itens }],
      depura: () => ({ estado: S.e, vol: S.vol, picadas: S.picadas, ponta: S.pp.y }),
      tick(t, dt) {
        S.t += dt; const treme = .01 * Math.sin(t * 2);
        if (S.e === 'pronto') { S.y = alto + .15 * Math.sin(t * .8); S.vol = 1; S.pp.copy(P0); ponta.quaternion.identity(); }
        else if (S.e === 'desce') { S.y = mix(alto, toque, sstep(0, 1.9, S.t)); if (S.t > 1.95) { S.e = 'quebra'; S.t = 0; S.solta = true; S.pv.set(1.5, .9, 1.1); S.pw.set(3, 5, 8); S.picadas++; } }
        else if (S.e === 'quebra') { S.y = mix(toque, TOPO - .42, sstep(0, .5, S.t)); if (S.t > .5) { S.e = 'injeta'; S.t = 0; } }
        else if (S.e === 'injeta') { S.y = TOPO - .42 + treme * .3; S.vol = 1 - .72 * (1 - Math.exp(-S.t * 1.15)); uP.value = sstep(0, 2.6, S.t); if (S.t > 3) { S.e = 'sobe'; S.t = 0; } }
        else if (S.e === 'sobe') {
          S.y = mix(TOPO - .42, alto, sstep(0, 2.2, S.t)); if (S.y > TOPO + .1 && S.saiu < 15) { const n = Math.min(15, Math.floor((S.t - .75) * 13)); while (S.saiu < n) { S.saiu++; const a = r() * TAU, f = mix(.5, 1.9, r()); G.lanca(boca.clone().add(V(0, .06, 0)), V(Math.sin(a) * f, mix(1.4, 4.2, r()), Math.cos(a) * f), mix(.035, .085, r())); S.vol = Math.max(.2, S.vol - .005); } }
          if (S.t > 3.4) { S.e = 'fim'; S.t = 0; } }
        else if (S.e === 'fim') { S.y = alto + .15 * Math.sin(t * .8); }
        else if (S.e === 'repondo') { const k = sstep(0, 1.1, S.t); S.vol = mix(S.v0, 1, k); S.y = mix(S.y, alto, dt * 5); uP.value *= Math.exp(-dt * 4); S.pp.copy(P0); ponta.quaternion.identity(); ponta.scale.setScalar(Math.max(.01, k)); if (S.t > 1.15) { S.e = 'pronto'; S.t = 0; uP.value = 0; if (S.depois) { S.depois = false; tocar(); } } }
        if (S.solta) { // fragmento de vidro: gravidade, giro e repouso na epiderme
          const c = alt(S.pp.x, S.pp.z) + .17; if (S.pp.y > c || S.pv.y > 0) { S.pv.y -= 9.8 * dt; S.pp.addScaledVector(S.pv, dt); ponta.quaternion.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(S.pw.x * dt, S.pw.y * dt, S.pw.z * dt))); if (S.pp.y < c) { S.pp.y = c; if (S.pv.y < -.9) { S.pv.y *= -.28; S.pv.x *= .5; S.pv.z *= .5; S.pw.multiplyScalar(.4); } else S.pv.set(0, 0, 0); } }
        }
        if (S.e !== 'repondo') ponta.scale.setScalar(1); ponta.position.copy(S.pp); dedo.position.y = S.y;
        const k = clamp((1 - S.vol) / .75); haste.morphTargetInfluences[0] = suco.morphTargetInfluences[0] = k; uNiv.value = mix(6.25, 3.1, sstep(0, 1, k)); nuc.position.y = -.05 * k;
        const pg = S.e === 'fim' || (S.e === 'sobe' && S.t > 2) ? clamp((S.e === 'fim' ? S.t + 1.4 : S.t - 2) / 3) : 0; pend.visible = pg > .02; pend.position.copy(boca).add(V(.05, -.04 - pg * .05, .05)); pend.scale.set(.075 * pg, .1 * pg, .075 * pg).addScalar(.001);
        G.tick(dt); le('est', nome[S.e]); le('vol', pct(S.vol)); le('got', String(G.voando));
      },
    };
  },
});

/* ═════════════ Vista 3 · Ráfides e drusas ═════════════ */
VISTAS.push({
  tema: 1, id: 'cristais', aba: 'Cristais', titulo: 'Ráfides e drusas', cam: [.22, .12], alvo: [.15, 0, 0], tam: [8.6, 6.2], abre: 20, polar: .8, ao: .35,
  lead: 'Oxalato de cálcio cristalizado dentro de células especializadas. Em feixe, vira agulha; em bola, vira ouriço. Quem mastiga a folha recebe os dois.',
  observar: ['As ráfides ficam empacotadas em paralelo num idioblasto alongado, cheio de mucilagem.', 'A drusa é um agregado: dezenas de cristais facetados que crescem a partir do mesmo centro.', 'Gire o polarizador até 90°: o fundo apaga e só os cristais continuam brilhando.', 'Com os filtros cruzados, orbite a cena. Cada cristal acende e apaga conforme sua direção.'],
  ciencia: ['As cores do polarizador são simulação didática, com espessura estimada, e não uma medida de birrefringência.', 'Além de ferir, esses cristais ajudam a regular o cálcio da planta.', 'Ráfides são comuns em Araceae, como Dieffenbachia; drusas são comuns em cactos.'],
  escala: 'Uma ráfide real tem de 30 a 200 µm. As duas células foram colocadas lado a lado para comparação.',
  monta({ cena, r, le }) {
    const ceu = ambiente(cena, { semente: 21, faixas: [[0, '#f1f3e4'], [.35, '#e4ead0'], [.55, '#cfdab0'], [.75, '#a9bd84'], [1, '#6f8854']], env: .85,
      manchas: [{ n: 50, y: [.2, .8], r: [50, 120], a: [.1, .35], cores: ['#f4f3da', '#b9cc92', '#93ad68', '#e6dfae'] }],
      paineis: [{ az: 2.8, el: .4, w: 10, h: 10, k: 7 }, { az: -1.3, el: .2, w: 3, h: 14, k: 9, cor: '#eaf2ff' }, { az: 1.1, el: .8, w: 6, h: 3, k: 8 }, { az: .2, el: -.9, w: 9, h: 4, k: 2 }] });
    const L0 = sol(cena, { de: V(-3, 6, 5), k: 2.4, raio: 6, suave: 4 }), L1 = contra(cena, V(4, 2, -6), '#fff6df', 2.2);
    const uX = { value: 0 }, uT = { value: 1 };
    // Luz transmitida entre polarizador e analisador num ângulo X, por canal de cor (nm).
    const POL = `uniform float uX,uT;varying vec3 vEixo;vec3 inter(float al,float nm){vec3 d=3.14159*nm/vec3(612.,549.,464.);vec3 s=sin(d);float c=cos(uX);return vec3(c*c)-sin(2.*al)*sin(2.*(al-uX))*s*s;}`;
    const VE = 'vEixo=normalize((modelViewMatrix*\n#ifdef USE_INSTANCING\ninstanceMatrix*\n#endif\nvec4(0.,1.,0.,0.)).xyz);';
    const crist = (nm, extra) => organico({ flatShading: true, roughness: .06, clearcoat: 1, clearcoatRoughness: .03, ior: 1.6, color: '#eef3ee', envMapIntensity: 1.5, ...(NIVEL === 2 ? { transmission: .8, thickness: .5, attenuationColor: hex('#e9f2df'), attenuationDistance: 3 } : {}), u: { uX, uT }, vdecl: 'varying vec3 vEixo;', glsl: POL.replace('varying vec3 vEixo;', ''), vert: VE, luz: '#ffffff', luzK: .7,
      cor: 'C=mix(vec3(.62,.68,.62),vec3(.92,.94,.9),fbm(p*vec3(5.,1.6,5.)+vI*20.));',
      saida: `float al=atan(vEixo.y,vEixo.x);float nm=${nm};vec3 I=max(inter(al,nm),0.);float cz=smoothstep(.35,1.45,uX);float fr=pow(1.-saturate(dot(normal,geometryViewDir)),2.);
        vec3 X=I*(1.5+1.3*fr)*mix(.7,1.2,fbm(p*vec3(9.,2.,9.)+vI*9.))+O*.07;O=mix(O*mix(vec3(1.),I/max(cos(uX)*cos(uX),.05),.55*step(.02,uX)*(1.-cz)),X,cz);`, ...extra });

    /* Tecido: poliedros arredondados que se empurram, como parênquima real */
    const cA = V(-1.75, .05, 0), eA = V(1.02, 2.55, 1.02), qA = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -.2), cB = V(2.35, -.35, 0), rB = 1.72;
    const eixo = V(0, 1, 0).applyQuaternion(qA), segA = p => clamp(p.clone().sub(cA).dot(eixo), -1.55, 1.55), cs = [];
    for (let x = -4; x <= 4; x++) for (let y = -2; y <= 2; y++) for (let z = -2; z <= 0; z++) {
      const p = V(x * 1.72 + (y & 1) * .86 + (r() - .5) * .5, y * 1.5 + (z & 1) * .7 + (r() - .5) * .45, z * 1.5 + .15 + (r() - .5) * .4);
      const a = cA.clone().addScaledVector(eixo, segA(p)); if (p.distanceTo(a) < 1.62 || p.distanceTo(cB) < rB + .66) continue; cs.push(p);
    }
    const paredes = [], clor = [], d = V(), nq = V(), RG = 14, tri = [];
    cs.forEach((c, i) => {
      const pl = []; cs.forEach((o, j) => { if (i !== j) { const D = o.distanceTo(c); if (D < 3.2) pl.push([o.clone().sub(c).divideScalar(D), D / 2 - .035]); } });
      const a = cA.clone().addScaledVector(eixo, segA(c)); let D = a.distanceTo(c); pl.push([a.sub(c).divideScalar(D), D - 1.03]); D = cB.distanceTo(c); pl.push([cB.clone().sub(c).divideScalar(D), D - rB - .03]);
      const raio = v => { let s = Math.pow(1 / 1.12, RG); for (const [n, h] of pl) { const k = v.dot(n); if (k > .05) s += Math.pow(k / Math.max(h, .1), RG); } return Math.pow(s, -1 / RG); };
      const g = grade(20, 13, (u, v, o) => { const f = v * Math.PI, t = u * TAU; o.set(Math.sin(f) * Math.sin(t), -Math.cos(f), Math.sin(f) * Math.cos(t)); o.multiplyScalar(raio(d.copy(o).normalize())).add(c); }, { fecha: true }); paredes.push(g);
      const n = c.z > -1.2 ? 13 : 5; for (let k = 0; k < n; k++) { d.set(r() - .5, r() - .5, r() - .5).normalize(); const R = raio(d) - .1; if (R < .25) continue; clor.push({ m: matriz(c.clone().addScaledVector(d, R), rumo(nq.copy(d).add(V((r() - .5) * .3, 0, 0))), V(1, .42, 1).multiplyScalar(mix(.09, .135, r()))), c: hex(['#4f8a1e', '#6aa52c', '#3f7a1c'][k % 3]) }); }
    });
    const PAR = (al, cor) => organico({ transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: .45, clearcoat: .15, clearcoatRoughness: .4, color: cor, u: { uX, uT }, glsl: 'uniform float uX,uT;', altura: 'fbm(p*7.)*.03', luz: '#f4ffd8', luzK: .5,
      saida: `float fr=pow(1.-saturate(abs(dot(normal,geometryViewDir))),1.7);float ap=smoothstep(.0,1.5,uX);A=mix(${al},.92,fr);O=mix(O,vec3(.11,.2,.03)*(.6+.8*saturate(normal.y*.5+.5)),clamp(fr*1.25,0.,1.));O*=mix(1.,.16,ap);O+=vec3(.05,.06,.07)*fr*ap*(.5+.5*sin(atan(normal.y,normal.x)*4.));A*=mix(1.,.8,ap);` });
    const tec = new THREE.Mesh(mergeGeometries(paredes), PAR('.12', '#b8d07e')); tec.renderOrder = 2; cena.add(tec);
    const matClor = organico({ roughness: .4, clearcoat: .4, luz: '#9be03a', luzK: .8, u: { uX, uT }, glsl: 'uniform float uX,uT;', cor: 'C*=mix(.55,1.2,smoothstep(.3,.7,vn(p*7.+vI*30.)));', saida: 'O*=mix(1.,.07,smoothstep(0.,1.5,uX));' });
    cena.add(repete(new THREE.SphereGeometry(1, 8, 5), matClor, clor, false));

    /* Idioblasto e feixe de ráfides */
    const gA = new THREE.Group(); gA.position.copy(cA); gA.quaternion.copy(qA); cena.add(gA);
    const cel = new THREE.Mesh(grade(48, 40, (u, v, o) => { const f = v * Math.PI, t = u * TAU, e = .82, sf = Math.sign(Math.cos(f)) * Math.pow(Math.abs(Math.cos(f)), e); o.set(Math.pow(Math.sin(f), .72) * Math.sin(t) * eA.x, -sf * eA.y, Math.pow(Math.sin(f), .72) * Math.cos(t) * eA.z).multiplyScalar(1 + .02 * noise(t * 2 / 6.28 * 3, v * 5)); }, { fecha: true }), PAR('.05', '#e6ecc8')); cel.renderOrder = 4; gA.add(cel);
    const muc = new THREE.Mesh(grade(32, 28, (u, v, o) => { const f = v * Math.PI, t = u * TAU, k = 1 + .08 * noise(t, v * 4, 2); o.set(Math.sin(f) * Math.sin(t) * .74 * k, -Math.cos(f) * 2.12, Math.sin(f) * Math.cos(t) * .74 * k); }, { fecha: true }), PAR('.045', '#f2efc9')); muc.renderOrder = 3; gA.add(muc);
    const agulha = new THREE.CylinderGeometry(1, 1, 1, 6, 1), pp = agulha.attributes.position; // prisma com duas pontas
    const gAg = mergeGeometries([new THREE.CylinderGeometry(1, 1, .74, 6, 1, true), new THREE.CylinderGeometry(0, 1, .13, 6, 1, true).translate(0, .435, 0), new THREE.CylinderGeometry(1, 0, .13, 6, 1, true).translate(0, -.435, 0)]); agulha.dispose();
    const ag = []; for (let i = 0; i < 190; i++) { const k = Math.sqrt((i + .5) / 190), a = i * GOLD, x = Math.cos(a) * k * .5, z = Math.sin(a) * k * .5, tort = .05 + k * .045; const dir = V(x * tort * 1.4 + (r() - .5) * .045, 1, z * tort * 1.4 + (r() - .5) * .045); ag.push({ m: matriz(V(x, (r() - .5) * .42, z), rumo(dir, r() * 6), V(mix(.017, .027, r()), mix(2.9, 3.6, r()) * (1 - .12 * k * k), mix(.012, .02, r()))) }); }
    const feixe = new THREE.Group(); gA.add(feixe); feixe.add(repete(gAg, crist('mix(180.,620.,vI)*(1.-.45*pow(abs(normal.x),2.))+p.y*120.'), ag));

    /* Drusa: cristais facetados irradiando de um núcleo */
    const gB = new THREE.Group(); gB.position.copy(cB); cena.add(gB);
    const cb = new THREE.Mesh(grade(48, 32, (u, v, o) => { const f = v * Math.PI, t = u * TAU, R = rB * (1 - .06 * noise(Math.sin(t) * 1.6 + 4, Math.cos(f) * 1.6, Math.cos(t) * 1.6)); o.set(Math.sin(f) * Math.sin(t) * R, -Math.cos(f) * R, Math.sin(f) * Math.cos(t) * R); }, { fecha: true }), PAR('.05', '#e2ebc4')); cb.renderOrder = 4; gB.add(cb);
    const gCr = mergeGeometries([new THREE.CylinderGeometry(1, .72, .62, 4, 1, true).translate(0, .31, 0), new THREE.CylinderGeometry(.0, 1, .38, 4, 1, true).translate(0, .81, 0)]), cr = [];
    for (let i = 0; i < 128; i++) { const y = 1 - (i + .5) / 64, s = Math.sqrt(1 - y * y), a = i * GOLD; const dir = V(Math.cos(a) * s, y, Math.sin(a) * s).add(V((r() - .5) * .34, (r() - .5) * .34, (r() - .5) * .34)), L = mix(.72, 1.16, Math.pow(r(), .8)), w = mix(.12, .235, r()); cr.push({ m: matriz(dir.clone().normalize().multiplyScalar(.12), rumo(dir, r() * 6), V(w, L, w * mix(.45, 1, r()))) }); }
    const dru = new THREE.Group(); gB.add(dru); dru.add(repete(gCr, crist('mix(420.,1500.,vI)*mix(.45,1.,1.-abs(normal.y*.6))*(1.15-p.y*.6)'), cr));
    // Núcleo celular da vizinhança, para leitura de escala
    cena.add(repete(esfera(.24, .2, .24), organico({ color: '#d8c48a', roughness: .35, clearcoat: .5, luz: '#fff0b8', u: { uX, uT }, glsl: 'uniform float uX,uT;', cor: 'C*=mix(.7,1.1,fbm(p*14.));C=mix(C,vec3(.45,.2,.08),smoothstep(.75,.9,p.y*2.+p.x*2.));', saida: 'O*=mix(1.,.08,smoothstep(0.,1.5,uX));' }), cs.filter((c, i) => i % 3 === 0 && c.z > -2.2).map(c => ({ m: matriz(c.clone().add(V((r() - .5) * .5, (r() - .5) * .5, .1)), null, 1) })), false));

    let ang = 0; const env0 = [];
    const aplica = v => { ang = v; const x = v * Math.PI / 180; uX.value = x; const c = Math.cos(x) ** 2; ceu.material.color.setScalar(mix(.006, .8, c)); L0.intensity = mix(.12, 2.4, c); L1.intensity = mix(.1, 2.2, c); };
    return {
      rotulos: [['Ráfides em feixe', () => feixe.localToWorld(V(.12, 1.25, .4))], ['Idioblasto', () => gA.localToWorld(V(-.95, -1.2, .3))], ['Drusa', () => gB.localToWorld(V(.75, .75, .55))], ['Cloroplastos', V().setFromMatrixPosition(clor.reduce((a, b) => { const A = V().setFromMatrixPosition(a.m), B = V().setFromMatrixPosition(b.m), a0 = V(.5, 1.9, .9); return A.distanceTo(a0) < B.distanceTo(a0) ? a : b; }).m)], ['Parede celular', cs.reduce((a, b) => a.distanceTo(V(.4, -2.3, .6)) < b.distanceTo(V(.4, -2.3, .6)) ? a : b).clone().add(V(0, -.4, .75))]],
      leituras: [['fundo', 'Luz de fundo'], ['modo', 'Filtros']],
      controles: [{ tipo: 'faixa', id: 'pol', texto: 'Ângulo entre os filtros', min: 0, max: 90, passo: 1, valor: 0, pontas: ['paralelos', 'cruzados'], formato: v => v + '°', acao: aplica }],
      depura: () => ({ ang, fundo: Math.cos(uX.value) ** 2 }),
      tick(t, dt) {
        const k = CALMO ? .02 : .11; feixe.rotation.y += dt * k; dru.rotation.y -= dt * k * .9; dru.rotation.x = Math.sin(t * .13) * .2; feixe.position.y = Math.sin(t * .35) * .05;
        le('fundo', pct(Math.cos(uX.value) ** 2)); le('modo', ang < 5 ? 'paralelos: campo claro' : ang > 85 ? 'cruzados: campo escuro' : 'intermediários');
      },
    };
  },
});

/* ═════════════ Vista 4 · Secreções tóxicas ═════════════ */
VISTAS.push({
  tema: 1, id: 'secrecoes', aba: 'Secreções', titulo: 'Secreções tóxicas', cam: [.3, .24], alvo: [1.0, 2.05, 0], tam: [6.9, 6.2], abre: 22, ao: .4,
  lead: 'Uma rede de canais corre sob a casca, cheia e sob pressão. Basta um corte para o látex jorrar, escorrer, colar a boca do inseto e selar a ferida.',
  observar: ['A janela no alto do caule mostra os laticíferos no córtex, ligados entre si.', 'Depois do corte, a pressão cai aos poucos e o fluxo perde força. A camada fina que sobra coagula.', 'Corte de novo: cada ferida abre em outro ponto e descarrega a pressão que restou.', 'À direita, <em>Drosera</em>: ali a gota não envenena, prende. É mucilagem na ponta de cada tentáculo.'],
  ciencia: ['O escorrimento resolve uma equação de filme fino numa malha sobre o caule. Viscosidade e tempo são didáticos.', 'O látex varia muito: pode conter alcaloides, terpenos, proteases e borracha, conforme a espécie.', 'A mucilagem de Drosera é um gel de polissacarídeos, com função de captura.'],
  escala: 'Caule com cerca de 1 cm de diâmetro. A folha de Drosera foi ampliada para comparação.',
  monta({ cena, r, le }) {
    ambiente(cena, { semente: 33, faixas: [[0, '#eef0e6'], [.3, '#b9c4ad'], [.5, '#7d9076'], [.62, '#4c5d49'], [.78, '#2a332a'], [1, '#141914']], env: .8,
      manchas: [{ n: 50, y: [.2, .62], r: [40, 120], a: [.12, .42], cores: ['#33482f', '#5e7a50', '#a9bd93', '#e6ead2'] }, { n: 60, y: [.2, .54], r: [8, 26], a: [.08, .32], disco: true, cores: ['#ffffff', '#f3efcf', '#d3e2b4'] }],
      paineis: [{ az: -1.0, el: .55, w: 8, h: 10, k: 10, cor: '#fff8ea' }, { az: 1.5, el: .3, w: 2.5, h: 13, k: 9, cor: '#e6f0ff' }, { az: 2.9, el: .6, w: 12, h: 5, k: 6 }] });
    sol(cena, { de: V(-4.5, 7, 3.4), cor: '#fff3de', k: 3.1, raio: 6, centro: V(.6, 1.8, 0) }); contra(cena, V(5, 4, -6), '#d8ecff', 1.7);
    const add = (g, m, pai = cena, s = true) => { const q = new THREE.Mesh(g, m); q.castShadow = s; q.receiveShadow = true; pai.add(q); return q; };

    /* Caule com janela */
    const caule = new THREE.Group(); caule.position.set(-.55, 0, 0); cena.add(caule);
    const RC = 1.12, YJ = 3.0, YT = 5.15, w0 = -.35, w1 = 1.25, no = y => .055 * Math.exp(-(((y - 1.05) / .13) ** 2)) + .06 * Math.exp(-(((y - 2.62) / .14) ** 2)) + .05 * Math.exp(-(((y - 4.35) / .14) ** 2));
    const raio = (a, y) => RC * (1 + .012 * Math.sin(a * 5 + y * .7) + .02 * (fbm(Math.sin(a) * 1.4 + 4, y * .8, Math.cos(a) * 1.4) - .5)) + no(y) + .1 * Math.exp(-y * 2.2);
    const uC = { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -9, 0, 0)) };
    const FER = 'uniform vec4 uC[4];vec2 fer(vec3 p){float a=atan(p.x,p.z),m=0.,l=0.;for(int i=0;i<4;i++){vec4 c=uC[i];float x=(a-c.x)*1.12,y=p.y-c.y-x*.32;float w=smoothstep(.5,.0,abs(x))*.085*c.z;float d=abs(y);m=max(m,(1.-smoothstep(w*.55,w+.012,d))*step(abs(x),.47)*step(.01,c.z));l=max(l,(1.-smoothstep(w,w+.07,d))*step(abs(x),.5)*step(.01,c.z));}return vec2(m,l);}';
    const LEN = 'float lent(vec3 p){vec2 q=vec2(atan(p.x,p.z)*4.2,p.y*2.3);vec2 i=floor(q),h=h22(i+7.);vec2 f=(fract(q)-.2-.6*h)*vec2(.62,1.);return (h.x>.45)?1.-smoothstep(.05,.15,length(f)):0.;}';
    const matCasca = organico({ roughness: .5, clearcoat: .28, clearcoatRoughness: .4, luz: '#8fb84a', luzK: .3, u: { uC }, glsl: FER + LEN,
      cor: `float e=fbm(p*vec3(7.,1.3,7.));C=mix(vec3(.085,.16,.038),vec3(.2,.29,.085),e);C=mix(C,vec3(.23,.17,.085),smoothstep(.56,.74,fbm(p*vec3(3.,.9,3.)+6.))*.7);float ln=lent(p);C=mix(C,vec3(.42,.34,.21),ln*.9);
        float n=exp(-pow((p.y-1.05)/.05,2.))+exp(-pow((p.y-2.62)/.05,2.))+exp(-pow((p.y-4.35)/.05,2.));C=mix(C,vec3(.2,.15,.07),clamp(n,0.,1.)*.6);vec2 f=fer(p);C=mix(C,vec3(.13,.07,.03),f.y*.7);C=mix(C,vec3(.55,.62,.3),f.x);C*=mix(.82,1.1,vn(p*vec3(44.,12.,44.)));`,
      altura: 'fbm(p*vec3(17.,3.,17.))*.03+lent(p)*.028+vn(p*vec3(60.,18.,60.))*.003-fer(p).x*.09+fer(p).y*.03', rug: 'R=mix(R,.25,fer(p).x);' });
    const lados = 84;
    add(mergeGeometries([grade(lados, 58, (u, v, o) => { const a = w1 + u * (TAU - (w1 - w0)), y = mix(-.05, YT, v), q = raio(a, y); o.set(Math.sin(a) * q, y, Math.cos(a) * q); }), grade(30, 34, (u, v, o) => { const a = mix(w0, w1, u), y = mix(-.05, YJ, v), q = raio(a, y); o.set(Math.sin(a) * q, y, Math.cos(a) * q); })]), matCasca, caule);
    // Tecido exposto: epiderme, córtex, feixes e medula, em função do raio
    const TEC = `float cx(vec2 q){vec3 v=vor(q);return smoothstep(0.,.18,v.y-v.x);}
      vec3 tec(vec3 p,bool topo){float a=atan(p.x,p.z),k=length(p.xz)/1.12;vec2 q=topo?p.xz*mix(15.,8.,smoothstep(.55,.2,k)):vec2(length(p.xz)*13.,p.y*5.);float c=cx(q);
      vec3 co=mix(vec3(.3,.42,.12),vec3(.5,.6,.24),c),me=mix(vec3(.5,.56,.3),vec3(.72,.75,.5),c);float fx=topo?smoothstep(.2,.45,cos(a*11.)):1.;
      vec3 xi=mix(vec3(.62,.52,.26),vec3(.36,.24,.09),smoothstep(.0,.5,sin(k*95.))*.6);vec3 r=mix(me,xi,smoothstep(.44,.47,k)*(1.-smoothstep(.62,.64,k))*fx);
      vec3 fl=vec3(.42,.5,.2);r=mix(r,fl,smoothstep(.62,.64,k)*(1.-smoothstep(.7,.72,k))*fx);r=mix(r,co,max(smoothstep(.7,.73,k),(1.-fx)*smoothstep(.46,.5,k)));
      return mix(r,vec3(.08,.15,.03),smoothstep(.955,.985,k));}`;
    const matTec = topo => organico({ side: THREE.DoubleSide, roughness: .32, clearcoat: .55, clearcoatRoughness: .2, luz: '#e6f0a0', luzK: .45, glsl: TEC, cor: `C=tec(p,${topo});C*=mix(.85,1.08,fbm(p*6.));`, altura: topo ? 'cx(p.xz*13.)*.016' : 'cx(vec2(length(p.xz)*13.,p.y*5.))*.014' });
    const disco = (y, a0, a1, n) => grade(n, 16, (u, v, o) => { const a = mix(a0, a1, u), q = raio(a, y) * v; o.set(Math.sin(a) * q, y + .02 * Math.sin(v * 3), Math.cos(a) * q); });
    add(mergeGeometries([disco(YT, w1, w0 + TAU, lados), disco(YJ, w0, w1, 30)]), matTec(true), caule);
    add(mergeGeometries([w0, w1].map(a => grade(20, 30, (u, v, o) => { const y = mix(YJ, YT, v), q = raio(a, y) * u; o.set(Math.sin(a) * q, y, Math.cos(a) * q); }))), matTec(false), caule);

    /* Laticíferos na janela */
    const uF = { value: 0 }, uPr = { value: 1 }, canais = [], C = [], onda = (a0, s) => y => a0 + .07 * Math.sin(y * 2.3 + s) + .035 * Math.sin(y * 5.1 + s * 2), rl = .86;
    for (let i = 0; i < 7; i++) { const f = onda(mix(w0 + .17, w1 - .17, i / 6), i * 1.9), pr = rl + .05 * Math.sin(i * 2.4); C.push([f, pr]); const p = []; for (let k = 0; k <= 12; k++) { const y = mix(YJ - .06, YT + .02, k / 12), q = RC * (pr + .02 * Math.sin(y * 3 + i)); p.push(V(Math.sin(f(y)) * q, y, Math.cos(f(y)) * q)); } canais.push(tubo(p, v => .047 * (1 + .14 * Math.sin(v * 37 + i)), { lados: 10, seg: 54 })); }
    for (let i = 0; i < 13; i++) { const j = i % 6, y = mix(YJ + .16, YT - .32, ((i * .618) % 1)), p = []; for (let k = 0; k <= 4; k++) { const t = k / 4, yy = y + t * .26 * (i % 2 ? 1 : -1), a = mix(C[j][0](yy), C[j + 1][0](yy), t), q = RC * (mix(C[j][1], C[j + 1][1], t) + .03 * Math.sin(t * Math.PI)); p.push(V(Math.sin(a) * q, yy, Math.cos(a) * q)); } canais.push(tubo(p, .031, { lados: 8, seg: 14 })); }
    const matCanal = organico({ roughness: .22, clearcoat: .9, clearcoatRoughness: .1, luz: '#fff6dc', luzK: .55, u: { uF, uPr }, glsl: 'uniform float uF,uPr;', cor: 'float s=fbm(vec3(p.x*7.,p.y*4.+uF,p.z*7.));C=mix(vec3(.66,.6,.4),vec3(.9,.87,.76),smoothstep(.35,.62,s));C=mix(mix(vec3(.5,.52,.26),C,.4),C,uPr);', altura: 'fbm(p*22.)*.006' });
    const redeC = add(mergeGeometries(canais), matCanal, caule);

    /* Filme fino de látex: ∂h/∂t = −∂(m·h³)/∂y + espalhamento, com linha de contato presa por rugosidade */
    const NA = 150, NY = 150, A0 = -1.45, A1 = 1.45, Y0 = 0, Y1 = 2.95, dy = (Y1 - Y0) / NY, dxx = (A1 - A0) * RC / NA, h = new Float32Array((NA + 1) * (NY + 1)), hq = new Float32Array(h.length), mob = new Float32Array(h.length), lim = new Float32Array(h.length), rb = new Float32Array(h.length);
    const id = (i, j) => j * (NA + 1) + i;
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NA; i++) { const a = mix(A0, A1, i / NA), y = mix(Y0, Y1, j / NY), k = id(i, j); rb[k] = raio(a, y); mob[k] = mix(90, 210, fbm(a * 5, y * 1.3)); lim[k] = mix(.012, .05, fbm(a * 9 + 20, y * 3.2, 5)); }
    const gF = grade(NA, NY, (u, v, o) => { const a = mix(A0, A1, u), y = mix(Y0, Y1, v), q = rb[0]; o.set(Math.sin(a) * q, y, Math.cos(a) * q); });
    const latex = { roughness: .2, clearcoat: 1, clearcoatRoughness: .07, luz: '#fff0d2', luzK: .4, color: '#ece6d6' }, mF = add(gF, organico({ ...latex, cor: 'C=mix(C,vec3(.78,.7,.52),smoothstep(.55,.75,fbm(p*3.))*.25);' }), caule); mF.visible = false;
    const pF = gF.attributes.position; let ativo = false, molha = 0, vol = 0;
    const malhaFilme = () => {
      for (let j = 0; j <= NY; j++) { const y = mix(Y0, Y1, j / NY); for (let i = 0; i <= NA; i++) { const k = id(i, j), a = mix(A0, A1, i / NA); let e = h[k]; if (i > 0 && i < NA && j > 0 && j < NY) e = e * .4 + (h[k - 1] + h[k + 1] + h[k - NA - 1] + h[k + NA + 1]) * .15; const q = rb[k] + Math.min(e * 1.7, .16) - .014; pF.array[k * 3] = Math.sin(a) * q; pF.array[k * 3 + 1] = y; pF.array[k * 3 + 2] = Math.cos(a) * q; } }
      pF.needsUpdate = true; gF.computeVertexNormals();
    };
    const filme = dt => {
      hq.set(h); const vm = .42 * dy / dt; let soma = 0;
      for (let j = 0; j <= NY; j++) for (let i = 1; i < NA; i++) {
        const k = id(i, j), e = h[k]; if (e < .0035) continue; soma += e;
        const b = k - NA - 1, seco = j > 0 && h[b] < .004; let q = 0; if (!seco || e > lim[k]) q = Math.min(mob[k] * e * e * e, e * vm) * dt / dy; if (e < .009) q = 0; // resíduo coagulado
        hq[k] -= q; if (j > 0) hq[b] += q; else vol += q * dy * dxx;
        for (const n of [k - 1, k + 1]) { const D = e - h[n]; if (D > 0 && (h[n] > .004 || e > lim[k] * 1.25)) { const f = Math.min(.16, 1.5 * e * dt / (dxx * dxx)) * D; hq[k] -= f; hq[n] += f; } }
        if (j < NY) { const D = e - h[k + NA + 1]; if (D > .03) { const f = .05 * (D - .03); hq[k] -= f; hq[k + NA + 1] += f; } }
      }
      h.set(hq); molha = soma;
    };

    /* Poça na base */
    const ZP = RC * .82, poca = add(grade(90, 22, () => {}, { fecha: true }), organico({ ...latex, roughness: .16 }), cena, false); poca.position.set(caule.position.x + .22, .012, ZP); poca.visible = false; let volP = -1;
    const desPoca = () => { const R = 1.5 * Math.pow(Math.min(vol, .75), .4), H = Math.min(.055, R * .12), p = poca.geometry.attributes.position; if (R < .06) { poca.visible = false; return; } poca.visible = true;
      for (let j = 0; j <= 22; j++) for (let i = 0; i <= 90; i++) { const a = i / 90 * TAU, v = j / 22, q = R * v * (1 + .3 * (fbm(Math.sin(a) * 1.3 + 7, Math.cos(a) * 1.3 + 2) - .5) + .1 * Math.sin(a * 3 + 1)); p.setXYZ(j * 91 + i, Math.sin(a) * q * 1.18, H * Math.pow(Math.max(0, 1 - v ** 5), .5) - .002, Math.cos(a) * q * .85); } p.needsUpdate = true; normais(poca.geometry, 90); };

    /* Bancada de ardósia */
    add(new THREE.BoxGeometry(15, .5, 9, 1, 1, 1).translate(1, -.262, -.4), organico({ roughness: .62, clearcoat: .12, clearcoatRoughness: .5, cor: 'float n=fbm(p*vec3(1.1,3.,1.6));C=mix(vec3(.028,.033,.034),vec3(.075,.084,.083),n);C=mix(C,vec3(.12,.1,.075),smoothstep(.62,.8,fbm(p*vec3(.7,1.,2.4)+9.))*.5);C*=mix(.8,1.2,vn(p*40.));', altura: 'floor(fbm(p*vec3(.8,1.,1.3))*9.+vn(p*7.)*.3)*.006+fbm(p*15.)*.012', rug: 'R+=(fbm(p*4.)-.5)*.35;' }));
    // Folhas do caule
    const mfo = organico({ side: THREE.DoubleSide, roughness: .42, clearcoat: .35, clearcoatRoughness: .3, luz: '#a8cc48', luzK: .85, cor: 'float x=abs(u.x-.5)*2.;float n=1.-smoothstep(.0,.12,abs(fract(u.y*13.-x*2.4)-.5)*2.);C=mix(vec3(.06,.14,.028),vec3(.13,.24,.055),fbm(p*2.4));C=mix(C,vec3(.34,.42,.2),max(1.-smoothstep(.0,.06,x),n*.4));', altura: '(1.-smoothstep(0.,.25,abs(fract(u.y*13.-abs(u.x-.5)*4.8)-.5)*2.))*.012+fbm(p*16.)*.006' });
    for (const [y, a, L, inc] of [[4.35, 3.7, 3.3, -.35], [2.62, 4.35, 2.9, -.25], [4.35, 2.3, 3.0, -.5], [1.05, 2.9, 2.6, -.15]]) { const g = new THREE.Group(); g.position.set(Math.sin(a) * RC, y, Math.cos(a) * RC); g.rotation.set(0, a, 0); caule.add(g); add(tubo([V(0, 0, -.1), V(0, .06, .25), V(0, .16, .55)], v => .085 - .035 * v, { lados: 9, seg: 10 }), matCasca, g); const f = add(lamina({ L, W: .62, arco: .16, nu: 12, nv: 30 }), mfo, g); f.position.set(0, .15, .5); f.rotation.x = inc; }

    /* Bisturi */
    const bis = new THREE.Group(); cena.add(bis); bis.visible = false;
    const fs = new THREE.Shape(); fs.moveTo(0, 0); fs.quadraticCurveTo(.34, .02, .62, .2); fs.lineTo(1.15, .2); fs.lineTo(1.15, .42); fs.lineTo(.5, .42); fs.quadraticCurveTo(.16, .34, 0, 0);
    const aco = organico({ metalness: 1, roughness: .24, color: '#c9ced2', altura: 'sin(p.x*3.+p.y*210.)*.0006', rug: 'R+=(vn(p*vec3(3.,40.,3.))-.5)*.14;' });
    add(new THREE.ExtrudeGeometry(fs, { depth: .014, bevelEnabled: true, bevelSize: .014, bevelThickness: .01, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, -.007), aco, bis);
    add(new THREE.CapsuleGeometry(.13, 3.1, 6, 16).scale(1, 1, .42).rotateZ(Math.PI / 2).translate(2.72, .31, 0), aco, bis);

    /* Drosera */
    const dr = new THREE.Group(); dr.position.set(3.05, .02, .35); cena.add(dr);
    const lam = new THREE.Group(); lam.position.set(0, 2.05, .1); lam.rotation.set(.78, -.12, .08); dr.add(lam);
    const matDr = organico({ side: THREE.DoubleSide, roughness: .38, clearcoat: .5, luz: '#e2683a', luzK: .7, cor: 'C=mix(vec3(.24,.33,.06),vec3(.42,.09,.045),smoothstep(.35,.75,fbm(p*3.)+length(p.xz)*.28));', altura: 'fbm(p*12.)*.02' });
    const cur = (x, z) => .13 * (x * x + z * z);
    add(mergeGeometries([grade(48, 12, (u, v, o) => { const a = u * TAU, k = v * .98; o.set(Math.sin(a) * k, cur(Math.sin(a) * k, Math.cos(a) * k) + .02, Math.cos(a) * k); }, { fecha: true }), grade(48, 12, (u, v, o) => { const a = u * TAU, k = v * .98; o.set(Math.sin(a) * k, cur(Math.sin(a) * k, Math.cos(a) * k) - .07 * (1 - v ** 6), Math.cos(a) * k); }, { fecha: true, vira: true })]), matDr, lam);
    const pq = lam.localToWorld(V()); lam.updateMatrixWorld(true); dr.updateMatrixWorld(true); const pecIn = dr.worldToLocal(lam.localToWorld(V(0, -.02, -.9)));
    add(tubo([V(.1, -.03, -.75), V(.05, .5, -.8), V(-.03, 1.4, -.72), pecIn, dr.worldToLocal(lam.localToWorld(V(0, -.04, -.45)))], v => .085 + .03 * v, { lados: 12, seg: 40 }), matDr, dr);
    const tent = [], gl = [], mu = [], T0 = tubo([V(), V(0, .35, .01), V(0, .72, .06), V(0, 1, .17)], v => .034 * (1 - v * .52), { lados: 7, seg: 9 });
    for (let i = 0; i < 128; i++) { const k = Math.sqrt((i + .5) / 128) * .97, a = i * GOLD, x = Math.sin(a) * k, z = Math.cos(a) * k, L = mix(.24, .78, k ** 2.2) * mix(.88, 1.12, r()), dir = V(x * mix(.15, 1.5, k ** 2) + (r() - .5) * .12, mix(1, .5, k ** 3), z * mix(.15, 1.5, k ** 2) + (r() - .5) * .12), q = rumo(dir); const fr = V(Math.sin(a), 0, Math.cos(a)); q.multiply(new THREE.Quaternion().setFromAxisAngle(Y, Math.atan2(fr.x, fr.z)));
      const M = matriz(V(x, cur(x, z), z), q, V(1, L, L)); tent.push({ m: M }); const p = V(0, 1, .17).applyMatrix4(M), e = mix(.062, .085, r()); gl.push({ m: matriz(p, q, V(.036, .052, .036)) }); mu.push({ m: matriz(p, q, V(e, e * 1.12, e)) }); }
    lam.add(repete(T0, organico({ roughness: .3, clearcoat: .7, luz: '#ff5a30', luzK: .7, cor: 'C=mix(vec3(.42,.2,.06),vec3(.5,.03,.03),smoothstep(.1,.6,p.y));' }), tent)); lam.add(repete(new THREE.SphereGeometry(1, 9, 7), organico({ color: '#8d0f18', roughness: .25, clearcoat: 1, luz: '#ff3020', luzK: .5 }), gl, false));
    const mg = repete(new THREE.SphereGeometry(1, 16, 11), liquido({ cor: '#ffffff', turvo: '#ffe4dc', dist: 1.5, ior: 1.36, espessura: .1, opaco: .36, roughness: .02 }), mu, false); mg.renderOrder = 3; lam.add(mg);
    const turfa = add(grade(40, 14, (u, v, o) => { const a = u * TAU, k = v * .95; o.set(Math.sin(a) * k * (1 + .2 * noise(Math.sin(a) * 2 + 4, Math.cos(a) * 2)), .3 * Math.pow(1 - v * v, .6) + .06 * noise(Math.sin(a) * k * 7, Math.cos(a) * k * 7) - .02, Math.cos(a) * k * .8); }, { fecha: true }), organico({ roughness: .95, cor: 'C=mix(vec3(.02,.012,.007),vec3(.07,.043,.024),fbm(p*8.));', altura: 'fbm(p*13.)*.08' }), dr); turfa.position.set(.05, 0, -.7);
    const topoT = (x, z) => { const k = Math.min(1, Math.hypot(x, (z + .7) / .8)); return .3 * Math.pow(Math.max(0, 1 - k * k), .6); }, gm = new THREE.Group(); gm.position.set(.05, 0, -.7); dr.add(gm);
    musgo(gm, r, { raio: .92, n: denso(230), alt: (x, z) => .3 * Math.pow(Math.max(0, 1 - (x * x + z * z) / .95), .6), cores: ['#4c6a1f', '#7c9a34', '#a3b14a', '#8a4a30'] });

    /* Cortes */
    const locais = [[.42, 2.18], [-.38, 1.72], [.78, 1.48], [.12, 2.42]], S = { n: 0, P: 1, corte: -1, t: 9, fluxo: 0, abertos: [] }; let btn;
    const corta = () => { if (S.t < 1.15) return; S.corte = S.n % 4; S.n++; S.t = 0; uC.value[S.corte].set(locais[S.corte][0], locais[S.corte][1], 0, 0); };
    const limpa = () => { h.fill(0); hq.fill(0); vol = 0; volP = -1; S.P = 1; S.abertos = []; S.n = 0; S.corte = -1; S.fluxo = 0; S.t = 9; uC.value.forEach(c => c.set(0, -9, 0, 0)); poca.visible = mF.visible = false; bis.visible = false; ativo = false; };
    let acum = 0;
    return {
      rotulos: [['Laticíferos', () => { const y = 3.95, a = C[4][0](y); return V(Math.sin(a) * RC * .92, y, Math.cos(a) * RC * .92).add(caule.position); }], ['Medula', V(-.45, YT, .2)], ['Xilema', V(-.95, YT, .42)], ['Ferida', () => S.corte < 0 || S.t < .9 ? V(0, -99, 0) : V(Math.sin(locais[S.corte][0]) * 1.18, locais[S.corte][1], Math.cos(locais[S.corte][0]) * 1.18).add(caule.position)], ['Mucilagem', () => lam.localToWorld(V().setFromMatrixPosition(mu[120].m))], ['<em>Drosera</em>', () => dr.localToWorld(V(.1, .7, -.6))]],
      leituras: [['est', 'Canais'], ['pr', 'Pressão relativa'], ['cor', 'Cortes']],
      controles: [{ tipo: 'linha', itens: [{ id: 'corta', texto: 'Cortar canal', principal: true, acao: corta }, { id: 'limpa', texto: 'Recomeçar', acao: limpa }] }],
      depura: () => ({ n: S.n, P: S.P, vol, molha, hmax: Math.max(...h), poca: poca.visible, nan: h.some(x => !(x >= 0)) }),
      tick(t, dt) {
        S.t += dt;
        if (S.corte >= 0 && S.t < 1.15) { // passagem da lâmina
          const [a0, y0] = locais[S.corte], k = sstep(.18, .75, S.t), a = mix(a0 - .5, a0 + .5, k), fora = (1 - sstep(0, .2, S.t)) * 1.6 + sstep(.75, 1.15, S.t) * 2.6, q = RC + .04 + fora; bis.visible = true;
          bis.position.set(Math.sin(a) * q, y0 + (a - a0) * 1.12 * .32 + fora * .25, Math.cos(a) * q).add(caule.position); bis.rotation.set(.5, -.95 + a * .8, .28, 'YXZ'); uC.value[S.corte].z = k;
          if (S.t > .55 && !S.abertos.some(c => c.i === S.corte && c.n === S.n)) { S.abertos.push({ i: S.corte, n: S.n, t: 0 }); ativo = true; mF.visible = true; }
        } else bis.visible = false;
        // Pressão cai com a saída e se recupera devagar; fluxo segue a pressão
        let vaz = 0; for (const c of S.abertos) { c.t += dt; const g = S.P * Math.exp(-c.t / 7) * sstep(0, .5, c.t); vaz += g; }
        S.P = clamp(S.P - vaz * dt * .085 + (vaz < .05 ? .012 * dt : 0), .04, 1); S.fluxo = vaz; uF.value += dt * (.12 + vaz * 3.2); uPr.value = mix(uPr.value, S.P, dt * 2); redeC.scale.set(1, 1, 1);
        if (ativo) {
          acum = Math.min(acum + dt, .05); const p = .0085; while (acum >= p) { acum -= p;
            for (const c of S.abertos) { const g = S.P * Math.exp(-c.t / 7) * sstep(0, .5, c.t); if (g < .004) continue; const [a0, y0] = locais[c.i];
              for (let s = -7; s <= 7; s++) { const a = a0 + s / 7 * .36, y = y0 + (a - a0) * 1.12 * .32 - .03, i = Math.round((a - A0) / (A1 - A0) * NA), j = Math.round((y - Y0) / dy), w = .35 + 1.3 * noise(s * .9 + c.i * 7, c.t * .35); h[id(i, j)] = Math.min(.15, h[id(i, j)] + g * w * p * .95); h[id(i, j - 1)] = Math.min(.15, h[id(i, j - 1)] + g * w * p * .7); } }
            filme(p); }
          malhaFilme(); if (vol - volP > .002) { desPoca(); volP = vol; }
        }
        lam.rotation.z = .08 + (CALMO ? 0 : .014 * Math.sin(t * .9)); lam.rotation.x = .78 + (CALMO ? 0 : .01 * Math.sin(t * 1.3 + 1));
        le('est', S.corte < 0 ? 'cheios, sob pressão' : S.fluxo > .25 ? 'látex jorrando' : S.fluxo > .03 ? 'fluxo diminuindo' : 'ferida selada'); le('pr', pct(S.P)); le('cor', String(S.n));
      },
    };
  },
});

/* ═════════════ Vista 5 · Mimetismo e cor ═════════════ */
VISTAS.push({
  tema: 1, id: 'mimetismo', aba: 'Mimetismo', titulo: 'Mimetismo e cor', cam: [.12, .52], alvo: [.2, .55, .1], tam: [8.6, 5.6], abre: 24, ao: .45, polar: .49,
  lead: 'No mesmo deserto, duas estratégias opostas. As pedras-vivas somem entre os seixos. O arbusto ao lado faz questão de ser visto.',
  observar: ['Baixe a camuflagem e conte as plantas. Suba de novo e tente achar todas.', 'O índice ΔE mede a distância entre a cor média das folhas e a do chão. Perto de 2, o olho quase não separa as duas.', 'Cada <em>Lithops</em> é um par de folhas. A face de cima tem janelas translúcidas que levam luz ao interior enterrado.', 'Os frutos passam de verde a vermelho conforme amadurecem.'],
  ciencia: ['Vermelho em fruto carnoso costuma atrair aves que dispersam a semente. Não é, por si só, um aviso de veneno.', 'Aposematismo em plantas, a cor como advertência, é hipótese com apoio parcial.', 'ΔE é calculado de verdade (CIE76), mas sobre as cores do modelo, não de plantas medidas.'],
  escala: 'Cada Lithops tem de 2 a 4 cm. O arbusto representa um Lycium, do mesmo deserto sul-africano.',
  monta({ cena, r, le }) {
    ambiente(cena, { semente: 44, faixas: [[0, '#7fa9cf'], [.3, '#b5cde0'], [.44, '#ecdfc6'], [.5, '#d9b78c'], [.56, '#b98a5c'], [.75, '#8a6240'], [1, '#5c4029']], env: .8,
      manchas: [{ n: 26, y: [.42, .5], r: [30, 90], a: [.15, .5], cores: ['#a58a78', '#c39a76', '#8c7a76'] }, { n: 30, y: [.5, .62], r: [16, 50], a: [.1, .4], cores: ['#8f6a44', '#d9b98d', '#6f5236'] }],
      paineis: [{ az: -2.3, el: .75, w: 5, h: 5, k: 26, cor: '#fff1d6' }, { az: .8, el: 1.0, w: 10, h: 6, k: 2.4, cor: '#dcecff' }] });
    sol(cena, { de: V(-5, 7.4, -2.6), cor: '#ffedcf', k: 4.4, raio: 6.6, centro: V(.2, .3, 0), suave: 1.8 }); contra(cena, V(5, 5, 6), '#cfe2ff', .5);
    const add = (g, m, pai = cena, s = true) => { const q = new THREE.Mesh(g, m); q.castShadow = s; q.receiveShadow = true; pai.add(q); return q; };
    const alt = (x, z) => (fbm(x * .35 + 2, z * .35 + 6) - .5) * .8 + (fbm(x * 1.4, z * 1.4) - .5) * .16;

    /* Areia e seixos */
    add(grade(64, 52, (u, v, o) => { const x = (u - .5) * 30, z = 7 - v * 26; o.set(x, alt(x, z), z); }), organico({ roughness: .95, cor: 'float n=fbm(p*1.3);C=mix(vec3(.34,.2,.105),vec3(.5,.335,.2),n);float g=h31(floor(p*62.));C*=mix(.72,1.25,mix(.5,g,nit(62.)));C=mix(C,vec3(.75,.68,.58),step(.965,g)*nit(62.)*.8);', altura: 'fbm(p*7.)*.05+vn(p*48.)*.012*nit(30.)' }), cena, false);
    const pedra = (s, d) => { const g = new THREE.IcosahedronGeometry(1, d), p = g.attributes.position, v = V(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const k = 1 + .5 * (fbm(v.x * 1.1 + s * 9, v.y * 1.1 + 5, v.z * 1.1) - .5) + .1 * (noise(v.x * 3 + s, v.y * 3, v.z * 3 + 8) - .5); v.multiplyScalar(k); v.y = Math.sign(v.y) * Math.pow(Math.abs(v.y), 1.15); p.setXYZ(i, v.x, v.y, v.z); }
      // normais suaves mesmo sem índice compartilhado
      const mapa = new Map(), n = new Float32Array(p.count * 3), a = V(), b = V(), c = V(), e = V(); const ch = i => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
      for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); e.copy(c).sub(b).cross(a.clone().sub(b)); for (let k = 0; k < 3; k++) { const q = ch(i + k); if (!mapa.has(q)) mapa.set(q, V()); mapa.get(q).add(e); } }
      for (let i = 0; i < p.count; i++) { a.copy(mapa.get(ch(i))).normalize(); n.set([a.x, a.y, a.z], i * 3); } g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); return g; };
    const matP = organico({ roughness: .74, cor: `float s=vI*31.;float n=fbm(p*2.3+s);C*=mix(.62,1.28,n);float f=smoothstep(.0,.06,abs(sin(dot(p,vec3(1.7,3.1,.8))*1.6+fbm(p*1.4+s)*5.+s))-.02);C=mix(C*1.55+.05,C,mix(1.,f,step(.62,vI)));
      float g=vn(p*21.+s);C=mix(C,C*.42,smoothstep(.7,.8,g)*.75);C=mix(C,vec3(.7,.6,.5),smoothstep(.82,.88,vn(p*17.+s+40.))*.6);C=mix(C,vec3(.42,.28,.17),smoothstep(-.2,-.75,p.y)*.8);`, altura: 'fbm(p*5.+vI*31.)*.09+vn(p*26.)*.012', rug: 'R=mix(R,.42,step(.72,vI))+(vn(p*9.)-.5)*.2;' });
    const PALETA = ['#a77b57', '#8c6a50', '#b99772', '#7a5f4d', '#a0694a', '#c4ab8c', '#6b574b', '#97806a', '#b5835c', '#d8cbb6'], plantas = [[-1.15, .5, .62, .3], [.35, 1.25, .56, 1.1], [-.35, -.75, .6, -.5], [1.35, .1, .5, .75], [-2.65, 1.25, .5, -.2], [-2.3, -.85, .55, 1.3], [.95, -1.55, .5, .1], [-.75, 2.05, .46, .9], [2.35, 1.55, .5, -.6]];
    const livreDe = (x, z, m) => plantas.every(([a, b, s]) => Math.hypot(x - a, z - b) > s * .95 + m) && Math.hypot(x - 3.35, z + 1.15) > .35 + m;
    const usados = [], cel = new Map(), cabe = (x, z, q) => { const i = Math.floor(x), j = Math.floor(z); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [X, Z, Q] of cel.get(`${i + a},${j + b}`) || []) if (Math.hypot(x - X, z - Z) < (q + Q) * .8) return false; const k = `${i},${j}`; if (!cel.has(k)) cel.set(k, []); cel.get(k).push([x, z, q]); return true; };
    const lotes = { g: [[], []], p: [[], [], []] }; let somaC = rgb(0, 0, 0), nC = 0;
    const poe = (lista, n, a, b, raio) => { let k = 0; for (let i = 0; i < n * 14 && k < n; i++) { const x = (r() - .5) * raio * 2, z = 4.6 - Math.pow(r(), 1.35) * raio * 1.6, q = mix(a, b, Math.pow(r(), 2.2)); if (!livreDe(x, z, q * .8) || !cabe(x, z, q)) continue; const c = hex(PALETA[Math.floor(r() * PALETA.length)]).multiplyScalar(mix(.75, 1.15, r())); somaC.add(c); nC++; k++;
      lista[Math.floor(r() * lista.length)].push({ m: matriz(V(x, alt(x, z) + q * .16, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - .5) * .5, r() * 6.3, (r() - .5) * .5)), V(q * mix(.85, 1.25, r()), q * mix(.45, .72, r()), q * mix(.75, 1.1, r()))), c }); } };
    poe(lotes.g, 105, .24, .62, 6.5); poe(lotes.p, denso(520), .06, .2, 6.2);
    lotes.g.forEach((l, i) => l.length && cena.add(repete(pedra(i + 1, 3), matP, l))); lotes.p.forEach((l, i) => l.length && cena.add(repete(pedra(i + 4, 1), matP, l)));
    // Cascalho miúdo preenche os vãos
    const miudo = []; for (let i = 0; i < denso(760); i++) { const x = (r() - .5) * 10.5, z = 4.4 - r() * 8.4; if (!livreDe(x, z, 0)) continue; const q = mix(.018, .05, r()); miudo.push({ m: matriz(V(x, alt(x, z) + q * .3, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6, r() * 6, 0)), V(q, q * .7, q * 1.2)), c: hex(PALETA[i % PALETA.length]) }); }
    cena.add(repete(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: .85 }), miudo, false));

    /* Lithops */
    const uA = { value: rgb(.3, .3, .2) }, uB = { value: rgb(.1, .1, .1) }, solo = somaC.multiplyScalar(1 / nC);
    const JN = 'uniform vec3 uA,uB;float jan(vec3 p){vec2 q=p.xz*4.6+vec2(fbm(p*3.+4.),fbm(p*3.+11.))*2.4;vec3 v=vor(q);float r=smoothstep(.06,.2,v.y-v.x);float b=smoothstep(.93,.72,length((p.xz-vec2(sign(p.x)*.46,0.))/vec2(.5,.78)));return r*b*smoothstep(.06,.14,p.y);}';
    const matL = organico({ roughness: .58, sheen: .35, sheenRoughness: .6, sheenColor: hex('#f3e3cc'), luz: '#e8a878', luzK: .4, u: { uA, uB }, glsl: JN,
      cor: 'float n=fbm(p*3.+vI*17.);float j=jan(p);vec3 a=uA*mix(.8,1.22,n)*mix(.88,1.14,vI);C=mix(a,uB*mix(.75,1.3,vn(p*9.)),j*.85);C=mix(C,uB*.5,smoothstep(.72,.8,vn(p*26.))*(1.-j)*smoothstep(.02,.1,p.y)*.55);C=mix(C,a*.72,smoothstep(.02,-.4,p.y));C*=mix(.35,1.,smoothstep(0.,.05,abs(p.x)));',
      altura: '-jan(p)*.03+fbm(p*8.)*.02+vn(p*44.)*.004', rug: 'R=mix(R,.3,jan(p));' });
    const pf = new THREE.CatmullRomCurve3([[.5, -.62], [.74, -.36], [.93, -.12], [1, .05], [.955, .165], [.83, .235], [.6, .268], [.3, .285], [.0, .29]].map(([a, b]) => V(a, b, 0)), false, 'centripetal');
    const lobo = s => grade(28, 14, (u, v, o) => { const a = u * TAU, q = pf.getPoint(v), c = Math.cos(a), sn = Math.sin(a), dentro = c * s < 0; const X = (dentro ? .425 : .52) * Math.sign(c) * Math.pow(Math.abs(c), dentro ? .52 : .92), Z = .8 * Math.sign(sn) * Math.pow(Math.abs(sn), dentro ? .8 : .95); o.set(s * .45 + X * q.x, q.y + .03 * noise(X * 5 + s * 3, Z * 5) - .035 * (1 - Math.abs(X)) * 0, Z * q.x); }, { fecha: true, vira: true });
    const ps = plantas.map(([x, z, s, g]) => ({ m: matriz(V(x, alt(x, z) + s * .1, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - .5) * .16, g, (r() - .5) * .16)), V(s, s * .95, s)) }));
    const lit = repete(mergeGeometries([lobo(1), lobo(-1)]), matL, ps); cena.add(lit);
    // Uma planta em flor
    const fl = new THREE.Group(); fl.applyMatrix4(ps[2].m); cena.add(fl);
    add(tubo([V(0, .05, .02), V(.02, .3, .05), V(.03, .48, .1)], .07, { lados: 9, seg: 8 }), organico({ color: '#8d8a5a', roughness: .5, luz: '#d8e090' }), fl);
    const pet = []; for (let k = 0; k < 3; k++) for (let i = 0; i < 20; i++) { const a = (i + k * .33) / 20 * TAU + (r() - .5) * .07, el = [.16, .42, .74][k] + (r() - .5) * .12; pet.push({ m: matriz(V(.03, .5 + k * .02, .1), new THREE.Quaternion().setFromEuler(new THREE.Euler(-el, a, 0, 'YXZ')), V(1, 1, mix(.8, .95, r()) * [1, .92, .74][k])) }); }
    fl.add(repete(lamina({ L: .86, W: .036, arco: .16, dobra: .3, onda: 0, nu: 2, nv: 8, esp: .004, perfil: v => Math.min(1, v * 6 + .5) * Math.pow(1 - v ** 7, .5) }), organico({ side: THREE.DoubleSide, roughness: .45, clearcoat: .15, luz: '#ffffff', luzK: .9, cor: 'C=mix(vec3(.86,.72,.3),vec3(.93,.92,.88),smoothstep(.0,.3,u.y));' }), pet));
    const est = []; for (let i = 0; i < 50; i++) { const k = Math.sqrt(i / 50), a = i * GOLD; est.push({ m: matriz(V(.03 + Math.cos(a) * k * .035, .5, .1 + Math.sin(a) * k * .035), rumo(V(Math.cos(a) * k * .75, 1, Math.sin(a) * k * .75)), V(1, mix(.8, 1.2, r()), 1)) }); }
    fl.add(repete(mergeGeometries([tubo([V(), V(0, .1, 0), V(0, .19, 0)], .0045, { lados: 5, seg: 3 }), esfera(.011, .019, .011, 0, .2, 0, 7, 5)]), organico({ roughness: .6, luz: '#ffd24a', luzK: .6, cor: 'C=mix(vec3(.85,.8,.5),vec3(.86,.5,.03),smoothstep(.16,.19,p.y));' }), est));

    /* Arbusto com frutos */
    const arb = new THREE.Group(); arb.position.set(3.35, alt(3.35, -1.15) - .05, -1.15); cena.add(arb);
    const matR = organico({ roughness: .8, cor: 'C=mix(vec3(.12,.075,.045),vec3(.36,.27,.19),fbm(p*vec3(13.,5.,13.)));', altura: 'fbm(p*vec3(24.,7.,24.))*.03' }), ramos = [], folhas = [], frutos = [], cal = [], esp = [];
    const RAM = [[[0, 0, 0], [-.12, .7, .1], [-.5, 1.45, .32], [-1.12, 2.02, .62], [-1.8, 2.18, .95]], [[0, 0, 0], [.1, .8, .05], [.05, 1.7, .22], [-.32, 2.5, .3], [-.72, 3.05, .4]], [[0, 0, 0], [.28, .6, .15], [.72, 1.25, .4], [.98, 1.95, .5], [.95, 2.55, .72]], [[-.5, 1.45, .32], [-.72, 1.55, .85], [-1.0, 1.46, 1.35], [-1.22, 1.2, 1.72]], [[.72, 1.25, .4], [.75, 1.35, .95], [.52, 1.3, 1.45]], [[.05, 1.7, .22], [.0, 2.0, .75], [-.15, 2.1, 1.25]]];
    RAM.forEach((p, k) => { const v = p.map(a => V(...a)), c = new THREE.CatmullRomCurve3(v), e = k < 3 ? .1 : .05; ramos.push(tubo(v, t => e * (1 - t * .72) * (1 + .08 * Math.sin(t * 40)), { lados: 7, seg: 28 }));
      const n = k < 3 ? 13 : 8; for (let i = 0; i < n; i++) { const t = mix(k < 3 ? .34 : .16, 1, i / (n - 1)), b = c.getPointAt(t), tg = c.getTangentAt(t); for (let j = 0; j < 3; j++) { const d = V(r() - .5, r() - .25, r() - .5).cross(tg).normalize().multiplyScalar(.85).addScaledVector(tg, .5).add(V(0, .2, 0)); folhas.push({ m: matriz(b, new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d.normalize()), V(mix(.8, 1.2, r()), 1, mix(.75, 1.35, r()))) }); }
        if (i % 3 === 0) { const d = V(r() - .5, .3, r() - .5).cross(tg).normalize(); esp.push({ m: matriz(b, rumo(d), V(1, mix(.8, 1.3, r()), 1)) }); }
        if (i % 2 === 1 || k > 2) { const p0 = b.clone().add(V((r() - .5) * .16, -.27 - r() * .07, (r() - .5) * .16 + .07)), s = mix(.115, .15, r()), q = new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - .5) * .5, r() * 6, (r() - .5) * .5)); frutos.push({ p: p0, s, q, f: r() }); cal.push({ m: matriz(p0.clone().add(V(0, s * 1.08, 0).applyQuaternion(q)), q, s) }); ramos.push(tubo([b, b.clone().lerp(p0, .45).add(V(0, .02, .02)), p0.clone().add(V(0, s * 1.1, 0))], .011, { lados: 4, seg: 5 })); } } });
    add(mergeGeometries(ramos), matR, arb); arb.add(repete(tubo([V(), V(0, .12, 0), V(.01, .25, 0)], v => .02 * (1 - v * .93), { lados: 5, seg: 4 }), organico({ color: '#9c8468', roughness: .5 }), esp));
    arb.add(repete(lamina({ L: .36, W: .062, arco: .14, dobra: .35, onda: 0, nu: 2, nv: 5, esp: .012, perfil: v => Math.pow(Math.sin(Math.PI * Math.pow(v, .62)), .8) }), organico({ side: THREE.DoubleSide, roughness: .5, clearcoat: .2, luz: '#b9d060', luzK: .7, cor: 'C=mix(vec3(.13,.2,.06),vec3(.26,.33,.12),vI);C=mix(C,vec3(.4,.45,.22),1.-smoothstep(.0,.1,abs(u.x-.5)));' }), folhas));
    arb.add(repete(grade(10, 4, (u, v, o) => { const a = u * TAU, k = .16 + v * .58, d = v * v * .3 + .12 * v * Math.cos(a * 5); o.set(Math.sin(a) * k, .06 - d, Math.cos(a) * k); }, { fecha: true, vira: true }), organico({ side: THREE.DoubleSide, color: '#6c7f35', roughness: .55, luz: '#c4dc66' }), cal));
    const matB = organico({ roughness: .16, clearcoat: 1, clearcoatRoughness: .04, luz: '#ff3a18', luzK: .42, cor: 'C*=mix(.72,1.12,fbm(p*2.6+vI*9.));C=mix(C,C*.5+vec3(.1,.07,.02),smoothstep(.9,1.,abs(p.y))*.6);float g=vn(p*30.);C*=mix(1.,.9,g);', altura: 'fbm(p*3.)*.03' }), bag = repete(new THREE.SphereGeometry(1, 12, 8).scale(1, 1.16, 1), matB, frutos.map(f => ({ m: matriz(f.p, f.q, f.s), c: rgb(1, 0, 0) }))); arb.add(bag);

    /* Cor média, contraste ΔE e controles */
    const lab = c => { const f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116, x = f((.4124 * c.r + .3576 * c.g + .1805 * c.b) / .95047), y = f(.2126 * c.r + .7152 * c.g + .0722 * c.b), z = f((.0193 * c.r + .1192 * c.g + .9505 * c.b) / 1.08883); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
    const vA = hex('#5fae4e'), vB = hex('#1f5a2a'), cAl = solo.clone().multiplyScalar(1.08), cBl = solo.clone().multiplyScalar(.36), med = rgb(0, 0, 0); let camu = 1, dE = 0;
    const aplica = v => { camu = v / 100; const k = sstep(0, 1, camu); uA.value.copy(vA).lerp(cAl, k); uB.value.copy(vB).lerp(cBl, k); med.copy(uA.value).multiplyScalar(.87).add(uB.value.clone().multiplyScalar(.13)); const a = lab(med), b = lab(solo); dE = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); le('de', num(dE)); le('ver', dE < 4 ? 'quase invisíveis' : dE < 14 ? 'visíveis de perto' : dE < 30 ? 'fáceis de notar' : 'saltam aos olhos'); };
    const ESC = [[0, hex('#5b8a2c')], [.35, hex('#93a83a')], [.55, hex('#d9862a')], [.75, hex('#d4301a')], [1, hex('#a80d12')]], cc = rgb(0, 0, 0), M = new THREE.Matrix4(), eB = V();
    return {
      rotulos: [['<em>Lithops</em>', () => V(plantas[0][0], .3, plantas[0][1])], ['Fissura entre as folhas', () => V(plantas[1][0], alt(plantas[1][0], plantas[1][1]) + .2, plantas[1][1])], ['Flor', () => fl.localToWorld(V(.03, .72, .1))], ['Frutos maduros', () => { const f = frutos.reduce((a, b) => a.p.x - a.p.z < b.p.x - b.p.z ? a : b); return arb.localToWorld(f.p.clone()); }], ['Espinho do ramo', () => arb.localToWorld(V().setFromMatrixPosition(esp[6].m))]],
      leituras: [['ver', 'As plantas'], ['de', 'Contraste ΔE com o solo'], ['mad', 'Frutos maduros']],
      controles: [{ tipo: 'faixa', id: 'camu', texto: 'Camuflagem', min: 0, max: 100, passo: 1, valor: 88, pontas: ['destacada', 'confundida'], formato: v => v + '%', acao: aplica }],
      depura: () => ({ camu, dE }),
      tick(t, dt) {
        let mad = 0; frutos.forEach((f, i) => { const g = clamp(.52 + .62 * Math.sin((CALMO ? 0 : t * .1) + f.f * 3.4 - .2)); if (g > .7) mad++; let k = 0; while (k < ESC.length - 2 && g > ESC[k + 1][0]) k++; cc.copy(ESC[k][1]).lerp(ESC[k + 1][1], clamp((g - ESC[k][0]) / (ESC[k + 1][0] - ESC[k][0]))); bag.setColorAt(i, cc);
          const p = f.s * mix(.8, 1, g) * (1 + (CALMO ? 0 : .018 * Math.sin(t * 1.6 + f.f * 6))); bag.setMatrixAt(i, M.compose(f.p, f.q, eB.set(p, p, p))); });
        bag.instanceColor.needsUpdate = bag.instanceMatrix.needsUpdate = true; if (!CALMO) { arb.rotation.z = .012 * Math.sin(t * .8); arb.rotation.x = .009 * Math.sin(t * 1.1 + 1); }
        le('mad', `${mad} de ${frutos.length}`); le('de', num(dE));
      },
    };
  },
});

