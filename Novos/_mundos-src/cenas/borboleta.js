/* ───────────── Mundo 1: asa de borboleta ───────────── */
const META = {
  retrato: 1.9,
  titulo: 'Asa de Morpho', selo: 'real', sub: 'Escamas de quitina', cor: hex('#8ff5e6'),
  texto: { macro: 'O azul não é tinta. Lamelas de quitina e ar refletem só uma faixa da luz, e a cor muda com o ângulo.', micro: 'Cada escama é uma lâmina de quitina presa por um pedículo. As estrias ao longo dela carregam as lamelas que fazem a cor.' },
  escala: [[0, 1e-2], [.5, 2.5e-4], [.8, 2.5e-5], [1, 8e-6]], k: [6, 12], un: { macro: 1e-2, micro: 1e-5 }, longe: { macro: 90, micro: 900 }, micro: .8, abertura: .42,
  lim: { macro: [.12, 1.45, 0], micro: [.16, 1.4, 0] }, regua: [1e-2, 1e-3, 5e-4, 1e-4, 2.5e-5, 8e-6],
  acoes: [
    { id: 'inclinar', rot: 'Inclinar asa', curto: 'Inclinar', ic: '<path d="M4 18C4 9 9 4 19 4c0 9-5 13-15 14zM4 18l9-8M14 20a8 8 0 0 0 6-6M20 14v3M20 14h-3"/>' },
    { id: 'brisa', rot: 'Soprar brisa', curto: 'Soprar', ic: '<path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7a2 2 0 1 1-2 2"/>' },
    { id: 'luz', rot: 'Sol / sombra', curto: 'Sol/sombra', alterna: true, atm: ['Sol direto', 'Sombra úmida com orvalho'], ic: '<circle cx="12" cy="12" r="4"/><path d="M12 8v8a4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.400 1.400M17.600 17.600 19 19M5 19l1.400-1.400M17.600 6.400 19 5"/>' }
  ],
  campos: [
    { id: 'inclina', rot: 'Inclinação da asa', min: 0, max: 70, val: 24, passo: 1, fmt: v => Math.round(v) + '°' },
    { id: 'vento', rot: 'Intensidade da brisa', min: 0, max: 1, val: .45, fmt: v => Math.round(v * 100) + '%' },
    { id: 'n', rot: 'Índice da quitina', min: 1.3, max: 1.8, val: 1.56, passo: .01, fmt: v => 'n ' + num(v, 2) },
    { id: 'forca', rot: 'Cor estrutural', min: 0, max: 1, val: .92, fmt: v => Math.round(v * 100) + '%' }
  ],
  extras: [], nota: 'Interferência calculada em tempo real por ângulo de luz e de visão.',
  limites: ['A cor usa a condição de Bragg para uma pilha média de quitina e ar, não a solução completa das equações de Maxwell.', 'As estrias estão mais espaçadas que as de uma Morpho real, para aparecerem na tela.', 'A onda da brisa e a queda das escamas usam molas amortecidas e arrasto linear, com ritmo reduzido.', 'Na sombra úmida, a água entre as lamelas alonga o comprimento de onda refletido. O efeito é real; a intensidade é ilustrativa.']
};

const CORASA = /* glsl */`
uniform float uLam,uForca,uN;
/* Bragg: média dos cossenos internos de entrada e saída vezes o pico em incidência normal */
vec3 lamelas(vec3 n,float j){vec3 v=normalize(vViewPosition),l=solV();float a=clamp(dot(n,v),0.,1.),b=clamp(dot(n,l),0.,1.);
 float ne=1.+(uN-1.)*.62;float ca=sqrt(1.-(1.-a*a)/(ne*ne)),cb=sqrt(1.-(1.-b*b)/(ne*ne));float lam=uLam*(uN/1.56)*(ca*.55+cb*.45)+j;
 lam=max(lam,446.-6.*smoothstep(446.,380.,lam));vec3 c=espectro(lam)*1.0+espectro(lam+24.)*.32;c.r*=smoothstep(440.,640.,lam)*.9+.12;c+=vec3(.0,.03,.10)*smoothstep(470.,430.,lam);return c;}
`;

function criaMundo(ctx) {
  const macro = ctx.cena(0), micro = ctx.cena(1), q = ctx.q, r = rngOf(11), M = {};
  const U = { uLam: { value: 520 }, uForca: { value: .9 }, uN: { value: 1.56 }, uBr: { value: 0 }, uBt: { value: 0 }, uUm: { value: 0 } };
  const inclina = new Mola(5.2, .42, 24), sopro = new Mola(4.6, .11, 0), petala = new Mola(3.1, .13, 0);
  let envs, sol, sol2, asas = [], corpo, gotasM, gotasU, faseV = 0, corteA, corteB, corteC, soltas = [], soltasMesh, soltasMesh2;

  /* Contornos planos das asas (cm), x para fora, y para a frente */
  const cr = p => new THREE.CatmullRomCurve3(p.map(a => V(a[0], a[1], 0)), false, 'centripetal');
  function asaCoons(ant, mar, post) {
    const A = cr(ant), C = cr(mar), B = cr(post), a = V(), b = V(), c = V(), P1 = A.getPoint(1), P2 = B.getPoint(1);
    return (u, v) => { A.getPointAt(clamp(u), a); B.getPointAt(clamp(u), b); C.getPointAt(clamp(v), c); const rx = mix(ant[0][0], post[0][0], v), ry = mix(ant[0][1], post[0][1], v);
      return [mix(a.x, b.x, v) + mix(rx, c.x, u) - mix(mix(ant[0][0], post[0][0], v), mix(P1.x, P2.x, v), u), mix(a.y, b.y, v) + mix(ry, c.y, u) - mix(mix(ant[0][1], post[0][1], v), mix(P1.y, P2.y, v), u)]; };
  }
  const F1 = asaCoons([[.05, .25], [1.2, 1.05], [2.8, 2.15], [4.6, 3.25], [6.2, 3.85], [7, 3.75]], [[7, 3.75], [7.05, 3.1], [6.6, 2.2], [6.1, 1.2], [5.7, .25], [5.25, -.35]], [[.05, -.15], [1.4, -.42], [3, -.55], [4.3, -.5], [5.25, -.35]]);
  const F2 = asaCoons([[.05, .05], [1.4, .1], [3, .05], [4.4, -.1], [5.1, -.6]], [[5.1, -.6], [5.35, -1.6], [5.1, -2.8], [4.4, -3.9], [3.4, -4.7], [2.3, -4.95]], [[.05, -.35], [.35, -1.4], [.8, -2.7], [1.5, -4], [2.3, -4.95]]);
  const altura = (x, y) => .16 * Math.sin(Math.min(1, x / 7) * 2.6) - .045 * x * x / 10 + .025 * Math.sin(y * 2.6 + x * .6) * Math.min(1, x / 2);

  function mapaAsa(F, dianteira) {
    /* R: borda escura, G: nervuras, B: manchas claras */
    return telaCanvas(2048, 2048, (g, w) => {
      const X = p => p[0] / 7.4 * w, Y = p => w - (p[1] + 5.2) / 9.4 * w, L = (pts, lw, cor) => { g.strokeStyle = cor; g.lineWidth = lw; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(X(p), Y(p)) : g.moveTo(X(p), Y(p))); g.stroke(); };
      const linha = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n)); g.lineCap = g.lineJoin = 'round'; g.fillStyle = '#000'; g.fillRect(0, 0, w, w); g.globalCompositeOperation = 'lighter';
      g.filter = 'blur(9px)';
      if (dianteira) { L(linha(40, t => F(t, 0)), 46, '#f00'); for (let i = 0; i < 26; i++) { const t = i / 25, p = F(1, t * .98), q2 = F(.86 - .09 * (1 - t) - .035 * Math.sin(t * 34), t * .98); L([p, q2], 78, '#f00'); } L([F(.62, .02), F(.8, .12), F(.86, .3)], 92, '#f00'); L([F(.5, 0), F(.56, .14)], 60, '#c00'); }
      else for (let i = 0; i < 30; i++) { const t = i / 29, p = F(1, t), q2 = F(.86 - .03 * Math.sin(t * 40), t); L([p, q2], 70, '#f00'); }
      g.filter = 'blur(1.6px)';
      const nv = dianteira ? [.0, .1, .24, .37, .5, .63, .77, .9] : [.02, .14, .28, .42, .56, .7, .84, .96];
      nv.forEach((v, i) => { const cel_ = v > .1 && v < .72, o = cel_ ? .40 - .05 * Math.cos((v - .4) * 6) : .03; L(linha(30, t => F(mix(o, 1, t), cel_ ? mix(mix(.33, v, .72), v, sstep(0, .8, t)) : v + (.36 - v) * .1 * (1 - t))), i ? 9 : 16, '#0f0'); });
      L(linha(30, t => F(t * .40, .2 - .03 * t)), 13, '#0f0'); L(linha(30, t => F(t * .40, .5 + .09 * t)), 13, '#0f0'); L(linha(24, t => F(.40 - .05 * Math.cos((mix(.17, .59, t) - .4) * 6) + .012 * Math.sin(t * 9), mix(.17, .59, t))), 9, '#0f0'); L(linha(20, t => F(t, .82 + .06 * t)), 9, '#0f0');
      g.filter = 'blur(5px)'; g.fillStyle = '#00f';
      const manchas = dianteira ? [[.71, .05, 40, 15], [.8, .13, 22, 12], [.93, .1, 13, 9], [.945, .22, 13, 9], [.945, .35, 12, 8], [.945, .48, 11, 8], [.945, .61, 10, 7], [.945, .74, 9, 7]] : nv.slice(0, 7).map((v, i) => [.945, v + .07, 13, 9]);
      for (const [u, v, a, b] of manchas) { const p = F(u, v); g.beginPath(); g.ellipse(X(p), Y(p), a, b, -.55, 0, TAU); g.fill(); }
      g.filter = 'none';
    });
  }
  const VENTO = `uniform float uBr,uBt;`, ONDA = `float ab=clamp(position.x/7.,0.,1.);transformed.y+=uBr*ab*ab*(.55+.45*sin(position.z*.9-uBt))+uBr*ab*.10*sin(position.x*2.4-uBt*1.6);`;
  /* Telhado de escamas em mm, para a asa vista de longe e de perto */
  const TELHA = `float telha(vec2 q,out float id){vec2 g=vec2(q.x/.105,q.y/.072);float l=floor(g.x);g.y+=.5*mod(l,2.)+(h11(l+3.)-.5)*.3;vec2 c=vec2(l,floor(g.y)),f=fract(g);id=h21(c);float b=abs(f.y-.5)*2.;float t=f.x-(1.-b*b)*.22;
    return (t<0.?t+1.:t)*.7+(1.-b*b)*.3;}`;

  async function borboleta() {
    corpo = new THREE.Group(); macro.add(corpo);
    for (const [F, dian] of [[F2, 0], [F1, 1]]) {
      const tex = mapaAsa(F, dian), g = superficie(96, 64, (u, v, o) => { const [x, y] = F(u, v); o.set(x, altura(x, y) + (dian ? .05 : 0), -y); });
      const m = mat({ color: '#0b0a0c', roughness: .46, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 1 }, 'asa', {
        u: { ...U, tA: { value: tex } }, vpars: VENTO, v: ONDA,
        fpars: CORASA + TELHA + `uniform sampler2D tA;uniform float uUm;float idq;vec2 qmm(){return vO.xz*10.*mat2(.94,.34,-.34,.94);}
          float Hq(vec2 q){float i;float s=.5-.5*cos(q.y/.0052);return telha(q,i)*.030+s*.0009;}
          float Hm(vec2 p){return texture2D(tA,p).g-texture2D(tA,p,4.5).g*1.6;}`,
        cor: `vec2 pt=vec2(vO.x/7.4,(5.2-vO.z)/9.4);vec3 ma=texture2D(tA,pt).rgb;vec2 qm=qmm();float idd;float te=telha(qm,idd);vec2 fw2=fwidth(qm);float pert=1.-smoothstep(.02,.09,max(fw2.x,fw2.y));
          float gr=vn(qm*3.1)*.4+vn(qm*vec2(1.1,11.))*.6;float sulco=texture2D(tA,pt,5.).g;float trama=.5+.5*sin(qm.x*15.+vn(qm*vec2(.6,3.))*5.);float fio=pow(vn(qm*vec2(.5,17.)),1.5),borda=clamp(ma.r*1.15+(gr-.5)*.5*ma.r,0.,1.);borda=max(borda,ma.g*.86);bool dorso=!gl_FrontFacing;`,
        nor: `RELEVO(Hm,pt,.055);if(pert>.01)RELEVO(Hq,qm,.10*pert);normal=normalize(normal+.10*(vec3(vn(qm*7.),vn(qm*7.+9.),vn(qm*7.+20.))-.5)*(1.-pert));
          {float jt=(idd-.5)*22.*max(pert,.35)+(gr-.5)*30.;vec3 cs=lamelas(normal,jt);float som=mix((.62+.5*fio)*(.80+.30*trama),.45+.65*te,pert)*(.72+.44*gr)*(1.-.75*smoothstep(.06,.55,sulco))*mix(.45,1.,smoothstep(.2,2.4,length(vO.xz)));
          vec3 fosco=mix(vec3(.007,.005,.005),vec3(.024,.016,.013),gr)*(.5+fio);vec3 dor=mix(cs*som*uForca+fosco,fosco*(.6+.8*te),borda);
          dor=mix(dor,vec3(.82,.88,.93)*(.75+.3*gr),smoothstep(.35,.7,ma.b)*(1.-ma.g));
          vec3 ven=mix(vec3(.17,.10,.055),vec3(.30,.21,.12),gr)*(.7+.5*te);ven=mix(ven,vec3(.05,.03,.02),ma.g);
          diffuseColor.rgb=dorso?dor:ven;metalnessFactor=dorso?.52*(1.-borda)*uForca:0.;roughnessFactor=mix(.36,.7,borda)-uUm*.08;}`,
        luz: `reflectedLight.directDiffuse+=atravessa(normal,vec3(.10,.05,.02)*(1.-ma.g)*(1.-ma.r),.5);`,
        df: `dfc=uDFc*(ma.g*1.1+pow(fz,2.5)*.8+pert*smoothstep(.75,1.,te)*.45)+vec3(.002,.008,.011)*(.3+gr);`
      });
      for (const l of [1, -1]) { const a = new THREE.Group(), x = malha(g, m, { em: a }); a.scale.x = l; a.userData = { l, dian }; a.position.set(l * .28, .28 + (dian ? .03 : 0), dian ? -.35 : .1); asas.push(a); corpo.add(a); x.name = 'asa'; }
    }
    /* Tronco, abdome e cabeça */
    const pecas = [aplica(new THREE.SphereGeometry(1, 40, 28), [0, .12, -.2], [.12, 0, 0], [.42, .4, .72]), aplica(new THREE.SphereGeometry(1, 28, 20), [0, .1, -1.08], [0, 0, 0], [.26, .25, .25])];
    const abd = superficie(28, 44, (u, v, o) => { const a = -u * TAU, R = .29 * Math.pow(Math.sin(Math.PI * clamp(.1 + v * .9)), .55) * (1 - .035 * Math.abs(Math.sin(v * 24))); o.set(Math.cos(a) * R, .06 + Math.sin(a) * R - v * v * .34, .38 + v * 2.05); }, { fechaU: true });
    const PELO = `float ne=fbm(vO*9.);diffuseColor.rgb=mix(vec3(.035,.026,.022),vec3(.16,.11,.075),ne);`;
    const mCorpo = mat({ roughness: .8 }, 'corpo', { cor: PELO, fpars: 'float Hc(vec3 p){return vn(p*vec3(30.,30.,9.));}', nor: 'RELEVO(Hc,vO,.025);' });
    const solido = [malha(junta([...pecas, abd]), mCorpo, { em: corpo })];
    /* Pelos */
    const pelos = [], n = Math.round(5200 * q.dens), up = V(0, 1, 0), d = V(), p = V();
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, b = Math.acos(2 * r() - 1), k = r(); d.set(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a));
      let L = .16 + r() * .2; if (k < .55) p.set(d.x * .41, .12 + d.y * .39, -.2 + d.z * .71); else if (k < .72) { p.set(d.x * .25, .1 + d.y * .24, -1.08 + d.z * .24); L *= .7; } else { const v = r(), R = .27 * Math.pow(Math.sin(Math.PI * (.1 + v * .9)), .55); p.set(Math.cos(a) * R, .06 + Math.sin(a) * R - v * v * .34, .38 + v * 2); d.set(Math.cos(a), Math.sin(a), 1.1); L *= .55; }
      d.z += .8; d.x += (r() - .5) * .5; d.y += (r() - .5) * .5; d.normalize();
      const t = r(); pelos.push({ pos: [p.x, p.y, p.z], q: new THREE.Quaternion().setFromUnitVectors(up, d), esc: [1, L, 1], cor: hex(t < .72 ? '#1d1613' : t < .92 ? '#5a4635' : '#2d5570').multiplyScalar(.5 + r()) });
    }
    const cone = new THREE.ConeGeometry(.0085, 1, 4, 3, true); cone.translate(0, .5, 0);
    M.pelos = instancia(cone, mat({ roughness: .55, sheen: 1, sheenRoughness: .4, sheenColor: hex('#8a7a66') }, 'pelo', { u: U, vpars: VENTO, v: 'transformed.z+=position.y*position.y*.22;transformed.x+=uBr*position.y*position.y*.5*sin(uBt+instanceMatrix[3].z*4.);' }), pelos, { em: corpo });
    /* Olhos, antenas, probóscide e pernas */
    const olho = mat({ color: '#1a1210', roughness: .16, clearcoat: 1, iridescence: .7, iridescenceIOR: 1.6 }, 'olho', { fpars: 'float Ho(vec2 p){vec2 s=vec2(1.,1.732),a=mod(p,s)-s*.5,b=mod(p-s*.5,s)-s*.5;return 1.-min(dot(a,a),dot(b,b))*3.;}', cor: 'diffuseColor.rgb=mix(vec3(.02,.012,.01),vec3(.16,.07,.03),fbm(vO*14.));', nor: 'RELEVO(Ho,vUq*vec2(90.,60.),.0016);' });
    for (const l of [1, -1]) malha(new THREE.SphereGeometry(.155, 40, 30), olho, { em: corpo, pos: [l * .17, .16, -1.16] });
    const quit = mat({ color: '#16100d', roughness: .42, clearcoat: .4 }, 'quit', { cor: 'diffuseColor.rgb*=.7+.8*step(.5,fract(vUq.y*34.));' });
    for (const l of [1, -1]) {
      malha(tubo(curva([l * .08, .28, -1.22], [l * .5, .95, -2], [l * 1.15, 1.35, -2.9], [l * 1.7, 1.42, -3.6]), t => .018 + .034 * sstep(.86, .97, t) * (1 - sstep(.985, 1, t)), 60, 8), quit, { em: corpo });
      [[-.55, -.9, -1.3], [-.2, -.95, .1], [.15, -.85, 1.1]].forEach(([z, y, dz]) => malha(tubo(curva([l * .2, -.1, z], [l * .75, .05, z + dz * .3], [l * .95, y * .62, z + dz * .6], [l * 1.1, y, z + dz * .85]), t => .034 * (1 - t * .6), 36, 7), quit, { em: corpo }));
    }
    malha(tubo(new THREE.CatmullRomCurve3(Array.from({ length: 40 }, (_, i) => { const a = i / 39 * 13, R = .19 * (1 - i / 52); return V(0, -.12 - Math.sin(a) * R, -1.42 - Math.cos(a) * R); })), .013, 160, 6), quit, { em: corpo });
    corpo.position.set(-1.7, .3, 1.1); corpo.rotation.set(.12, -.16, -.05);
    const tampa = mat({ roughness: .55 }, 'tampa-corpo', { cor: `vec3 p=vWq;float d=fbm(p*5.);float fib=.5+.5*sin(p.y*70.+p.z*30.+d*9.);vec3 mus=mix(vec3(.55,.28,.16),vec3(.82,.55,.34),fib);float tri=smoothstep(.48,.4,cel(p*vec3(5.)).x);diffuseColor.rgb=mix(mus,vec3(.86,.80,.52),smoothstep(.55,.66,d));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93),tri*.5);` });
    corteA = criaCorte({ grupo: corpo, plano: new THREE.Plane(V(-1, 0, 0), 0), malhas: solido, soCorta: [M.pelos], tampa, tam: 5 });
  }

  /* Lírio */
  function tepala(L, W, rec, fase) {
    return (u, v, o) => { const x = u * 2 - 1, w = W * Math.pow(Math.sin(Math.PI * Math.pow(clamp(.035 + v * .965), .78)), .72) * (1 - .1 * v), a = rec * v * v * 1.35, y = Math.sin(.55 + 0) * 0;
      const s = v * L, z = L * (Math.sin(a + .35) - Math.sin(.35)) / (rec * 1.35 + .001) * .5 + s * .34, h = s * .93 - L * .52 * Math.pow(v, 2.5) * rec * .62;
      o.set(x * w, h + .30 * w * x * x + .06 * W * Math.sin(v * 17 + x * 3 + fase) * x * x * v + y, z - .34 * w * x * x - .05 * Math.exp(-x * x * 60) * L * .16); };
  }
  function flor() {
    const G1 = new THREE.Group(); M.flor = G1; macro.add(G1);
    const mP = mat({ roughness: .5, side: THREE.DoubleSide, sheen: .25, sheenRoughness: .45, sheenColor: hex('#ffc4dd') }, 'petala', {
      u: { ...U, uBp: M.uBp = { value: 0 } }, vpars: 'uniform float uBp;', v: 'transformed.z+=uBp*uv.y*uv.y*(.8+.3*sin(uT*2.+position.x));transformed.x+=uBp*uv.y*uv.y*.4;',
      fpars: `uniform float uUm;float Hp(vec2 p){float x=p.x*2.-1.;float ve=.5+.5*cos(x*64.+sin(p.y*7.)*1.5);vec3 c=cel(p*vec2(17.,44.));float pap=smoothstep(.34,.0,c.x)*step(.45,c.z)*smoothstep(.72,.3,p.y);return ve*.16+pap*1.4+vn(p*vec2(60.,150.))*.2;}`,
      cor: `float x=vUq.x*2.-1.,ax=abs(x);vec3 rosa=mix(vec3(.50,.07,.24),vec3(.70,.24,.46),smoothstep(.0,.95,ax+.25*(fbm(vUq*vec2(6.,9.))-.5)));rosa=mix(rosa,vec3(.86,.62,.74),smoothstep(.80,1.02,ax));rosa=mix(rosa,vec3(.74,.70,.26),smoothstep(.24,.02,vUq.y));
        rosa=mix(rosa,vec3(.62,.10,.32),exp(-x*x*42.)*.6);float ve=.5+.5*cos(x*64.+sin(vUq.y*7.)*1.5);rosa*=.90+.12*ve;vec3 cc=cel(vUq*vec2(17.,44.));rosa=mix(rosa,vec3(.34,.02,.11),smoothstep(.30,.16,cc.x)*step(.45,cc.z)*smoothstep(.72,.32,vUq.y));diffuseColor.rgb=rosa;`,
      nor: 'RELEVO(Hp,vUq,.018);', rug: 'roughnessFactor-=uUm*.14;', luz: 'reflectedLight.directDiffuse+=atravessa(normal,diffuseColor.rgb*vec3(1.,.62,.7),.35);reflectedLight.indirectDiffuse*=1.12;', df: 'dfc=uDFc*(pow(fz,2.)*1.2+.45*pow(.5+.5*cos(x*64.+sin(vUq.y*7.)*1.5),6.))+vec3(.04,.0,.02);'
    });
    const fs = [], pol = [];
    for (let i = 0; i < 6; i++) {
      const f = tepala(6.6, i % 2 ? 1.05 : 1.5, i % 2 ? 1.05 : .9, i * 1.7), ang = i / 6 * TAU + .32, g = superficie(40, 90, f); if (i === 9) continue; const m = malha(g, mP, { em: G1 }); m.rotation.y = ang; fs.push([f, ang]);
    }
    /* Grãos de pólen caídos nas tépalas */
    const o = V(), eixo = V(0, 1, 0);
    for (let i = 0; i < 2600 * q.dens; i++) { const [f, a] = fs[Math.floor(r() * 6)], v = Math.pow(r(), .7) * .85 + .05, u = .5 + (r() - .5) * .85; if (noise(u * 7 + a * 9, v * 9) < .52 && r() < .82) continue; f(u, v, o); o.z += .012; o.applyAxisAngle(eixo, a); pol.push({ pos: [o.x, o.y, o.z], rot: [r() * 3, r() * 3, 0], esc: (.6 + r() * .7) * (r() < .1 ? 1.7 : 1), cor: hex('#e08a1c').lerp(hex('#ffc94f'), r()) }); }
    const mPol = mat({ roughness: .62 }, 'polen', { luz: 'reflectedLight.directDiffuse+=atravessa(normal,diffuseColor.rgb,.3);' });
    instancia(new THREE.SphereGeometry(.02, 8, 6), mPol, pol, { em: G1, proj: false });
    /* Estames e pistilo */
    const fil = mat({ color: '#c9cf8d', roughness: .45 }, 'fil', { cor: 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.55,.66),smoothstep(.2,.9,vUq.y)*.6);', luz: 'reflectedLight.directDiffuse+=atravessa(normal,diffuseColor.rgb,.4);' });
    const ant = mat({ roughness: .85 }, 'antera', { fpars: 'float Ha(vec3 p){return 1.-cel(p*26.).x;}', cor: 'diffuseColor.rgb=mix(vec3(.42,.16,.03),vec3(.93,.52,.10),1.-cel(vO*26.).x);', nor: 'RELEVO(Ha,vO,.03);' }), grude = [];
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU + .8, c = V(Math.cos(a), 0, Math.sin(a)), h = 4.3 + r() * .5, R = 1.25 + r() * .3, t = [c.x * R, h, c.z * R];
      malha(tubo(curva([c.x * .12, .2, c.z * .12], [c.x * .4, 1.8, c.z * .4], [c.x * .85, 3.2, c.z * .85], t), k => .055 * (1 - k * .45), 40, 8), fil, { em: G1 });
      const g = aplica(junta([aplica(new THREE.CapsuleGeometry(.1, .72, 6, 14), [.07, 0, 0]), aplica(new THREE.CapsuleGeometry(.1, .72, 6, 14), [-.07, 0, 0])]), [0, 0, 0], [0, 0, 0]), an = malha(g, ant, { em: G1, pos: t }); an.rotation.set(1.1 + r() * .5, a + r(), 1.2);
      an.updateMatrix(); for (let k = 0; k < 170 * q.dens; k++) { const v = V((r() - .5) * .38, (r() - .5) * 1.05, (r() - .5) * .26).applyMatrix4(an.matrix); grude.push({ pos: [v.x, v.y, v.z], esc: .7 + r() * .9, cor: hex('#d9780f').lerp(hex('#ffbe45'), r()) }); }
    }
    instancia(new THREE.SphereGeometry(.02, 7, 5), mPol, grude, { em: G1 });
    malha(tubo(curva([0, .2, 0], [.05, 2, 0], [.16, 3.8, .1], [.4, 5.2, .25]), k => .085 + .06 * sstep(.93, 1, k), 40, 12), fil, { em: G1 }); malha(new THREE.SphereGeometry(.2, 20, 14), mat({ color: '#7c3f5e', roughness: .3, clearcoat: .6 }, 'estigma'), { em: G1, pos: [.42, 5.28, .27], esc: [1, .6, 1] });
    G1.position.set(-4.4, -3.3, -3.6); G1.rotation.set(.52, .25, -.16);
    /* Folhas ao fundo */
    const mF = mat({ roughness: .5, side: THREE.DoubleSide }, 'folha', { cor: 'float x=vUq.x*2.-1.;diffuseColor.rgb=mix(vec3(.012,.045,.028),vec3(.035,.10,.05),fbm(vUq*vec2(4.,8.)))*(1.-.4*exp(-x*x*90.));', luz: 'reflectedLight.directDiffuse+=atravessa(normal,vec3(.05,.13,.035),.4);' });
    [[5.5, -5.5, -5, .7, 1.4, 1.5], [9, -6, -9, 1, 2.2, 1.9], [-9, -7, -3, .9, .4, 1.6], [1.5, -7, -8, .5, -.4, 2], [3, -8, 2, 1.25, 1.1, 1.4]].forEach(([x, y, z, a, b, e], i) => { const m = malha(superficie(10, 40, tepala(8, 1.5, .8, i)), mF, { em: macro, pos: [x, y, z], esc: e }); m.rotation.set(a, b, 0); });
  }
  function fundo(cena, R, micro_) {
    const m = guarda(new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uA: M.uA || (M.uA = { value: 0 }), uDF: G.uDF, z: { value: micro_ ? 1 : 0 } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: LIBF + `varying vec3 d;uniform float uA,uDF,z;void main(){vec3 n=normalize(d);vec3 sol=mix(vec3(.018,.036,.034),vec3(.075,.125,.10),smoothstep(-.6,.9,n.y+.4*fbm(n*2.2)));vec3 som=mix(vec3(.02,.05,.055),vec3(.09,.17,.17),smoothstep(-.6,.9,n.y+.4*fbm(n*2.2)));vec3 c=mix(sol,som,uA);
        for(int i=0;i<3;i++){vec3 p=n*(5.+float(i)*3.5)+float(i)*9.;vec3 k=floor(p);vec3 o=h33(k)*.5+.25;float s=length(fract(p)-o);float h=h31(k+3.);c+=mix(vec3(.5,.55,.26),vec3(.25,.5,.5),h31(k+8.))*smoothstep(.24,.19,s)*(.55+.45*smoothstep(.1,.22,s))*step(.72,h)*.10*(1.-.5*uA);}
        gl_FragColor=vec4(c*(1.-uDF*.93)*(z>.5?.8:1.),1.);}` })), s = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 32), m); s.frustumCulled = false; cena.add(s);
  }
  const GOTA = () => mat({ color: '#ffffff', roughness: .06, transmission: 1, ior: 1.333, thickness: .1, envMapIntensity: 1.4, specularIntensity: 1 }, 'gota', { fim: 'float fb=1.-abs(dot(normalize(vViewPosition),normal));outgoingLight*=mix(1.12,.42,smoothstep(.45,.97,fb));vec3 rf=reflect(-normalize(vViewPosition),normal);outgoingLight+=vec3(.95,1.,.98)*smoothstep(.90,.96,dot(rf,normalize(vec3(-.35,.8,.45))))*2.2+vec3(.5,.8,.75)*pow(fb,5.)*.7;' });

  /* ── Micro: telhado de escamas (1 unidade = 10 µm) ── */
  function escamaGeo(nr, nv) {
    const g = superficie(nr, nv, (u, v, o) => {
      const a = -u * TAU, w = 2.75 * Math.pow(sstep(-.02, .5, v), .8) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (v - .62) / .38), 2.6))) + .12 * (1 - v) * (v > 0 ? 1 : 0), cx = Math.cos(a), sy = Math.sin(a), x = Math.sign(cx) * Math.pow(Math.abs(cx), .7) * w;
      const dente = .42 * sstep(.72, 1, v) * Math.cos(x * 3.1) * (1 - Math.abs(x) / 3.4), arco = 1.05 * Math.sin(v * 2.5) - x * x * .055 - v * v * .55;
      o.set(x, arco + sy * .17 * Math.min(1, w * 2), v * 10.2 + dente);
    }, { fechaU: true });
    return g;
  }
  const RIPAS = `uniform float uUm;varying float vId;
    float Hs(vec3 p){float f=fract(p.x/.19);float cr=pow(.5+.5*cos(6.28318*f),2.4);float tr=.5+.5*cos(p.z/.115*6.28318+floor(p.x/.19)*2.1);return cr*.062+tr*(1.-cr)*.016;}`;
  function telhado() {
    const total = Math.round(mix(3000, 8000, clamp((q.dens - .4) / .6))), esp = [4.55, 6.1], nc = Math.round(Math.sqrt(total * esp[1] / esp[0])), nl = Math.round(total / nc), perto = [], longe = [];
    for (let j = 0; j < nl; j++) for (let i = 0; i < nc; i++) {
      const x = (i - nc / 2 + (j % 2) * .5) * esp[0] + (r() - .5) * .5, z = (j - nl * .56) * esp[1] + (r() - .5) * .6, falha_ = Math.hypot(x - 21, z + 15) < 4.2 || Math.hypot(x + 34, z - 9) < 3.4; if (falha_) continue;
      const p = { pos: [x, r() * .1 + 1.1, z - 5], rot: [-.115 + (r() - .5) * .07, (r() - .5) * .12, (r() - .5) * .10], esc: [.93 + r() * .16, 1, .92 + r() * .16] }; (Math.hypot(x, z) < 46 ? perto : longe).push(p);
    }
    const base = { u: U, vpars: 'uniform float uBr,uBt;varying float vId;', v: `vId=h21(floor(instanceMatrix[3].xz*3.));{float le=position.z/10.;float on=sin(instanceMatrix[3].x*.045+instanceMatrix[3].z*.02-uBt*1.4);transformed.y+=uBr*le*le*(1.6+1.9*on+vId*1.2);transformed.z-=uBr*le*.35*(1.+on);}` };
    const par = { color: '#0a0a0e', roughness: .4, metalness: .5 };
    const ganchos = { ...base, fpars: CORASA + RIPAS,
      cor: `float fwx=fwidth(vO.x);float perto=1.-smoothstep(.05,.16,fwx);float ri=pow(.5+.5*cos(6.28318*fract(vO.x/.19)),2.);float bordo=smoothstep(.0,.55,vO.z)*1.;`,
      nor: `if(perto>.01)RELEVO(Hs,vO,perto);
        {vec3 nb=normalize(mix(normal,normalize(vNormal)*(gl_FrontFacing?1.:-1.),.55));float jt=(vId-.5)*34.+(vn(vO.xz*.9+vId*40.)-.5)*22.;vec3 cs=lamelas(nb,jt);float cob=step(.86,vId);
        float som=mix(.9,.42+.75*ri,perto);vec3 c=cs*som*uForca;c=mix(c,c*.6+vec3(.17,.20,.24)*(.4+.6*ri),cob*.75);float bd=smoothstep(8.6,10.1,vO.z);c=mix(c,c*.55+vec3(.09,.055,.035),bd*.55);c+=vec3(.012,.009,.010);
        diffuseColor.rgb=c;metalnessFactor=mix(.5,.15,cob);roughnessFactor=mix(.42,.30,perto)-uUm*.08;}`,
      luz: 'reflectedLight.directDiffuse+=atravessa(normal,vec3(.10,.05,.03),.45);', df: 'float fg=1.-abs(dot(normalize(vViewPosition),normalize(vNormal)));dfc=uDFc*(pow(fg,4.)*1.1+pow(ri,3.)*perto*.10*(.4+vId)+smoothstep(9.2,10.2,vO.z)*.5)+lamelas(normal,0.)*.012;' };
    const mE = mat(par, 'escama', ganchos), G1 = escamaGeo(20, 16), G2 = escamaGeo(10, 6);
    M.perto = instancia(G1, mE, perto, { em: micro }); M.longe = instancia(G2, mE, longe, { em: micro }); M.nEsc = perto.length + longe.length;
    /* Membrana da asa: laje sob as escamas */
    const mL = mat({ color: '#120d0c', roughness: .7 }, 'laje', { cor: 'diffuseColor.rgb*=.6+.8*fbm(vWq.xz*.4);' }); const laje = malha(new THREE.BoxGeometry(1400, 3.2, 1400), mL, { em: micro, pos: [0, -2, 0], proj: false });
    const tampaE = mat({ roughness: .4 }, 'tampa-esc', { fpars: `float arv(vec2 p){float f=abs(fract(p.x/.19)-.5)*2.;float tr=smoothstep(.16,.10,f);float la=smoothstep(.1,.3,.5+.5*sin(p.y/.016))*smoothstep(.72,.62,f);return max(tr,la);}`, cor: `float a=arv(vWq.xy);diffuseColor.rgb=mix(vec3(.10,.05,.03),vec3(.95,.68,.36),mix(a,.5,smoothstep(.01,.05,fwidth(vWq.x))));`, emi: 'totalEmissiveRadiance+=diffuseColor.rgb*.16;' });
    const tampaL = mat({ roughness: .55 }, 'tampa-laje', { cor: `float y=vWq.y;vec3 c=cel(vWq.xy*vec2(.16,.5));diffuseColor.rgb=mix(vec3(.62,.36,.17),vec3(.30,.13,.06),smoothstep(.08,.0,c.y-c.x));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.58,.30),smoothstep(.45,.2,abs(abs(y+2.)-1.6)));`, emi: 'totalEmissiveRadiance+=diffuseColor.rgb*.07;' });
    corteB = criaCorte({ grupo: micro, plano: new THREE.Plane(V(0, 0, -1), 1.5), malhas: [laje], tampa: tampaL, tam: 900, recuo: -380 });
    corteC = criaCorte({ grupo: micro, plano: new THREE.Plane(V(0, 0, -1), 1.5), malhas: [M.perto, M.longe], tampa: tampaE, tam: 900, recuo: -380 });
    /* Pólen: retículo em relevo */
    const gP = mergeVertices(new THREE.IcosahedronGeometry(3.4, q.dens > .6 ? 28 : 16).deleteAttribute('uv').deleteAttribute('normal')); { const p = gP.attributes.position, v = V(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = v.clone().normalize(); let a = 9, b = 9; for (let k = 0; k < 110; k++) { const y = 1 - 2 * (k + .5) / 110, R = Math.sqrt(1 - y * y), t = k * 2.39996, d = Math.hypot(n.x - R * Math.cos(t), n.y - y, n.z - R * Math.sin(t)); if (d < a) { b = a; a = d; } else if (d < b) b = d; } v.multiplyScalar(1 + .075 * (1 - sstep(.0, .075, b - a)) + .01 * noise(n.x * 20, n.y * 20, n.z * 20)); v.z *= 1.35; p.setXYZ(i, v.x, v.y, v.z); } gP.computeVertexNormals(); gP.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.count * 2), 2)); }
    M.graos = [[-15, 6.2, -9], [-19.5, 5.9, -4], [26, 6, 9], [38, 6, -26], [-46, 6, -34], [9, 5.9, -42], [-6, 6, 26], [58, 6, -8], [-62, 6, 6], [21, 5.4, -15.5]];
    instancia(gP, mat({ color: '#d98a1e', roughness: .5, sheen: .4, sheenColor: hex('#ffd98a') }, 'grao', { cor: 'float rl=length(vO*vec3(1.,1.,1./1.35))/3.4;diffuseColor.rgb=mix(vec3(.50,.20,.03),vec3(.98,.66,.20),smoothstep(.99,1.07,rl));', luz: 'reflectedLight.directDiffuse+=atravessa(normal,vec3(1.,.5,.12),.35);' }), M.graos.map(p => ({ pos: p, rot: [r() * .5, r() * 6, r() * .5] })), { em: micro });
    /* Poeira */
    const po = []; for (let i = 0; i < 500 * q.dens; i++) po.push({ pos: [(r() - .5) * 160, 2 + Math.pow(r(), 2) * 40, (r() - .5) * 160], esc: .08 + r() * .2, rot: [r() * 6, r() * 6, 0], cor: hex('#d8b070').multiplyScalar(.4 + r()) }); M.po = instancia(new THREE.IcosahedronGeometry(1, 0), mat({ roughness: .7 }, 'po', { v: 'transformed+=vec3(sin(uT*.3+instanceMatrix[3].z),sin(uT*.23+instanceMatrix[3].x),cos(uT*.27+instanceMatrix[3].y))/max(length(instanceMatrix[0].xyz),.01)*.9;' }), po, { em: micro, proj: false });
    /* Escamas soltas, com arrasto */
    const vaz = Array.from({ length: 12 }, () => ({ pos: [0, -999, 0] })); soltasMesh = instancia(G1, mE, vaz, { em: micro, solta: true });
    soltasMesh2 = instancia(aplica(escamaGeo(12, 8), [0, 0, -5]), mat(par, 'escama', ganchos), vaz, { em: macro, solta: true, proj: false });
  }
  function solta() {
    const n = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) { if (soltas.length >= 12) soltas.shift(); soltas.push({ p: V((Math.random() - .7) * 26, 3 + Math.random() * 2, (Math.random() - .5) * 22), v: V(4, 9 + Math.random() * 7, 0), a: V(Math.random() * 3, Math.random() * 6, 0), w: V((Math.random() - .5) * 5, (Math.random() - .5) * 3, (Math.random() - .5) * 5), t: 0 }); }
  }
  const obj = new THREE.Object3D();
  function moveSoltas(dt) {
    const vento = 26 * Math.max(0, sopro.x), t = est.t;
    for (const s of soltas) {
      s.t += dt; const alfa = Math.abs(Math.sin(s.a.x)), tau = .55 - .3 * alfa; /* mais arrasto de chapa */
      const ar = V(vento * 1.6 + 2, vento * .28 + Math.sin(t * 1.3 + s.p.x * .1) * 1.5, Math.sin(t * .9 + s.p.z * .1) * 3);
      s.v.x += ((ar.x - s.v.x) / tau) * dt; s.v.z += ((ar.z + Math.cos(s.a.x) * 3 - s.v.z) / tau) * dt; s.v.y += ((ar.y - s.v.y) / tau - 6.5) * dt; s.p.addScaledVector(s.v, dt);
      if (s.p.y < 2.6) { s.p.y = 2.6; s.v.multiplyScalar(.2); s.w.multiplyScalar(.9); s.a.x *= .95; s.a.z *= .95; } s.a.addScaledVector(s.w, dt);
    }
    for (let i = 0; i < 12; i++) {
      const s = soltas[i]; if (s && s.p.length() < 400) { obj.position.copy(s.p); obj.rotation.set(s.a.x, s.a.y, s.a.z); obj.scale.setScalar(1); } else { obj.position.set(0, -999, 0); } obj.updateMatrix(); soltasMesh.setMatrixAt(i, obj.matrix);
      if (s && s.p.length() < 400) { M.alvoAsa(obj.position); obj.position.addScaledVector(s.p, .012); obj.scale.setScalar(.006); obj.updateMatrix(); } soltasMesh2.setMatrixAt(i, obj.matrix);
    }
    soltasMesh.instanceMatrix.needsUpdate = soltasMesh2.instanceMatrix.needsUpdate = true;
  }
  function orvalho() {
    const lA = [], lU = [], F = [F1, F2];
    for (let i = 0; i < 70; i++) { const k = i % 3 ? 0 : 1, [x, y] = F[k](.15 + r() * .75, .1 + r() * .8), e = .02 + Math.pow(r(), 3) * .085; lA.push({ pos: [x, altura(x, y) + e * .55 + (k ? 0 : .05), -y], esc: [e, e * .8, e] }); }
    gotasM = instancia(new THREE.SphereGeometry(1, 24, 16), GOTA(), lA, { proj: false }); asas.find(a => a.userData.l === 1 && a.userData.dian).add(gotasM);
    for (let i = 0; i < 46; i++) { const e = 1 + Math.pow(r(), 2.5) * 5.5, a = r() * TAU, R = 9 + r() * 80; lU.push({ pos: [Math.cos(a) * R, 2.6 + e * .72, Math.sin(a) * R], esc: [e, e * .86, e] }); }
    const g = GOTA(); g.thickness = 3; gotasU = instancia(new THREE.SphereGeometry(1, 32, 22), g, lU, { em: micro, proj: false });
  }

  const W = {
    macro, micro, pontos: null, grade: { expo: 1.05, brilho: .12, sat: 1.32, con: .42 }, brilhoLim: 1.25,
    async init() {
      G.uDFc.value.set('#7ff0ff');
      await ctx.passo(.04, 'Iluminando o ambiente');
      envs = [ambiente({ topo: '#4a6a72', meio: '#2a3a34', base: '#0c120f', paineis: [{ cor: '#fff1d8', i: 26, pos: [7, 13, 6], tam: [5, 5] }, { cor: '#cfe6ff', i: 4, pos: [-12, 8, 3], tam: [9, 7] }, { cor: '#a8ffe8', i: 2.2, pos: [10, 3, -11], tam: [10, 5] }] }),
        ambiente({ topo: '#5c8b90', meio: '#33564f', base: '#14211e', paineis: [{ cor: '#d8fff6', i: 2.1, pos: [0, 16, 2], tam: [24, 18] }, { cor: '#9fd8d0', i: 1.6, pos: [-13, 5, 6], tam: [8, 10] }] })];
      for (const c of [macro, micro]) c.environment = envs[0];
      await ctx.passo(.16, 'Desenhando nervuras'); await borboleta();
      await ctx.passo(.4, 'Abrindo o lírio'); flor(); fundo(macro, 60);
      await ctx.passo(.58, 'Encaixando milhares de escamas'); telhado(); fundo(micro, 700, true);
      await ctx.passo(.82, 'Condensando orvalho'); orvalho();
      sol = new THREE.DirectionalLight('#fff0d6', 4); sol.position.set(6, 12, 7); sol.castShadow = true; sol.shadow.mapSize.set(q.sombra, q.sombra); Object.assign(sol.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 34 }); sol.shadow.bias = -.0006; sol.shadow.normalBias = .02; sol.shadow.radius = 3; macro.add(sol);
      sol2 = sol.clone(); sol2.position.set(76, 124, 60); Object.assign(sol2.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 5, far: 180 }); M.sombraU = sol2.shadow.camera; sol2.shadow.bias = -.0008; sol2.shadow.normalBias = .08; micro.add(sol2);
      M.hemi = [new THREE.HemisphereLight('#bfe0ff', '#2a2016', .5), new THREE.HemisphereLight('#bfe0ff', '#2a2016', .4)]; macro.add(M.hemi[0]); micro.add(M.hemi[1]);
      const p = V(), asaD = asas.find(a => a.userData.l === 1 && a.userData.dian), naAsa = (u, v, F = F1, a = asaD) => () => { const [x, y] = F(u, v); return p.set(x, altura(x, y) + .06, -y).applyMatrix4(a.matrixWorld); };
      M.alvoAsa = o => { const [x, y] = F1(.58, .52); return o.set(x, altura(x, y) + .06, -y).applyMatrix4(asaD.matrixWorld); };
      const deFlor = (x, y, z) => () => p.set(x, y, z).applyMatrix4(M.flor.matrixWorld);
      W.pontos = {
        macro: [
          { nome: 'Azul estrutural', selo: 'real', sub: 'Interferência em lamelas', pos: naAsa(.52, .5), texto: 'Sem pigmento azul. Arraste a inclinação e veja a faixa refletida ir do verde ao violeta.' },
          { nome: 'Nervura', selo: 'real', sub: 'Tubo de sustentação', pos: naAsa(.36, .3), texto: 'Tubos que endurecem a asa e levam hemolinfa, ar e nervos.' },
          { nome: 'Borda melânica', selo: 'real', sub: 'Escamas com melanina', pos: naAsa(.9, .3), texto: 'Escamas escuras absorvem a luz e realçam o azul ao lado.' },
          { nome: 'Antera com pólen', selo: 'real', sub: 'Lírio', pos: deFlor(1.1, 4.5, .9), texto: 'Grãos pegajosos que aderem ao corpo e às asas do visitante.' },
          { nome: 'Tórax', selo: 'ilustrativo', sub: 'Músculos de voo', pos: () => p.set(0, .5, -.2).applyMatrix4(corpo.matrixWorld), texto: 'Use o corte óptico para ver os feixes musculares. O interior é esquemático.' }],
        micro: [
          { nome: 'Escama de cobertura', selo: 'real', sub: 'Lâmina de quitina', pos: () => p.set(1.8, 3, 4.6), texto: 'Cerca de um décimo de milímetro. Solta-se com facilidade: é o pó que fica nos dedos.' },
          { nome: 'Estrias longitudinais', selo: 'ilustrativo', sub: 'Espaçamento ampliado', pos: () => p.set(-4, 3, -3), texto: 'Cada estria empilha lamelas de quitina e ar. O corte óptico mostra o perfil em árvore.' },
          { nome: 'Grão de pólen', selo: 'real', sub: 'Exina reticulada', pos: () => p.set(-15, 9.2, -9), texto: 'A parede em rede é típica dos lírios.' },
          { nome: 'Soquete vazio', selo: 'real', sub: 'Escama perdida', pos: () => p.set(21, .6, -13), texto: 'Uma escama caída não volta a crescer.' }]
      };
      G.uSol.value.copy(sol.position).normalize();
    },
    vista(s, realm, o) {
      if (realm === 'macro') {
        const t = sstep(.04, .4, s), c = sstep(0, 1, est.corteV) * (1 - t); M.alvoAsa(o.alvo); o.alvo.lerp(_a.set(1.3, -.1, -.35), 1 - t); o.alvo.lerp(_b.set(0, .1, 0).applyMatrix4(corpo.matrixWorld), c); o.az = mix(-.1, .18, t) + c * .9; o.el = mix(.80, .95, t) - c * .35;
      } else { const t = sstep(.5, 1, s); o.alvo.set(mix(0, 1.2, t), 2.6, mix(0, 1.5, t)); o.az = mix(.18, .42, t); o.el = mix(.92, .60, t); }
    },
    limita(p, realm, d) { if (realm === 'micro') p.y = Math.max(p.y, 5); },
    onScaleChange(s) { if (!M.sombraU) return; const b = mix(150, 44, sstep(.5, .74, s)); if (Math.abs(b - M.sombraU.right) > .5) { Object.assign(M.sombraU, { left: -b, right: b, top: b, bottom: -b, far: 400, near: 1 }); M.sombraU.updateProjectionMatrix(); } },
    onAction(id, v) {
      if (id === 'inclina') inclina.alvo = v; else if (id === 'n') U.uN.value = v; else if (id === 'forca') U.uForca.value = v;
      else if (id === 'inclinar') { inclina.v += 210; } else if (id === 'brisa') { const k = .3 + est.v.vento * 1.2; sopro.v += 3.6 * k; petala.v += 1.5 * k; solta(); }
    },
    tocar(raio, realm) { if (realm === 'macro') { if (raio.intersectObjects(asas, true).length) { inclina.v += 120; sopro.v += 1.2; } else petala.v += 1; } else { sopro.v += 1.4; solta(); } },
    setAtmosphere(m, ja) { W.modo = m; if (ja) est.atmV = m; },
    update(dt, t) {
      const a = est.atmV, luzEnv = Math.abs(1 - 2 * a) * .75 + .25; const e = envs[a > .5 ? 1 : 0]; for (const c of [macro, micro]) { c.environment = e; c.environmentIntensity = luzEnv * (a > .5 ? 1 : .8) * (1 - est.df * .8); }
      const si = mix(4.4, .45, sstep(0, 1, a)) * (1 - est.df * .75); sol.intensity = si; sol2.intensity = si * .95; sol.color.set('#ffeccb').lerp(_c.set('#cfeee8'), a); sol2.color.copy(sol.color); G.uSolC.value.copy(sol.color).multiplyScalar(si * .32); M.hemi.forEach(h => h.intensity = mix(.45, .8, a) * (1 - est.df * .8)); M.uA.value = a; U.uUm.value = a; U.uLam.value = 528 + 30 * a;
      const og = sstep(.5, 1, a); gotasM.visible = gotasU.visible = og > .01; if (og > .01) { gotasM.material.opacity = 1; }
      inclina.passo(dt); sopro.passo(dt); petala.passo(dt); const br = est.v.vento * .07; faseV += dt * (2.2 + 3 * Math.abs(sopro.x)); U.uBt.value = faseV; U.uBr.value = sopro.x * .85 + br * (.6 + .4 * Math.sin(faseV * .7)); M.uBp.value = petala.x * .5 + br * .25 * Math.sin(faseV * .5);
      const th = inclina.x * Math.PI / 180; for (const g of asas) { const { l, dian } = g.userData; g.rotation.z = l * (th * (l > 0 ? 1 : .92) + U.uBr.value * .12 - .06); g.rotation.y = l * (dian ? -.05 : .05); }
      corpo.updateMatrixWorld(true); moveSoltas(dt); W.grade.expo = mix(1.05, 1.25, a);
    },
    reinicia() { soltas = []; inclina.v = sopro.x = sopro.v = petala.x = petala.v = 0; },
    dispose() { soltas = []; }
  };
  const _a = V(), _b = V(), _c = new THREE.Color();
  return W;
}
