/* ───────────── Mundo 3: navio dentro da garrafa ───────────── */
const META = {
  retrato: 2.3,
  titulo: 'Navio na Garrafa', selo: 'real', sub: 'Vidro e madeira', cor: hex('#d9c27a'), unica: true,
  texto: { macro: 'O casco entra deitado pelo gargalo, com os mastros dobrados. Puxar um fio ergue tudo lá dentro.', micro: 'Convés entalhado à mão, cordame de linha encerada e um mar de resina translúcida.' },
  escala: [[0, .25], [.5, .045], [.8, .012], [1, .005]], k: [[0, .82], [.5, .66], [.8, 1.05], [1, 1.25]], un: { macro: 1e-2, micro: 1e-2 }, longe: { macro: 160, micro: 160 }, micro: .8, abertura: .4,
  lim: { macro: [.03, 1.2, 0], micro: [.02, 1.25, 0] }, regua: [.25, .1, .05, .02, .01, .005],
  acoes: [
    { id: 'balancar', rot: 'Balançar garrafa', curto: 'Balançar', ic: '<path d="M4 15a9 9 0 0 0 16 0M4 15l-1 3M4 15l3 1M20 15l1 3M20 15l-3 1M12 3v8M12 4l5 6h-5M12 5l-4 5h4"/>' },
    { id: 'brisa', rot: 'Soprar brisa', curto: 'Soprar', ic: '<path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7a2 2 0 1 1-2 2"/>' },
    { id: 'luz', rot: 'Sol / tempestade', curto: 'Sol/raio', alterna: true, atm: ['Janela ensolarada', 'Tempestade com relâmpagos'], ic: '<path d="M7 15a4 4 0 0 1 .5-8A5.500 5.500 0 0 1 18 9a3 3 0 0 1 0 6M13 11l-3 5h4l-3 5"/>' }
  ],
  campos: [
    { id: 'casco', rot: 'Oscilação do casco', min: 0, max: 1, val: .32, fmt: v => num(v * 14, 0) + '°' },
    { id: 'vento', rot: 'Vento nas velas', min: 0, max: 1, val: .55, fmt: v => Math.round(v * 100) + '%' },
    { id: 'ior', rot: 'Índice do vidro', min: 1, max: 1.9, val: 1.52, passo: .01, fmt: v => 'n ' + num(v, 2) }
  ],
  extras: [{ id: 'semvidro', rot: 'Visão interna (sem vidro)', val: false }],
  nota: 'Garrafa e casco são dois pêndulos amortecidos acoplados.',
  limites: ['O vidro refrata pela lei de Snell numa parede de espessura média; reflexões múltiplas entre as duas faces são aproximadas.', 'A cor verde segue Beer-Lambert: escurece nas bordas, onde a luz atravessa mais vidro.', 'O mar é resina rígida. O balanço do casco dentro dela é uma licença do modelo.', 'O vento só existe na cena: dentro de uma garrafa fechada o ar fica parado.', 'A mancha verde na prateleira é calculada pela geometria do cilindro, não por traçado de raios.']
};

function criaMundo(ctx) {
  const cena = ctx.cena(0), q = ctx.q, r = rngOf(37), M = {}, gar = new THREE.Group(), nav = new THREE.Group();
  const U = { uV: { value: .5 }, uVib: { value: 0 }, uTe: { value: 0 }, uRa: { value: 0 }, uGi: { value: 0 }, uSem: { value: 0 }, uNx: { value: 0 } };
  const rolar = new Mola(4.1, .055), vento = new Mola(3.4, .16, .5), vib = new Mola(17, .035); let cas = 0, casV = 0, fase = 0, envs, sol, raio, flash = 0, prox = 3, seq = [];
  const NM = -1.62, XB = 3.9;

  /* ── Garrafa ── */
  const perfil = pts => { const c = new THREE.CatmullRomCurve3(pts.map(p => V(p[0], p[1], 0)), false, 'centripetal'); const o = V(); return (u, v, out) => { c.getPoint(v, o); const a = u * TAU, R = Math.max(0, o.y); out.set(o.x, R * Math.cos(a), R * Math.sin(a)); }; };
  const FORA = [[-8.7, 0], [-8.8, 1.2], [-9.3, 2.9], [-9.55, 3.7], [-9.2, 4.5], [-8.2, 4.72], [-4, 4.74], [1, 4.73], [5, 4.7], [6.7, 4.38], [8, 3.35], [9, 2.3], [10.1, 1.75], [12, 1.6], [13.5, 1.53], [13.62, 1.8], [14.3, 1.84], [14.48, 1.6]];
  const DENTRO = [[-8.2, 0], [-8.35, 1.2], [-8.85, 2.9], [-8.9, 3.6], [-8.6, 4.15], [-7.9, 4.36], [-4, 4.38], [1, 4.37], [5, 4.34], [6.5, 4.05], [7.7, 3.1], [8.7, 2.05], [9.9, 1.4], [12, 1.22], [14.48, 1.18]];
  const Rin = x => { for (let i = 5; i < DENTRO.length - 1; i++) { const a = DENTRO[i], b = DENTRO[i + 1]; if (x <= b[0]) return mix(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0]))); } return 1.2; };
  const VIDRO = `float Hv(vec3 p){float w=fbm(p*vec3(.35,.7,.7))*.16+vn(p*vec3(.7,2.6,2.6))*.022;vec3 q=p*vec3(.75,1.3,1.3);vec3 c=cel(q);float b=smoothstep(.17,.05,c.x)*step(.72,c.z);return w+b*.09;}`;
  function garrafa() {
    cena.add(gar);
    M.vidro = malha(superficie(160, 170, perfil(FORA)), mat({ color: '#f4fff6', roughness: .015, transmission: .96, ior: 1.52, thickness: .55, attenuationColor: hex('#3f9a62'), attenuationDistance: 3.4, dispersion: .8, specularIntensity: 1, envMapIntensity: 1.25, depthWrite: false }, 'vidro', { u: U, fpars: VIDRO, nor: 'RELEVO(Hv,vO,.42);',
      fim: `float cg=clamp(dot(normalize(vViewPosition),normalize(vNormal)),.06,1.);float esp=.13/sqrt(1.-(1.-cg*cg)/2.31)+1.25*pow(1.-cg,2.6);vec3 be=exp(-vec3(1.25,.34,.86)*esp*(1.+.25*fbm(vO*.5)));float fre=pow(1.-cg,4.);outgoingLight=outgoingLight*be*1.12+vec3(.010,.045,.024)*pow(1.-cg,1.5)*(.35+uSolC.g);outgoingLight+=totalSpecular*(1.-be)*.8;`,
      df: 'dfc=outgoingLight*.55+uDFc*(pow(fz,3.)*1.3+.02);' }), { em: gar, proj: false, rec: false }); M.vidro.raycast = () => { };
    /* Parede do fundo: tinge e reflete, no passe opaco, para aparecer refratada pela frente */
    const inv = f => (u, v, o) => f(1 - u, v, o);
    M.tras = malha(superficie(140, 130, inv(perfil(DENTRO))), mat({ color: '#0c2a18', roughness: .06, envMapIntensity: 1.1, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, transparent: false }, 'tras', { u: U, fpars: 'uniform float uSem;' + VIDRO, nor: 'RELEVO(Hv,vO,.4);',
      fim: `float cg=clamp(dot(normalize(vViewPosition),normalize(vNormal)),.08,1.);float esp=.30/cg;float tr=exp(-.30*min(esp,3.5));outgoingLight=totalSpecular*.9+vec3(.012,.055,.026)*(1.-tr)*(1.+3.*uSolC.g);diffuseColor.a=mix(tr,1.,uSem*.7);outgoingLight*=1.-uSem*.75;`, df: 'dfc=uDFc*pow(fz,3.)*.5;' }), { em: gar, proj: false, rec: false }); M.tras.renderOrder = 6; M.tras.raycast = () => { };
    /* Parede maciça, visível só no corte */
    const sol_ = perfil([...FORA, ...DENTRO.slice().reverse()]);
    M.parede = malha(superficie(120, 260, sol_), mat({ colorWrite: false, depthWrite: false }, 'vol', {}, THREE.MeshBasicMaterial), { em: gar, proj: false, rec: false }); M.parede.raycast = () => { };
    /* Rolha, lacre e barbante */
    const mR = mat({ roughness: .9 }, 'rolha', { fpars: 'float Hr(vec3 p){vec3 c=cel(p*3.2);return -smoothstep(.34,.12,c.x)*step(.55,c.z)+fbm(p*6.)*.5;}', cor: 'vec3 c=cel(vO*3.2);diffuseColor.rgb=mix(vec3(.52,.32,.17),vec3(.74,.52,.31),fbm(vO*4.));diffuseColor.rgb*=1.-.65*smoothstep(.36,.14,c.x)*step(.55,c.z);', nor: 'RELEVO(Hr,vO,.05);' });
    malha(superficie(48, 24, perfil([[11.6, 0], [11.6, .9], [11.7, 1.14], [13, 1.17], [14.6, 1.24], [15.9, 1.3], [16.05, 1.2], [16.08, 0]])), mR, { em: gar });
    const cera = superficie(90, 50, (u, v, o) => { const a = u * TAU, esc = 1.1 * Math.pow(noise(Math.cos(a) * 2.2 + 5, Math.sin(a) * 2.2 + 5), 1.6) * 2.4, x0 = 13.5 - esc, x = mix(x0, 16.25, v), rb = x < 13.55 ? 1.56 : x < 14.45 ? 1.86 : mix(1.86, 1.4, sstep(14.45, 14.8, x)); const R = rb + .07 * Math.sin(Math.min(1, v * 7) * Math.PI / 2) + .05 * noise(a * 3, x * 2) + (v < .1 ? .08 * Math.sin(v * 31) : 0); const fim = v > .93 ? Math.sqrt(Math.max(0, 1 - Math.pow((v - .93) / .07, 2))) : 1; o.set(x, R * fim * Math.cos(a), R * fim * Math.sin(a)); }, { fechaU: true });
    malha(cera, mat({ color: '#7d0f12', roughness: .3, clearcoat: .7, clearcoatRoughness: .25 }, 'cera', { fpars: 'float Hc(vec3 p){return fbm(p*1.6)*.6+vn(p*7.)*.08;}', cor: 'diffuseColor.rgb*=.75+.5*fbm(vO*2.);', nor: 'RELEVO(Hc,vO,.10);', luz: 'reflectedLight.directDiffuse+=atravessa(normal,vec3(.55,.03,.02),.35);' }), { em: gar });
    const bar = new THREE.CatmullRomCurve3(Array.from({ length: 170 }, (_, i) => { const t = i / 169, a = t * TAU * 6.3; return V(10.75 + t * .95, 1.80 * Math.cos(a), 1.80 * Math.sin(a)); }));
    M.barb = mat({ color: '#a88a5a', roughness: .95 }, 'barbante', { fpars: 'float Hb(vec2 p){return .5+.5*sin(p.y*2400.+p.x*12.566);}', cor: 'diffuseColor.rgb*=.55+.6*(.5+.5*sin(vUq.y*2400.+vUq.x*12.566));', nor: 'RELEVO(Hb,vUq,.02);' }); malha(tubo(bar, .085, 420, 8), M.barb, { em: gar });
  }

  /* ── Mar de resina ── */
  const viga = t => 1.32 * (t < .45 ? mix(.80, 1, sstep(0, .45, t)) : Math.pow(Math.max(0, 1 - Math.pow((t - .45) / .55, 2.3)), .72)), bordo = t => -.66 + .52 * Math.pow((t - .42) / .58, 2), tX = x => clamp((x + XB) / (2 * XB));
  function mar(x, z) {
    const a = Math.sin(x * 1.05 + z * .32 + .9 * noise(x * .3, z * .4)), b = Math.sin(x * 1.9 - z * .8 + 1.7), c = noise(x * .85 + 7, z * 1.05); let y = NM + .24 * (1 - Math.abs(a)) * 1.6 - .17 + .09 * b + .34 * (c - .45) + .10 * (1 - Math.abs(2 * noise(x * 2.4, z * 2.8) - 1));
    const t = (x + XB) / (2 * XB); if (t > -.2 && t < 1.12) { const d = Math.abs(z) - viga(clamp(t)) * .86; y += .20 * Math.exp(-Math.pow((d - .15) / .22, 2)) * (.5 + .9 * sstep(.4, 1, t)) - .12 * Math.exp(-Math.pow((d - .7) / .3, 2)); }
    if (x < -XB) y += .13 * Math.exp(-z * z * 1.4) * Math.sin(x * 4.4) * Math.exp((x + XB) * .4); return y;
  }
  function oceano() {
    const g = superficie(260, 250, (u, v, o) => {
      const x = mix(-8.45, 8.35, v), R = Rin(x) - .015, cl = Math.min(1, v / .012, (1 - v) / .012), w = Math.sqrt(Math.max(0, R * R - NM * NM));
      if (u < .72) { let z = mix(-w, w, u / .72), y = mar(x, z); const m = Math.hypot(y, z); if (m > R) { y *= R / m; z *= R / m; } o.set(x, y, z); }
      else { const t = (u - .72) / .28, yb = clamp(mar(x, w), -R, 0), ya = clamp(mar(x, -w), -R, 0), a0 = Math.acos(clamp(-yb / R, -1, 1)), a1 = -Math.acos(clamp(-ya / R, -1, 1)), a = mix(a0, a1, t); o.set(x, -R * Math.cos(a), R * Math.sin(a)); }
      if (cl < 1) { o.y = mix(-2.6, o.y, Math.max(cl, 0)); o.z *= Math.max(cl, 0); }
    });
    M.mar = malha(g, mat({ roughness: .13, clearcoat: 1, clearcoatRoughness: .05, ior: 1.5 }, 'mar', { u: U,
      fpars: `float Hm(vec3 p){return fbm(p.xz*2.2)*.30+vn(p.xz*9.)*.05+vn(p.xz*22.)*.012;}
        float esp_(vec3 p){float al=smoothstep(-1.66,-1.18,p.y);float r1=1.-abs(2.*fbm(p.xz*vec2(1.9,2.4)+4.)-1.);float fi=pow(1.-abs(2.*vn(p.xz*5.+fbm(p.xz*3.)*3.)-1.),5.);float t=clamp((p.x+3.9)/7.8,0.,1.);float vg=1.32*(t<.45?mix(.80,1.,smoothstep(0.,.45,t)):pow(max(0.,1.-pow((t-.45)/.55,2.3)),.72));float d=abs(p.z)-vg*.80;float ca=exp(-pow(max(d,0.)*2.7,1.5))*step(-4.6,p.x)*smoothstep(4.6,3.9,p.x);
         float cr=al*smoothstep(.55,.95,r1);return clamp(cr*1.1+ca*(.45+.9*vn(p.xz*7.))+fi*.42*smoothstep(-1.8,-1.4,p.y),0.,1.);}`,
      cor: `float topo=smoothstep(-.2,.35,normalize(cross(dFdx(vO),dFdy(vO))).y*sign(1.));float es=esp_(vO)*smoothstep(-2.3,-1.75,vO.y);es*=.62+.6*vn(vO.xz*16.);es=smoothstep(.22,.62,es);float al=smoothstep(-2.,-1.15,vO.y);
        vec3 ag=mix(vec3(.004,.040,.062),vec3(.012,.20,.21),al*al);ag=mix(ag,vec3(.05,.42,.38),smoothstep(-1.45,-1.05,vO.y)*.7);diffuseColor.rgb=mix(ag,vec3(.86,.93,.92),es);`,
      nor: 'RELEVO(Hm,vO,.45);', rug: 'roughnessFactor=mix(roughnessFactor,.75,es);',
      luz: `{vec3 l=solV();float tr=smoothstep(-2.,-1.05,vO.y);reflectedLight.directDiffuse+=uSolC*vec3(.02,.42,.38)*tr*(.18+.55*pow(clamp(dot(normalize(vViewPosition),-l)*.5+.5,0.,1.),3.))*(1.-es);reflectedLight.indirectDiffuse+=vec3(.0,.035,.04)*(1.-es)*(.3+uSolC.g);}`,
      df: 'dfc=uDFc*(pow(fz,2.)*.6+es*.55)+vec3(0.,.02,.03);' }), { em: gar, proj: false }); M.mar.raycast = () => { };
  }

  /* ── Navio ── */
  const MAD = (nome, a, b, ex = {}) => mat({ roughness: .5, clearcoat: .22, clearcoatRoughness: .45, ...ex.par }, nome, { u: U, fpars: `float Hw(vec3 p){return fbm(p*vec3(3.,26.,26.))*.7+vn(p*vec3(9.,90.,90.))*.3;}`, cor: `float ve=fbm(vO*vec3(2.2,15.,15.)+3.);diffuseColor.rgb=mix(vec3(${a}),vec3(${b}),ve);`, nor: `RELEVO(Hw,vO,.006);`, rug: 'roughnessFactor+=.2*(ve-.5);' });
  function navio() {
    nav.position.y = NM; gar.add(nav); const S = new THREE.Group(); S.position.y = -NM; nav.add(S); M.S = S;
    const secao = (t, s, o) => { const b = viga(t), sh = bordo(t), k = mix(-2.35, sh, Math.pow(t, 8)); o.z = b * Math.pow(Math.sin(s * Math.PI / 2), .62) * (1 - .10 * Math.pow(s, 5)); o.y = mix(k, sh, Math.pow(s, 1.65)); return o; };
    const casco = superficie(84, 130, (u, v, o) => {
      const t = 1 - clamp((v - .02) / .96), x = mix(-XB, XB, t), c = Math.min(1, v / .02, (1 - v) / .02);
      if (u < .4) secao(t, u / .4, o); else if (u > .6) { secao(t, (1 - u) / .4, o); o.z *= -1; } else { secao(t, 1, o); const k = 1 - (u - .4) / .1; o.z *= k; o.y += .05 * (1 - k * k) - .012; }
      const m = (bordo(t) - 1.4) * .5; o.x = x + .5 * Math.pow(t, 6) * sstep(-1.8, .1, o.y); o.y = mix(m, o.y, c); o.z *= c;
    });
    const mCasco = mat({ roughness: .42, clearcoat: .4, clearcoatRoughness: .3 }, 'casco', { fpars: `float faixa(vec3 p){return smoothstep(.04,.0,abs(p.y-(-.98+.40*pow((p.x+.6)/4.4,2.))));}
      float Hh(vec3 p){float t=(p.x+3.9)/7.8;float sh=-.66+.52*pow((t-.42)/.58,2.);float l=(sh-p.y)/.115;float f=abs(fract(l)-.5)*2.;float jx=p.x/1.3+floor(l)*.37;float j=abs(fract(jx)-.5)*2.;return -smoothstep(.82,.98,f)*1.-smoothstep(.985,.999,j)*.7+fbm(p*vec3(3.,28.,28.))*.35;}`,
      cor: `float t=(vO.x+3.9)/7.8;float sh=-.66+.52*pow((t-.42)/.58,2.);float ab=sh-vO.y;float ve=fbm(vO*vec3(2.,20.,20.));vec3 mad=mix(vec3(.10,.045,.02),vec3(.30,.15,.065),ve);vec3 cr=vec3(.72,.58,.34)*(.8+.3*ve);vec3 pr=vec3(.022,.018,.017)*(.7+.8*ve);
        vec3 c=mad;c=mix(c,pr,smoothstep(.24,.25,ab)*smoothstep(.64,.63,ab));float po=step(.30,ab)*step(ab,.57)*step(-3.1,vO.x)*step(vO.x,2.9);float px=abs(fract(vO.x/.62)-.5)*.62;float py=abs(ab-.435);c=mix(c,cr,smoothstep(.012,.0,abs(ab-.245)-.022)+smoothstep(.012,.0,abs(ab-.645)-.022));
        c=mix(c,vec3(.42,.06,.035)*(.7+.5*ve),po*step(px,.105)*step(py,.085));c=mix(c,vec3(.01),po*step(px,.078)*step(py,.060));c=mix(c,vec3(.20,.075,.04)*(.6+.7*ve),smoothstep(1.05,1.10,ab));diffuseColor.rgb=mix(c,vec3(.45,.40,.33),.12*smoothstep(.6,.8,fbm(vO*9.)));`,
      nor: 'RELEVO(Hh,vO,.010);', df: 'dfc=uDFc*(pow(fz,2.)*.9+smoothstep(.9,.99,abs(fract((sh-vO.y)/.115)-.5)*2.)*.5);' });
    M.casco = malha(casco, mCasco, { em: S });
    /* Convés com tábuas e pregos */
    const CONV = `float Ht(vec2 p){float l=p.y/.098;float f=abs(fract(l)-.5)*2.;float jx=p.x/1.05+floor(l)*.413;float j=abs(fract(jx)-.5)*2.;float pr=0.;vec2 q=vec2(abs(abs(fract(jx)-.5)-.47)*1.05,abs(fract(l)-.5)*.098);pr=smoothstep(.011,.006,length(vec2(q.x,q.y-.022)));return -smoothstep(.86,.985,f)-smoothstep(.988,.998,j)-pr*.7+fbm(vec2(p.x*5.,p.y*70.))*.42+vn(p*vec2(22.,240.))*.12;}`;
    const mConv = mat({ roughness: .62, clearcoat: .12, clearcoatRoughness: .5 }, 'conves', { fpars: CONV, cor: `float l=vO.z/.098;float id=h21(vec2(floor(l),floor(vO.x/1.05+floor(l)*.413)));float ve=fbm(vec2(vO.x*4.+id*30.,vO.z*60.));vec3 c=mix(vec3(.34,.19,.088),vec3(.66,.44,.235),ve*.8+id*.32-.05);float f=abs(fract(l)-.5)*2.;c=mix(c,vec3(.035,.02,.014),smoothstep(.87,.97,f));float jx=vO.x/1.05+floor(l)*.413;c=mix(c,vec3(.04,.024,.016),smoothstep(.988,.997,abs(fract(jx)-.5)*2.));
        vec2 q2=vec2(abs(abs(fract(jx)-.5)-.47)*1.05,abs(abs(fract(l)-.5)*.098-.022));c=mix(c,vec3(.10,.055,.03),smoothstep(.011,.006,length(q2)));c*=.80+.35*fbm(vO.xz*1.7);diffuseColor.rgb=c;`, nor: 'RELEVO(Ht,vO.xz,.0085);', rug: 'roughnessFactor-=.18*fbm(vO.xz*2.);', df: 'dfc=uDFc*(smoothstep(.86,.98,f)*.9+pow(fz,3.)*.4);' });
    const conves = (x0, x1, dy, mg) => { const g = superficie(30, 60, (u, v, o) => { const x = mix(x0, x1, v), t = tX(x), z = (u * 2 - 1) * Math.max(0, viga(t) * .9 - mg); o.set(x, bordo(t) + dy + .05 * (1 - Math.pow(u * 2 - 1, 2)), z); }); return malha(g, mConv, { em: S }); };
    const alt = (x, z = 0) => { const t = tX(x), k = z / (viga(t) * .9); return bordo(t) + .05 * (1 - k * k); };
    conves(-3.85, 3.75, .012, 0);
    const esc = MAD('escura', '.07,.032,.015', '.21,.10,.045'), clara = MAD('clara', '.33,.18,.085', '.60,.38,.19'), ouro = mat({ color: '#c9973f', metalness: 1, roughness: .3 }, 'ouro', { rug: 'roughnessFactor+=.2*vn(vO*30.);' }), ferro = mat({ color: '#2b2a2c', metalness: .85, roughness: .5 }, 'ferro', { rug: 'roughnessFactor+=.25*(vn(vO*24.)-.5);' });
    const C = (x, y, z, sx, sy, sz, m, rot = [0, 0, 0]) => malha(new THREE.BoxGeometry(sx, sy, sz), m, { em: S, pos: [x, y, z], rot });
    /* Amurada: chapa com espessura e corrimão */
    for (const l of [1, -1]) {
      const faixa = (h0, h1, e, x0, x1, m) => malha(superficie(12, 90, (u, v, o) => { const x = mix(x0, x1, v), t = tX(x), s = u * 4, b = viga(t) * .905; const [ko, kh] = s < 1 ? [1, s] : s < 2 ? [2 - s, 1] : s < 3 ? [0, 3 - s] : [s - 3, 0]; o.set(x + .45 * Math.pow(t, 6), bordo(t) + mix(h0, h1, kh), l * (b + (ko - .5) * e)); }, { fechaU: false }), m, { em: S });
      const f1 = faixa(-.05, .21, .045, -3.88, 3.72, esc), f2 = faixa(.21, .25, .10, -3.9, 3.76, clara); for (const f of [f1, f2]) f.material.side = THREE.DoubleSide;
      const pr = []; for (let i = 0; i < 34; i++) { const x = -3.6 + i * .21, t = tX(x); pr.push({ pos: [x + .45 * Math.pow(t, 6), bordo(t) + .10, l * (viga(t) * .905 - .035)] }); } instancia(new THREE.BoxGeometry(.035, .24, .035), clara, pr, { em: S });
      /* Malaguetas */
      const mb = []; for (const x0 of [2.05, -.45, -2.75]) for (let i = 0; i < 7; i++) { const x = x0 - i * .075; mb.push({ pos: [x, alt(x) + .22, l * (viga(tX(x)) * .905 - .10)] }); } instancia(tubo(curva([0, -.07, 0], [0, 0, 0], [0, .09, 0]), t => .008 + .008 * Math.sin(t * 9), 14, 8), clara, mb, { em: S }); for (const x0 of [2.05, -.45, -2.75]) C(x0 - .22, alt(x0) + .215, l * (viga(tX(x0)) * .905 - .10), .56, .025, .05, esc);
      /* Canhões */
      for (let i = 0; i < 4; i++) {
        const x = [1.55, .75, -1.15, -1.9][i], z = l * (viga(tX(x)) * .905 - .30), g = new THREE.Group(); malha(new THREE.LatheGeometry([[0, -.24], [.03, -.235], [.022, -.21], [.055, -.2], [.058, -.12], [.048, -.11], [.044, .06], [.036, .07], [.032, .2], [.043, .215], [.04, .24], [.022, .24], [.02, .15], [0, .15]].map(p => new THREE.Vector2(...p)), 24), ferro, { em: g, rot: [l * Math.PI / 2, 0, 0], pos: [0, .13, 0] });
        malha(new THREE.BoxGeometry(.115, .05, .28), esc, { em: g, pos: [0, .055, 0] }); for (const a of [-.055, .055]) malha(new THREE.BoxGeometry(.018, .075, .25), esc, { em: g, pos: [a, .095, 0] }); for (const a of [-.075, .075]) for (const b of [-.09, .09]) malha(new THREE.CylinderGeometry(.034, .034, .022, 16), clara, { em: g, pos: [a, .034, b], rot: [0, 0, Math.PI / 2] }); g.position.set(x, alt(x, z), z); S.add(g);
      }
    }
    /* Castelo de popa e proa, escada, escotilhas, cabrestante, timão, barris, bote */
    malha(superficie(40, 24, (u, v, o) => { const x = mix(-3.86, -2.72, v), t = tX(x), s = u * 4, b = viga(t) * .84; const [kz, ky] = s < 1 ? [1, s] : s < 2 ? [1 - 2 * (s - 1), 1] : s < 3 ? [-1, 3 - s] : [-1 + 2 * (s - 3), 0]; o.set(x, bordo(t) + ky * .42, kz * b); }), esc, { em: S }).material.side = THREE.DoubleSide;
    conves(-3.86, -2.70, .43, .06); C(-2.70, alt(-2.7) + .22, 0, .03, .42, 2 * viga(tX(-2.7)) * .84, esc); C(-2.68, alt(-2.7) + .19, 0, .02, .3, .2, clara); for (const z of [-.55, -.33, .33, .55]) { C(-2.675, alt(-2.7) + .25, z, .015, .12, .12, ouro); C(-2.668, alt(-2.7) + .25, z, .012, .095, .095, M.vid = M.vid || mat({ color: '#1d1408', roughness: .1, emissive: hex('#ffb050'), emissiveIntensity: .5 }, 'janelinha')); }
    for (const z of [-.86, .86]) for (let i = 0; i < 5; i++) C(-2.64 + i * .055, alt(-2.6) + .40 - i * .085, z, .06, .016, .2, clara);
    { const gp = []; for (let i = 0; i < 9; i++) gp.push({ pos: [-2.72, alt(-2.7) + .54, -.96 + i * .24] }); instancia(tubo(curva([0, -.1, 0], [0, 0, 0], [0, .1, 0]), t => .012 + .008 * Math.sin(t * 12), 16, 8), clara, gp, { em: S }); C(-2.72, alt(-2.7) + .65, 0, .04, .025, 2.05, clara); }
    const grade = (x, L, W) => { const y = alt(x) + .05; C(x, y, W / 2, L, .10, .04, clara); C(x, y, -W / 2, L, .10, .04, clara); C(x - L / 2, y, 0, .04, .10, W + .04, clara); C(x + L / 2, y, 0, .04, .10, W + .04, clara); C(x, y - .03, 0, L, .02, W, mat({ color: '#080504', roughness: 1 }, 'vao')); const a = []; for (let i = 1; i < Math.round(L / .065); i++) a.push({ pos: [x - L / 2 + i * .065, y + .03, 0], esc: [.026, .03, W] }); for (let i = 1; i < Math.round(W / .065); i++) a.push({ pos: [x, y + .034, -W / 2 + i * .065], esc: [L, .03, .026] }); instancia(new THREE.BoxGeometry(1, 1, 1), clara, a, { em: S }); };
    grade(1.22, .72, .56); grade(-1.45, .6, .52); grade(3.05, .3, .26);
    { const g = new THREE.Group(); malha(new THREE.LatheGeometry([[0, 0], [.17, 0], [.17, .04], [.10, .06], [.085, .17], [.15, .21], [.155, .29], [.12, .31], [0, .315]].map(p => new THREE.Vector2(...p)), 32), clara, { em: g }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; malha(new THREE.CylinderGeometry(.013, .013, .34, 8), esc, { em: g, pos: [Math.cos(a) * .25, .25, Math.sin(a) * .25], rot: [0, -a, Math.PI / 2] }); } g.position.set(.35, alt(.35), 0); S.add(g); }
    { const g = new THREE.Group(); malha(new THREE.TorusGeometry(.14, .013, 10, 40), clara, { em: g }); malha(new THREE.TorusGeometry(.055, .012, 8, 24), ouro, { em: g }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; malha(new THREE.CylinderGeometry(.007, .009, .2, 8), clara, { em: g, pos: [Math.cos(a) * .1, Math.sin(a) * .1, 0], rot: [0, 0, a - Math.PI / 2] }); } g.rotation.y = Math.PI / 2; g.position.set(-3, alt(-3) + .64, 0); S.add(g); C(-3.05, alt(-3) + .53, 0, .04, .2, .06, esc); }
    { const b = [], ar = []; for (const [x, z, d] of [[-.35, .82, 0], [-.55, .86, 0], [-.45, .66, 0], [2.5, -.42, 0], [2.33, -.5, 0], [-2.35, -.6, 1]]) { const y = alt(x, z) + (d ? .085 : .125), rot = d ? [Math.PI / 2, 0, .4] : [0, r() * 6, 0]; b.push({ pos: [x, y, z], rot }); for (const h of [-.075, -.03, .03, .075]) { const e = V(0, h, 0).applyEuler(new THREE.Euler(...rot)); ar.push({ pos: [x + e.x, y + e.y, z + e.z], rot, esc: [1 - 14 * h * h, 1, 1 - 14 * h * h] }); } }
      instancia(superficie(22, 14, (u, v, o) => { const a = -u * TAU, y = (v - .5) * .24, R = v < .02 || v > .98 ? 0 : .086 - 1.25 * y * y; o.set(Math.cos(a) * R, y, Math.sin(a) * R); }), clara, b, { em: S }); instancia(new THREE.CylinderGeometry(.0875, .0875, .013, 24, 1, true), ferro, ar, { em: S }); }
    { const g = new THREE.Group(), f = (u, v, o) => { const t = v, a = (u - .5) * Math.PI, w = .17 * Math.pow(Math.sin(Math.PI * clamp(.06 + t * .9)), .6); o.set((t - .5) * .95, -.13 * Math.cos(a) + .06 * Math.pow(2 * t - 1, 2), Math.sin(a) * w); }; const m = MAD('bote', '.42,.30,.18', '.72,.60,.42'); m.side = THREE.DoubleSide; malha(superficie(18, 40, f), m, { em: g }); for (const x of [-.22, .02, .25]) malha(new THREE.BoxGeometry(.05, .015, .3), clara, { em: g, pos: [x, -.02, 0] }); g.position.set(-.55, alt(-.5) + .19, -.12); S.add(g); for (const x of [-.8, -.3]) C(x, alt(x) + .05, -.12, .05, .09, .3, esc); }
    /* Cordas enroladas no convés */
    const rolo = (x, z, R, n, m = M.barb) => { const pts = []; for (let i = 0; i <= n * 16; i++) { const a = i / 16 * TAU, k = i / (n * 16); pts.push(V(x + Math.cos(a) * R * (1 - .55 * k), alt(x, z) + .02 + (i % 48) / 48 * .03 + k * .035, z + Math.sin(a) * R * (1 - .55 * k))); } malha(tubo(new THREE.CatmullRomCurve3(pts), .0115, n * 26, 7), M.corda, { em: S }); };
    M.corda = mat({ color: '#b8965c', roughness: .85 }, 'corda', { fpars: 'float Hk(vec2 p){return .5+.5*sin(p.y*900.+p.x*18.85);}', cor: 'diffuseColor.rgb*=.5+.65*(.5+.5*sin(vUq.y*900.+vUq.x*18.85));', nor: 'RELEVO(Hk,vUq,.0035);' });
    rolo(1.85, .5, .13, 6); rolo(1.95, -.62, .11, 5); rolo(-1.0, .62, .13, 6); rolo(-2.2, .5, .12, 5); rolo(.75, -.1, .10, 5); rolo(.05, .5, .10, 5);
    /* Mastros, vergas, velas */
    const cord = [], poly = [], bl = [], ata = (a, b, e = .0085, f = r()) => cord.push([V(...a), V(...b), e, f]);
    const mV = (w, h, dir, fs, listra) => mat({ color: '#efe3c6', roughness: .82, sheen: .5, sheenRoughness: .5, sheenColor: hex('#fff3d6'), side: THREE.DoubleSide }, 'vela', { u: { ...U, uTm: { value: V(w, h, fs) }, uDi: { value: V(...dir) }, uTu: { value: V() }, uTv: { value: V() }, uLi: { value: listra || 0 } },
      vpars: `uniform float uV,uVib;uniform vec3 uTm,uDi,uTu,uTv;float Bj(vec2 p){float b=sin(3.14159*p.x)*sin(3.14159*pow(p.y*.92+.04,.8));float fl=sin(p.y*9.+p.x*5.-uT*7.+uTm.z*6.)*.018*(.3+uV)+uVib*.03*sin(p.y*14.-uT*21.);return min(uTm.x,uTm.y)*(b*.30*uV+fl*sin(3.14159*p.x)*p.y);}`,
      vn: `{vec2 e=vec2(.01,0.);float b0=Bj(uv);objectNormal=normalize(cross(uTu+uDi*(Bj(uv+e.xy)-b0)/.01,uTv+uDi*(Bj(uv+e.yx)-b0)/.01));}`, v: 'transformed+=uDi*Bj(uv);',
      fpars: `uniform vec3 uTm;uniform float uLi;float Hl(vec2 p){vec2 q=p*uTm.xy;float tr=sin(q.x*520.)*sin(q.y*520.);float co=smoothstep(.93,1.,abs(fract(q.x/.27)-.5)*2.);return tr*.06*(1.-smoothstep(.0015,.005,fwidth(q.x)))+co*.6+fbm(q*2.2)*1.4+smoothstep(.035,.02,min(min(q.x,uTm.x-q.x),min(q.y,uTm.y-q.y)))*.8;}`,
      cor: `vec2 qv=vUq*uTm.xy;float co=smoothstep(.93,.99,abs(fract(qv.x/.27)-.5)*2.);float man=fbm(qv*1.1+uTm.z*9.);diffuseColor.rgb*=mix(vec3(.72,.60,.42),vec3(1.),smoothstep(.2,.6,man));diffuseColor.rgb*=1.-.22*co;float ri=0.;for(int i=1;i<3;i++){float y=uTm.y*.2*float(i);ri=max(ri,smoothstep(.014,.008,abs(qv.y-y)));ri=max(ri,step(abs(qv.y-y-.035),.04)*smoothstep(.009,.005,abs(fract(qv.x/.135)-.5)*.135));}diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.45,.33,.19),ri*.55*step(uLi,.5));`,
      nor: 'RELEVO(Hl,vUq,.010);', luz: 'reflectedLight.directDiffuse+=atravessa(normal,vec3(.95,.74,.45),1.15)*(1.-.35*co);reflectedLight.indirectDiffuse*=1.1;', df: 'dfc=uDFc*(.10+pow(fz,2.)*.6+co*.4);' });
    const vela = (c, dir, fs) => { /* cantos: topo A,B; base C,D */ const [A, B, C2, D] = c.map(p => V(...p)), a = V(), b = V(); const w = (A.distanceTo(B) + C2.distanceTo(D)) / 2, h = (A.distanceTo(C2) + B.distanceTo(D)) / 2; const m = mV(w, h, dir, fs), p = m.userData.p.u; p.uTu.value.copy(B).sub(A).add(D).sub(C2).multiplyScalar(.5); p.uTv.value.copy(C2).sub(A).add(D).sub(B).multiplyScalar(.5);
      const arco = Math.abs(dir[0]) > .5 ? .10 : 0; const x = malha(superficie(26, 26, (u, v, o) => { a.lerpVectors(A, B, u); b.lerpVectors(C2, D, u); o.lerpVectors(a, b, v); o.y += arco * h * Math.sin(Math.PI * u) * v * v; }), m, { em: S }); x.frustumCulled = false; return x; };
    const verga = (x, y, W, R = .034) => { malha(aplica(tubo(curva([0, -W, 0], [0, 0, 0], [0, W, 0]), t => R * (.35 + .65 * Math.pow(Math.sin(Math.PI * (t * .9 + .05)), .6)), 30, 10), [x, y, 0], [Math.PI / 2, 0, 0]), clara, { em: S }); };
    const mastros = [[2.35, 3.02, 1.0], [-.15, 3.5, 1.12], [-2.45, 2.62, .78]];
    mastros.forEach(([x, top, e], k) => {
      const y0 = alt(x); { const Lm = top - y0 + .1; malha(tubo(curva([0, 0, 0], [Lm * .5, 0, 0], [Lm, 0, 0]), t => .072 * e * (1 - .68 * t), 50, 14), clara, { em: S, pos: [x, y0 - .1, 0], rot: [0, 0, Math.PI / 2 + .06 / Lm] }); } for (const t of [.05, .14, .3, .42]) malha(new THREE.TorusGeometry(.072 * e * (1 - .66 * t) + .004, .008, 8, 24), ferro, { em: S, pos: [x - .02 * t, mix(y0, top, t), 0], rot: [Math.PI / 2, 0, 0] });
      const yt = mix(y0, top, .47); malha(new THREE.CylinderGeometry(.21 * e, .16 * e, .05, 24), clara, { em: S, pos: [x, yt, 0] }); malha(new THREE.TorusGeometry(.2 * e, .012, 8, 30), esc, { em: S, pos: [x, yt + .09, 0], rot: [Math.PI / 2, 0, 0] });
      const H = top - y0, ys = [[.42, 1.5], [.68, 1.12], [.90, .76]].map(([f, w]) => [y0 + H * f, w * e]), xf = x + .11;
      ys.forEach(([y, w], i) => {
        if (k === 2 && i === 0) return; verga(xf, y, w); const yb = i ? ys[i - 1][0] + .10 : y0 + .62, wb = i ? ys[i - 1][1] * .92 : w * .96; vela([[xf + .03, y - .03, -w * .9], [xf + .03, y - .03, w * .9], [xf + .03, yb, -wb], [xf + .03, yb, wb]], [1, .02, 0], k * .3 + i * .17);
        const at = []; for (let j = 0; j < 13; j++) at.push({ pos: [xf + .005, y - .012, -w * .88 + j * w * .1467], rot: [0, Math.PI / 2, 0] }); instancia(new THREE.TorusGeometry(.038, .006, 6, 14), M.corda, at, { em: S });
        for (const l of [1, -1]) { ata([xf, y, l * w * .97], [x - .02, Math.min(top - .05, y + .34), 0]); ata([xf, y, l * w * .97], [x - 1.7, y - .55, l * .12]); if (!i) ata([xf + .06, yb, l * wb], [x - .9, alt(x - .9) + .24, l * viga(tX(x - .9)) * .88]); bl.push({ pos: [xf, y - .05, l * w * .95] }); }
      });
      /* Enxárcias com enfrechates */
      for (const l of [1, -1]) { const n = 6, cb = i => V(x - .12 - i * .15, alt(x - .3) + .24, l * viga(tX(x - .3)) * .93), ct = i => V(x - .02 - i * .012, yt, l * .15 * e); for (let i = 0; i < n; i++) { const a = cb(i), b = ct(i); cord.push([a, b, .0105, r()]); poly.push({ pos: a.toArray(), rot: [Math.PI / 2, 0, 0] }); poly.push({ pos: a.clone().lerp(b, .06).toArray(), rot: [Math.PI / 2, 0, 0] }); }
        for (let j = 1; j < 17; j++) { const t = j / 18; cord.push([cb(0).lerp(ct(0), t), cb(n - 1).lerp(ct(n - 1), t), .0052, r()]); } for (let i = 0; i < 3; i++) ata([x - .1 + i * .06, yt + .04, l * .19 * e], [x - .05, y0 + H * .84, l * .015], .007); }
      ata([x - .06, top - .05, 0], k ? [mastros[k - 1][0], alt(mastros[k - 1][0]) + 1.0, 0] : [4.55, .42, 0]); ata([x, yt, 0], k ? [mastros[k - 1][0] - .05, alt(mastros[k - 1][0]) + .1, 0] : [4.1, .15, 0], .013);
      malha(new THREE.SphereGeometry(.04, 14, 10), ouro, { em: S, pos: [x - .06, top + .02, 0] });
      const fl = mV(.6, .16, [0, 0, 1], k + 3, 1); fl.color.set(k === 1 ? '#a32019' : '#1f3d63'); fl.userData.p.u.uTu.value.set(-.6, 0, 0); fl.userData.p.u.uTv.value.set(0, -.16, 0); malha(superficie(24, 6, (u, v, o) => o.set(x - .07 - u * .6, top - .03 - v * .16 * (1 - u * .8) - u * .05, .045 * Math.sin(u * 8))), fl, { em: S });
    });
    /* Gurupés, bujarronas e vela ré */
    malha(tubo(curva([3.2, -.12, 0], [4.2, .22, 0], [5.05, .62, 0]), t => .062 * (1 - .6 * t), 30, 12), clara, { em: S }); ata([5.0, .6, 0], [4.15, -1.35, 0], .012); ata([2.3, 2.95, 0], [5.0, .62, 0]); ata([2.3, 2.2, 0], [4.5, .38, 0]);
    vela([[2.62, 2.42, 0], [2.60, 2.40, 0], [4.92, .72, 0], [3.0, .42, 0]], [0, 0, 1], .6); vela([[2.66, 1.72, 0], [2.64, 1.70, 0], [4.25, .42, 0], [2.95, .18, 0]], [0, 0, 1], .9);
    { const y0 = alt(-2.45); malha(tubo(curva([-2.5, y0 + .72, 0], [-3.4, y0 + .76, 0], [-4.35, y0 + .84, 0]), .032, 20, 8), clara, { em: S }); malha(tubo(curva([-2.5, y0 + 1.7, 0], [-3.2, y0 + 2.05, 0], [-3.75, y0 + 2.35, 0]), .027, 20, 8), clara, { em: S }); vela([[-2.58, y0 + 1.68, 0], [-3.68, y0 + 2.28, 0], [-2.58, y0 + .8, 0], [-4.22, y0 + .88, 0]], [0, 0, 1], .2); ata([-3.7, y0 + 2.3, 0], [-2.5, 2.4, 0]); ata([-4.3, y0 + .84, 0], [-3.7, y0 + .5, .3]); }
    /* Figura de proa e lanterna */
    malha(superficie(14, 30, (u, v, o) => { const a = -u * TAU, R = .075 * Math.sin(Math.PI * clamp(.08 + v * .9)) * (1 + .3 * Math.sin(v * 9)); o.set(4.28 + v * .32 + Math.cos(a) * R, -.42 + v * .42 + .1 * Math.sin(v * 3), Math.sin(a) * R); }), ouro, { em: S });
    { const g = new THREE.Group(); malha(new THREE.CylinderGeometry(.06, .045, .13, 6), mat({ color: '#fff1c8', roughness: .2, emissive: hex('#ff9d3c'), emissiveIntensity: 2.2 }, 'lanterna'), { em: g }); malha(new THREE.ConeGeometry(.075, .07, 6), ouro, { em: g, pos: [0, .1, 0] }); malha(new THREE.CylinderGeometry(.07, .07, .015, 6), ouro, { em: g, pos: [0, -.07, 0] }); g.position.set(-3.95, alt(-3.85) + .78, 0); S.add(g); malha(tubo(curva([-3.86, alt(-3.8) + .4, 0], [-3.95, alt(-3.8) + .5, 0], [-3.95, alt(-3.8) + .66, 0]), .012, 12, 6), ouro, { em: S }); }
    /* Espelho de popa */
    malha(new THREE.BoxGeometry(.05, .5, 1.65), esc, { em: S, pos: [-3.93, bordo(0) + .12, 0] }); for (let i = 0; i < 5; i++) { malha(new THREE.BoxGeometry(.03, .2, .22), ouro, { em: S, pos: [-3.96, bordo(0) + .14, -.62 + i * .31] }); malha(new THREE.BoxGeometry(.03, .16, .17), M.vid, { em: S, pos: [-3.968, bordo(0) + .14, -.62 + i * .31] }); }
    /* Cordame instanciado que vibra */
    const gc = new THREE.CylinderGeometry(1, 1, 1, 7, 10, true); gc.translate(0, .5, 0); const up = V(0, 1, 0), L = cord.map(([a, b, e, f]) => { const d = b.clone().sub(a), n = d.length(); return { pos: a.toArray(), q: new THREE.Quaternion().setFromUnitVectors(up, d.divideScalar(n)), esc: [e, n, e] }; });
    M.cord = instancia(gc, mat({ color: '#5a4430', roughness: .8 }, 'cordame', { u: U, vpars: 'uniform float uV,uVib;', v: '{float fs=h21(instanceMatrix[3].xz*7.+instanceMatrix[3].y);float n=sin(3.14159*position.y);transformed.x+=n*sin(uT*(24.+fs*22.)+fs*40.)*(uVib*2.2+uV*.25)*step(.4,length(instanceMatrix[1].xyz));transformed.z+=n*sin(uT*(19.+fs*17.)+fs*20.)*(uVib*1.6+uV*.18);}', fpars: 'float Hq(vec2 p){return .5+.5*sin(p.y*260.+p.x*12.566);}', cor: 'diffuseColor.rgb*=.65+.6*(.5+.5*sin(vUq.y*260.+vUq.x*12.566))*(1.-smoothstep(.004,.02,fwidth(vUq.y)));', df: 'dfc=uDFc*.9;' }), L, { em: S });
    instancia(new THREE.CylinderGeometry(.028, .028, .02, 14), esc, poly, { em: S }); instancia(new THREE.SphereGeometry(.03, 12, 8), esc, bl, { em: S });
  }

  /* ── Estante, berço, janela ── */
  function sala() {
    const PR = `float mancha(vec3 p,out float foco){vec3 l=uSol;float t=(0.-p.y)/l.y;vec3 h=p+l*t;float x=h.x;float R=4.74;R=mix(R,1.65,smoothstep(5.6,9.6,x));R*=step(-9.5,x)*step(x,14.4);float d=abs(h.z)*l.y/length(l.yz);float m=smoothstep(R+.12,R-.12,d);foco=m*(exp(-pow(d-R*.10-.3*fbm(p.xz*.5+uGi*3.),2.)*1.6)*1.3+pow(1.-abs(2.*fbm(p.xz*vec2(.25,.8)+uGi)-1.),7.)*1.1);foco*=smoothstep(R,R*.6,d);return m*(1.-.0*R)*(.5+.5*smoothstep(R*1.02,R*.8,d));}`;
    const mE = mat({ roughness: .5, clearcoat: .2, clearcoatRoughness: .4, envMapIntensity: .55 }, 'estante', { u: U, fpars: 'uniform float uGi,uTe;' + PR + 'float He(vec3 p){return fbm(p*vec3(.35,1.,4.5))*.7+vn(p*vec3(1.6,1.,30.))*.3;}', cor: 'float an=length(vec2(vWq.z+30.+2.*fbm(vWq*.12),(vWq.y+3.)*3.));float ve=fbm(vWq*vec3(.09,1.,1.1)+fbm(vWq*vec3(.12,.1,.3))*1.7);diffuseColor.rgb=mix(vec3(.045,.018,.008),vec3(.19,.088,.038),ve*.8+.25*pow(.5+.5*sin(an*3.),2.));', nor: 'RELEVO(He,vWq,.05);', rug: 'roughnessFactor+=.25*(ve-.45);', df: 'dfc=uDFc*.05*ve;',
      luz: '{float fo;float m=mancha(vWq,fo);reflectedLight.directDiffuse*=mix(vec3(1.),vec3(.20,.62,.32),m);reflectedLight.directDiffuse+=diffuseColor.rgb*uSolC*vec3(.35,1.2,.55)*fo*(1.-uTe*.6)*3.4;}' });
    malha(new THREE.BoxGeometry(120, 2, 30), mE, { em: cena, pos: [0, -7.1, -4] });
    const bc = MAD('berco', '.05,.022,.012', '.17,.075,.032', { par: { clearcoat: .5 } });
    for (const x of [-5.6, 3.6]) { const s = new THREE.Shape(); s.moveTo(-5.2, -6.1); s.lineTo(-4.6, -5.5); s.bezierCurveTo(-4.8, -4, -4.6, -3.2, -4.1, -2.75); s.absarc(0, 0, 4.86, Math.PI + .60, TAU - .60, false); s.bezierCurveTo(4.6, -3.2, 4.8, -4, 4.6, -5.5); s.lineTo(5.2, -6.1); s.lineTo(-5.2, -6.1); const g = new THREE.ExtrudeGeometry(s, { depth: .9, bevelEnabled: true, bevelSize: .1, bevelThickness: .1, bevelSegments: 3, curveSegments: 40 }); g.translate(0, 0, -.45); malha(g, bc, { em: cena, pos: [x, 0, 0], rot: [0, Math.PI / 2, 0] }); }
    malha(new THREE.BoxGeometry(10.2, .5, 1.2), bc, { em: cena, pos: [-1, -5.8, 0] });
    /* Janela: panorama costeiro atrás do vidro */
    const pan = guarda(new THREE.ShaderMaterial({ uniforms: { ...U, uT: G.uT, uDF: G.uDF }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: LIBF + `varying vec2 vUv;uniform float uT,uTe,uRa,uDF;uniform float uNx;
      float raio(vec2 p){float r=0.;float x0=.2+.6*uNx;float x=x0+(fbm(vec2(p.y*5.,uNx*50.))-.5)*.20+(vn(vec2(p.y*34.,uNx*90.))-.5)*.025;r=.0016/(abs(p.x-x)+.0012)*step(.36,p.y);float g=x+(p.y-.62)*-.5+(vn(vec2(p.y*30.,uNx*20.))-.5)*.04;r+=.0008/(abs(p.x-g)+.0012)*step(.45,p.y)*step(p.y,.62);return r;}
      void main(){vec2 p=vUv;float hz=.36;vec3 c;float cl=fbm(vec2(p.x*3.+uT*.004,p.y*6.+2.)+fbm(p*4.+uT*.003));
        vec3 dia=mix(vec3(1.35,1.12,.82),vec3(.34,.62,.98),smoothstep(hz,.95,p.y));dia=mix(dia,vec3(1.5,1.38,1.22),smoothstep(.48,.72,cl)*.8);float s=length((p-vec2(.70,.80))*vec2(1.5,1.));dia+=vec3(3.2,2.5,1.5)*exp(-s*s*38.)+vec3(.8,.55,.3)*exp(-s*3.4);
        float c2=fbm(vec2(p.x*3.5+uT*.02,p.y*7.)+fbm(p*5.-uT*.012)*1.3);vec3 tem=mix(vec3(.035,.05,.065),vec3(.17,.215,.25),smoothstep(.3,.7,c2)*smoothstep(1.1,.3,p.y));tem+=vec3(.75,.85,1.3)*uRa*(.35*smoothstep(.35,.75,c2)+.5*exp(-pow((p.x-.2-.6*uNx)*4.,2.)))+vec3(2.,2.3,3.)*uRa*raio(p);
        if(p.y<hz){float d=hz-p.y;float o=vn(vec2(p.x*(14./(d*6.+.12)),d*150./(1.+d*9.)+uT*.7));vec3 md=mix(vec3(.10,.36,.44),vec3(.04,.20,.30),d*2.4)+vec3(1.3,1.1,.8)*pow(o,5.)*exp(-pow((p.x-.70)*4.5,2.))*1.6;vec3 mt=mix(vec3(.05,.075,.085),vec3(.02,.035,.045),d*2.)+vec3(.2,.24,.26)*pow(o,6.)+vec3(.3,.36,.5)*uRa*o*.5;dia=md;tem=mt;}
        float mo=.36+.07*fbm(vec2(p.x*5.,1.))*smoothstep(.42,.1,p.x);if(p.y>hz&&p.y<mo){dia=mix(vec3(.16,.27,.22),dia,.35);tem=mix(vec3(.02,.03,.035),tem,.3);}
        c=mix(dia,tem,uTe);if(uTe>.01){vec2 g=vec2(p.x*46.,p.y*9.+uT*(1.4+h11(floor(p.x*46.))));float gt=smoothstep(.93,1.,vn(g*vec2(1.,1.6)));c+=gt*.10*uTe;}
        gl_FragColor=vec4(c*(1.-uDF*.96)*mix(1.15,1.,uTe),1.);}` }));
    malha(new THREE.PlaneGeometry(74, 42), pan, { em: cena, pos: [4, 11, -27], proj: false, rec: false });
    const br = mat({ color: '#cfc6b4', roughness: .55 }, 'caixilho', { fpars: 'float Hx(vec3 p){return fbm(p*vec3(.6,.6,3.));}', cor: 'diffuseColor.rgb*=.72+.4*fbm(vWq*.5);', nor: 'RELEVO(Hx,vWq,.1);' });
    for (const x of [-33, -8.5, 16.5, 41]) malha(new THREE.BoxGeometry(x === -33 || x === 41 ? 3 : 1.4, 44, 1.6), br, { em: cena, pos: [x, 11, -25.5] }); for (const y of [-8.5, 11.5, 31]) malha(new THREE.BoxGeometry(76, y === 11.5 ? 1.2 : 3, 1.5), br, { em: cena, pos: [4, y, -25.5] });
    const par = mat({ color: '#3b4a4c', roughness: .9 }, 'parede-n', { df: 'dfc=vec3(.004);', cor: 'diffuseColor.rgb*=.5+.5*fbm(vWq*.2);float tb=smoothstep(.96,1.,abs(fract(vWq.x/5.)-.5)*2.);diffuseColor.rgb*=1.-.6*tb;' }); malha(new THREE.PlaneGeometry(70, 80), par, { em: cena, pos: [-69, 10, -26], proj: false }); malha(new THREE.PlaneGeometry(70, 80), par, { em: cena, pos: [77, 10, -26], proj: false });
    /* Livros */
    const cap = ['#5b1c18', '#1e3442', '#4a3a1c', '#26382a']; [[-21, 0, 13, 9, .1], [-20.5, 1, 11.5, 8.4, -.12], [-21.3, 2, 12.4, 8, .2]].forEach(([x, i, a, b, g]) => { const e = 1.7 - i * .15, y = -6.1 + [0, 1.7, 3.25][i] + e / 2, G2 = new THREE.Group(), m = mat({ color: cap[i], roughness: .6 }, 'capa', { fpars: 'float Hcp(vec3 p){return fbm(p*7.);}', cor: 'diffuseColor.rgb*=.6+.7*fbm(vO*1.7);', nor: 'RELEVO(Hcp,vO,.05);' }); malha(new THREE.BoxGeometry(a, .16, b), m, { em: G2, pos: [0, e / 2 - .08, 0] }); malha(new THREE.BoxGeometry(a, .16, b), m, { em: G2, pos: [0, -e / 2 + .08, 0] }); malha(new THREE.BoxGeometry(a, e, .2), m, { em: G2, pos: [0, 0, b / 2] }); malha(new THREE.BoxGeometry(a - .5, e - .3, b - .4), mat({ color: '#d8c8a2', roughness: .9 }, 'folhas', { cor: 'diffuseColor.rgb*=.75+.3*vn(vec2(vO.y*60.,vO.x*.5));' }), { em: G2 }); G2.position.set(x, y, -7); G2.rotation.y = g; cena.add(G2); });
    /* Luneta de latão */
    const lat = mat({ color: '#c08a3a', metalness: 1, roughness: .24 }, 'latao', { rug: 'roughnessFactor+=.25*fbm(vO*1.5);', cor: 'diffuseColor.rgb*=.75+.4*fbm(vO*2.);' }), lu = new THREE.Group(); malha(new THREE.CylinderGeometry(1.15, 1.15, 8, 40), MAD('couro', '.05,.02,.012', '.13,.05,.025'), { em: lu }); malha(new THREE.CylinderGeometry(.95, .95, 5, 40), lat, { em: lu, pos: [0, 6, 0] }); malha(new THREE.CylinderGeometry(.78, .78, 4, 40), lat, { em: lu, pos: [0, 10, 0] }); for (const [y, R] of [[-4, 1.3], [4, 1.25], [8.4, 1.05], [12, .95]]) malha(new THREE.CylinderGeometry(R, R, .7, 40), lat, { em: lu, pos: [0, y, 0] }); lu.rotation.set(Math.PI / 2, 0, -1.15); lu.position.set(17, -4.8, -9); cena.add(lu);
    /* Corda grossa na estante */
    const pc = []; for (let i = 0; i < 160; i++) { const a = i / 24 * TAU, k = i / 160; pc.push(V(21 + Math.cos(a) * (3.4 - k * 1.1), -5.6 + k * 1.6 + .2 * Math.sin(a * .5), .5 + Math.sin(a) * (3.4 - k * 1.1))); } malha(tubo(new THREE.CatmullRomCurve3(pc), .42, 600, 10), mat({ color: '#a98c5e', roughness: .92 }, 'cordao', { fpars: 'float Hg(vec2 p){return .5+.5*sin(p.y*760.+p.x*18.85);}', cor: 'diffuseColor.rgb*=.4+.75*(.5+.5*sin(vUq.y*760.+vUq.x*18.85));', nor: 'RELEVO(Hg,vUq,.10);' }), { em: cena });
  }

  const p = V(), _c = new THREE.Color(), _b = new THREE.Color(), noNav = (x, y, z) => () => p.set(x, y, z).applyMatrix4(M.S.matrixWorld), naG = (x, y, z) => () => p.set(x, y, z).applyMatrix4(gar.matrixWorld);
  const W = {
    macro: cena, micro: undefined, pontos: null, grade: { expo: 1.0, brilho: .15, sat: 1.22, con: .42, vinheta: .55 }, brilhoLim: 1.5,
    async init() {
      G.uDFc.value.set('#bfeeb0');
      await ctx.passo(.05, 'Abrindo a janela');
      envs = [ambiente({ topo: '#6f7f86', meio: '#6a5f50', base: '#1c120b', paineis: [{ cor: '#fff0d2', i: 30, pos: [8, 9, -8], tam: [4, 6] }, { cor: '#cfe6ff', i: 7, pos: [-3, 6, -13], tam: [13, 9] }, { cor: '#ffe9cf', i: 2.6, pos: [-9, 9, 9], tam: [7, 9] }, { cor: '#20140c', i: 1, pos: [-3, 6, -12.7], tam: [.7, 9.2] }] }),
        ambiente({ topo: '#26323a', meio: '#26302f', base: '#0a0a0a', paineis: [{ cor: '#a8c4dc', i: 4.2, pos: [0, 7, -13], tam: [18, 9] }, { cor: '#ffb566', i: 3.4, pos: [-11, 5, 8], tam: [2.6, 3.4] }, { cor: '#11171b', i: 1, pos: [0, 7, -12.7], tam: [.8, 9.2] }] })];
      cena.environment = envs[0];
      await ctx.passo(.16, 'Soprando o vidro'); garrafa();
      await ctx.passo(.34, 'Esculpindo o mar'); oceano();
      await ctx.passo(.5, 'Armando o navio'); navio(); funde(M.S, [M.casco]);
      await ctx.passo(.72, 'Arrumando a estante'); sala();
      /* Cortes: parede de vidro, resina e casco */
      const pl = () => new THREE.Plane(V(0, 0, -1), 0);
      criaCorte({ grupo: gar, plano: pl(), malhas: [M.parede], soCorta: [M.vidro, M.tras], tampa: mat({ color: '#2c7a4c', roughness: .15, clearcoat: 1 }, 'tp-vidro', { emi: 'totalEmissiveRadiance+=vec3(.02,.12,.06);' }), tam: 44 });
      criaCorte({ grupo: gar, plano: pl(), malhas: [M.mar], tampa: mat({ roughness: .12, clearcoat: 1 }, 'tp-mar', { cor: 'float y=smoothstep(-4.3,-1.2,vWq.y);diffuseColor.rgb=mix(vec3(.004,.05,.075),vec3(.03,.36,.35),y*y)*(.8+.4*fbm(vWq*1.6));vec3 cb=cel(vWq*2.4);diffuseColor.rgb+=vec3(.25,.4,.4)*smoothstep(.10,.06,cb.x)*step(.7,cb.z);', emi: 'totalEmissiveRadiance+=diffuseColor.rgb*.18;' }), tam: 44 });
      criaCorte({ grupo: nav, plano: pl(), malhas: [M.casco], tampa: mat({ roughness: .6 }, 'tp-casco', { cor: 'float an=length(vWq.xy*vec2(.12,1.)+vec2(0.,3.4)+.12*fbm(vWq*1.5));diffuseColor.rgb=mix(vec3(.36,.20,.10),vec3(.72,.50,.28),.5+.5*sin(an*46.));' }), tam: 44 });
      sol = new THREE.DirectionalLight('#ffe6bd', 4.6); sol.position.set(11, 17, -13); sol.castShadow = true; sol.shadow.mapSize.set(q.sombra, q.sombra); Object.assign(sol.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 2, far: 60 }); sol.shadow.bias = -.0004; sol.shadow.normalBias = .02; sol.shadow.radius = 3; cena.add(sol, sol.target);
      raio = new THREE.DirectionalLight('#bcd0ff', 0); raio.position.set(-8, 15, -16); cena.add(raio); M.hemi = new THREE.HemisphereLight('#dcecff', '#3a2413', .5); cena.add(M.hemi);
      M.vela = new THREE.PointLight('#ff9d4a', 0, 0, 2); M.vela.position.set(-17, 6, 12); cena.add(M.vela);
      G.uSol.value.copy(sol.position).normalize();
      W.pontos = {
        macro: [
          { nome: 'Vidro soprado', selo: 'real', sub: 'Cal-sódico, n 1,52', pos: naG(-6.6, 3.2, 3.4), texto: 'Ondulações e bolhas ficaram presas quando o vidro esfriou. O verde vem de traços de ferro.' },
          { nome: 'Lacre de cera', selo: 'real', sub: 'Rolha de cortiça', pos: naG(14.2, .9, 1.7), texto: 'A cera veda a rolha e mantém a umidade fora.' },
          { nome: 'Velas de linho', selo: 'ilustrativo', sub: 'Tecido deformável', pos: noNav(.3, 1.7, .5), texto: 'O tecido infla com o vento da cena e deixa passar parte da luz.' },
          { nome: 'Mar de resina', selo: 'real', sub: 'Espalha luz por dentro', pos: naG(-5.2, -1.3, 1.9), texto: 'As cristas finas brilham em turquesa porque a luz atravessa pouca resina.' }],
        micro: [
          { nome: 'Convés entalhado', selo: 'real', sub: 'Tábuas e calafeto', pos: noNav(.62, -.6, .52), texto: 'Cada tábua tem cerca de um milímetro. As linhas escuras imitam o calafeto.' },
          { nome: 'Cordame', selo: 'real', sub: 'Linha encerada', pos: noNav(1.9, .1, 1.0), texto: 'Enxárcias seguram os mastros de lado. Soprar faz cada linha vibrar em sua própria frequência.' },
          { nome: 'Canhão', selo: 'real', sub: 'Miniatura de 5 mm', pos: noNav(.75, -.45, .88), texto: 'Peça torneada sobre carreta de madeira.' },
          { nome: 'Escotilha', selo: 'real', sub: 'Grade de ventilação', pos: noNav(1.22, -.5, 0), texto: 'Nos navios reais, levava ar e luz aos conveses de baixo.' }]
      };
    },
    vista(s, realm, o) {
      const t = sstep(.12, .52, s), u = sstep(.55, 1, s), c = sstep(0, 1, est.corteV); o.alvo.set(mix(1.6, .4, t), mix(-.5, -.05, t), 0); o.alvo.lerp(p.set(.72, -.42, .30), u); o.az = mix(-.34, .55, t) + u * .25 - c * .1 * (1 - t); o.el = mix(.16, .30, t) + u * .22;
    },
    limita(c) {
      const k = sstep(.45, .53, est.s), rr = Math.hypot(c.y, c.z) || 1e-3, dentroX = c.x > -9.8 && c.x < 8, fora = dentroX ? Math.max(rr, 5.1) : rr, den = Math.min(rr, 3.75), n = mix(fora, den, k) / rr; c.y *= n; c.z *= n; if (k > .5) { c.x = clamp(c.x, -7.4, 6); c.y = Math.max(c.y, -1.0); } else c.y = Math.max(c.y, -5.4);
      M.vidro.visible = k < .5 && est.v.semvidro !== true;
    },
    onScaleChange(s) { if (!sol) return; const b = mix(18, 2.6, sstep(.35, .85, s)); if (Math.abs(b - sol.shadow.camera.right) > .04) { Object.assign(sol.shadow.camera, { left: -b, right: b, top: b, bottom: -b }); sol.shadow.camera.updateProjectionMatrix(); sol.shadow.normalBias = mix(.004, .025, b / 18); } const u = sstep(.35, .85, s); sol.target.position.set(.7 * u, -.4 * u, .2 * u); sol.position.set(11, 17, -13).add(sol.target.position); },
    onAction(id, v) {
      if (id === 'balancar') { rolar.v += 1.15 * (rolar.v < 0 ? -1 : 1); casV -= .5; } else if (id === 'brisa') { vento.v += 4.4; vib.v += 13; } else if (id === 'ior') { M.vidro.material.ior = v; M.vidro.material.dispersion = Math.max(0, (v - 1) * 1.6); } else if (id === 'semvidro') U.uSem.value = v ? 1 : 0;
    },
    tocar(raio_, realm) { if (realm === 'macro' && est.s < .45) { rolar.v += .5; } else { vento.v += 1.8; vib.v += 9; } },
    setAtmosphere(m, ja) { if (ja) est.atmV = m; },
    update(dt, t) {
      const a = est.atmV, da = sstep(0, 1, a), df = 1 - est.df * .85, le = Math.abs(1 - 2 * a) * .75 + .25;
      /* Relâmpagos: descargas em rajada, com intervalos aleatórios */
      if (dt > 0 && da > .6) { prox -= dt; if (prox <= 0) { U.uNx.value = Math.random(); seq = [0, .09, .16 + Math.random() * .1]; prox = 2.8 + Math.random() * 5; } seq = seq.map(x => x - dt).filter(x => { if (x <= 0) { flash = .6 + Math.random() * .6; return false; } return true; }); flash *= Math.exp(-dt * 7.5); } if (da < .3) flash = 0;
      const fl = CALMO.matches ? Math.min(flash, .25) : flash;
      cena.environment = envs[a > .5 ? 1 : 0]; cena.environmentIntensity = le * (a > .5 ? .8 + fl * 1.8 : .85) * df; sol.intensity = mix(5.2, .5, da) * df; sol.color.set('#ffe2b4').lerp(_b.set('#9fb8c8'), da); raio.intensity = fl * 7 * df; M.hemi.intensity = mix(.45, .32, da) * df + fl * .6; M.hemi.color.set('#dcecff').lerp(_b.set('#8aa3b5'), da); M.vela.intensity = da * 420 * (1 + .08 * Math.sin(t * 11) + .05 * Math.sin(t * 23)) * df;
      G.uSolC.value.copy(sol.color).multiplyScalar(sol.intensity * .24).add(_c.set('#bcd0ff').multiplyScalar(fl * .9)); U.uTe.value = da; U.uRa.value = fl;
      /* Garrafa rola nos berços; o casco responde à aceleração dela (pêndulos acoplados) */
      const amp = est.v.casco; fase += dt * 1.55; const n = 4, h = dt / n; for (let i = 0; i < n && dt > 0; i++) { const v0 = rolar.v; rolar.passo(h); const ac = (rolar.v - v0) / h; casV += (-7.8 * cas - .34 * casV - .55 * ac + amp * 1.25 * Math.sin(fase)) * h; cas += casV * h; }
      cas = clamp(cas, -.34, .34); gar.rotation.x = clamp(rolar.x, -.4, .4); nav.rotation.x = cas; nav.rotation.z = .045 * amp * Math.sin(fase * .71 + 1) + cas * .06; nav.position.y = NM + .03 * amp * Math.sin(fase * 1.3); U.uGi.value = rolar.x;
      vento.alvo = .18 + est.v.vento * .95 + da * .15; vento.passo(dt); vib.passo(dt); U.uV.value = clamp(vento.x + .05 * Math.sin(t * 1.7) + .03 * Math.sin(t * 3.1), .02, 2); U.uVib.value = Math.min(1.4, Math.abs(vib.x) + Math.abs(vib.v) / 17); W.grade.expo = mix(1, 1.2, da);
    },
    reinicia() { rolar.x = rolar.v = cas = casV = 0; vento.v = vib.x = vib.v = 0; },
    dispose() { }
  };
  return W;
}
