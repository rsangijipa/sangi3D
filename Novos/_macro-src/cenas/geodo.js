/* ═════════════ Geodo ═════════════ */
const TITULO = 'Geodo, a Pedra Oca';
const DESCRICAO = 'Bata na pedra, parta o geodo e veja ametistas em 3D com luz correndo por dentro dos cristais.';
const OBRA = 'Objetos partidos e tempo';
const CORES = { hot: '#c9a4ff', 'hot-ink': '#1c0838', leaf: '#d9c8f2', veu: '#0f0b14d9', glass: '#15101ce0', solid: '#1a1422' };

/** Poliedro convexo a partir de planos n·p = d. As faces saem com normal plana. */
function poliedro(planos) {
  const pos = [], nor = [], uv = [], u = V(), v = V();
  planos.forEach(([n, d], i) => {
    u.crossVectors(Math.abs(n.y) > .9 ? V(1, 0, 0) : Y, n).normalize(); v.crossVectors(n, u); const c = n.clone().multiplyScalar(d);
    let P = [[-4, -4], [4, -4], [4, 4], [-4, 4]].map(([a, b]) => c.clone().addScaledVector(u, a).addScaledVector(v, b));
    planos.forEach(([m, e], j) => { if (j === i || !P.length) return; const Q = []; P.forEach((a, k) => { const b = P[(k + 1) % P.length], x = a.dot(m) - e, y = b.dot(m) - e; if (x <= 1e-6) Q.push(a); if ((x < -1e-6 && y > 1e-6) || (x > 1e-6 && y < -1e-6)) Q.push(a.clone().lerp(b, x / (x - y))); }); P = Q; });
    for (let k = 1; k + 1 < P.length; k++) for (const p of [P[0], P[k], P[k + 1]]) { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(0, p.y); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
/** Vira os triângulos quando a superfície aponta para o lado errado. */
function acerta(g, alvo) {
  const P = g.attributes.position, I = g.index, a = V(), b = V(), c = V(), n = V(), m = V(); let s = 0;
  for (let i = 0; i < I.count; i += 3 * Math.max(1, Math.floor(I.count / 900))) { a.fromBufferAttribute(P, I.getX(i)); b.fromBufferAttribute(P, I.getX(i + 1)); c.fromBufferAttribute(P, I.getX(i + 2)); n.crossVectors(b.clone().sub(a), c.clone().sub(a)); alvo(a, m); s += Math.sign(n.dot(m)); }
  if (s < 0) { for (let i = 0; i < I.count; i += 3) { const x = I.getX(i + 1); I.setX(i + 1, I.getX(i + 2)); I.setX(i + 2, x); } const N = g.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); }
  return g;
}

VISTAS.push({
  id: 'geodo', aba: 'Geodo', ao: .4,
  etapas: [
    { id: 'pedra', aba: 'Pedra', titulo: 'Geodo', lead: 'Por fora, uma pedra comum. Bata no cinzel: cada golpe alonga a trinca, e no terceiro ela se parte.', cam: [.3, .2], alvo: [.35, 2.45, 0], tam: [7.2, 6.3], abre: 22,
      observar: ['A casca é rocha vulcânica alterada, áspera e sem brilho.', 'A trinca corre em volta da pedra a partir do cinzel.', 'As lascas saltam com o golpe e param pelo atrito.'], ciencia: ['O oco começa como bolha de gás presa na lava.', 'Água com sílica entra por poros e forra a parede, camada sobre camada.'], escala: 'Aqui, um geodo do tamanho de um punho. Há geodos em que cabe uma pessoa.' },
    { id: 'aberto', aba: 'Aberto', titulo: 'Metades', lead: 'De fora para dentro: casca, ágata em faixas, quartzo claro e, por último, ametista. Toque numa metade para balançá-la.', cam: [0, .66], alvo: [0, 1.25, -.45], tam: [7.9, 4.6], abre: 18,
      observar: ['Cada faixa de ágata foi uma fase de depósito.', 'Os cristais apontam para o centro, onde havia espaço para crescer.', 'A cor é mais forte nas pontas.'], ciencia: ['Ágata e ametista são o mesmo mineral: quartzo, SiO₂.', 'Na ágata os cristais são finos demais para ver. Na ametista tiveram espaço.', 'O sul do Brasil e o norte do Uruguai têm grandes jazidas de ametista.'], escala: 'As duas faces se encaixam: são a mesma fratura.' },
    { id: 'cristal', aba: 'Cristais', titulo: 'Ametista', lead: 'Quartzo com um pouco de ferro. A radiação natural da rocha mudou a carga desse ferro e fez a cor roxa.', cam: [.2, .75], alvo: [0, 1, 0], tam: [1.25, .95], abre: 13, min: .7,
      observar: ['A ponta tem até seis faces, da simetria do quartzo.', 'Os reflexos de dentro mudam quando você gira a luz.', 'A base é leitosa, com muitas inclusões.'], ciencia: ['O calor desfaz a cor. Perto de 450 °C, muita ametista passa a amarela.', 'Boa parte do citrino vendido é ametista aquecida.', 'Aqui a cor volta quando esfria. Na pedra real, não volta sozinha.'], escala: 'Cristal real: de alguns milímetros a poucos centímetros.' },
  ],
  monta({ cena, r, le }) {
    const solDir = V(-.42, .8, .5).normalize();
    ambiente(cena, { semente: 5, env: .75, faixas: [[0, '#6a6475'], [.4, '#2e2a36'], [.52, '#17141c'], [1, '#0a080c']], paineis: [{ az: -.7, el: .9, w: 13, h: 11, k: 8, cor: '#fff3e2' }, { az: 1.25, el: .5, w: 6, h: 15, k: 5, cor: '#d8e2ff' }, { az: 2.9, el: .55, w: 15, h: 5, k: 3, cor: '#ffe6d2' }, { az: -2, el: 1.1, w: 5, h: 5, k: 6, cor: '#ffffff' }] });
    const luzSol = sol(cena, { de: solDir, cor: '#fff0dc', k: 3.3, raio: 5.2, centro: V(0, .8, 0), suave: .15 }); contra(cena, V(6, 4, -5), '#b9c8ff', .8);
    const cubo = cena.userData.cubo;

    /* Bancada de ardósia */
    { const g = new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), m = new THREE.Mesh(g, organico({ color: '#ffffff', roughness: .72, cor: 'float a=fbm(p*vec3(.7,1.,1.6)),b=fbm(p*6.+3.);C=mix(vec3(.030,.031,.036),vec3(.075,.074,.080),a);C=mix(C,vec3(.13,.115,.10),smoothstep(.55,.8,b)*.25);float po=smoothstep(.56,.75,fbm(p*2.2+9.))*smoothstep(4.5,1.,length(p.xz));C=mix(C,vec3(.20,.18,.16),po*.45*(.5+.7*vn(p*70.)));', rug: 'R=mix(.5,.9,fbm(p*3.+1.));', altura: 'fbm(p*vec3(1.6,1.,3.4))*.05+fbm(p*14.)*.010*nit(30.)+vn(p*60.)*.0016*nit(70.)' })); m.receiveShadow = true; cena.add(m); }

    /* Forma: o eixo X é a normal da fratura */
    const fora = d => 1.72 * (1 + .11 * (fbm(d.x * 1.3 + 7, d.y * 1.3 + 3, d.z * 1.3) - .5) * 2 + .05 * (noise(d.x * 5 + 2, d.y * 5, d.z * 5 + 6) - .5)) * (1 - .10 * d.y * d.y - .05 * d.x * d.x), dentro = d => fora(d) * (.66 + .07 * (fbm(d.x * 1.9 + 21, d.y * 1.9, d.z * 1.9 + 8) - .5) * 2);
    const frat = (y, z) => .17 * (fbm(y * .8 + 11, z * .8 + 4) - .5) * 2 + .022 * (noise(y * 7, z * 7, 3) - .5), D = V();
    const direcao = (h, th, f, o) => o.set(h * Math.cos(f), Math.sin(f) * Math.cos(th), Math.sin(f) * Math.sin(th));
    const casca = (h, F) => (u, v, o) => { const f = v * Math.PI / 2; direcao(h, u * TAU, f, D); o.copy(D).multiplyScalar(F(D)); o.x += frat(o.y, o.z) * sstep(.55, 1, v); };
    const NU = INTEGRADA ? 120 : 176, dir = V();
    const uTr = { value: 0 }, uCit = { value: 0 }, uGi = [], M = new THREE.Matrix4();
    const mCasca = organico({ color: '#ffffff', roughness: .93, u: { uTr },
      glsl: 'uniform float uTr;float cova(vec3 p){return smoothstep(.70,.88,vn(p*4.3+2.))+smoothstep(.72,.86,vn(p*9.5+7.))*.6;}',
      cor: `float a=fbm(p*1.7),b=fbm(p*7.+4.),c=cova(p);C=mix(vec3(.105,.082,.064),vec3(.26,.21,.165),a);C=mix(C,vec3(.31,.20,.10),smoothstep(.5,.75,fbm(p*3.+8.))*.55);C=mix(C,vec3(.17,.21,.16),smoothstep(.55,.72,fbm(p*2.4+15.))*.6);C*=mix(.62,1.2,b);C*=1.-c*.55;C=mix(C,vec3(.42,.38,.33),smoothstep(.70,.80,vn(p*21.))*.5);
        float q=abs(atan(p.z,p.y))/3.1416,al=smoothstep(uTr+.02,uTr-.05,q),e=abs(p.x-uFr(p.yz));C=mix(C,vec3(.55,.52,.50),al*smoothstep(.07,.015,e)*.6*vn(p*34.));C*=1.-al*smoothstep(.020,.006,e)*.97;`.replace('uFr(p.yz)', '0.'),
      altura: 'fbm(p*2.6)*.10+fbm(p*11.)*.030-cova(p)*.045+vn(p*46.)*.006*nit(50.)' });
    const mCorte = organico({ color: '#ffffff', roughness: .34, clearcoat: .55, clearcoatRoughness: .2, luz: '#d8c8ff', luzK: .25, u: { uCit },
      glsl: 'uniform float uCit;float cam(vec3 p,vec2 u){return u.y+(fbm(p*2.1+4.)-.5)*.16+(vn(p*9.)-.5)*.018;}',
      cor: `float k=cam(p,u),s=fbm(vec3(k*13.,1.7,2.)),f=k*46.+s*7.,l=.5+.5*sin(f),w=smoothstep(.2,.8,l);
        vec3 ag=mix(vec3(.13,.17,.27),vec3(.50,.51,.55),w);ag=mix(ag,vec3(.42,.17,.075),smoothstep(.52,.66,s)*.85);ag=mix(ag,vec3(.035,.055,.12),smoothstep(.55,.74,fbm(vec3(k*9.+5.,4.,1.)))*.7);ag*=mix(.86,1.08,fbm(p*18.));
        vec3 v=vor(vec2(u.x*92.,k*7.)),qz=mix(vec3(.40,.37,.48),vec3(.62,.59,.68),v.z);
        vec3 am=mix(vec3(.30,.10,.58),vec3(.16,.03,.36),v.z),ci=mix(vec3(.80,.46,.08),vec3(.55,.24,.02),v.z),pa=vec3(.80,.78,.76);vec3 tom=uCit<.5?mix(am,pa,uCit*2.):mix(pa,ci,uCit*2.-1.);
        C=mix(tom,qz,smoothstep(.02,.20,k));C*=1.-smoothstep(.10,.0,v.y-v.x)*.22*(1.-smoothstep(.2,.3,k));C=mix(C,ag,smoothstep(.24,.29,k));
        C=mix(C,vec3(.24,.31,.24),smoothstep(.835,.855,k));C=mix(C,vec3(.13,.105,.085)*mix(.7,1.4,fbm(p*12.)),smoothstep(.875,.90,k));`,
      rug: 'float k=cam(p,u);R=mix(.26,.36,vn(p*30.));R=mix(R,.92,smoothstep(.84,.89,k));',
      altura: 'fbm(p*3.4)*.05+fbm(p*17.)*.009+(1.-smoothstep(.18,.30,cam(p,u)))*vor(vec2(u.x*92.,cam(p,u)*7.)).x*.035+smoothstep(.85,.9,cam(p,u))*fbm(p*26.)*.03' });
    const mParede = organico({ color: '#ffffff', roughness: .45, u: { uCit }, glsl: 'uniform float uCit;', cor: 'vec3 v=vor(p.yz*9.+p.x*5.);vec3 am=mix(vec3(.13,.03,.27),vec3(.30,.13,.50),v.z),ci=mix(vec3(.42,.20,.03),vec3(.62,.36,.08),v.z),pa=vec3(.55,.53,.52);C=uCit<.5?mix(am,pa,uCit*2.):mix(pa,ci,uCit*2.-1.);', altura: 'vor(p.yz*9.+p.x*5.).x*.09' });

    /* Cristais: quatro hábitos, cada um um poliedro com luz traçada por dentro */
    const habitos = [[.20, .60], [.27, .42], [.34, .30], [.24, .52]].map(([a, h], k) => {
      const q = rngOf(40 + k), P = []; for (let i = 0; i < 6; i++) { const t = i * TAU / 6; P.push([V(Math.cos(t), 0, Math.sin(t)), a * mix(.82, 1.12, q())]); }
      for (let i = 0; i < 6; i++) { const t = i * TAU / 6, n = V(Math.cos(t) * (1 - h), a, Math.sin(t) * (1 - h)).normalize(); P.push([n, n.y * (1 + (i % 2 ? .0 : .055) + (q() - .5) * .05)]); }
      return { P, g: poliedro([...P, [V(0, -1, 0), 0]]) };
    });
    const GL = `
      float sai(vec3 o,vec3 d,out vec3 n){float t=9.;n=vec3(0.,-1.,0.);if(d.y<-1e-4)t=-o.y/d.y;for(int i=0;i<12;i++){float q=dot(uPl[i].xyz,d);if(q>1e-4){float s=(uPl[i].w-dot(uPl[i].xyz,o))/q;if(s<t){t=s;n=uPl[i].xyz;}}}return max(t,0.);}
      vec3 sig(float y){float k=smoothstep(.05,.85,y);vec3 am=vec3(1.7,3.7,.62)*mix(.25,1.9,k),pa=vec3(.22,.25,.32),ci=vec3(.12,.95,4.4)*mix(.35,1.3,k);return uCit<.5?mix(am,pa,smoothstep(0.,1.,uCit*2.)):mix(pa,ci,smoothstep(0.,1.,uCit*2.-1.));}
      vec3 viz(){return uCit<.5?mix(vec3(.10,.035,.20),vec3(.26,.25,.25),uCit*2.):mix(vec3(.26,.25,.25),vec3(.34,.17,.03),uCit*2.-1.);}
      vec3 lar(vec3 d,vec3 irr){float a=smoothstep(-.05,.55,dot(mundo(d),uAb));return mix(viz()*(irr*.5+.05),min(ceu(d,1.2),vec3(5.)),a);}`;
    const GC = `{vec3 d=refract(D,N,1./1.55),o=p,tr=vec3(1.),n;float K=2.6*T.z;
      O*=mix(.35,1.,T.y);
      for(int b=0;b<${INTEGRADA ? 3 : 4};b++){float t=sai(o,d,n);vec3 m=o+d*t*.5;float ne=smoothstep(.55,.8,fbm(m*vec3(7.,3.,7.)+T.x*40.))*(1.-smoothstep(.1,.7,m.y));vec3 ab=exp(-sig(m.y+(T.x-.5)*.25)*K*t);
        O+=tr*(1.-exp(-ne*t*5.))*irr*vec3(.62,.56,.70)*.55;tr*=ab*exp(-ne*t*3.);o+=d*t;
        if(n.y<-.9){O+=tr*irr*mix(vec3(.62,.56,.70),vec3(.75,.70,.62),uCit)*.8;tr=vec3(0.);break;}
        vec3 q=refract(d,-n,1.55);float c=dot(d,n),F=1.;if(dot(q,q)>.1){F=.046+.954*pow(1.-dot(q,n),5.);O+=tr*(1.-F)*(lar(q,irr)+brilhoSol(q,90.)*T.y);}
        tr*=F;d=reflect(d,n);o+=d*1e-4;}
      O+=tr*viz()*(irr*.6+.06);O+=irr*viz()*.35;}`;
    const uAbre = [1, -1].map(h => ({ value: V(-h, 0, 0) }));
    const metade = [1, -1].map((h, k) => {
      const g = new THREE.Group(), poe = (geo, m) => { const q = new THREE.Mesh(geo, m); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; g.add(q); return q; };
      const gf = acerta(grade(NU, 56, casca(h, fora), { fecha: true }), (p, o) => o.copy(p)); poe(gf, mCasca);
      const face = (u, v, o) => { direcao(h, u * TAU, Math.PI / 2, D); const a = dentro(D), b = fora(D), q = mix(a, b, v); o.set(0, D.y * q, D.z * q); o.x = frat(o.y, o.z); };
      poe(acerta(grade(NU, 22, face, { fecha: true }), (p, o) => o.set(-h, 0, 0)), mCorte);
      poe(acerta(grade(NU, 40, casca(h, dentro), { fecha: true }), (p, o) => o.copy(p).negate()), mParede);
      // Cristais espalhados pela parede, cada um inclinado ao acaso para dentro.
      const N = denso(INTEGRADA ? 560 : 820), L = habitos.map(() => []), DD = habitos.map(() => []); let maior = null;
      for (let i = 0; i < N; i++) {
        const cf = (i + .5) / N, f = Math.acos(cf), th = i * GOLD + (r() - .5) * .3; direcao(h, th, f, dir); const base = dir.clone().multiplyScalar(dentro(dir) * 1.015); base.x += frat(base.y, base.z) * sstep(.55, 1, f / Math.PI * 2);
        const eixo = dir.clone().negate().add(V((r() - .5) * .95, (r() - .5) * .95, (r() - .5) * .95)).normalize(), borda = sstep(.0, .3, cf); let s = mix(.17, .40, r() ** 1.8) * mix(.72, 1, borda) * (r() < .06 ? 1.5 : 1);
        if (cf < .16) { eixo.x -= h * .1; eixo.normalize(); } const j = Math.floor(r() * 4), m = matriz(base.addScaledVector(eixo, -.05), rumo(eixo, r() * TAU), s);
        L[j].push({ m }); DD[j].push([r(), mix(.5, 1, 1 - cf) * mix(.8, 1.1, r()), mix(.6, 1.25, r()) * s / .3, s]);
        if (cf > .5 && cf < .8 && (!maior || s > maior.s) && Math.sin(th) > .1 && Math.cos(th) < .2) maior = { s, p: base.clone().addScaledVector(eixo, s * .7) };
      }
      habitos.forEach((b, j) => { const m = repete(b.g.clone(), tracado({ cubo, solDir, solCor: '#fff0dc', solK: 5, roughness: .05, ior: 1.55, funcs: `uniform vec4 uPl[12];uniform float uCit;uniform vec3 uAb;` + GL, glsl: GC, u: { uPl: { value: b.P.map(([n, d]) => new THREE.Vector4(n.x, n.y, n.z, d)) }, uCit, uAb: uAbre[k] } }), L[j]); dadosInst(m, DD[j]); g.add(m); });
      cena.add(g); const P = gf.attributes.position, pts = []; for (let i = 0; i < P.count; i += 5) pts.push(V().fromBufferAttribute(P, i));
      return { h, g, pts, maior, a: 0, w: 0, x: 0, vx: 0, giro: mola(0, 14, 1), y: 0, qa: new THREE.Quaternion() };
    });

    /* Cada metade rola sobre a própria casca: peso, atrito de rolamento e um calço de pedrinhas */
    const REPOUSO = .96, qR = new THREE.Quaternion(), qY = new THREE.Quaternion(), p0 = V();
    const situa = m => { qR.setFromAxisAngle(V(0, 0, 1), -m.h * m.a); qY.setFromAxisAngle(Y, m.h * m.giro.x); m.g.quaternion.copy(qY).multiply(qR); let y = 9, cx = 0; for (const p of m.pts) { p0.copy(p).applyQuaternion(qR); if (p0.y < y) { y = p0.y; cx = p0.x; } } m.g.position.set(m.x, -y, 0); m.alt = -y; m.g.updateMatrixWorld(); uAbre[m.h > 0 ? 0 : 1].value.set(-m.h, 0, 0).applyQuaternion(m.g.quaternion); };
    metade.forEach(situa);

    /* Lascas */
    const batidas = { t: 0 }, mundoL = new Mundo({ solidos: [chao(0), (p, n) => { if (partido) return 9; n.set(p.x, p.y - 1.62, p.z); const l = n.length() || 1; n.divideScalar(l); return l - 1.62; }, ...metade.map(m => (p, n) => { if (!partido) return 9; n.copy(p).sub(m.g.position); const l = n.length() || 1; n.divideScalar(l); return l > 1.75 ? l - 1.7 : (n.dot(uAbre[m.h > 0 ? 0 : 1].value) > .05 ? 9 : l - 1.6); })], atrito: .55, quica: .32, rola: 1.6, aoBater: (b, f) => { if (f > 2.2 && tempo - batidas.t > .04) { batidas.t = tempo; som.toque(1700 + Math.random() * 1500, clamp(f / 26, .02, .16), .05, 'triangle', .7); } } });
    const NL = 90, lascas = []; const gL = [1, 2, 3].map(s => pedraGeo(s + 6, 10, 7)), mLasca = organico({ color: '#ffffff', roughness: .85, cor: 'C=mix(vec3(.12,.095,.075),vec3(.34,.30,.27),fbm(p*2.+vI*9.));C=mix(C,vec3(.55,.53,.58),step(.72,vI));', altura: 'fbm(p*4.)*.08' });
    const mlL = gL.map(g => { const m = new THREE.InstancedMesh(g, mLasca, NL / 3); m.count = 0; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; cena.add(m); return m; });
    const lasca = (p, v, q) => { if (lascas.length >= NL) { const b = lascas.shift(); mundoL.c.splice(mundoL.c.indexOf(b), 1); } lascas.push(mundoL.poe(p, q, { v, w: V((Math.random() - .5) * 30, (Math.random() - .5) * 30, (Math.random() - .5) * 30), e: V(mix(.8, 1.3, Math.random()), mix(.5, .9, Math.random()), mix(.7, 1.2, Math.random())) })); };
    const poeLascas = () => { mlL.forEach(m => { m.count = 0; }); lascas.forEach((b, i) => { const m = mlL[i % 3]; m.setMatrixAt(m.count++, M.compose(b.p, b.q, p0.copy(b.e).multiplyScalar(b.r))); }); mlL.forEach(m => { m.instanceMatrix.needsUpdate = true; }); };

    /* Cinzel e marreta */
    const aco = organico({ color: '#c9ccd2', metalness: .82, roughness: .42, envMapIntensity: 2.4, cor: 'C*=mix(.55,1.12,fbm(p*vec3(6.,30.,6.)));C=mix(C,vec3(.16,.09,.05),smoothstep(.62,.8,fbm(p*5.+3.))*.5);', rug: 'R=mix(.24,.6,fbm(p*9.));', altura: 'fbm(p*vec3(40.,8.,40.))*.006' });
    const mCabo = organico({ color: '#ffffff', roughness: .5, clearcoat: .3, clearcoatRoughness: .4, cor: 'float g=fbm(vec3(p.x*1.4,p.y*26.,p.z*26.));C=mix(vec3(.30,.155,.062),vec3(.58,.36,.17),g);C*=mix(.7,1.1,fbm(p*3.));', altura: 'fbm(vec3(p.x*3.,p.y*50.,p.z*50.))*.006' });
    const topo = fora(V(0, 1, 0)) + metade[0].alt, ferr = new THREE.Group(); cena.add(ferr);
    const lathe = (P, n) => new THREE.LatheGeometry(P.map(([a, b]) => new THREE.Vector2(a, b)), n);
    const cinzel = new THREE.Group(), cz = new THREE.Mesh(lathe([[.001, 0], [.075, .02], [.12, .28], [.125, 1.05], [.105, 1.12], [.12, 1.16], [.115, 1.2], [.001, 1.21]], 8), aco); cz.geometry.attributes.position.array.forEach((v, i, A) => { if (i % 3 === 0) { const y = A[i + 1]; A[i] = v * mix(.16, 1, sstep(0, .4, y)); } }); cz.geometry.computeVertexNormals(); cz.castShadow = cz.receiveShadow = true; cinzel.add(cz); ferr.add(cinzel);
    const marreta = new THREE.Group(), cab = new THREE.Mesh(lathe([[.001, -.62], [.27, -.62], [.31, -.56], [.31, -.34], [.25, -.28], [.25, .28], [.31, .34], [.31, .56], [.27, .62], [.001, .62]], 8).toNonIndexed(), aco); cab.geometry.computeVertexNormals(); cab.position.set(-3.6, 0, 0); cab.castShadow = cab.receiveShadow = true; marreta.add(cab);
    { const g = grade(18, 30, (u, v, o) => { const a = u * TAU, q = mix(.105, .15, sstep(.2, 1, v)) * (1 + .12 * Math.sin(v * 5)); o.set(-3.98 + v * 4.6, Math.cos(a) * q * 1.25, Math.sin(a) * q * .85); }, { fecha: true }), m = new THREE.Mesh(acerta(g, (p, o) => o.set(0, p.y, p.z)), mCabo); m.castShadow = m.receiveShadow = true; marreta.add(m); const t = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), mCabo); t.scale.set(.1, .19, .13); t.position.x = .62; t.castShadow = true; marreta.add(t); }
    ferr.add(marreta); const AL = topo - .06 + 1.21 + .62;

    let golpes = 0, partido = false, golpe = -1, afunda = 0, trinca = 0, sobe = mola(0, 26, 1), etapa = 'pedra', temp = 20, juntando = false, luzAz = 0;
    const acerto = () => {
      golpes++; afunda = Math.min(.24, afunda + .08); som.toque(1500, .5, .5, 'triangle', .93); som.toque(2630, .3, .7, 'sine', .97); som.chiado(420, .5, .09, .8);
      const n = 9 + golpes * 3; for (let i = 0; i < n; i++) { const s = Math.random() < .5 ? -1 : 1, z = (Math.random() - .5) * .5; lasca(V(s * (.08 + Math.random() * .1), topo + .12, z), V(s * (1 + Math.random() * 4), 2 + Math.random() * 5, (Math.random() - .3) * 5), mix(.022, .075, Math.random() ** 2)); }
      if (golpes >= 3) parte();
    };
    const parte = (forte = true) => {
      if (partido) return; partido = true; golpes = Math.max(golpes, 3); trinca = 1.1; sobe.alvo = 1; metade.forEach(m => { m.w = forte ? 1.5 : 1.1; m.giro.alvo = .95; }); som.chiado(260, .7, .4, .6); som.toque(85, .6, .3);
      for (let i = 0; i < 34; i++) { const a = Math.random() * TAU; lasca(V((Math.random() - .5) * .14, 1.6 + Math.cos(a) * 1.35, Math.sin(a) * 1.35), V((Math.random() - .5) * 3, Math.random() * 3, Math.sin(a) * 3 + 1), mix(.02, .07, Math.random() ** 2)); }
      if (forte) setTimeout(() => { if (partido && etapa === 'pedra') abre('aberto'); }, 1500);
    };
    const junta = () => { if (!partido) return; juntando = true; metade.forEach(m => { m.giro.alvo = 0; }); };
    const bate = () => { if (golpe < 0 && !partido) golpe = 0; };
    const ajustaLuz = g => { luzAz = g; const a = g * TAU / 360; solDir.set(Math.sin(a - .7) * .65, .8, Math.cos(a - .7) * .65).normalize(); luzSol.position.copy(luzSol.target.position).addScaledVector(solDir, 14); mexe = .3; };
    let mexe = 0; const raio2 = new THREE.Sphere(), alvoRaio = ray => { for (const m of metade) { raio2.set(m.g.position, partido ? 1.6 : 1.7); if (ray.ray.intersectsSphere(raio2)) return m; } return null; };

    { // A vista de cristais mira o maior cristal da metade direita já em repouso.
      const m = metade[0]; m.a = REPOUSO; m.x = REPOUSO * 1.62 + .24; m.giro.x = .95; situa(m); const p = m.g.localToWorld(m.maior.p.clone()); const e = VISTAS.at(-1).etapas[2]; for (const d of ABAS) if (d.id === 'cristal') d.alvo = [p.x, p.y, p.z]; e.alvo = [p.x, p.y, p.z]; m.a = 0; m.x = 0; m.giro.x = 0; situa(m); }
    const grau = () => .5 * sstep(290, 410, temp) + .5 * sstep(415, 500, temp);
    return {
      controles: [{ tipo: 'linha', em: ['pedra'], itens: [{ id: 'bater', texto: 'Bater', principal: true, acao: bate }] },
        { tipo: 'faixa', em: ['aberto', 'cristal'], id: 'temp', texto: 'Temperatura', min: 20, max: 500, passo: 5, valor: 20, pontas: ['Ametista', 'Citrino'], formato: v => num(v, 0) + ' °C', acao: v => { temp = v; mexe = .2; } },
        { tipo: 'faixa', em: ['aberto', 'cristal'], id: 'luz', texto: 'Girar a luz', min: -120, max: 120, passo: 1, valor: 0, pontas: ['Esquerda', 'Direita'], formato: v => num(v, 0) + '°', acao: ajustaLuz }],
      leituras: [['golpes', 'Golpes'], ['trinca', 'Trinca em volta'], ['cor', 'Cor do quartzo']],
      rotulos: [['Cinzel', () => partido ? null : cinzel.localToWorld(V(-.1, .75, 0)), ['pedra']], ['Casca de rocha', () => metade[1].g.localToWorld(V(-1.25, .3, .85)), ['pedra']],
        ['Casca', () => metade[1].g.localToWorld(V(0, -1.5, .35)), ['aberto']], ['Ágata em faixas', () => metade[0].g.localToWorld(V(0, 1.15, .72)), ['aberto']], ['Ametista', () => metade[1].g.localToWorld(V(-.7, .1, .1)), ['aberto']],
        ['Ponta de seis faces', () => metade[0].g.localToWorld(metade[0].maior.p.clone()), ['cristal']]],
      etapa(id) { etapa = id; if (id === 'pedra') junta(); else { juntando = false; if (!partido) parte(false); metade.forEach(m => { m.giro.alvo = .95; }); } },
      passa: ray => !!alvoRaio(ray) && etapa !== 'cristal', clica(ray) { const m = alvoRaio(ray); if (!m || etapa === 'cristal') return; if (!partido) bate(); else if (!juntando) { m.w -= 1.3; som.toque(120, .25, .12); } },
      vivo: () => golpe >= 0 || mexe > 0 || juntando || metade.some(m => Math.abs(m.w) > .004 || !m.giro.quieta) || !sobe.quieta || trinca < Math.min(1.1, golpes / 3 * .8) - .004 || mundoL.c.some(b => !b.dorme),
      tick(t, dt) {
        mexe = Math.max(0, mexe - dt);
        if (golpe >= 0) { const a = golpe; golpe += dt; if (a < .42 && golpe >= .42) acerto(); if (golpe > 1.0) golpe = -1; }
        const g = golpe, ang = g < 0 ? .36 : g < .3 ? mix(.36, .72, sstep(0, .3, g)) : g < .42 ? .72 * (1 - ((g - .3) / .12) ** 2) : mix(0, .36, sstep(.46, 1, g));
        sobe.tick(dt); ferr.visible = sobe.x < .985; ferr.position.y = sobe.x * 6; cinzel.position.set(0, topo - .06 - afunda, 0); marreta.position.set(3.6, AL - afunda, 0); marreta.rotation.z = -ang; marreta.rotation.y = -.12;
        trinca = mix(trinca, partido ? 1.1 : Math.min(1.1, golpes / 3 * .8), 1 - Math.exp(-dt * 9)); uTr.value = trinca;
        if (partido) {
          let fim = true;
          for (const m of metade) {
            m.giro.tick(dt); const n = Math.max(1, Math.ceil(dt / .004)), h = dt / n;
            for (let i = 0; i < n; i++) { const a0 = m.a; if (juntando) { m.w += (-m.a * 16 - m.w * 7) * h; } else { let F = -9.5 * (m.a - REPOUSO) - m.w * 1.15; if (Math.abs(m.w) < .03 && Math.abs(F) < .12) { m.w = 0; F = 0; } m.w += (F - Math.sign(m.w) * .10) * h; } m.a = clamp(m.a + m.w * h, 0, 1.5); m.x = m.h * (m.a * 1.62 + sstep(0, .9, m.a) * .24); if (m.a === a0 && !juntando) m.w = 0; }
            situa(m); if (m.a > .004 || Math.abs(m.giro.x) > .004) fim = false;
          }
          if (juntando && fim) { juntando = false; partido = false; golpes = 0; trinca = 0; afunda = 0; sobe.alvo = 0; metade.forEach(m => { m.a = m.w = m.x = 0; m.giro.x = 0; situa(m); }); for (const b of [...lascas]) mundoL.c.splice(mundoL.c.indexOf(b), 1); lascas.length = 0; }
        }
        mundoL.tick(dt); poeLascas(); uCit.value = grau();
        le('golpes', partido ? 'partido' : `${golpes} de 3`); le('trinca', pct(clamp(trinca))); le('cor', temp < 300 ? 'roxa' : temp < 415 ? 'desbotando' : temp < 470 ? 'amarelando' : 'citrino');
        const b = $('c-bater'); if (b) b.disabled = partido || golpe >= 0;
      },
      depura: () => ({ golpes, partido, trinca: +trinca.toFixed(2), ang: metade.map(m => +m.a.toFixed(3)), x: metade.map(m => +m.x.toFixed(2)), lascas: lascas.length, dormindo: mundoL.c.filter(b => b.dorme).length, minY: +Math.min(9, ...mundoL.c.map(b => b.p.y - b.r)).toFixed(3), uCit: uCit.value }),
    };
  },
});
