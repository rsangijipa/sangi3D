/* ───────────── Mundo 4: café expresso, da crema ao grão ───────────── */
const META = {
  retrato: 1.8,
  titulo: 'Café Expresso', selo: 'real', sub: 'Espuma, óleo e grão', cor: hex('#f0bd78'),
  texto: { macro: 'A crema é uma espuma: gás do grão torrado preso por óleos e proteínas, sob nove vezes a pressão do ar.', micro: 'Dentro da crema: bolhas de CO₂, gotas de óleo e lascas porosas do grão moído.' },
  escala: [[0, .08], [.5, 5e-4], [.8, 4e-5], [1, 1.2e-5]], k: [[0, 1.75], [.5, 3.2], [.8, 14], [1, 17]], un: { macro: 1e-2, micro: 1e-5 }, longe: { macro: 180, micro: 1200 }, micro: .8, abertura: .4,
  lim: { macro: [.14, 1.45, 0], micro: [-.55, 1.2, 0] }, regua: [.08, 1e-2, 1e-3, 5e-4, 1e-4, 4e-5, 1.2e-5],
  acoes: [
    { id: 'soprar', rot: 'Soprar vapor', curto: 'Soprar', ic: '<path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7a2 2 0 1 1-2 2"/>' },
    { id: 'mexer', rot: 'Mexer com colher', curto: 'Mexer', ic: '<path d="M14 9.500 5 19M14 9.500c-1.500-2 0-5 2.500-6s4.500 1 3.500 3.500-4 4-6 2.500zM4 12a4 3 0 0 0 3 2M13 20a7 4 0 0 0 7-5"/>' },
    { id: 'luz', rot: 'Manhã / noite', curto: 'Luz', alterna: true, atm: ['Manhã ensolarada', 'Cafeteria à noite, 2700 K'], ic: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900c.700.600 1 1.200 1 2.100h5c0-.900.300-1.500 1-2.100A6 6 0 0 0 12 3zM10 11l1-2 1 2 1-2 1 2"/>' }
  ],
  campos: [
    { id: 'vapor', rot: 'Fluxo de vapor', min: 0, max: 1, val: .4, fmt: v => Math.round(v * 100) + '%' },
    { id: 'vortice', rot: 'Vórtice da colher', min: 0, max: 1, val: .65, fmt: v => Math.round(v * 100) + '%' },
    { id: 'crema', rot: 'Densidade da crema', min: 0, max: 1, val: .88, fmt: v => Math.round(v * 100) + '%' },
    { id: 'n', rot: 'Índice do líquido', min: 1, max: 1.7, val: 1.34, passo: .01, fmt: v => 'n ' + num(v, 2), only: 'micro' }
  ],
  extras: [{ id: 'poros', rot: 'Isolar grão poroso', val: false, only: 'micro' }],
  nota: 'Vórtice de Rankine e ondas rasas calculados na GPU.',
  limites: ['A colher cria um vórtice de Rankine: miolo rígido e giro que cai com a distância. A espuma real também se rompe, e isso não é simulado.', 'Depois de mexida, a crema volta devagar ao desenho inicial, para você poder repetir.', 'O vapor é um campo de ruído transportado pelo sopro, não uma solução de Navier-Stokes.', 'As bolhas refratam uma captura do ambiente pela lei de Snell. Elas não refratam umas às outras.', 'Tamanhos de bolhas, gotas e lascas ficam na ordem de grandeza real; a quantidade é menor que a de uma crema de verdade.']
};

function criaMundo(ctx) {
  const macro = ctx.cena(0), micro = ctx.cena(1), q = ctx.q, r = rngOf(53), M = {}, YC = 4.42, RC = 3.33;
  const U = { uOnda: { value: null }, uDes: { value: null }, uCre: { value: null }, uDen: { value: .88 }, uSop: { value: 0 }, uFlu: { value: .4 }, uGir: { value: 0 }, uNo: { value: 0 }, uCub: { value: null }, uN: { value: 1.34 }, uVent: { value: 0 }, uCorF: { value: new THREE.Color() } };
  const sopro = new Mola(2.2, .5, 0); let ondas, des, giro = 0, colher = 0, angC = 0, giroMicro = 0, sol, solU, envs, capV = -9, cubo, cuboCam, deriva = 0;
  const torno = (pts, nu, nv, liso = true) => { const c = new THREE.CatmullRomCurve3(pts.map(p => V(p[0], p[1], 0)), false, 'centripetal'), o = V(); return superficie(nu, nv, (u, v, out) => { liso ? c.getPoint(v, o) : o.set(...pts[Math.round(v * (pts.length - 1))], 0); const a = -u * TAU, R = Math.max(0, o.x); out.set(R * Math.cos(a), o.y, R * Math.sin(a)); }, { fechaU: true }); };

  /* Mapa de deslocamento: cada ponto guarda de onde veio a espuma que está ali */
  function criaDes() {
    const n = q.tex >= 2048 ? 640 : 384, o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    des = { a: guarda(RT(n, n, o)), b: guarda(RT(n, n, o)) };
    des.m = guarda(tela(`uniform sampler2D t;uniform float dt,gi,so,re;uniform vec2 ce;
      vec2 vel(vec2 p){vec2 d=p-ce;float r=length(d)+1e-4,R=.30;float w=gi*(r<R?r/R:R/r);w*=smoothstep(1.,.80,length(p));vec2 v=vec2(-d.y,d.x)/r*w;
        vec2 e=p-vec2(.35,-.2);v+=vec2(-.86,.5)*so*exp(-dot(e,e)*4.)*(.7+.6*vn(p*5.+so))*smoothstep(1.,.7,length(p));return v;}
      void main(){vec2 p=vUv*2.-1.;vec2 v=vel(p);v=vel(p-v*dt*.5);vec2 q=p-v*dt;vec2 D=texture2D(t,q*.5+.5).rg;D+=q-p;D*=re;gl_FragColor=vec4(D,0.,1.);}`, { t: { value: null }, dt: { value: 0 }, gi: { value: 0 }, so: { value: 0 }, re: { value: 1 }, ce: { value: new THREE.Vector2(0, 0) } }));
    zeraDes();
  }
  function zeraDes() { for (const x of [des.a, des.b]) { renderer.setRenderTarget(x); renderer.setClearColor(0, 0); renderer.clear(); } renderer.setRenderTarget(null); renderer.setClearColor(0, 1); U.uDes.value = des.a.texture; }
  function passoDes(dt) { const u = des.m.uniforms; u.t.value = des.a.texture; u.dt.value = dt; u.gi.value = giro; u.so.value = Math.max(0, sopro.x) * .5; u.re.value = Math.exp(-dt * (giro > .05 ? .02 : .10)); passe(des.m, des.b); [des.a, des.b] = [des.b, des.a]; U.uDes.value = des.a.texture; }
  function assaCrema() {
    /* R: claro/escuro das listras, G: espuma fina, B: grão fino, A: altura */
    U.uCre.value = assar(q.tex, q.tex, `void main(){vec2 p=vUv*2.-1.;float r=length(p);vec2 w=vec2(fbm(p*1.7+3.),fbm(p*1.7+9.));vec2 q=p+(w-.5)*1.25;float a=atan(q.y,q.x);
      float f=fbm(q*vec2(2.1,5.4)+w*2.2);float g=fbm(q*vec2(5.,15.)+f*3.);float l=.5+.5*sin((q.x*4.+q.y*9.+f*11.)*1.25);float t=smoothstep(.12,.88,l*.52+g*.62-.05);
      t=mix(t,smoothstep(.3,.65,fbm(p*vec2(26.,30.)+w*7.)),.28);float cl=smoothstep(.60,.76,fbm(p*2.3+17.));t=mix(t,1.,cl*.75);float bd=smoothstep(.86,.985,r);t=mix(t,.20,bd*.6);
      float fo=1.-cel(p*95.+w*9.).x;float fi=vn(p*240.);float h=t*.55+fo*.22+fi*.10+.13*g;gl_FragColor=vec4(t,fo,fi,h);}`, { rep: false });
  }
  const CREMA = `uniform sampler2D uOnda,uDes,uCre;uniform float uDen,uNo;
    vec2 pd(vec3 p){return p.xz/${RC.toFixed(3)};}
    vec2 orig(vec2 p){return p+texture2D(uDes,p*.5+.5).rg;}
    float bolh(vec2 q,float e,float lim){vec3 c=cel(q*e);float R=mix(.24,.50,c.z);return step(lim,fract(c.z*7.3))*sqrt(max(0.,1.-c.x*c.x/(R*R)))*R;}`;

  function xicara() {
    const g = new THREE.Group(); macro.add(g); M.xic = g;
    const PORC = { u: U, fpars: `float Hp(vec3 p){return fbm(p*vec3(1.1,5.,1.1))*.5+vn(p*13.)*.05;}`,
      cor: `float sp=smoothstep(.13,.06,cel(vO*5.5).x)*step(.66,cel(vO*5.5).z);float bd=smoothstep(5.33,5.50,vO.y+.10*(fbm(vO*2.)-.5));float fi=fbm(vO*vec3(.7,3.5,.7));diffuseColor.rgb=mix(vec3(.74,.70,.62),vec3(.90,.87,.80),fi);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.17,.08),sp*.75);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.17,.075)*(.7+.6*fi),bd*step(length(vO.xz),4.));float man=smoothstep(4.72,4.47,vO.y+.14*vn(vO.xz*3.))*step(length(vO.xz),3.45)*smoothstep(4.2,4.45,vO.y);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.17,.06),man*.8);`,
      nor: 'RELEVO(Hp,vO,.035);', luz: 'reflectedLight.directDiffuse+=atravessa(normal,vec3(.9,.72,.5),.10);' };
    const mP = mat({ roughness: .30, clearcoat: .8, clearcoatRoughness: .10 }, 'porcelana', PORC);
    M.corpoX = malha(torno([[0, .35], [1.85, .36], [1.98, .02], [2.32, .02], [2.45, .36], [3.02, 1.2], [3.5, 2.55], [3.73, 4.1], [3.82, 5.3], [3.79, 5.48], [3.64, 5.55], [3.49, 5.47], [3.42, 5.2], [3.33, 4.0], [3.06, 2.4], [2.4, 1.28], [1.2, .86], [0, .82]], 160, 170), mP, { em: g });
    const cA = curva([3.45, 4.55, 0], [4.6, 5.0, 0], [5.75, 4.45, 0], [5.8, 3.25, 0], [4.8, 2.2, 0], [3.1, 1.75, 0]); malha((() => { const a = tubo(cA, t => .36 + .16 * Math.pow(Math.abs(2 * t - 1), 3), 80, 22), p = a.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * 1.45); a.computeVertexNormals(); return a; })(), mP, { em: g });
    malha(torno([[0, .16], [2.3, .16], [2.5, -.02], [2.9, -.02], [4.6, .22], [6.4, .72], [7.35, 1.12], [7.5, 1.22], [7.42, 1.33], [7.2, 1.30], [6.2, .95], [4.6, .50], [3.1, .30], [2.6, .24], [2.5, .30], [1.2, .30], [0, .30]], 180, 120), mP, { em: macro, pos: [0, -.32, 0] });
    /* Espuma: disco deslocado pelas ondas */
    const gC = superficie(180, 90, (u, v, o) => { const R = RC * Math.pow(v, .8), a = u * -TAU; o.set(Math.cos(a) * R, YC + .10 * Math.pow(v, 26), Math.sin(a) * R); }, { fechaU: true }); { const n = gC.index.array; for (let i = 0; i < n.length; i += 3) { const t = n[i]; n[i] = n[i + 1]; n[i + 1] = t; } gC.computeVertexNormals(); }
    M.crema = malha(gC, mat({ roughness: .42, clearcoat: .55, clearcoatRoughness: .16, ior: 1.45 }, 'crema', { u: U, vpars: 'uniform sampler2D uOnda;', v: `transformed.y+=texture2D(uOnda,position.xz/${(RC * 2).toFixed(3)}+.5).x;`,
      fpars: CREMA + `float fwc;float Hc(vec2 p){vec2 o=orig(p);vec4 k=texture2D(uCre,o*.5+.5);float h=k.a*.030*uDen;float pe=smoothstep(.012,.0025,fwc);if(pe>.01){h+=pe*(bolh(o,24.,.55)*.022+bolh(o+3.,58.,.25)*.010);float p2=smoothstep(.0035,.0008,fwc);if(p2>.01)h+=p2*bolh(o+7.,150.,.10)*.0045;}return h;}`,
      cor: `vec2 pc=pd(vO);fwc=max(fwidth(pc.x),fwidth(pc.y));vec2 oc=orig(pc);vec4 kc=texture2D(uCre,oc*.5+.5);float tt=clamp(kc.r+(kc.g-.5)*.16+(kc.b-.5)*.10,0.,1.);
        vec3 esc=vec3(.105,.030,.0075),med=vec3(.36,.145,.036),cla=vec3(.74,.43,.155);vec3 cc=mix(esc,med,smoothstep(.10,.58,tt));cc=mix(cc,cla,smoothstep(.56,1.,tt));vec3 cafe=vec3(.016,.0055,.0025);float cob=smoothstep(0.,.55,uDen*1.25-(1.-kc.r)*.55-.12);cc=mix(cafe,cc,cob);
        float pe=smoothstep(.012,.0025,fwc);float b1=bolh(oc,24.,.55),b2=bolh(oc+3.,58.,.25);cc*=1.+pe*(b1*.8+b2*.7-.12);cc=mix(cc,cc*vec3(.42,.34,.28),pe*smoothstep(.06,.0,abs(b1-.03))*step(.001,b1)*.6);diffuseColor.rgb=cc;`,
      nor: `{vec2 e=vec2(1./160.,0.);vec2 g2=vec2(hhc(pc+e.xy)-hhc(pc-e.xy),hhc(pc+e.yx)-hhc(pc-e.yx))/(2.*e.x*${RC.toFixed(2)});normal=normalize(normal-(viewMatrix*vec4(g2.x,0.,g2.y,0.)).xyz);}RELEVO(Hc,pc,1.);`,
      rug: 'roughnessFactor=mix(.09,mix(.34,.52,tt),cob)-.08*kc.b;',
      luz: `reflectedLight.directDiffuse+=uSolC*vec3(.62,.25,.055)*cob*(.10+.30*tt)*(.5+.5*clamp(dot(normal,solV())+.45,0.,1.));reflectedLight.indirectDiffuse+=vec3(.020,.008,.002)*cob;`,
      df: 'dfc=uDFc*(smoothstep(.35,.9,tt)*.5+pow(fz,3.)*.6+pe*(b1+b2)*.9);' }), { em: g, proj: false });
    M.crema.material.userData.p.fpars = M.crema.material.userData.p.fpars.replace('float fwc;', 'float fwc;float hhc(vec2 p){return texture2D(uOnda,p*.5+.5).x;}'); M.crema.raycast = () => { };
    M.toque = new THREE.Mesh(new THREE.CircleGeometry(RC, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ visible: false })); M.toque.position.y = YC; g.add(M.toque);
    /* Bolhas na borda e soltas */
    const bo = []; for (let i = 0; i < 420 * q.dens; i++) { const a = r() * TAU, R = i % 6 ? RC - .04 - Math.pow(r(), 2.6) * .5 : Math.sqrt(r()) * RC * .9, e = (i % 6 ? .025 : .018) + Math.pow(r(), 4) * .10; bo.push({ pos: [Math.cos(a) * (R - e), YC + (R > RC - .2 ? .03 : 0) - e * .15, Math.sin(a) * (R - e)], esc: [e, e * .8, e], rot: [0, a, 0] }); }
    M.bolX = instancia(new THREE.SphereGeometry(1, 22, 12, 0, TAU, 0, 1.75), mat({ color: '#a8621e', roughness: .05, transparent: true, depthWrite: false, envMapIntensity: 1.8, iridescence: .8, iridescenceThicknessMinimum: 150, iridescenceThicknessMaximum: 480 }, 'bolha-x', { u: U, vpars: 'uniform sampler2D uOnda;', v: `transformed.y+=texture2D(uOnda,instanceMatrix[3].xz/${(RC * 2).toFixed(3)}+.5).x/length(instanceMatrix[1].xyz);`, fim: 'float fb=pow(1.-abs(dot(normalize(vViewPosition),normal)),2.);diffuseColor.a=clamp(.16+fb*.7,0.,1.);outgoingLight=outgoingLight*.55+totalSpecular*.6;' }), bo, { em: g, proj: false, rec: false });
    /* Volume do café, para o corte */
    M.volX = malha(torno([[0, .84], [1.2, .88], [2.38, 1.3], [3.04, 2.42], [3.31, 4.0], [3.32, YC], [1.5, YC], [0, YC]], 100, 80), mat({ colorWrite: false, depthWrite: false }, 'vol', {}, THREE.MeshBasicMaterial), { em: g, proj: false, rec: false }); M.volX.raycast = () => { };
    const pl = () => new THREE.Plane(V(0, 0, -1), 0);
    criaCorte({ grupo: g, plano: pl(), malhas: [M.corpoX], tampa: mat({ color: '#d9c9ae', roughness: .8 }, 'tp-porc', { cor: 'diffuseColor.rgb*=.86+.2*vn(vWq*14.);' }), tam: 30 });
    criaCorte({ grupo: g, plano: pl(), malhas: [M.volX], soCorta: [M.crema, M.bolX], tampa: mat({ roughness: .16, clearcoat: 1 }, 'tp-cafe', { u: U, fpars: 'uniform float uDen;', cor: `float y=vWq.y;float es=.12+.55*uDen;float cr=smoothstep(${YC.toFixed(2)}-es-.10,${YC.toFixed(2)}-es+.10,y+.10*(fbm(vWq*2.)-.5));vec3 b=cel(vWq*vec3(9.));vec3 cc=mix(vec3(.34,.13,.03),vec3(.72,.42,.16),fbm(vWq*3.))*(1.-.45*smoothstep(.34,.26,b.x)*step(.35,b.z));vec3 ca=mix(vec3(.006,.002,.001),vec3(.05,.014,.004),smoothstep(1.,${YC.toFixed(2)},y));diffuseColor.rgb=mix(ca,cc,cr);`, emi: 'totalEmissiveRadiance+=diffuseColor.rgb*.10;' }), tam: 30 });
  }
  function graoCafe() {
    return superficie(30, 26, (u, v, o) => { const a = -u * TAU, t = Math.PI * v, R = Math.sin(t), x = Math.cos(a) * R, z = Math.sin(a) * R, y = -Math.cos(t); let h = z * .40; if (z > 0) { h = z * .15; const s = Math.abs(x - .10 * Math.sin(y * 2.6)); h -= .15 * Math.exp(-s * s * 90) * (1 - y * y); } o.set(x * .60, y * .86, h); }, { fechaU: true });
  }
  function mesa() {
    const mM = mat({ roughness: .5, clearcoat: .18, clearcoatRoughness: .4, envMapIntensity: .7 }, 'mesa-x', { fpars: 'float Hm(vec3 p){return fbm(p*vec3(.4,1.,6.))*.7+vn(p*vec3(2.,1.,38.))*.3;}', cor: 'vec3 pw=vec3(vWq.x*.94+vWq.z*.34,0.,vWq.z*.94-vWq.x*.34);float ta=floor(pw.z/9.);float ve=fbm(pw*vec3(.10,1.,1.5)+ta*7.+fbm(pw*.16)*1.6);diffuseColor.rgb=mix(vec3(.040,.018,.009),vec3(.20,.098,.046),ve)*(.8+.35*h11(ta));diffuseColor.rgb*=1.-.85*smoothstep(.985,.998,abs(fract(pw.z/9.)-.5)*2.);', nor: 'RELEVO(Hm,vWq,.05);', rug: 'roughnessFactor+=.3*(fbm(vWq*.7)-.45);', df: 'dfc=uDFc*.035*ve;' });
    malha(new THREE.BoxGeometry(170, 2, 120), mM, { em: macro, pos: [0, -1.35, -18], proj: false });
    const mG = mat({ roughness: .36, clearcoat: .5, clearcoatRoughness: .25 }, 'feijao', { fpars: 'float Hb(vec3 p){return fbm(p*vec3(5.,3.,5.))*.6+vn(p*22.)*.12;}', cor: 'float ve=fbm(vO*vec3(4.,2.,4.)+h31(vWq*.01));diffuseColor.rgb=mix(vec3(.045,.016,.007),vec3(.17,.070,.028),ve);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.24,.13,.06),smoothstep(.07,.0,abs(vO.x-.06*sin(vO.y*3.)))*step(.0,vO.z)*.55);', nor: 'RELEVO(Hb,vO,.05);' });
    const gs = []; for (let i = 0; i < 74; i++) { let x, z, n = 0; do { const c = i < 40; x = c ? 10.5 + (r() + r() - 1) * 6 : (r() - .5) * 44; z = c ? 3.5 + (r() + r() - 1) * 6 : (r() - .5) * 26 - 2; } while (Math.hypot(x, z) < 8.4 && n++ < 20); const cima = i < 40 && r() < .3; gs.push({ pos: [x, -.10 + (cima ? .5 : 0), z], rot: [-Math.PI / 2 + (r() < .4 ? Math.PI : 0) + (r() - .5) * .5, (r() - .5) * .5, r() * 6], esc: .92 + r() * .25 }); }
    for (const [x, z, a] of [[5.6, 2.3, .4], [5.0, 3.4, 2.1]]) gs.push({ pos: [x, .52, z], rot: [-Math.PI / 2 + .1, .1, a], esc: 1 }); instancia(graoCafe(), mG, gs, { em: macro });
    /* Colher */
    const aco = mat({ color: '#d5d3cf', metalness: 1, roughness: .16 }, 'aco-x', { rug: 'roughnessFactor+=.10*vn(vO*vec3(4.,40.,40.));' }); M.colher = new THREE.Group(); macro.add(M.colher);
    const conc = superficie(40, 30, (u, v, o) => { const s = v * 2, R = s < 1 ? s : 2 - s, a = u * TAU, pr = -.42 * (1 - R * R), x = Math.cos(a) * R * 1.15 * (1 + .14 * Math.cos(a)), z = Math.sin(a) * R * .78; o.set(x, s < 1 ? pr : pr - .045 * Math.sqrt(1 - Math.pow(R, 8)), z); }, { fechaU: true }); conc.scale(1, 1, -1); { const n = conc.index.array; for (let i = 0; i < n.length; i += 3) { const t = n[i]; n[i] = n[i + 1]; n[i + 1] = t; } conc.computeVertexNormals(); }
    malha(conc, aco, { em: M.colher }); const cb = curva([1.18, -.02, 0], [2, .38, 0], [4, .66, 0], [7, .62, 0], [9.4, .40, 0]); malha((() => { const t = tubo(cb, k => .11 + .14 * sstep(.55, .95, k) + .05 * (1 - sstep(0, .08, k)), 60, 14), p = t.attributes.position, c = V(); for (let i = 0; i < p.count; i++) { cb.getPointAt(Math.floor(i / 15) / 60, c); p.setY(i, c.y + (p.getY(i) - c.y) * .38); } t.computeVertexNormals(); return t; })(), aco, { em: M.colher });
    /* Torrões de açúcar mascavo */
    const mA = mat({ roughness: .75, clearcoat: .3 }, 'acucar', { fpars: 'float Hz(vec3 p){vec3 c=cel(p*9.);return c.z*.6-c.x;}', cor: 'diffuseColor.rgb=mix(vec3(.38,.17,.055),vec3(.66,.38,.15),cel(vO*9.).z);', nor: 'RELEVO(Hz,vO,.06);', luz: 'reflectedLight.directDiffuse+=atravessa(normal,vec3(.7,.32,.08),.3);' }); for (const [x, y, z, a] of [[-5.1, .78, 2.6, .5], [-4.5, .74, 3.7, 1.3]]) malha(new THREE.BoxGeometry(1.15, .95, 1.15, 2, 2, 2), mA, { em: macro, pos: [x, y, z], rot: [.12, a, .1] });
    /* Lâmpadas de filamento */
    M.lamp = []; const vid = mat({ color: '#ffb35a', roughness: .03, transparent: true, opacity: .14, depthWrite: false, envMapIntensity: 1.6 }, 'ampola'), soq = mat({ color: '#8a6430', metalness: 1, roughness: .35 }, 'soquete'); M.filM = guarda(new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    for (const [x, y, z] of [[-17, 17, -30], [-3, 21, -38], [13, 16.5, -33], [28, 20, -42], [-33, 20, -44]]) { const g = new THREE.Group(); malha(new THREE.LatheGeometry([[0, -3.4], [1.2, -3.2], [2.3, -2.2], [2.6, -.8], [2.1, .7], [1.1, 1.9], [.95, 2.6]].map(p => new THREE.Vector2(...p)), 30), vid, { em: g, proj: false }); malha(new THREE.CylinderGeometry(1, 1, 2, 24), soq, { em: g, pos: [0, 3.4, 0], proj: false }); malha(new THREE.CylinderGeometry(.09, .09, 40, 6), soq, { em: g, pos: [0, 24, 0], proj: false }); malha(tubo(new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => V(Math.sin(i * 1.05) * .75, i % 2 ? .9 : -1.7, Math.cos(i * 1.05) * .75))), .075, 120, 6), M.filM, { em: g, proj: false }); g.position.set(x, y, z); macro.add(g); }
    /* Fundo: janela da manhã ou salão à noite */
    const fd = guarda(new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uNo: U.uNo, uDF: G.uDF }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: LIBF + `varying vec3 d;uniform float uNo,uDF;void main(){vec3 n=normalize(d);float a=atan(n.x,-n.z);vec3 pa=mix(vec3(.085,.060,.044),vec3(.16,.12,.09),fbm(n*3.));vec2 j=vec2(a*2.1+.75,n.y*3.0-.45);vec2 f=abs(fract(j)-.5);float jan=step(.055,.5-f.x)*step(.05,.5-f.y)*step(-.95,j.x)*step(j.x,2.05)*step(0.,j.y)*step(j.y,2.);
      vec3 fo=mix(vec3(.95,.92,.62),vec3(.30,.48,.20),smoothstep(.35,.7,fbm(vec2(a*9.,n.y*9.))));vec3 man=pa*1.1+jan*(vec3(1.9,1.62,1.2)*(.6+.7*vn(vec2(a*6.,n.y*5.)))*.75+fo*.55);
      vec3 noi=pa*vec3(.30,.20,.13)+jan*vec3(.012,.022,.05);vec3 k=floor(vec3(a*7.,n.y*8.,1.));vec2 q=fract(vec2(a*7.,n.y*8.))-.5;q-=(h22(k.xy)-.5)*.5;noi+=mix(vec3(1.5,.62,.18),vec3(1.2,.35,.12),h21(k.xy+3.))*smoothstep(.17,.13,length(q))*step(.72,h21(k.xy+9.))*step(-.02,n.y)*step(n.y,.5)*.35;
      gl_FragColor=vec4(mix(man,noi,uNo)*(1.-uDF*.95),1.);}` })), s = new THREE.Mesh(new THREE.SphereGeometry(80, 48, 32), fd); s.frustumCulled = false; s.raycast = () => { }; macro.add(s);
  }
  function vapor() {
    M.vapor = new THREE.Group(); macro.add(M.vapor);
    for (let i = 0; i < 3; i++) {
      const m = guarda(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uT: G.uT, uDF: G.uDF, uDFc: G.uDFc, uSolC: G.uSolC, uFlu: U.uFlu, uSop: U.uSop, uNo: U.uNo, fs: { value: i * 7.3 } },
        vertexShader: `varying vec2 vUv;uniform float uSop;void main(){vUv=uv;vec3 c=(modelMatrix*vec4(0.,0.,0.,1.)).xyz;vec3 d=normalize(vec3(cameraPosition.x-c.x,0.,cameraPosition.z-c.z));vec3 lado=vec3(d.z,0.,-d.x);vec3 p=c+lado*position.x+vec3(0.,position.y,0.);p+=vec3(-.86,.05,.5)*uSop*uv.y*uv.y*5.;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
        fragmentShader: LIBF + `varying vec2 vUv;uniform float uT,uDF,uFlu,uSop,uNo,fs;uniform vec3 uSolC,uDFc;void main(){vec2 p=vec2((vUv.x-.5)*2.,vUv.y);float t=uT*.34;float ab=.20+p.y*.42;
          vec2 q=vec2(p.x*1.5,p.y*2.1-t);vec2 w=vec2(fbm(q*1.15+fs),fbm(q*1.15+fs+11.))-.5;w+=uSop*(vec2(fbm(q*3.+uT*.7),fbm(q*3.+9.-uT*.6))-.5)*1.3;vec2 z=q+w*(1.1+p.y*1.3);
          float x=p.x+w.x*1.5*p.y+.16*sin(p.y*4.-t*2.+fs);float env=exp(-x*x/(ab*ab)*1.5)*smoothstep(0.,.12,p.y)*smoothstep(1.,.35,p.y)*smoothstep(1.,.82,abs(p.x));
          float f=1.-abs(2.*fbm(z*vec2(1.9,.85)+fs*2.)-1.);f=pow(f,5.)*1.1+pow(1.-abs(2.*fbm(z*vec2(3.6,1.3)+fs+5.)-1.),8.)*.6;float a=clamp(env*f*(.18+uFlu*1.05)*(1.+uSop*.4),0.,.85)*.62;
          vec3 c=mix(vec3(.95,.96,1.),vec3(1.,.80,.58),uNo)*(.30+.62*uSolC.g+.16*uNo);c=mix(c,uDFc*.8,uDF);gl_FragColor=vec4(c*a,a*.72);}` })); m.name = 'vapor';
      const x = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 13), m); x.position.set((i - 1) * .75, YC + 6.35, (i - 1) * -.8); x.renderOrder = 30 + i; x.frustumCulled = false; x.raycast = () => { }; M.vapor.add(x);
    }
  }

  /* ── Micro (1 unidade = 10 µm) ── */
  /** Malha de superfície por redes (surface nets) de um campo escalar: negativo dentro. */
  function redes(n, L, f) {
    const g = new Float32Array(n * n * n), id = new Int32Array(n * n * n).fill(-1), P = [], I = [], k = (x, y, z) => x + n * (y + n * z), h = 2 * L / (n - 1);
    for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) g[k(x, y, z)] = f(-L + x * h, -L + y * h, -L + z * h);
    const E = []; for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) if (!(i & b)) E.push([i, i | b]);
    for (let z = 0; z < n - 1; z++) for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) {
      const c = []; let m = 0; for (let i = 0; i < 8; i++) { const v = g[k(x + (i & 1), y + (i >> 1 & 1), z + (i >> 2 & 1))]; c.push(v); if (v < 0) m |= 1 << i; } if (!m || m === 255) continue;
      let a = 0, b = 0, d = 0, q2 = 0; for (const [i, j] of E) if ((c[i] < 0) !== (c[j] < 0)) { const t = c[i] / (c[i] - c[j]); a += mix(i & 1, j & 1, t); b += mix(i >> 1 & 1, j >> 1 & 1, t); d += mix(i >> 2 & 1, j >> 2 & 1, t); q2++; }
      id[k(x, y, z)] = P.length / 3; P.push(-L + (x + a / q2) * h, -L + (y + b / q2) * h, -L + (z + d / q2) * h);
    }
    const quad = (a, b, c, d, inv) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; inv ? I.push(a, c, b, a, d, c) : I.push(a, b, c, a, c, d); };
    for (let z = 1; z < n - 1; z++) for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) { const s = g[k(x, y, z)] < 0; if (s !== g[k(x + 1, y, z)] < 0) quad(id[k(x, y - 1, z - 1)], id[k(x, y, z - 1)], id[k(x, y, z)], id[k(x, y - 1, z)], !s); if (s !== g[k(x, y + 1, z)] < 0) quad(id[k(x - 1, y, z - 1)], id[k(x - 1, y, z)], id[k(x, y, z)], id[k(x, y, z - 1)], !s); if (s !== g[k(x, y, z + 1)] < 0) quad(id[k(x - 1, y - 1, z)], id[k(x, y - 1, z)], id[k(x, y, z)], id[k(x - 1, y, z)], !s); }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); o.setIndex(I); o.computeVertexNormals(); return o;
  }
  function lasca(n, sem) {
    /* Bloco irregular escavado por células: a parede entre elas é o tecido do grão */
    const C = [], rr = rngOf(sem); for (let i = 0; i < 210; i++) C.push([(rr() - .5) * 60, (rr() - .5) * 60, (rr() - .5) * 60, 3.4 + rr() * 2.4]);
    for (let it = 0; it < 14; it++) for (let i = 0; i < C.length; i++) for (let j = 0; j < i; j++) { const a = C[i], b = C[j], dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2], d = Math.hypot(dx, dy, dz) || 1, m = a[3] + b[3] + .85; if (d < m) { const s = (m - d) / d * .5; a[0] += dx * s; a[1] += dy * s; a[2] += dz * s; b[0] -= dx * s; b[1] -= dy * s; b[2] -= dz * s; } }
    const pl = Array.from({ length: 9 }, () => { const v = V(rr() - .5, rr() - .5, rr() - .5).normalize(); return [v.x, v.y, v.z, 15 + rr() * 7]; });
    return redes(n, 26, (x, y, z) => { let b = -99; for (const p of pl) b = Math.max(b, p[0] * x + p[1] * y + p[2] * z - p[3]); b = Math.max(b, Math.hypot(x, y, z) - 23.5) + 2.2 * (noise(x * .16 + 9, y * .16, z * .16) - .5); if (b > 1.6) return b; let v = 99; for (const c of C) { const dx = x - c[0], dy = y - c[1], dz = z - c[2]; if (Math.abs(dx) > 8 || Math.abs(dy) > 8 || Math.abs(dz) > 8) continue; const d = Math.hypot(dx, dy, dz) - c[3]; if (d < v) v = d; } return Math.max(b, -v - .12 * noise(x * .9, y * .9, z * .9)); });
  }
  const RANK = `uniform float uGir;vec3 gira(vec3 c){float r=length(c.xz);float w=uGir*(r<70.?1.:4900./(r*r));float s=sin(w),k=cos(w);return vec3(c.x*k-c.z*s,c.y,c.x*s+c.z*k);}`;
  /* Gás dentro do líquido: passa do ângulo crítico, reflete tudo */
  const OTICA = `uniform samplerCube uCub;uniform float uN;vec3 amb(vec3 d,float l){return textureLod(uCub,vec3(-d.x,d.yz),l).rgb;}
    vec3 vN(vec3 n){return normalize((vec4(n,0.)*viewMatrix).xyz);}
    float fres(float c,float n1,float n2){float e=n1/n2;float s2=e*e*(1.-c*c);if(s2>=1.)return 1.;float ct=sqrt(1.-s2);float a=(n1*c-n2*ct)/(n1*c+n2*ct),b=(n2*c-n1*ct)/(n2*c+n1*ct);return .5*(a*a+b*b);}`;
  function caverna() {
    /* Fundo: parede de espuma com luz atravessando */
    const fd = guarda(new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uT: G.uT, uNo: U.uNo, uDF: G.uDF, uDFc: G.uDFc, uGir: U.uGir }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: LIBF + `varying vec3 d;uniform float uT,uNo,uDF,uGir;uniform vec3 uDFc;void main(){vec3 n=normalize(d);float w=uGir*.05;n.xz=mat2(cos(w),sin(w),-sin(w),cos(w))*n.xz;vec3 c=cel(n*6.5+.12*fbm(n*4.)),e=cel(n*15.+4.);float pa=smoothstep(.0,.16,c.y-c.x),p2=smoothstep(.0,.18,e.y-e.x);float lu=pow(clamp(dot(n,normalize(vec3(.35,.85,.30)))*.5+.5,0.,1.),3.2);
      vec3 a=mix(vec3(.055,.016,.004),vec3(1.05,.50,.13),lu);a*=.55+.45*pa;a+=vec3(1.,.55,.18)*(1.-pa)*lu*.55;a*=.72+.28*p2;a+=vec3(1.,.72,.38)*smoothstep(.20,.05,length(c.x-.12))*lu*.18*c.z;vec3 no=a*vec3(.42,.27,.17);
      vec3 o=mix(a,no,uNo);o=mix(o,uDFc*(1.-pa)*.12,uDF);gl_FragColor=vec4(o*.62,1.);}` })), s = new THREE.Mesh(new THREE.SphereGeometry(620, 64, 40), fd); s.frustumCulled = false; s.raycast = () => { }; micro.add(s);
    micro.fog = new THREE.FogExp2('#5a2a0c', .0021);
    /* Lascas porosas */
    const mL = mat({ roughness: .40, clearcoat: .75, clearcoatRoughness: .16 }, 'lasca', { u: U, fpars: 'float Hl(vec3 p){return fbm(p*.55)*.7+vn(p*2.4)*.16+vn(p*6.)*.05;}', cor: `float ve=fbm(vO*.28);float fo=smoothstep(12.,23.,length(vO));vec3 c=mix(vec3(.050,.016,.006),vec3(.25,.095,.030),ve*.75+.25*vn(vO*1.7));diffuseColor.rgb=c*mix(.42,1.15,fo);float ol=smoothstep(.52,.70,fbm(vO*.17+5.));`, rug: 'roughnessFactor=mix(.58,.16,ol);', nor: 'RELEVO(Hl,vO,.42);', luz: 'reflectedLight.directDiffuse+=atravessa(normal,vec3(.62,.21,.05),.8);reflectedLight.indirectDiffuse*=mix(.45,1.,fo);', df: 'dfc=uDFc*(pow(fz,1.8)*1.0+.04)+vec3(.03,.012,.0);' });
    const g1 = lasca(q.dens > .6 ? 92 : 60, 5), g2 = lasca(q.dens > .6 ? 58 : 40, 19); M.lascas = [malha(g1, mL, { em: micro, pos: [2, -7, 0], rot: [.3, .5, .2], esc: .92 }), malha(g2, mL, { em: micro, pos: [-62, -26, -44], rot: [1.2, .8, 2], esc: 1.25 }), malha(g2, mL, { em: micro, pos: [70, 10, -72], rot: [2.2, 1.8, .4], esc: 1.1 }), malha(g1, mL, { em: micro, pos: [38, -58, -20], rot: [2, 2.5, 1], esc: 1.2 })];
    const g3 = lasca(q.dens > .6 ? 26 : 20, 31), fr = []; for (let i = 0; i < 70 * q.dens; i++) { const a = r() * TAU, R = 46 + r() * 190; fr.push({ pos: [Math.cos(a) * R, (r() - .5) * 190, Math.sin(a) * R], rot: [r() * 6, r() * 6, r() * 6], esc: .06 + Math.pow(r(), 3) * .42 }); }
    const VG = 'vec3 ci=instanceMatrix[3].xyz;vec3 cg=gira(ci);transformed+=(transpose(mat3(instanceMatrix))*(cg-ci))/dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz);';
    M.frag = instancia(g3, mat({ roughness: .5, clearcoat: .4, color: '#3a1709' }, 'frag', { u: U, vpars: RANK, v: VG, cor: 'diffuseColor.rgb*=.6+.9*fbm(vO*.4);', luz: 'reflectedLight.directDiffuse+=atravessa(normal,vec3(.62,.21,.05),.6);' }), fr, { em: micro }); M.frag.frustumCulled = false;
    /* Bolhas de CO₂ empacotadas, sem invadir a lasca nem a linha de visão */
    const bs = [], ok = (x, y, z, e) => { if (Math.hypot(x - 2, y + 7, z) < 25 + e) return false; for (const l of M.lascas) if (l.position.distanceTo(p0.set(x, y, z)) < 24 * l.scale.x + e * .9) return false; for (const b of bs) { const d = Math.hypot(b[0] - x, b[1] - y, b[2] - z); if (d < (b[3] + e) * .965) return false; } return true; }, p0 = V();
    const alvoN = Math.round(560 * (.35 + .65 * q.dens)); for (let t = 0; t < 26000 && bs.length < alvoN; t++) { const pr = t / 26000, e = mix(34, 2.2, Math.pow(Math.min(1, bs.length / alvoN * 1.05), .34)) * (.75 + r() * .5), a = r() * TAU, R = 24 + Math.pow(r(), .75) * 260, y = (r() - .5) * 300, x = Math.cos(a) * R, z = Math.sin(a) * R; if (z > 0 && Math.abs(x - z * .35) < z * .34 + 14 && Math.abs(y - z * .30) < z * .28 + 12 && e > 5) continue; if (ok(x, y, z, e)) bs.push([x, y, z, e]); }
    for (const b of [[-24, 9, 4, 11], [-17, -17, 14, 6.5], [24, 13, 10, 7.5], [31, -4, 6, 9.5], [-33, -9, -3, 9], [9, 23, -6, 9], [16, -26, 12, 5], [-8, 22, 8, 4.2], [-3, -31, 9, 5.5]]) if (ok(...b)) bs.push(b);
    const VB = VG + '{vec3 cw=(modelMatrix*vec4(cg,1.)).xyz;float rb=length(instanceMatrix[0].xyz);float pt=smoothstep(rb*1.35,rb*2.3,distance(cw,cameraPosition));transformed=mix(transformed-position,transformed,pt);float os=sin(uT*(1.2+h11(ci.x))*2.+ci.z)*.012;transformed.y+=position.y*os*pt;}';
    M.mB = mat({ color: '#ffffff', roughness: .04, clearcoat: 0, envMapIntensity: 0 }, 'bolha-co2', { u: U, vpars: RANK, v: VB, fpars: OTICA + 'varying float vFog_;',
      fim: `{vec3 v=normalize(vViewPosition);float c=clamp(dot(v,normal),0.,1.);vec3 I=vN(-v),Nw=vN(normal);float F=fres(c,uN,1.);vec3 Rr=reflect(I,Nw);vec3 Tt=refract(I,Nw,uN);vec3 re=amb(Rr,1.);vec3 tr=re;if(dot(Tt,Tt)>.01){vec3 N2=normalize(Nw-2.*dot(Nw,Tt)*Tt);vec3 T2=refract(Tt,N2,1./uN);if(dot(T2,T2)<.01)T2=Tt;vec3 a1=amb(T2,.5);vec3 T3=normalize(T2+Nw*.03);tr=vec3(amb(T3,.5).r,a1.g,amb(normalize(T2-Nw*.03),.5).b);}
        vec3 co=mix(tr*vec3(1.,.94,.86),re*1.12,F);vec3 fi=filme(sqrt(max(0.,1.-(1.-c*c)/(uN*uN))),uN,260.+220.*vn(vO*2.+vWq*.03)+90.*vO.y);co+=fi*re*.32*pow(1.-c,1.4);co+=directLight.color*pow(clamp(dot(Rr,uSol),0.,1.),420.)*3.;co*=mix(1.,.55,smoothstep(.0,.22,c)*smoothstep(.62,.40,c)*.6);outgoingLight=co;}`,
      df: 'if(uDF>.5&&fz<.34)discard;dfc=uDFc*(pow(fz,3.5)*1.4);' });
    M.mB.userData.p.fpars = OTICA;
    M.bol = instancia(new THREE.IcosahedronGeometry(1, q.dens > .6 ? 9 : 6), M.mB, bs.filter(b => b[3] > 5).map(b => ({ pos: b.slice(0, 3), esc: b[3] })), { em: micro, proj: false }); M.bolp = instancia(new THREE.IcosahedronGeometry(1, 4), M.mB, bs.filter(b => b[3] <= 5).map(b => ({ pos: b.slice(0, 3), esc: b[3] })), { em: micro, proj: false });
    /* Microbolhas que sobem */
    const mb = []; for (let i = 0; i < 900 * q.dens; i++) { const a = r() * TAU, R = 12 + Math.sqrt(r()) * 150, e = .25 + Math.pow(r(), 3) * 1.3; mb.push({ pos: [Math.cos(a) * R, (r() - .5) * 200, Math.sin(a) * R], esc: e }); }
    M.mb = instancia(new THREE.IcosahedronGeometry(1, 2), mat({ color: '#ffe2b8', roughness: .08, emissive: hex('#4a2208'), envMapIntensity: 1.6 }, 'microb', { u: { ...U, uDv: M.uDv = { value: 0 } }, vpars: RANK + 'uniform float uDv;', v: 'vec3 ci=instanceMatrix[3].xyz;float eb=instanceMatrix[0].x;vec3 cg=gira(ci);cg.y=mod(cg.y+100.+uDv*(.8+eb*eb*3.5),200.)-100.;cg.xz+=vec2(sin(uT*1.1+ci.x),cos(uT*.9+ci.z))*.9;transformed+=(cg-ci)/eb;', fim: 'float fb=1.-abs(dot(normalize(vViewPosition),normal));outgoingLight=outgoingLight*mix(.45,1.15,smoothstep(.45,.85,fb));' }), mb, { em: micro, proj: false }); M.mb.frustumCulled = false;
    /* Gotas de óleo: âmbar por absorção, película iridescente */
    const ol = []; for (const o of [[-13.5, 6, 13, 3.4], [13, -15, 16, 2.6], [15, 5, 15, 1.9], [-7, -20, 15, 2.2], [5, 13.5, 13, 1.7], [22, -13, 9, 3.1], [-22, -5, 13, 2.4], [-4.5, 10, 17, 1.2], [9, -8, 19, 1.1]]) ol.push({ pos: o.slice(0, 3), esc: o[3] }); for (let i = 0; i < 150 * q.dens; i++) { const a = r() * TAU, R = 34 + r() * 120; ol.push({ pos: [Math.cos(a) * R, (r() - .5) * 130, Math.sin(a) * R], esc: .8 + Math.pow(r(), 2.5) * 5 }); }
    M.oleo = instancia(new THREE.IcosahedronGeometry(1, 6), mat({ color: '#ffffff', roughness: .05, envMapIntensity: 0 }, 'oleo', { u: U, vpars: RANK, v: VG + '{float os=.035*sin(uT*2.1+ci.x*3.);transformed+=position*vec3(-os,2.*os,-os)*.5;}', fpars: OTICA,
      fim: `{vec3 v=normalize(vViewPosition);float c=clamp(dot(v,normal),0.,1.);vec3 I=vN(-v),Nw=vN(normal);float F=max(fres(c,uN,1.47),.02+.9*pow(1.-c,5.));vec3 T=refract(I,Nw,uN/1.47);vec3 N2=-normalize(Nw-2.*dot(Nw,T)*T);vec3 T2=refract(T,N2,1.47/uN);if(dot(T2,T2)<.01)T2=reflect(T,N2);float cam=2.*abs(dot(T,Nw));vec3 tr=amb(T2,1.)*exp(-vec3(.10,.55,2.1)*cam)*1.55;vec3 Rr=reflect(I,Nw);vec3 fi=filme(sqrt(max(0.,1.-(1.-c*c)/2.16)),1.47,330.+260.*fbm(vO*1.6+uT*.06));vec3 co=mix(tr,amb(Rr,1.),F);co+=fi*(amb(Rr,2.)+.10)*(.16+.55*pow(1.-c,2.));co+=uSolC*pow(clamp(dot(Rr,uSol),0.,1.),260.)*6.;outgoingLight=co;}`,
      df: 'dfc=vec3(1.,.72,.30)*(pow(fz,2.2)*1.2+.05);' }), ol, { em: micro, proj: false }); M.oleo.frustumCulled = false;
    /* Finos em suspensão */
    const fi = []; for (let i = 0; i < 1500 * q.dens; i++) { const a = r() * TAU, R = Math.sqrt(r()) * 170; fi.push({ pos: [Math.cos(a) * R, (r() - .5) * 170, Math.sin(a) * R], esc: .10 + Math.pow(r(), 3) * .55, rot: [r() * 6, r() * 6, 0], cor: hex(r() < .5 ? '#5a2a10' : '#d08a3c') }); }
    M.fin = instancia(new THREE.IcosahedronGeometry(1, 0), mat({ roughness: .7 }, 'finos', { u: U, vpars: RANK, v: VG + 'transformed+=vec3(sin(uT*.4+ci.z),sin(uT*.31+ci.x),cos(uT*.36+ci.y))*1.2/length(instanceMatrix[0].xyz);' }), fi, { em: micro, proj: false }); M.fin.frustumCulled = false;
    criaCorte({ grupo: micro, plano: new THREE.Plane(V(0, 0, -1), 0), malhas: [M.lascas[0]], tampa: mat({ roughness: .4, clearcoat: .5 }, 'tp-lasca', { cor: 'diffuseColor.rgb=mix(vec3(.30,.13,.045),vec3(.62,.34,.14),fbm(vWq*.8));', emi: 'totalEmissiveRadiance+=diffuseColor.rgb*.16;' }), tam: 70 });
    /* Captura do ambiente para as bolhas */
    cubo = guarda(new THREE.WebGLCubeRenderTarget(q.tex >= 2048 ? 512 : 256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })); cuboCam = new THREE.CubeCamera(1, 1100, cubo); cuboCam.position.set(-4, 14, 34); micro.add(cuboCam); U.uCub.value = cubo.texture;
  }
  function captura() { const es = [M.bol, M.bolp, M.oleo]; const v = es.map(e => e.visible); es.forEach(e => e.visible = false); const df = G.uDF.value; G.uDF.value = 0; cuboCam.update(renderer, micro); G.uDF.value = df; es.forEach((e, i) => e.visible = v[i]); }

  const p = V(), _c = new THREE.Color(), _q = new THREE.Quaternion(), _b = new THREE.Color(), rest = { pos: V(-1.6, .92, 5.35), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(.06, .10, .03)) }, mex = { q: new THREE.Quaternion() };
  const W = {
    macro, micro, pontos: null, grade: { expo: 1, brilho: .15, sat: 1.2, con: .42 }, brilhoLim: 1.5,
    async init() {
      G.uDFc.value.set('#ffcf8a');
      await ctx.passo(.05, 'Aquecendo a xícara');
      envs = [ambiente({ topo: '#5d5248', meio: '#5a4836', base: '#170d07', paineis: [{ cor: '#ffe6bd', i: 26, pos: [-12, 8, -8], tam: [6, 7] }, { cor: '#fff3df', i: 5, pos: [-4, 9, -12], tam: [7, 8] }, { cor: '#cfe0ff', i: 1.8, pos: [12, 8, 6], tam: [8, 9] }, { cor: '#1a0f08', i: 1, pos: [-11.7, 8, -7.8], tam: [.6, 7.2] }] }),
        ambiente({ topo: '#140b06', meio: '#1d1009', base: '#070403', paineis: [{ cor: '#ffb870', i: 45, pos: [-7, 9, -11], tam: [1.1, 1.1], disco: true }, { cor: '#ffb870', i: 45, pos: [0, 11, -11], tam: [1.1, 1.1], disco: true }, { cor: '#ffb870', i: 45, pos: [7, 9, -10], tam: [1.1, 1.1], disco: true }, { cor: '#ff8a3a', i: 10, pos: [11, 9, 7], tam: [3, 3], disco: true }, { cor: '#3a4a6a', i: 1.2, pos: [-13, 6, 5], tam: [6, 8] }] })];
      ondas = new Ondas({ nx: 160, ny: 160, lx: RC * 2, ly: RC * 2, c: 11, atrito: 1.5, mascara: 'float M(vec2 p){return step(length(p-.5),.497);}' }); U.uOnda.value = ondas.a.texture;
      await ctx.passo(.14, 'Extraindo a crema'); assaCrema(); criaDes(); xicara();
      await ctx.passo(.32, 'Pondo a mesa'); mesa(); vapor();
      await ctx.passo(.45, 'Moendo o grão'); caverna();
      sol = new THREE.DirectionalLight('#ffd9a0', 4); sol.position.set(-24, 14, -15); sol.castShadow = true; sol.shadow.mapSize.set(q.sombra, q.sombra); Object.assign(sol.shadow.camera, { left: -15, right: 15, top: 13, bottom: -13, near: 2, far: 70 }); sol.shadow.bias = -.0005; sol.shadow.normalBias = .02; sol.shadow.radius = 4; macro.add(sol);
      M.pend = new THREE.SpotLight('#ffb673', 0, 0, .75, .8, 2); M.pend.position.set(10, 23, 8); macro.add(M.pend, M.pend.target); M.pend2 = new THREE.PointLight('#ffab62', 0, 0, 2); M.pend2.position.set(-13, 15, -14); macro.add(M.pend2);
      solU = new THREE.DirectionalLight('#ffd49a', 4); solU.position.set(60, 145, 52); solU.castShadow = true; solU.shadow.mapSize.set(q.sombra, q.sombra); Object.assign(solU.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 10, far: 320 }); solU.shadow.bias = -.0008; solU.shadow.normalBias = .15; micro.add(solU);
      M.hemi = [new THREE.HemisphereLight('#ffe9cc', '#2a160a', .4), new THREE.HemisphereLight('#ffbe73', '#35160a', 1)]; macro.add(M.hemi[0]); micro.add(M.hemi[1]);
      const X = (x, y, z) => () => p.set(x, y, z);
      W.pontos = {
        macro: [
          { nome: 'Crema tigrada', selo: 'real', sub: 'Espuma com óleos', pos: X(.9, YC + .02, .9), texto: 'As listras escuras vêm de partículas finas carregadas pela espuma no fim da extração.' },
          { nome: 'Vapor', selo: 'ilustrativo', sub: 'Gotículas de água', pos: X(-.4, 6.9, 0), texto: 'O vapor em si é invisível. O que se vê são gotículas que condensam no ar mais frio.' },
          { nome: 'Porcelana', selo: 'real', sub: 'Parede espessa', pos: X(3.05, 3.4, 2.05), texto: 'A parede grossa guarda calor e desacelera o esfriamento.' },
          { nome: 'Grão torrado', selo: 'real', sub: 'Brilho de óleo', pos: X(9.6, .4, 4.2), texto: 'Na torra, o gás abre poros e o óleo sobe à superfície.' }],
        micro: [
          { nome: 'Lasca porosa', selo: 'real', sub: 'Parede celular torrada', pos: X(5, 6, 15), texto: 'Cada cavidade foi uma célula do grão. Use o corte óptico para ver a rede por dentro.' },
          { nome: 'Bolha de CO₂', selo: 'real', sub: 'Gás no líquido', pos: X(-24, 14, 12), texto: 'O anel brilhante é reflexão total: ali a luz bate além do ângulo crítico. Mude o índice do líquido e o anel se desloca.' },
          { nome: 'Gota de óleo', selo: 'ilustrativo', sub: 'Película iridescente', pos: X(-13.5, 6, 16.4), texto: 'Óleos levam boa parte do aroma. O brilho colorido foi realçado.' },
          { nome: 'Finos em suspensão', selo: 'real', sub: 'Pó do grão', pos: X(17, -19, 16), texto: 'Pedaços menores que dez micrômetros, que dão corpo à bebida.' }]
      };
    },
    vista(s, realm, o) {
      if (realm === 'macro') { const t = sstep(.04, .4, s), c = sstep(0, 1, est.corteV) * (1 - t); o.alvo.set(mix(.7, .9, t), mix(3.6, YC, t) - c * .9, mix(0, .9, t)); o.az = mix(.42, .20, t) - c * .32; o.el = mix(.60, .86, t) - c * .40; }
      else { const t = sstep(.5, 1, s), c = sstep(0, 1, est.corteV); o.alvo.set(mix(0, 3, t), mix(-2, -2, t), mix(0, 8, t) * (1 - c)); o.az = mix(.35, .30, t) - c * .2; o.el = mix(.42, .30, t) - c * .1; }
    },
    limita(c, realm) { if (realm === 'macro') { const R = Math.hypot(c.x, c.z); c.y = Math.max(c.y, R < 3.4 ? YC + .06 : .6); } },
    onScaleChange() { },
    onAction(id, v) {
      if (id === 'soprar') { sopro.v += 5.2; for (let i = 0; i < 3; i++) ondas.gota(.62 + Math.random() * .12, .38 + Math.random() * .1, .05, -.07); giroMicro += .15; }
      else if (id === 'mexer') { colher = 3.1; } else if (id === 'crema') U.uDen.value = v; else if (id === 'vapor') U.uFlu.value = v; else if (id === 'n') U.uN.value = v;
      else if (id === 'poros') { for (const e of [M.bol, M.bolp, M.mb, M.oleo, M.fin, M.frag]) e.visible = !v; }
    },
    tocar(raio, realm) { if (realm === 'macro') { const h = raio.intersectObject(M.toque)[0]; if (h) ondas.gota(h.uv.x, 1 - h.uv.y, .03, -.16); else sopro.v += 1.6; } else giroMicro += .5; },
    setAtmosphere(m, ja) { if (ja) est.atmV = m; },
    update(dt, t) {
      const a = est.atmV, da = sstep(0, 1, a), le = Math.abs(1 - 2 * a) * .8 + .2, df = 1 - est.df * .85; for (const c of [macro, micro]) c.environment = envs[a > .5 ? 1 : 0]; macro.environmentIntensity = le * (a > .5 ? .55 : .72) * df; micro.environmentIntensity = le * .9 * df;
      sol.intensity = mix(5.4, .12, da) * df; sol.color.set('#ffd49a').lerp(_b.set('#7088b8'), da); M.pend.intensity = 1050 * da * df; M.pend2.intensity = 300 * da * df; M.filM.color.set('#ff9a3c').multiplyScalar(mix(.35, 26, da)); M.hemi[0].intensity = mix(.42, .16, da) * df;
      solU.intensity = mix(5.2, 2.7, da) * df; solU.color.set('#ffd9a6').lerp(_b.set('#ff9a4a'), da); M.hemi[1].intensity = mix(1.5, .8, da) * df; micro.fog.color.set('#6a3410').lerp(_b.set('#260f05'), da).multiplyScalar(1 - est.df * .95); micro.fog.density = mix(.0024, .0016, est.df);
      G.uSol.value.copy(est.s < .5 ? sol.position : solU.position).normalize(); if (est.s < .5) G.uSolC.value.copy(sol.color).multiplyScalar(sol.intensity * .22).add(_c.set('#ff9a45').multiplyScalar(da * .22 * df)); else G.uSolC.value.copy(solU.color).multiplyScalar(solU.intensity * .24); U.uNo.value = da;
      if (est.s > .44 && Math.abs(capV - a) > (a === est.atm ? .001 : .2)) { capV = a; captura(); } else if (capV < -1) { capV = a; captura(); }
      sopro.passo(dt); U.uSop.value = Math.max(0, sopro.x);
      if (dt > 0) {
        colher = Math.max(0, colher - dt); const forca = .35 + est.v.vortice * 2.1; if (colher > .5 && colher < 2.7) { giro += (forca - giro) * (1 - Math.exp(-dt * 2.6)); if (Math.random() < dt * 14) ondas.gota(.5 + Math.cos(angC) * .27, .5 + Math.sin(angC) * .27, .05, -.028); } else giro *= Math.exp(-dt * .62);
        if (giro < .004) giro = 0; giroMicro += giro * dt * .34; deriva += dt * (1 + giro); ondas.passo(dt); passoDes(dt); renderer.setRenderTarget(null);
      }
      U.uGir.value = giroMicro; M.uDv.value = deriva * 2.2; M.lascas[0].rotation.y = .5 + .10 * Math.sin(t * .12) + giroMicro * .18; M.lascas[0].position.y = -7 + .7 * Math.sin(t * .35);
      /* Colher: sai do pires, gira, volta */
      const k = sstep(0, .5, colher) * (1 - sstep(2.7, 3.1, colher)); angC -= dt * (1.5 + giro * 2.4) * k; p.set(Math.cos(angC) * 1.75, YC - .55, Math.sin(angC) * 1.75); mex.q.setFromEuler(new THREE.Euler(0, 1.6, 1.12, 'YXZ')); M.colher.position.lerpVectors(rest.pos, p, k); M.colher.position.y += Math.sin(k * Math.PI) * 5.2; M.colher.quaternion.slerpQuaternions(rest.q, mex.q, k); W.grade.expo = mix(1, 1.08, da);
    },
    reinicia() { zeraDes(); giro = giroMicro = colher = 0; sopro.x = sopro.v = 0; },
    dispose() { }
  };
  return W;
}
