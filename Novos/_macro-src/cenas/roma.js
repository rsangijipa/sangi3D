/* ═════════════ Romã por dentro ═════════════ */
const TITULO = 'Romã por Dentro';
const DESCRICAO = 'Abra uma romã em 3D: tire a tampa, separe os gomos, solte os arilos e veja a luz atravessar cada um.';
const OBRA = 'Frutos e sementes';
const CORES = { hot: '#e0455a', 'hot-ink': '#fff5f3', leaf: '#f0b8a6', veu: '#0d0807e6', glass: '#170d0be0', solid: '#1c100d' };

VISTAS.push({
  id: 'roma', aba: 'Romã', ao: .45,
  etapas: [
    { id: 'inteira', aba: 'Inteira', titulo: 'Romã', lead: 'Por fora, couro. A casca grossa segura a água por meses, e a coroa é o que sobrou da flor.', cam: [.5, .3], alvo: [0, 2.15, 0], tam: [6.4, 6.3], abre: 26,
      observar: ['A coroa são as sépalas da flor, que endureceram e ficaram no fruto.', 'Dentro dela ainda há estames secos.', 'As quinas leves da casca acompanham as paredes internas.'], ciencia: ['O fruto da romãzeira tem nome próprio: balaústa.', 'Punica granatum é cultivada há milhares de anos, do Irã ao Mediterrâneo.'], escala: 'Fruto real: 8 a 12 cm de diâmetro.' },
    { id: 'aberta', aba: 'Aberta', titulo: 'Gomos e arilos', lead: 'Tire a tampa e os gomos se separam pelas paredes naturais. Toque num arilo para soltá-lo, ou arraste os que caíram.', cam: [.35, .72], alvo: [.5, .7, .5], tam: [9.2, 7], abre: 20,
      observar: ['Os arilos têm faces planas porque cresceram apertados uns contra os outros.', 'Cada um se prende à polpa branca pela ponta fina.', 'Membranas finas como papel separam os gomos.'], ciencia: ['Um fruto costuma ter de 200 a mais de 1000 sementes.', 'As câmaras formam dois andares. Os de cima prendem as sementes na parede; os de baixo, perto da base.'], escala: 'A queda usa corpos rígidos com atrito e rolamento.' },
    { id: 'arilo', aba: 'Um arilo', titulo: 'Dentro do arilo', lead: 'Uma bolsa de suco em volta de uma semente dura. Ligue a contraluz para ver o suco acender.', cam: [.42, .3], alvo: [.05, .17, 5.35], tam: [1.15, .8], abre: 13, min: .7,
      observar: ['A semente clara aparece deformada: o suco funciona como lente.', 'Onde a camada é grossa, a cor escurece.', 'O arilo cortado mostra a semente e o suco em volta.'], ciencia: ['A parte suculenta é a casca externa da semente, chamada sarcotesta.', 'O vermelho vem de antocianinas. O suco absorve verde e azul e deixa passar o vermelho.'], escala: 'Arilo real: cerca de 1 cm.' },
  ],
  monta({ cena, r, le }) {
    const R = 2, ACH = .93, CY = R * ACH, FC = .66, G = 6, PASSO = TAU / G, ESP = .19, solDir = V(-.62, .72, .34).normalize();
    ambiente(cena, { semente: 4, env: .75,
      faixas: [[0, '#1a1210'], [.42, '#33211a'], [.52, '#2a1b15'], [.62, '#1a100c'], [1, '#120a08']],
      manchas: [{ n: 9, y: [.3, .5], r: [40, 130], cores: ['#7a5236', '#5a4a30', '#8a5a40'], a: [.1, .28] }, { n: 14, y: [.36, .5], r: [10, 34], cores: ['#d9a56a', '#c98a5a'], a: [.1, .3], disco: true }],
      paineis: [{ az: -1.15, el: .62, w: 13, h: 15, k: 7, cor: '#ffeeda' }, { az: 2.2, el: .35, w: 5, h: 14, k: 3.2, cor: '#ffc9a0' }, { az: .9, el: 1.1, w: 9, h: 6, k: 1.1, cor: '#dfe8ff' }] });
    const luz = sol(cena, { de: solDir, cor: '#ffe9cf', k: 3.6, raio: 6.6, centro: V(0, .6, 1.2), suave: .16 });
    contra(cena, V(6, 4, -7), '#ff9f70', .7);
    const cubo = cena.userData.cubo, poe = poeEm(cena), solo = { cubo, solDir, solCor: '#ffd9b0', solK: 2.2 };

    const uCau = { value: .3 };
    /* Mesa de madeira escura, com veios, poros e desgaste */
    const mesa = poe(new THREE.PlaneGeometry(60, 60, 1, 1).rotateX(-Math.PI / 2), organico({ roughness: .5, color: '#ffffff', clearcoat: .18, clearcoatRoughness: .35,
      glsl: `uniform vec3 uH[4];uniform vec3 uDS;uniform float uCau;vec3 tab(vec3 p){float t=floor(p.z/2.3+.37);return vec3(p.x+t*13.7,t,fract(p.z/2.3+.37));}
        float veio(vec3 p){vec3 q=tab(p);float w=fbm(vec3(q.x*.16,p.z*1.1,q.y*7.))*7.;return .5+.5*sin((p.z*2.2+w)*6.283);}
        float fenda(vec3 p){float f=tab(p).z;return smoothstep(.0,.012,f)*smoothstep(1.,.988,f);}`,
      cor: `float a=veio(p),b=mix(.5,fbm(vec3(p.x*.7+tab(p).y*9.,p.z*24.,2.)),nit(30.)),d=fbm(vec3(p.x*.5,p.z*.5,tab(p).y*3.));
        C=mix(vec3(.052,.024,.013),vec3(.16,.078,.038),a*.55+b*.45);C*=mix(.6,1.3,d);C*=mix(1.,mix(.72,1.,smoothstep(.3,.5,vn(vec3(p.x*2.2,p.z*70.,1.)))),nit(60.));C*=mix(.12,1.,fenda(p));`,
      u: { uH: { value: [V(-.12, .15, 5.26), V(.3, .149, 5.13), V(.02, .148, 4.86), V(.3, .15, 5.62)] }, uDS: { value: solDir }, uCau: uCau },
      saida: 'for(int i=0;i<4;i++){vec3 c=uH[i]-uDS*(uH[i].y/uDS.y);vec2 e=p.xz-c.xz,b=normalize(uDS.xz);float d=length(vec2(dot(e,b)*.8,dot(e,vec2(-b.y,b.x))));O+=vec3(.85,.035,.03)*(exp(-d*d*90.)*.35+exp(-d*d*900.)*.9)*uCau;}',
      altura: 'fbm(vec3(p.x*.9,p.z*26.,2.))*.009*nit(45.)+fbm(vec3(p.x*9.,p.z*60.,4.))*.0022*nit(120.)+veio(p)*.004+fenda(p)*.03-smoothstep(.62,.7,vn(vec3(p.x*2.2,p.z*70.,1.)))*.0012*nit(110.)', rug: 'R=mix(.38,.62,fbm(vec3(p.x*1.4,p.z*9.,5.)));' }), cena, false);
    mesa.receiveShadow = true;

    /* Forma do fruto: esfera achatada com seis quinas suaves */
    const ponto = (az, f, e, o, s = 0) => { const n = Math.sin(f), q = (R + .05 * Math.cos(G * az) * n * n * n + .05 * (fbm(Math.sin(az) * n * 1.3 + 4 + s, Math.cos(f) * 1.3, Math.cos(az) * n * 1.3 + 4) - .5) - .1 * Math.exp(-((Math.PI - f) ** 2) / .06)) - e; return o.set(Math.sin(az) * n * q, Math.cos(f) * q * ACH, Math.cos(az) * n * q); };
    const mCasca = organico({ roughness: .42, clearcoat: .35, clearcoatRoughness: .32, color: '#ffffff', luz: '#ff3a20', luzK: .12,
      cor: `float f=length(p.xz)/max(length(p),.01),h=p.y/1.86;float a=fbm(p*1.1+3.),b=fbm(p*3.4+9.),c=fbm(p*13.);
        C=mix(vec3(.30,.018,.022),vec3(.50,.045,.028),smoothstep(.35,.7,a));C=mix(C,vec3(.62,.24,.07),smoothstep(.56,.78,b)*.55+smoothstep(.55,.15,f)*.28);
        C=mix(C,vec3(.17,.012,.02),smoothstep(.5,.75,fbm(p*2.+20.))*.6);C*=mix(.78,1.16,c);
        float pt=vn(p*34.);C=mix(C,vec3(.55,.30,.13),smoothstep(.76,.86,pt)*.55);C=mix(C,vec3(.13,.06,.03),smoothstep(.70,.8,fbm(p*5.+33.))*.55);
        C=mix(C,vec3(.24,.11,.05),smoothstep(.985,1.01,-h+b*.05)*.8);`,
      altura: 'fbm(p*4.)*.03+vn(p*34.)*.004+fbm(p*17.)*.007', rug: 'R=mix(.34,.6,fbm(p*6.+2.));' });
    const mPolpa = organico({ roughness: .72, color: '#ffffff', luz: '#ffd98a', luzK: .55,
      cor: `float a=fbm(p*5.),b=vn(p*42.);C=mix(vec3(.86,.72,.42),vec3(.94,.88,.68),a);C*=mix(.82,1.06,b);C=mix(C,vec3(.72,.20,.12),smoothstep(.6,.8,fbm(p*3.+8.))*.35);
        float e=2.-length(p/vec3(1.,.93,1.));C=mix(vec3(.42,.05,.03),C,smoothstep(.015,.05,e));`, altura: 'fbm(p*9.)*.03+vn(p*42.)*.006' });
    const mPele = organico({ side: THREE.DoubleSide, roughness: .5, color: '#ffffff', luz: '#ffcf80', luzK: 1., transparent: true, opacity: .93,
      cor: 'float a=fbm(p*7.);C=mix(vec3(.88,.74,.44),vec3(.95,.90,.72),a);C=mix(C,vec3(.75,.30,.18),smoothstep(.62,.8,fbm(p*2.6+4.))*.5);', altura: 'fbm(p*vec3(6.,3.,6.))*.05' });

    /* Arilo: corpo suculento com faces de aperto e ponta de inserção (em -y) */
    const E = V(.165, .225, .15);
    const ariloGeo = (s, a, b, corte = 0) => { const q = rngOf(s * 77 + 5), pl = Array.from({ length: 11 }, (_, i) => { const y = 1 - 2 * (i + .5) / 11, k = Math.sqrt(1 - y * y), t = i * GOLD + s; return { n: V(Math.cos(t) * k, y, Math.sin(t) * k).add(V(q() - .5, q() - .5, q() - .5).multiplyScalar(.5)).normalize(), d: mix(.8, .95, q()) }; });
      return grade(a, b, (u, v, o) => { const f = u * TAU, t = Math.PI * v; o.set(Math.sin(f) * Math.sin(t), -Math.cos(t), Math.cos(f) * Math.sin(t)); let k = 1; for (const { n, d } of pl) { const c = o.dot(n); if (c > .05) { const m = d / c; k = Math.min(k, m) - .035 * Math.max(0, 1 - Math.abs(k - m) / .14) ** 2; } }
        const y = o.y; o.multiplyScalar(k); const fino = 1 - .42 * sstep(.1, -1, y); o.set(o.x * E.x * fino, o.y * E.y, o.z * E.z * fino); if (corte && o.z > 0) o.z = 0; }, { fecha: true }); };
    const FUN = `
      vec2 elip(vec3 o,vec3 d,vec3 r){o/=r;d/=r;float a=dot(d,d),b=dot(o,d),c=dot(o,o)-1.,h=b*b-a*c;if(h<0.)return vec2(-1.,-1.);h=sqrt(h);return vec2(-b-h,-b+h)/a;}
      vec3 polpa(vec3 p,vec3 N,vec3 D,vec4 T,vec3 irr,float junto){
        vec3 r=refract(D,N,1./1.37),E=vec3(${E.x},${E.y},${E.z}),S=vec3(.062,.135,.052),c=vec3(0.,-.03,0.);
        vec3 sg=mix(vec3(.55,9.,6.2),vec3(1.5,19.,12.5),T.x);float x=max(elip(p,r,E*1.04).y,.02);vec2 s=elip(p-c,r,S);
        vec3 poe=mix(vec3(.72,.03,.05),vec3(.26,.004,.018),smoothstep(.03,.34,x))*irr*(1.-exp(-x*9.));float w=smoothstep(.0,.075,s.y-s.x);
        vec3 sem=vec3(0.);float tem=0.;if(s.x>0.&&s.x<x){vec3 q=p+r*s.x,n=normalize((q-c)/(S*S));float g=.62+.38*vn(q*vec3(90.,22.,90.)),l=.45+.55*max(dot(mundo(n),uSol),0.);
          vec3 cs=mix(vec3(.93,.74,.52),vec3(.80,.50,.36),T.y)*g*l;sem=cs*(irr*1.05+.03)*exp(-sg*(s.x*1.25+.012))+poe*.6*(1.-exp(-s.x*9.));tem=w;}
        vec3 q=p+r*x,n=-normalize(q/(E*E)),o=refract(r,n,1.37);if(dot(o,o)<.1)o=reflect(r,n);
        vec3 luz=min(ceu(o,3.),vec3(1.7))*mix(1.,.3,junto)+brilhoSol(o,5.)*mix(1.,.16,junto);
        return mix(poe+luz*exp(-sg*x*1.1),sem,tem);}`;
    const mArilo = junto => tracado({ ...solo, roughness: .09, clearcoat: 1, clearcoatRoughness: .04, ior: 1.37, envMapIntensity: 1.1, funcs: FUN, glsl: `O+=polpa(p,N,D,T,irr,${junto ? 'T.z' : '0.'});`, altura: 'fbm(p*16.)*.006' });
    const NV = 4, mA = mArilo(true), dens = denso(98);

    /* Empacota os arilos num gomo: pontos que se repelem dentro da cunha */
    const empacota = s => {
      const q = rngOf(s), P = [], dentro = o => { const l = Math.hypot(o.x, o.y / ACH, o.z), rm = R - ESP - .15; if (l > rm) o.multiplyScalar(rm / l); const y1 = Math.cos(FC) * R * ACH - .06; if (o.y > y1) o.y = y1; if (o.y < -1.45) o.y = -1.45;
        const h = Math.hypot(o.x, o.z), lim = PASSO / 2 - .185 / Math.max(h, .3); let a = Math.atan2(o.x, o.z); a = clamp(a, -Math.max(lim, .02), Math.max(lim, .02)); const hh = Math.max(h, .42); o.x = Math.sin(a) * hh; o.z = Math.cos(a) * hh; };
      for (let i = 0; i < dens; i++) { const o = V((q() - .5) * 1.6, mix(-1.4, 1.4, q()), mix(.4, 1.8, Math.sqrt(q()))); dentro(o); P.push(o); }
      const d = V(), alvo = .335 * Math.cbrt(98 / dens);
      for (let it = 0; it < 70; it++) { for (let i = 0; i < P.length; i++) for (let j = 0; j < i; j++) { d.subVectors(P[i], P[j]); d.y *= .86; const l = d.length(); if (l < alvo && l > 1e-5) { d.multiplyScalar((alvo - l) / l * .42); P[i].add(d); P[j].sub(d); } } P.forEach(dentro); }
      return P;
    };

    /* Seis gomos */
    const gomos = [], arilos = [], h2 = PASSO / 2 - .0012, corteTopo = a => FC + .035 * (noise(Math.sin(a) * 4 + 9, Math.cos(a) * 4 + 9) - .5);
    for (let k = 0; k < G; k++) {
      const g = new THREE.Group(), az = (k + .5) * PASSO, base = new THREE.Group(); g.add(base); cena.add(g);
      // A geometria do gomo é modelada com o centro da cunha em +z; as quinas ficam no meio do gomo.
      const rasga = (f, s) => { const e = (k + s) % G; return .05 * (noise(f * 9 + e * 7, 2) - .5) + .022 * (noise(f * 31 + e * 5, 5) - .5); }, F1 = Math.PI - .04, z = (u, f) => { const a = mix(-h2, h2, u); return a + (u < .02 ? rasga(f, 0) : u > .98 ? rasga(f, 1) : 0); };
      const topo = u => corteTopo((k + u) * PASSO);
      const fora = grade(denso(34), denso(64), (u, v, o) => { const f = mix(topo(u), F1, v); ponto(z(u, f), f, 0, o, k); }, { vira: true });
      const cova = (a, f) => .05 * Math.max(0, noise(a * 9 + k * 3, f * 9)) + .03 * noise(a * 22, f * 22 + k);
      const dentro = grade(denso(34), denso(54), (u, v, o) => { const f = mix(topo(u), F1 - .16, v); ponto(z(u, f), f, ESP + cova(z(u, f), f) - .03 + .9 * sstep(2.55, 3., f), o, k); });
      const lado = s => grade(8, denso(60), (u, v, o) => { const f = mix(topo(s), F1, v), f2 = mix(topo(s), F1 - .16, v), e = ESP + cova(z(s, f2), f2) - .03 + .9 * sstep(2.55, 3., f2), A = ponto(z(s, f), f, 0, V(), k), B = ponto(z(s, f2), f2, e, V(), k); o.lerpVectors(A, B, u); o.x += (s ? 1 : -1) * .012 * Math.sin(u * Math.PI) * noise(v * 40, u * 9 + k); }, { vira: !!s });
      const cima = grade(denso(34), 6, (u, v, o) => { const f = topo(u), A = ponto(z(u, f), f, 0, V(), k), B = ponto(z(u, f), f, ESP + cova(z(u, f), f) - .03, V(), k); o.lerpVectors(A, B, v); o.y += .015 * Math.sin(v * Math.PI); });
      const mm = (geo, m) => { const q = new THREE.Mesh(geo, m); q.castShadow = q.receiveShadow = true; base.add(q); return q; };
      mm(fora, mCasca); mm(mergeGeometries([dentro, lado(0), lado(1), cima]), mPolpa);
      // Polpa do fundo, onde os arilos se prendem
      mm(grade(14, 12, (u, v, o) => { const a = mix(-h2, h2, u), f = mix(2.32, Math.PI, v), q = mix(1.72, .55, Math.pow(v, .7)) * (1 + .06 * noise(u * 8 + k, v * 8)); o.set(Math.sin(a) * Math.sin(f) * q, -1.12 - .62 * Math.sin(f) * (1 - v * .1) + .5 * (1 - v) * Math.sin(f) * .3 + v * .3, Math.cos(a) * Math.sin(f) * q); }, { vira: true }), mPolpa);
      // Membrana: ficou presa num dos lados ao rasgar
      for (const s of k % 2 ? [0] : [0, 1]) mm(grade(18, 30, (u, v, o) => { const f = mix(FC + .12, 2.5, v), a = (s ? 1 : -1) * (h2 - .015), corte = mix(.28, 1.15, noise(v * 5 + k * 9 + s * 4, 3)) + .16 * noise(v * 22, k + s), q = mix(corte, R - ESP + .02, u); o.set(Math.sin(a) * Math.sin(f) * q, Math.min(Math.cos(f) * q * ACH, Math.cos(FC) * R * ACH), Math.cos(a) * Math.sin(f) * q); const w = .05 * (noise(u * 5 + k, v * 6) - .5) * (1 - u); o.x += Math.cos(a) * w; }), mPele).castShadow = false;
      const eixo = V(Math.cos(az), 0, -Math.sin(az)), dir = V(Math.sin(az), 0, Math.cos(az));
      const gi = new THREE.Quaternion().setFromAxisAngle(Y, az); base.quaternion.copy(gi);
      gomos.push({ g, eixo, dir, az, k, gi, ang: mix(.86, 1.02, r()), inv: new THREE.Matrix4() });
      for (const p of empacota(100 + k)) {
        const fora3 = p.clone().normalize(), cresce = fora3.clone().multiplyScalar(-1).add(V((r() - .5) * .7, (r() - .5) * .5 + .25, (r() - .5) * .7)).normalize();
        arilos.push({ k, l: p.applyQuaternion(gi), q: rumo(cresce.applyQuaternion(gi), r() * TAU), s: mix(.88, 1.1, r()), t: [r() * .85, r(), 1, 0], p: V(), r: .155, solto: false, tipo: arilos.length % NV });
      }
    }
    arilos.forEach(a => { a.r = .155 * a.s; });

    /* Tampa com a coroa */
    const tampa = new THREE.Group(); cena.add(tampa);
    {
      const T = (geo, m) => { const q = new THREE.Mesh(geo, m); q.castShadow = q.receiveShadow = true; tampa.add(q); return q; };
      const topo = u => corteTopo(u * TAU) - .0015, RC = .24;
      T(grade(90, 22, (u, v, o) => ponto(u * TAU, mix(RC, topo(u), v), 0, o), { fecha: true, vira: true }), mCasca);
      T(mergeGeometries([grade(90, 14, (u, v, o) => ponto(u * TAU, mix(.02, topo(u), v), ESP + .05 * noise(Math.sin(u * TAU) * 6 + 9, v * 7), o)), grade(90, 5, (u, v, o) => { const f = topo(u); o.lerpVectors(ponto(u * TAU, f, 0, V()), ponto(u * TAU, f, ESP + .05 * noise(Math.sin(u * TAU) * 6 + 9, 7), V()), v); })]), mPolpa);
      const mCoroa = organico({ roughness: .5, clearcoat: .2, clearcoatRoughness: .4, color: '#ffffff', side: THREE.DoubleSide, luz: '#ff5a2a', luzK: .35,
        cor: 'float h=smoothstep(1.75,2.95,p.y),a=fbm(p*5.);C=mix(vec3(.36,.03,.022),vec3(.58,.17,.055),smoothstep(.3,.75,a+h*.25));C=mix(C,vec3(.20,.09,.035),smoothstep(.75,1.05,h+a*.3));C*=mix(.75,1.15,fbm(p*18.));', altura: 'fbm(p*vec3(12.,4.,12.))*.03+vn(p*40.)*.003' });
      // Sépalas grossas: parede externa e interna, com recortes profundos
      const sep = e => (u, v, o) => { const a = u * TAU, c = Math.abs(((u * 6) % 1) - .5) * 2, H = mix(1.02, .30, Math.pow(c, 1.5)) * (1 + .1 * Math.sin(Math.floor(u * 6) * 2.4)), h = v * H, abre = .43 - .05 * Math.sin(Math.min(h, .5) * 5) + .42 * Math.pow(Math.max(0, h - .22), 1.35) + .02 * Math.sin(a * 3), g = e * (1 - .75 * v) * (1 - .4 * c * v), y0 = 1.74 - .12 * sstep(.3, 0, h); o.set(Math.sin(a) * (abre - g + .06 * (1 - v) ** 4 * (e ? 0 : 1)), y0 + h - .16 * Math.max(0, h - .55) ** 2 * 2, Math.cos(a) * (abre - g + .06 * (1 - v) ** 4 * (e ? 0 : 1))); };
      const N6 = 132; T(mergeGeometries([grade(N6, 24, sep(0)), grade(N6, 24, sep(.085), { vira: true }), grade(N6, 2, (u, v, o) => { const A = V(), B = V(); sep(0)(u, 1, A); sep(.085)(u, 1, B); o.lerpVectors(A, B, v); })]), mCoroa);
      const L = []; for (let i = 0; i < denso(120); i++) { const a = r() * TAU, d = Math.sqrt(r()) * .28; L.push({ m: matriz(V(Math.sin(a) * d, 1.72, Math.cos(a) * d), rumo(V(Math.sin(a) * d * 1.2 + (r() - .5) * .5, 1, Math.cos(a) * d * 1.2 + (r() - .5) * .5), r() * 6), mix(.65, 1.1, r())), c: hex(['#c98a3a', '#a86428', '#8a4a20', '#d9a850'][i % 4]) }); }
      const est = mergeGeometries([tubo([V(), V(.03, .18, 0), V(-.01, .34, .02), V(.05, .46, .03)], .008, { lados: 5, seg: 8 }), esfera(.022, .034, .018, .05, .47, .03, 8, 6)]);
      tampa.add(repete(est, organico({ roughness: .7, luz: '#e0a040', luzK: .4 }), L));
    }

    /* Romã inteira ao fundo e folhas */
    {
      const g = new THREE.Group(); g.add(new THREE.Mesh(grade(72, 48, (u, v, o) => ponto(u * TAU, mix(.2, Math.PI, v), 0, o, 9), { fecha: true, vira: true }), mCasca)); const c = tampa.children[2].clone(); g.add(c); const e2 = tampa.children[3].clone(); g.add(e2);
      g.children.forEach(m => { m.castShadow = m.receiveShadow = true; }); g.scale.setScalar(.92); g.position.set(-5.6, 1.62, -5.4); g.rotation.set(-.5, 1, .55); cena.add(g); g.userData.fundo = 1;
      const mF = organico({ side: THREE.DoubleSide, roughness: .36, clearcoat: .5, clearcoatRoughness: .25, color: '#ffffff', luz: '#9fc23a', luzK: .7,
        cor: 'float x=abs(u.x-.5)*2.;float n=smoothstep(.06,.0,x),s=smoothstep(.75,.98,sin((u.y*22.-x*5.)*3.14));C=mix(vec3(.030,.085,.018),vec3(.075,.16,.03),fbm(p*3.));C=mix(C,vec3(.30,.34,.10),max(n,s*.35));C=mix(C,vec3(.32,.13,.04),smoothstep(.62,.8,fbm(p*2.+7.))*.6);',
        altura: '-smoothstep(.08,.0,abs(u.x-.5)*2.)*.02-smoothstep(.7,1.,sin((u.y*22.-abs(u.x-.5)*10.)*3.14))*.006' });
      [[4.6, .06, -2.8, -.7, 1.1, .1], [5.3, .1, -2.2, .5, 1., -.2], [-4.6, .05, 2.6, 2.3, .95, .15], [3.9, .12, -3.4, -1.7, .9, .2]].forEach(([x, y, z, ry, e, rz], i) => { const f = poe(lamina({ L: 2.3, W: .42, arco: .05 + i * .02, dobra: .35, onda: .05 }), mF); f.position.set(x, y + .12, z); f.rotation.set(-.04, ry, rz); f.scale.setScalar(e); });
    }

    /* Arilos em primeiro plano, para a vista macro */
    const macro = new THREE.Group(); cena.add(macro);
    const heroi = []; {
      const mH = mArilo(false), g0 = [1, 2, 3].map(s => ariloGeo(s, 72, 54));
      const im = g0.map((g, i) => { const P = [[-.12, .150, 5.26, .4, .2, 1.45], [.3, .149, 5.13, 1.2, 2.2, 1.6], [.02, .148, 4.86, 2.2, 1, 1.38]][i], m = new THREE.InstancedMesh(g, mH, 1); m.setMatrixAt(0, matriz(V(P[0], P[1], P[2]), euler(0, P[4], P[5], 'YXZ'), 1)); m.castShadow = m.receiveShadow = true; dadosInst(m, [[[.12, .2, 0, 0], [.5, .5, 0, 0], [.3, .1, 0, 0]][i]]); macro.add(m); heroi.push(V(P[0], P[1], P[2])); return m; });
      // Metade cortada, com a semente aparente
      const c = new THREE.Group(), meia = ariloGeo(5, 72, 54, 1), im2 = new THREE.InstancedMesh(meia, mH, 1); im2.setMatrixAt(0, new THREE.Matrix4()); dadosInst(im2, [[.1, .1, 0, 0]]); im2.castShadow = true; c.add(im2);
      const sem = new THREE.Mesh(grade(28, 20, (u, v, o) => { const f = u * TAU, t = Math.PI * v; o.set(Math.sin(f) * Math.sin(t) * .064, -Math.cos(t) * .137 - .03, Math.max(-.02, Math.min(Math.cos(f) * Math.sin(t) * .054, .012))); }, { fecha: true }), organico({ roughness: .6, color: '#ffffff', luz: '#ffd0a0', luzK: .5, cor: 'float d=length((p.xy-vec2(0.,-.03))/vec2(.064,.137));C=mix(vec3(.90,.80,.62),vec3(.62,.36,.20),smoothstep(.72,.9,d));C*=mix(.85,1.1,vn(p*120.));', altura: 'vn(p*140.)*.0015' })); sem.receiveShadow = true; c.add(sem);
      c.position.set(.3, .150, 5.62); c.rotation.set(-1.18, .25, .5, 'YXZ'); macro.add(c); heroi.push(c.position);
      const mGota = tracado({ ...solo, roughness: .03, clearcoat: 1, clearcoatRoughness: .02, funcs: FUN, glsl: 'vec3 r=refract(D,N,.74);float x=2.*max(-dot(r,N),.1)*.05*T.w;O+=(vec3(.55,.02,.04)*irr*.7+ceu(r,3.)*vec3(.16,.08,.05)+brilhoSol(r,3.)*vec3(.25,.02,.03))*mix(vec3(1.),vec3(1.,.12,.16),clamp(x*30.,0.,1.));' });
      const L = [], D = []; for (let i = 0; i < 26; i++) { const a = r() * TAU, d = .25 + r() * 1.1, q = mix(.008, .045, r() ** 2.4); L.push({ m: matriz(V(.05 + Math.sin(a) * d, 0, 5.3 + Math.cos(a) * d * .8), undefined, V(q * 1.5, q * .8, q * 1.35)) }); D.push([0, 0, 0, 1]); }
      const go = repete(new THREE.SphereGeometry(1, 28, 12, 0, TAU, 0, Math.PI / 2), mGota, L, false); dadosInst(go, D); macro.add(go);
    }

    /* Malhas instanciadas dos arilos */
    const malhas = Array.from({ length: NV }, (_, t) => { const L = arilos.filter(a => a.tipo === t), m = new THREE.InstancedMesh(ariloGeo(t + 11, NIVEL === 2 && !INTEGRADA ? 22 : 16, NIVEL === 2 && !INTEGRADA ? 16 : 11), mA, L.length); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; dadosInst(m, L.map(a => a.t)); L.forEach((a, i) => { a.m = m; a.i = i; }); cena.add(m); return m; });

    /* Física: mesa, cascas dos gomos e arilos presos como obstáculos */
    const loc = V(), NQ4 = new THREE.Quaternion();
    const casca = g => (p, n) => { loc.copy(p).applyMatrix4(g.inv); const l = loc.length(), m = R - ESP / 2 - .02; if (l > R + .5 || l < 1.4 || loc.y > 1.5) return 9; const a = Math.atan2(loc.x, loc.z) - g.az, da = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); if (da > PASSO / 2 + .03) return 9;
      const s = l > m ? 1 : -1; n.copy(loc).multiplyScalar(s / l).applyQuaternion(g.g.quaternion); return Math.abs(l - m) - ESP / 2 - .02; };
    const mundo = new Mundo({ g: -26, atrito: .5, quica: .22, rola: 1.2, solidos: [chao(0), ...gomos.map(casca)], aoBater: (b, f) => { if (f > 2.5) som.chiado(500 + 500 * Math.random(), Math.min(.12, f * .014), .05, 1.4); } });
    mundo.fixos = arilos; heroi.forEach(p => mundo.fixos.push({ p, r: .16, fixo: true }));
    const M = new THREE.Matrix4(), S = V(), q = new THREE.Quaternion(); let sujo = true;
    const ab = mola(0, 16, 1.02), estado = { alvo: 0 }; let caiu = false;
    const poeArilos = todos => { for (const a of arilos) { if (a.fixo) continue; if (a.b) { if (a.b.dorme && !todos && a.b.ok) continue; a.b.ok = a.b.dorme; q.copy(a.b.q); a.m.setMatrixAt(a.i, M.compose(a.b.p, q, S.setScalar(a.s))); a.m.instanceMatrix.needsUpdate = true; } else if (todos) { const g = gomos[a.k].g; a.p.copy(a.l).applyQuaternion(g.quaternion).add(g.position); q.copy(g.quaternion).multiply(a.q); a.m.setMatrixAt(a.i, M.compose(a.p, q, S.setScalar(a.s))); a.m.instanceMatrix.needsUpdate = true; } } };
    const abre2 = s => {
      const k1 = sstep(0, .42, s), sobe = Math.sin(Math.PI * k1); tampa.position.set(mix(0, 3.7, k1), mix(CY, -Math.cos(FC) * R * ACH + .02, k1) + sobe * 2.1, mix(0, 3.5, k1)); tampa.rotation.set(sobe * .5, k1 * 1.2, sobe * .35);
      for (const g of gomos) { const k2 = sstep(.3 + (g.k * 5 % 6) * .02, 1 - (g.k * 5 % 6) * .012, s), a = g.ang * k2; g.g.quaternion.setFromAxisAngle(V().crossVectors(Y, g.dir), a); g.g.position.copy(g.dir).multiplyScalar(CY * a * 1.02); g.g.position.y = CY + .02; g.inv.compose(g.g.position, g.g.quaternion, V(1, 1, 1)).invert(); }
      mundo.fixosMudou = true; sujo = true;
    };
    const solta = (a, v) => { if (a.solto || a.fixo) return; a.solto = true; const g = gomos[a.k].g; a.b = mundo.poe(a.p, a.r, { v, w: V((r() - .5) * 9, (r() - .5) * 9, (r() - .5) * 9), q: g.quaternion.clone().multiply(a.q) }); a.b.a = a; a.t[2] = .15; const at = a.m.geometry.attributes.aT; at.setZ(a.i, .15); at.needsUpdate = true; mundo.acorda(a.p, .6); };
    const recolhe = () => { for (const a of arilos) if (a.b) { a.b = null; a.solto = false; const at = a.m.geometry.attributes.aT; at.setZ(a.i, 1); at.needsUpdate = true; } mundo.c.length = 0; mundo.fixosMudou = true; caiu = false; sujo = true; };
    const expostos = () => arilos.filter(a => !a.fixo && !a.solto);
    const espalha = n => { const L = expostos().sort((a, b) => { const e = x => V().subVectors(x.p, gomos[x.k].g.position).dot(V().copy(gomos[x.k].dir).negate().add(Y)) + r() * .7; return e(b) - e(a); }).slice(0, n); L.forEach(a => { const d = gomos[a.k].dir; solta(a, V(-d.x * mix(1, 3.4, r()) + (r() - .5) * 2, mix(3, 6.5, r()), -d.z * mix(1, 3.4, r()) + (r() - .5) * 2)); }); som.chiado(900, .16, .12, .8); };
    const abertura = { tipo: 'faixa', id: 'abre', em: ['inteira', 'aberta'], texto: 'Abertura', min: 0, max: 100, passo: 1, valor: 0, pontas: ['Fechada', 'Gomos soltos'], formato: v => v + '%', acao: v => { ab.alvo = v / 100; if (v < 30 && mundo.c.length) recolhe(); } };
    const poeFaixa = v => { const i = $('c-abre'); if (i && +i.value !== v) { i.value = v; i.dispatchEvent(new Event('input')); } };
    const pertoDoRaio = ray => { let melhor = null, D = 1e9; const c = V(); for (const a of arilos) { if (a.fixo) continue; const p = a.b ? a.b.p : a.p; ray.ray.closestPointToPoint(p, c); if (c.distanceToSquared(p) < .026) { const d = ray.ray.origin.distanceToSquared(p); if (d < D) { D = d; melhor = a; } } } return melhor; };
    let mao = null; const plano = new THREE.Plane(), alvoMao = V();
    abre2(0); poeArilos(true);
    const giraSol = mola(0, 14, 1);
    return {
      controles: [abertura, { tipo: 'linha', em: ['aberta'], itens: [{ id: 'solta', texto: 'Soltar arilos', principal: true, acao: () => { if (ab.alvo < .6) poeFaixa(100); espalha(16); } }, { id: 'junta', texto: 'Recolher', acao: recolhe }] },
        { tipo: 'linha', em: ['arilo'], itens: [{ id: 'contraluz', texto: 'Contraluz', liga: false, acao: v => { giraSol.alvo = v ? 1 : 0; } }] }],
      leituras: [['presos', 'Arilos no fruto'], ['soltos', 'Arilos na mesa']],
      rotulos: [['Coroa (sépalas da flor)', () => tampa.localToWorld(V(.5, 2.5, .3)), ['inteira']], ['Casca', () => V(1.2, 1.3, 1.5), ['inteira']],
        ['Tampa', () => tampa.localToWorld(V(-.6, 1.6, .6)), ['aberta']], ['Membrana', () => gomos[2].g.localToWorld(V(Math.sin(gomos[2].az - .5) * 1.0, .5, Math.cos(gomos[2].az - .5) * 1.0)), ['aberta']], ['Polpa branca', () => gomos[5].g.localToWorld(V(Math.sin(gomos[5].az) * 1.15, 1.42, Math.cos(gomos[5].az) * 1.15)), ['aberta']], ['Arilos', () => gomos[4].g.localToWorld(V(Math.sin(gomos[4].az) * .7, .6, Math.cos(gomos[4].az) * .7)), ['aberta']],
        ['Sarcotesta: a parte com suco', V(-.24, .22, 5.3), ['arilo']], ['Semente', V(.29, .18, 5.62), ['arilo']], ['Faces de aperto', V(.36, .26, 5.16), ['arilo']]],
      etapa(id) { if (id === 'inteira') poeFaixa(0); if (id === 'aberta') poeFaixa(100); if (id === 'arilo' && ab.alvo < .5) poeFaixa(100); if (id !== 'arilo' && giraSol.alvo) $('c-contraluz')?.click(); },
      passa: ray => ab.x > .6 && !!pertoDoRaio(ray),
      pega(ray) { const a = ab.x > .6 && pertoDoRaio(ray); if (!a?.b) return false; mao = a.b; plano.setFromNormalAndCoplanarPoint(camera.getWorldDirection(V()).negate(), mao.p); alvoMao.copy(mao.p); mao.dorme = false; return true; },
      arrasta(ray) { ray.ray.intersectPlane(plano, alvoMao); }, solta() { mao = null; },
      clica(ray) { if (ab.x < .6) { if (ab.alvo < .5 && atual.def.id === 'inteira') abre('aberta'); return; } const a = pertoDoRaio(ray); if (a && !a.b) { solta(a, camera.position.clone().sub(a.p).setY(0).normalize().multiplyScalar(2.2).add(V(0, 4.6, 0))); som.toque(420, .1, .07, 'sine', 1.7); } },
      tick(t, dt) {
        if (!ab.quieta || sujo) { ab.tick(dt); abre2(clamp(ab.x)); }
        if (!caiu && ab.x > .93) { caiu = true; espalha(9); }
        if (mao) { mao.v.subVectors(alvoMao, mao.p).multiplyScalar(14).clampLength(0, 26); mao.dorme = false; mao.calmo = 0; mundo.acorda(mao.p, .5); }
        if (mundo.c.length) { if (sujo) mundo.acorda(V()); mundo.tick(dt); }
        poeArilos(sujo); sujo = false;
        if (!giraSol.quieta) { const k = giraSol.tick(dt), a = V(.3, 1, -.78).normalize(), d = V(-.62, .72, .34).normalize().lerp(a, k).normalize(); solDir.copy(d); uCau.value = mix(.3, .8, clamp(k)); luz.position.copy(luz.target.position).addScaledVector(d, 26); }
        const n = arilos.filter(a => a.b).length; le('soltos', String(n)); le('presos', String(arilos.length - heroi.length - n));
      },
      vivo: () => !ab.quieta || !giraSol.quieta || !!mao || mundo.c.some(b => !b.dorme),
      depura: () => ({ corpos: mundo.c.length, dormindo: mundo.c.filter(b => b.dorme).length, abertura: ab.x, minY: Math.min(...mundo.c.map(b => b.p.y - b.r)) }),
    };
  },
});
