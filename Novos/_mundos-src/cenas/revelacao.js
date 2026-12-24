/* ───────────── Mundo 2: papel fotográfico na bandeja de revelação ───────────── */
const META = {
  retrato: 1.9,
  titulo: 'Bandeja de Revelação', selo: 'ilustrativo', sub: 'Reação prata-gelatina', cor: hex('#ff8f70'),
  texto: { macro: 'A imagem já está no papel, invisível. O revelador transforma em prata só os cristais que receberam luz.', micro: 'Cristais de haleto entre as fibras. Os expostos viram novelos de prata metálica; os outros seguem claros.' },
  escala: [[0, .15], [.5, 2e-3], [.8, 5e-5], [1, 1e-5]], k: [[0, 1.9], [.5, 1.05], [.8, 9], [1, 11]], un: { macro: 1e-2, micro: 1e-5 }, longe: { macro: 260, micro: 1500 }, micro: .8, abertura: .36,
  lim: { macro: [.22, 1.42, 0], micro: [.2, 1.42, 0] }, regua: [.15, 1e-2, 2e-3, 5e-4, 1e-4, 5e-5, 1e-5],
  acoes: [
    { id: 'agitar', rot: 'Agitar bandeja', curto: 'Agitar', ic: '<path d="M3 13l17-5 1 3-17 5zM6 17l1 2 12-3.500-.3-2M4 8l2-3M8 7l1.500-3M18 20l3-2"/>' },
    { id: 'inspecao', rot: 'Luz de inspeção', curto: 'Inspeção', segura: true, ic: '<path d="M12 4 5 9l5 5 6-7zM9 13l-2 4 3 3h6M4 20h14M15 11l3 3M12.500 13.500l1 4M17.500 8.500h3.500"/>' },
    { id: 'luz', rot: 'Vermelha / dia', curto: 'Luz', alterna: true, atm: ['Luz vermelha de segurança', 'Luz do dia'], ic: '<circle cx="9" cy="9" r="4"/><path d="M9 2v1.500M2 9h1.500M4 4l1 1M14 4l-1 1M4 14l1-1M20 6 6 21M15 14h6l-1.500 4h-3zM16.500 20.500h3"/>' }
  ],
  campos: [
    { id: 'agita', rot: 'Agitação do líquido', min: 0, max: 1, val: .4, fmt: v => Math.round(v * 100) + '%' },
    { id: 'tempo', rot: 'Tempo de revelação', min: 0, max: 120, val: 46, passo: 'any', fmt: v => Math.round(v) + ' s' },
    { id: 'contraste', rot: 'Contraste químico', min: 0, max: 1, val: .62, fmt: v => Math.round(v * 100) + '%' }
  ],
  extras: [{ id: 'graos', rot: 'Visualizar grãos de prata', val: false, only: 'macro membrane' }, { id: 'gel', rot: 'Gelatina molhada', val: true, only: 'micro' }],
  nota: 'Ondas rasas e reação-difusão calculadas na GPU.',
  limites: ['A imagem surge por um modelo de reação-difusão: densidade de prata, revelador disponível e reposição pela agitação. As constantes foram escolhidas para caber em dois minutos.', 'As ondas resolvem as equações linearizadas de águas rasas; respingos e quebra não são simulados.', 'Cristais reais têm perto de um micrômetro. Aqui estão ampliados cerca de quinze vezes em relação às fibras.', 'Abrir a luz do dia velaria um papel real antes da fixação. Na cena, ela serve só para ver a escala tonal.']
};

function criaMundo(ctx) {
  const macro = ctx.cena(0), micro = ctx.cena(1), q = ctx.q, r = rngOf(23), M = {};
  const A = 16, B = 12.4, NIV = 2.15, PW = 23, PH = 17.25, inclX = new Mola(5.4, .16), inclZ = new Mola(4.8, .16), inspe = new Mola(14, 1), carr = new THREE.Group();
  const U = { uOnda: { value: null }, uRev: { value: null }, uFoto: { value: null }, uCaus: { value: 1 }, uGr: { value: 0 }, uD: { value: 0 }, uGama: { value: 1 }, uLan: { value: 0 } };
  let ondas, rev, tRev = 0, envs, luz, luzU, spot, spotU, fase = 0, agito = 0, segura = false, pulso = 0;

  /* Ponto do contorno retangular arredondado */
  function borda(u, a, b, rc, o) {
    rc = Math.min(rc, a, b); const lx = 2 * (a - rc), lz = 2 * (b - rc), arc = Math.PI / 2 * rc, P = 2 * lx + 2 * lz + 4 * arc; let s = (((u % 1) + 1) % 1) * P;
    const seg = [[lx, -1], [arc, 0], [lz, -1], [arc, 1], [lx, -1], [arc, 2], [lz, -1], [arc, 3]]; let i = 0; while (i < 7 && s > seg[i][0]) { s -= seg[i][0]; i++; }
    if (i === 0) return o.set(-a + rc + s, 0, b); if (i === 2) return o.set(a, 0, b - rc - s); if (i === 4) return o.set(a - rc - s, 0, -b); if (i === 6) return o.set(-a, 0, -b + rc + s);
    const k = seg[i][1], c = [[a - rc, b - rc, Math.PI / 2], [a - rc, -b + rc, 0], [-a + rc, -b + rc, -Math.PI / 2], [-a + rc, b - rc, Math.PI]][k], an = c[2] - s / rc; return o.set(c[0] + Math.cos(an) * rc, 0, c[1] + Math.sin(an) * rc);
  }
  const perfil = (pts, nu, nv, fator) => superficie(nu, nv, (u, v, o) => { const f = v * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), t = f - i, p = pts[i], n = pts[i + 1], off = mix(p[0], n[0], t), y = mix(p[1], n[1], t), e = mix(p[2] ?? 1, n[2] ?? 1, t); borda(u, A + off, B + off, Math.max(.4, 2.6 + off), o); o.x *= e; o.z *= e; o.y = y; }, { fechaU: true });

  function assaFoto() {
    const arv = telaCanvas(2048, 1536, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const pinheiro = (x, y, H, tom) => {
        g.strokeStyle = `rgba(${tom},${tom},${tom},1)`; g.lineWidth = Math.max(1.5, H * .012); g.beginPath(); g.moveTo(x, y); g.lineTo(x + H * .008, y - H); g.stroke();
        const n = Math.round(H / 5.5); for (let i = 1; i < n; i++) { const t = i / n, yy = y - H * (1 - t * .93), L = H * .23 * Math.pow(t, .75) * (.55 + r() * .6); for (const l of [-1, 1]) { if (r() < .1) continue; const c = tom * (.7 + r() * .8) + (l < 0 ? 13 : 0); g.strokeStyle = `rgba(${c},${c},${c},.95)`; const qd = L * (.16 + r() * .16); const m = Math.round(4 + L / 4); g.lineWidth = 1.5; for (let k = 0; k <= m; k++) { const s = k / m, bx = x + l * L * s, by = yy + qd * s * s - L * .07 * Math.sin(s * 3); g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + l * (3 + r() * 5) * H / 420, by + (4 + r() * 11) * H / 420); g.stroke(); if (k < m) { g.beginPath(); g.moveTo(bx, by); g.lineTo(x + l * L * (k + 1) / m, yy + qd * (k + 1) * (k + 1) / m / m - L * .07 * Math.sin((k + 1) / m * 3)); g.stroke(); } } } }
      };
      const lista = []; for (let i = 0; i < 46; i++) { const x = Math.pow(r(), 1.5) * w * .62; lista.push([x, h * (.60 + .05 * noise(x * .01) + r() * .05), 90 + r() * 130 * (1 - x / w), 34]); }
      for (const [x, H] of [[60, 560], [150, 470], [235, 640], [330, 520], [420, 585], [505, 430], [590, 360], [20, 480], [700, 300], [1930, 520], [2010, 610], [1840, 350]]) lista.push([x, h * (.70 + r() * .06), H * 1.02, 12]);
      lista.sort((a, b) => b[3] - a[3] || a[2] - b[2]); for (const p of lista) pinheiro(...p);
      /* margem com capim */
      for (let i = 0; i < 26000; i++) { const x = r() * w, base = h * (.70 + .17 * sstep(.0, .62, x / w) - .16 * sstep(.72, 1, x / w)), y = base + Math.pow(r(), .8) * (h - base) * 1.05, c = 10 + r() * 46 * (y / h), L = 5 + r() * 20 * (y / h); g.strokeStyle = `rgba(${c},${c},${c},.9)`; g.lineWidth = 1.2 + r(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 10, y - L); g.stroke(); }
    });
    U.uFoto.value = assar(2048, 1536, `uniform sampler2D arv;
      float cume(float x,float f,float s){float a=.5,y=0.;for(int i=0;i<7+min(0,int(gl_FragCoord.x));i++){y+=a*(1.-abs(2.*vn(vec2(x*f+s,s))-1.));f*=2.05;a*=.48;}return y;}
      float ceu(vec2 p){float n=fbm(vec2(p.x*2.2,p.y*5.)+vec2(fbm(p*3.)*1.5,0.));return mix(.62,.80,p.y)+.22*(smoothstep(.35,.75,n)-.4)-.10*smoothstep(.75,1.,p.y);}
      float terra(vec2 p){float t=ceu(p);
        float h1=.50+.30*cume(p.x,1.5,3.1)*(.55+.45*sin(p.x*2.6+.2));if(p.y<h1){float d=(h1-p.y);float s=fbm(vec2(p.x*22.+p.y*16.,p.y*34.));float l=cume(p.x+p.y*.55,5.,9.);t=mix(.50,.30,smoothstep(.35,.75,l))+.34*smoothstep(.56,.70,s)*smoothstep(.0,.05,d)*smoothstep(.22,.06,d);t=mix(t,.74,smoothstep(.04,.24,d));}
        float h2=.43+.17*cume(p.x*1.1,2.1,17.);if(p.y<h2){float d=h2-p.y;float s=fbm(p*vec2(30.,22.));t=mix(.24+.22*s,.72,smoothstep(.0,.13,d+.05*fbm(p*7.)));}
        float x=p.x;float h3=.375+.05*vn(vec2(x*5.,2.));float hh=h3;for(int i=0;i<3+min(0,int(gl_FragCoord.x));i++){float fr=62.+float(i)*31.,c=floor(x*fr+float(i)*.37),f=fract(x*fr+float(i)*.37)-.5+(h11(c+9.)-.5)*.3;float al=.016+.040*h11(c+float(i)*17.);float d=max(0.,1.-abs(f)*(2.6+h11(c)*1.4));hh=max(hh,h3+al*pow(d,1.35)*(.86+.28*vn(vec2(x*900.,p.y*420.))));}if(p.y<hh)t=mix(.13,.30,vn(p*180.))+.20*smoothstep(.03,.0,p.y-.36);
        return t;}
      void main(){vec2 p=vUv;float lago=.355;float t;if(p.y>lago)t=terra(p);else{float d=(lago-p.y)/lago;float o=(fbm(vec2(p.x*5.,d*60./(1.+d*5.)))-.5)*.05*(.3+d);vec2 q=vec2(p.x+o*.4,lago+(lago-p.y)*1.25+o);t=terra(q)*.86-.05;t=mix(t,.80,.55*smoothstep(.60,.72,vn(vec2(p.x*7.,d*95./(1.+d*4.)))));t+=.12*smoothstep(.012,.0,abs(p.y-lago));}
        float nev=smoothstep(.10,.0,abs(p.y-.40-.02*sin(p.x*9.)))*fbm(vec2(p.x*4.,p.y*18.)+3.);t=mix(t,.80,nev*.95);
        vec4 a=texture2D(arv,vUv);t=mix(t,a.r*1.25+.02,a.a);t=clamp(t,.02,.96);gl_FragColor=vec4(vec3(t),1.);}`, { u: { arv: { value: arv } }, rep: false });
  }

  /* Reação-difusão: r densidade de prata, g revelador disponível, b agitação acumulada */
  function criaRevelacao() {
    const w = q.tex >= 2048 ? 1024 : 640, h = Math.round(w * .75), o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    rev = { a: guarda(RT(w, h, o)), b: guarda(RT(w, h, o)), t: 0, acum: 0 };
    rev.m = guarda(tela(`uniform sampler2D t,foto,onda;uniform float dt,gama,ag;uniform vec2 px;
      void main(){vec4 c=texture2D(t,vUv);vec4 s=texture2D(t,vUv+vec2(px.x,0.))+texture2D(t,vUv-vec2(px.x,0.))+texture2D(t,vUv+vec2(0.,px.y))+texture2D(t,vUv-vec2(0.,px.y));
        vec2 e=(vUv-.5)*1.12+.5;float dentro=step(0.,e.x)*step(e.x,1.)*step(0.,e.y)*step(e.y,1.);float alvo=(1.-texture2D(foto,e).r)*dentro;alvo=pow(alvo,gama);
        float mov=clamp(texture2D(onda,vUv*.72+.14).a+ag*.35,0.,1.);float man=.55+.9*fbm(vUv*vec2(5.,4.)+3.);
        float taxa=.105*man*(.55+.75*mov)*c.g*(.10+c.r*1.9+alvo*.35);float dd=max(0.,alvo*1.04-c.r)*taxa*dt;c.r+=min(dd,alvo*.2+.002);
        c.g+=(s.g-4.*c.g)*min(.2,.16*dt)-dd*1.5+(1.-c.g)*(.035+.22*mov)*dt;c.g=clamp(c.g,0.,1.);gl_FragColor=c;}`, { t: { value: null }, foto: U.uFoto, onda: U.uOnda, dt: { value: 0 }, gama: U.uGama, ag: { value: 0 }, px: { value: new THREE.Vector2(1 / w, 1 / h) } }));
    zeraRev();
  }
  function zeraRev() { for (const x of [rev.a, rev.b]) { renderer.setRenderTarget(x); renderer.setClearColor(0x00ff00, 0); renderer.clear(); } renderer.setRenderTarget(null); renderer.setClearColor(0, 1); tRev = 0; U.uRev.value = rev.a.texture; }
  function passoRev(dt) { const u = rev.m.uniforms; u.t.value = rev.a.texture; u.dt.value = dt; u.ag.value = est.v.agita ?? .4; passe(rev.m, rev.b); [rev.a, rev.b] = [rev.b, rev.a]; U.uRev.value = rev.a.texture; tRev += dt; }
  function vaiTempo(t) { if (t < tRev - .01) zeraRev(); while (tRev < t - .01) passoRev(Math.min(1, t - tRev)); renderer.setRenderTarget(null); }

  /* 0 na parede, 1 a partir de 8 mm para dentro: a máscara das ondas é em degraus e desenhava um pente nos cantos */
  const DENTRO = `float dentro(vec2 p){vec2 q=abs((p-.5)*vec2(${(A * 2).toFixed(1)},${(B * 2).toFixed(1)}))-vec2(${(A - 2.62).toFixed(2)},${(B - 2.62).toFixed(2)});return smoothstep(0.,.8,2.5-length(max(q,0.))-min(max(q.x,q.y),0.));}`;
  const CAUS = DENTRO + `uniform sampler2D uOnda;uniform float uCaus;
    float hh(vec2 p){return texture2D(uOnda,p).x;}
    float caustica(vec2 xz){vec2 p=xz/vec2(${(A * 2).toFixed(1)},${(B * 2).toFixed(1)})+.5;vec2 e=vec2(1./200.,1./155.)*1.6;float c=hh(p);float l=hh(p+vec2(e.x,0.))+hh(p-vec2(e.x,0.))+hh(p+vec2(0.,e.y))+hh(p-vec2(0.,e.y))-4.*c;
      float fi=0.;vec2 w=xz*.42+vec2(uT*.10,-uT*.07);float a=vn(w+vn(w*1.7+uT*.16)*1.6),b=vn(w*1.9-uT*.12+a*2.);fi=pow(1.-abs(2.*a-1.),7.)*.8+pow(1.-abs(2.*b-1.),9.)*.55;
      return clamp(.62+uCaus*(-l*26.*dentro(p)+fi*.85),.18,4.5);}`;
  const SUB = `if(vO.y<${NIV.toFixed(2)}){float ca=caustica(vO.xz);reflectedLight.directDiffuse*=ca;reflectedLight.directSpecular*=.2;reflectedLight.indirectDiffuse*=.8+.2*ca;}`;

  function bandeja() {
    carr.rotation.y = -.46; macro.add(carr); M.bandeja = new THREE.Group(); carr.add(M.bandeja);
    const pts = [[-4, -.42, 0], [-4, -.42, .5], [-1.4, -.42], [-.4, -.42], [.02, -.1], [.25, 1], [.7, 4.3], [.86, 4.75], [1.75, 4.86], [2.12, 4.62], [2.2, 4.72], [1.9, 5.06], [1.1, 5.16], [.55, 5.05], [.34, 4.72], [.0, 2.4], [-.22, .8], [-.55, .22], [-1.1, .02], [-2, 0], [-3, 0, .7], [-4, 0, 0]];
    const mT = mat({ color: '#d9cbb8', roughness: .34, clearcoat: .35, clearcoatRoughness: .3 }, 'bandeja', { u: U, fpars: CAUS + `float Ht(vec3 p){float d=length(max(abs(p.xz)-vec2(11.,7.6),0.));float nerv=smoothstep(.35,.0,abs(fract(p.x/2.2)-.5)*2.2-.12)*step(p.y,.3)*smoothstep(3.,1.,d);return nerv*.13+fbm(p*3.)*.012+vn(p*24.)*.0025;}`,
      cor: `float ri=smoothstep(.62,.72,vn(vO.xz*vec2(3.,.4)+vO.y*3.));diffuseColor.rgb*=.90+.14*fbm(vO*.8);float man=smoothstep(.50,.78,fbm(vO*vec3(.35,.8,.35)+4.));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.27,.13),man*.30*smoothstep(3.4,1.6,vO.y));diffuseColor.rgb*=1.-.22*exp(-pow((vO.y-${NIV})*3.,2.));diffuseColor.rgb*=1.-.05*ri;`,
      nor: 'RELEVO(Ht,vO,1.);', rug: 'roughnessFactor+=.22*(fbm(vO*2.)-.4);', luz: SUB + 'reflectedLight.directDiffuse+=atravessa(normal,diffuseColor.rgb*vec3(1.,.75,.6),.12);' });
    M.tray = malha(perfil(pts, 220, 126), mT, { em: M.bandeja });
    /* Papel fotográfico: lâmina fechada com leve ondulação */
    const g = superficie(120, 60, (u, v, o) => { const c = v < .5 ? 1 : -1, t = v < .5 ? v * 2 : 2 - v * 2, x = u - .5, z = t - .5; const alt = 1.02 + .5 * Math.pow(Math.abs(x * 2), 3) * Math.pow(Math.abs(z * 2), 2) + .12 * Math.sin(x * 5 + 1) * Math.cos(z * 4) + .18 * x; o.set(x * PW, alt + c * .02, z * PH); }); { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / PW + .5, .5 - p.getZ(i) / PH); g.computeVertexNormals(); }
    M.papel = malha(g, mat({ color: '#efe9dc', roughness: .32, side: THREE.DoubleSide }, 'papel', { u: U, fpars: CAUS + `uniform sampler2D uRev;uniform float uGr;float Hf(vec2 p){return fbm(p*vec2(150.,115.));}`,
      cor: `float D=texture2D(uRev,vUq).r;vec2 mm=vUq*vec2(${(PW * 10).toFixed(1)},${(PH * 10).toFixed(1)});float fw=max(fwidth(mm.x),fwidth(mm.y));float gm=mix(1.6,7.,smoothstep(.4,.03,fw));vec2 gp=mm*gm;float g1=h21(floor(gp)),g2=h21(floor(gp*.5+7.));float gr=clamp((vn(gp*1.3)*.7+vn(gp*2.9+g2*.01)*.3-.5)*1.45+.5,0.,1.);
        float amp=mix(.12,.95,max(uGr,smoothstep(.12,.02,fw)));float De=D*(1.-amp*.5)+D*amp*smoothstep(1.-D*1.05,1.2-D*.9,gr)*1.5;float refl=pow(10.,-1.85*De);diffuseColor.rgb*=mix(refl,refl,1.);diffuseColor.rgb*=.94+.08*vn(vUq*vec2(300.,230.));if(uGr>.01){vec3 c=cel(mm*2.1);float gg=smoothstep(.42,.25,c.x)*step(1.-D*1.15,c.z);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.9)*mix(1.,.05,gg),uGr*.85);}`,
      nor: 'RELEVO(Hf,vUq,.010);', luz: `{float ca=caustica(vO.xz);reflectedLight.directDiffuse*=mix(1.,ca,.8);reflectedLight.directSpecular*=.25;reflectedLight.indirectDiffuse*=.85+.15*ca;}`, df: 'dfc=uDFc*D*.9+vec3(.03,.012,.01);' }), { em: M.bandeja, rot: [0, .07, 0], pos: [.4, 0, .2] });
    /* Líquido */
    const gL = superficie(200, 60, (u, v, o) => { const e = 1 - Math.pow(1 - v, 1.5), a = A - .12, b = B - .12; borda(u, a * Math.max(.001, e), b * Math.max(.001, e), 2.5 * Math.max(.001, e), o); const d = (1 - e) * b; o.y = NIV + .15 * Math.exp(-d * 3.2); }, { fechaU: true }); { const p = gL.attributes.position, uv = gL.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (2 * A) + .5, p.getZ(i) / (2 * B) + .5); }
    M.liq = malha(gL, mat({ color: '#ffffff', roughness: .015, transmission: 1, ior: 1.345, thickness: 1.5, attenuationColor: hex('#e0a45c'), attenuationDistance: 7, dispersion: .6, envMapIntensity: 1, side: THREE.FrontSide }, 'liquido', { u: U, vpars: DENTRO + 'uniform sampler2D uOnda;', v: 'transformed.y+=texture2D(uOnda,uv).x*dentro(uv);', fpars: CAUS + 'float Hw(vec2 p){vec2 q=p*vec2(32.,25.);return vn(q*.55+uT*.22)*.05+vn(q*1.5-uT*.35)*.012+vn(q*3.7+uT*.5)*.0025;}',
      nor: `{vec2 e=vec2(1./200.,1./155.);vec2 gx=vec2(hh(vUq+vec2(e.x,0.))-hh(vUq-vec2(e.x,0.)),hh(vUq+vec2(0.,e.y))-hh(vUq-vec2(0.,e.y)))/(2.*e*vec2(${(A * 2).toFixed(1)},${(B * 2).toFixed(1)}));gx*=dentro(vUq);float w0=Hw(vUq);gx+=vec2(Hw(vUq+vec2(.002,0.))-w0,Hw(vUq+vec2(0.,.002))-w0)/(.002*vec2(${(A * 2).toFixed(1)},${(B * 2).toFixed(1)}))*(.35+.9*uCaus);
        vec3 nl=normalize(vec3(-gx.x,1.,-gx.y));vec3 nw=(viewMatrix*vec4(mat3(cos(-.46),0.,-sin(-.46),0.,1.,0.,sin(-.46),0.,cos(-.46))*nl,0.)).xyz;normal=normalize(mix(normal,normalize(nw),smoothstep(.0,.03,min(min(vUq.x,1.-vUq.x),min(vUq.y,1.-vUq.y)))));}`,
      df: 'dfc=outgoingLight*.35+uDFc*pow(fz,4.);' }), { em: M.bandeja, proj: false });
    M.liq.raycast = () => { };
    M.alvoLiq = new THREE.Mesh(new THREE.PlaneGeometry(A * 2, B * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ visible: false })); M.alvoLiq.position.y = NIV; M.bandeja.add(M.alvoLiq);
    /* Volume do líquido só para o corte */
    const gV = perfil([[-4, .02, 0], [-3, .02, .7], [-2, .02], [-1.1, .04], [-.55, .24], [-.25, .8], [-.05, 2.1], [-.1, NIV + .02], [-1, NIV], [-3, NIV, .7], [-4, NIV, 0]], 160, 40), vol = malha(gV, mat({ colorWrite: false, depthWrite: false }, 'vol', {}, THREE.MeshBasicMaterial), { em: M.bandeja, proj: false, rec: false });
    /* Bolhas na superfície */
    const bo = []; for (let i = 0; i < 230 * q.dens; i++) { const c = i % 5 ? 1 : 0, a = r() * TAU, o = V(); if (c) { borda(r(), A - .3 - Math.pow(r(), 2) * 2.6, B - .3 - Math.pow(r(), 2) * 2.6, 2.2, o); } else o.set((r() - .5) * 27, 0, (r() - .5) * 20); const e = .035 + Math.pow(r(), 4) * .24; bo.push({ pos: [o.x, NIV - e * .12, o.z], esc: [e, e * .8, e], rot: [0, a, 0] }); }
    M.bolhas = instancia(new THREE.SphereGeometry(1, 24, 14, 0, TAU, 0, 1.75), mat({ color: '#fff', roughness: .02, transparent: true, opacity: .25, depthWrite: false, envMapIntensity: 2.2, iridescence: .7, iridescenceThicknessMinimum: 120, iridescenceThicknessMaximum: 420 }, 'bolha', { u: U, vpars: 'uniform sampler2D uOnda;', v: `transformed.y+=texture2D(uOnda,instanceMatrix[3].xz/vec2(${(A * 2).toFixed(1)},${(B * 2).toFixed(1)})+.5).x/length(instanceMatrix[1].xyz);`, fim: 'float fb=pow(1.-abs(dot(normalize(vViewPosition),normal)),2.5);diffuseColor.a=clamp(.06+fb*.85,0.,1.);outgoingLight=totalSpecular+vec3(.0);' }), bo, { em: M.bandeja, proj: false, rec: false });
    /* Corte */
    const pl = () => new THREE.Plane(V(0, 0, -1), 1.2);
    const tT = mat({ color: '#b7a58e', roughness: .5 }, 'tp-band', { cor: 'diffuseColor.rgb*=.86+.2*vn(vWq*9.);' }), tL = mat({ color: '#b98650', roughness: .1, transparent: true, opacity: .55, clearcoat: 1 }, 'tp-liq', { cor: 'diffuseColor.rgb*=.7+.5*vn(vWq*vec3(.5,1.6,.5)+uT*.2);' }), tP = mat({ color: '#fff7e6', roughness: .6 }, 'tp-pap', { emi: 'totalEmissiveRadiance+=vec3(.35,.3,.25);' });
    criaCorte({ grupo: M.bandeja, plano: pl(), malhas: [M.tray], soCorta: [M.liq, M.bolhas], tampa: tT, tam: 44 }); criaCorte({ grupo: M.bandeja, plano: pl(), malhas: [M.papel], tampa: tP, tam: 44 }); criaCorte({ grupo: M.bandeja, plano: pl(), malhas: [vol], tampa: tL, tam: 44 });
  }

  function sala() {
    const mM = mat({ color: '#2b211c', roughness: .42, clearcoat: .25, clearcoatRoughness: .4 }, 'mesa', { fpars: 'float Hm(vec3 p){return fbm(p*vec3(.5,1.,7.))*.6+vn(p*vec3(3.,1.,40.))*.2;}', cor: 'float ve=fbm(vWq*vec3(.10,1.,1.5)+fbm(vWq*.2)*1.4);diffuseColor.rgb=mix(vec3(.030,.020,.016),vec3(.105,.066,.044),ve);float jun=smoothstep(.10,.04,abs(mod(vWq.z+4.,17.)-8.5));diffuseColor.rgb*=1.-.8*jun;', nor: 'RELEVO(Hm,vWq,.05);', rug: 'roughnessFactor+=.3*(fbm(vWq*.6)-.45);' });
    malha(new THREE.BoxGeometry(220, 3, 130), mM, { em: macro, pos: [0, -1.95, -20], proj: false });
    const par = mat({ color: '#4a3a36', roughness: .95 }, 'parede', { cor: 'diffuseColor.rgb*=.6+.5*fbm(vWq*.12);' }); malha(new THREE.PlaneGeometry(300, 140), par, { em: macro, pos: [0, 50, -72], proj: false });
    const aco = mat({ color: '#c9c9cc', roughness: .24, metalness: 1 }, 'aco', { rug: 'roughnessFactor+=.12*vn(vO*vec3(30.,3.,30.));' }), preto = mat({ color: '#141214', roughness: .5, clearcoat: .3 }, 'preto'), borr = mat({ color: '#a32318', roughness: .55 }, 'borracha');
    /* Pinça apoiada na borda */
    const pin = new THREE.Group(); for (const l of [1, -1]) { const c = curva([0, 0, 0], [l * .5, .25, 4], [l * .62, .3, 9], [l * .35, .0, 14], [l * .12, -.35, 17]); const g = superficie(8, 60, (u, v, o) => { const p = c.getPoint(v), a = -u * TAU; o.set(p.x + Math.cos(a) * .07, p.y + Math.sin(a) * (.42 - .12 * v), p.z); }, { fechaU: true }); malha(g, aco, { em: pin }); malha(new THREE.CapsuleGeometry(.24, 1.7, 6, 14), borr, { em: pin, pos: [l * .13, -.42, 17.2], rot: [1.45, 0, 0], esc: [1, 1, 1.5] }); } malha(new THREE.TorusGeometry(.42, .09, 10, 24, Math.PI), aco, { em: pin, pos: [0, 0, 0], rot: [-Math.PI / 2, 0, 0] });
    pin.position.set(-22, 5.75, -14.5); pin.rotation.set(.045, .86, .0); carr.add(pin);
    /* Ampliador */
    const am = new THREE.Group(); malha(new THREE.BoxGeometry(24, 1.6, 20), mat({ color: '#d8d0c2', roughness: .5 }, 'base-am'), { em: am, pos: [0, .5, 0] }); malha(new THREE.CylinderGeometry(.9, .9, 62, 24), aco, { em: am, pos: [0, 31, -7.5] }); malha(new THREE.BoxGeometry(4.5, 6, 6), preto, { em: am, pos: [0, 34, -6] });
    malha(new THREE.LatheGeometry([[0, 17], [3, 17], [4.4, 16], [4.8, 12], [4.8, 3], [5.2, 2.5], [5.2, 1.5], [3.4, 1], [3.4, -1], [2.8, -1.2], [2.6, -5], [2, -5.5], [2, -7.5], [1.5, -7.8], [0, -7.8]].map(p => new THREE.Vector2(...p)), 48), preto, { em: am, pos: [0, 33, 2] }); for (let i = 0; i < 9; i++) malha(new THREE.TorusGeometry(2.9 - (i % 2) * .4, .22, 8, 40), preto, { em: am, pos: [0, 31.6 - i * .42, 2], rot: [Math.PI / 2, 0, 0] });
    am.position.set(-27, 0, -46); am.rotation.y = .4; macro.add(am);
    /* Frascos, proveta e relógio */
    const amb = mat({ color: '#3a1606', roughness: .08, clearcoat: 1 }, 'ambar', { luz: 'reflectedLight.directDiffuse+=atravessa(normal,vec3(.8,.26,.05),.5);' }), rot_ = telaCanvas(512, 256, (g, w, h) => { g.fillStyle = '#e8dcc0'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a1c14'; g.font = '600 54px Georgia'; g.textAlign = 'center'; g.fillText('REVELADOR', w / 2, 96); g.font = '30px Georgia'; g.fillText('1 + 9   20 °C', w / 2, 160); g.fillRect(60, 190, w - 120, 4); }, { srgb: true });
    for (const [x, z, e] of [[13, -36, 1], [23, -40, 1.15], [32, -33, .85]]) { const f = new THREE.Group(); malha(new THREE.LatheGeometry([[0, 0], [4.2, 0], [4.5, .4], [4.5, 13], [4, 15], [1.9, 17.4], [1.8, 19.5], [2.1, 19.7], [2.1, 20.4], [0, 20.4]].map(p => new THREE.Vector2(...p)), 48), amb, { em: f }); malha(new THREE.CylinderGeometry(2.3, 2.3, 2.6, 30), preto, { em: f, pos: [0, 21, 0] }); malha(new THREE.CylinderGeometry(4.55, 4.55, 6, 48, 1, true, -.9, 1.8), mat({ map: rot_, roughness: .8 }, 'rotulo'), { em: f, pos: [0, 7.5, 0] }); f.position.set(x, -.45, z); f.scale.setScalar(e); macro.add(f); }
    const face = telaCanvas(512, 512, (g, w) => { g.fillStyle = '#0d0b0b'; g.fillRect(0, 0, w, w); g.translate(w / 2, w / 2); g.strokeStyle = g.fillStyle = '#e9dccb'; g.font = '600 46px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 0; i < 60; i++) { g.save(); g.rotate(i / 60 * TAU); g.lineWidth = i % 5 ? 3 : 8; g.beginPath(); g.moveTo(0, -238); g.lineTo(0, i % 5 ? -222 : -206); g.stroke(); g.restore(); } for (let i = 0; i < 12; i++) g.fillText(i * 5 || 60, Math.sin(i / 12 * TAU) * 172, -Math.cos(i / 12 * TAU) * 172); }, { srgb: true });
    const re = new THREE.Group(); malha(new THREE.CylinderGeometry(8, 8, 4, 56), preto, { em: re, rot: [Math.PI / 2, 0, 0] }); malha(new THREE.CircleGeometry(7.2, 56), mat({ map: face, emissive: '#ffffff', emissiveMap: face, emissiveIntensity: .12, roughness: .4 }, 'face'), { em: re, pos: [0, 0, 2.05] }); M.pont = new THREE.Group(); malha(new THREE.BoxGeometry(.4, 6.4, .2), borr, { em: M.pont, pos: [0, 2.6, 0] }); M.pont.position.z = 2.3; re.add(M.pont); re.position.set(-3, 7.6, -50); macro.add(re);
    /* Cópias secando no varal */
    for (let i = 0; i < 3; i++) { const g = new THREE.Group(); malha(superficie(12, 8, (u, v, o) => o.set((u - .5) * 23, -v * 17, 1.4 * Math.sin(v * 2.4))), mat({ map: null, color: '#fff', roughness: .5, side: THREE.DoubleSide }, 'copia', { u: { uFoto: U.uFoto }, fpars: 'uniform sampler2D uFoto;', cor: 'vec2 e=(vec2(vUq.x,1.-vUq.y)-.5)*1.12+.5;float d=step(0.,e.x)*step(e.x,1.)*step(0.,e.y)*step(e.y,1.);float t=texture2D(uFoto,e).r;diffuseColor.rgb=vec3(mix(.92,t*t*.9,d));' }), { em: g }); for (const x of [-9, 9]) malha(new THREE.BoxGeometry(.7, 3, 1), mat({ color: '#b98d5a', roughness: .8 }, 'grampo'), { em: g, pos: [x, .3, .3] }); g.position.set(20 + i * 27, 46, -64); g.rotation.y = -.1 + i * .06; macro.add(g); }
    malha(tubo(curva([-70, 50, -64], [30, 46.4, -64], [120, 51, -64]), .12, 60, 6), preto, { em: macro });
    /* Lâmpada de segurança */
    const la = new THREE.Group(); malha(new THREE.LatheGeometry([[1.4, 6], [2, 5.6], [2.2, 3], [6.5, 0], [6.8, -.5], [6.4, -.5], [2, 2.6], [1.4, 5]].map(p => new THREE.Vector2(...p)), 48), preto, { em: la }); M.bulbo = malha(new THREE.SphereGeometry(3.3, 32, 20), guarda(new THREE.MeshBasicMaterial({ color: hex('#ff2a12').multiplyScalar(9) })), { em: la, pos: [0, -.2, 0], proj: false, rec: false }); la.position.set(-47, 44, -58); la.rotation.z = .3; macro.add(la);
    /* Luminária de inspeção */
    const li = new THREE.Group(); malha(tubo(curva([0, -14, -4], [2, -4, -5], [1.6, 3, -3], [0, 3.4, 0]), .45, 50, 10), preto, { em: li }); malha(new THREE.LatheGeometry([[.6, 3.6], [1.6, 3.2], [4.2, -1.8], [4, -1.9], [1.4, 2.8], [.6, 3]].map(p => new THREE.Vector2(...p)), 40), preto, { em: li }); M.amb = malha(new THREE.SphereGeometry(1.5, 24, 16), guarda(new THREE.MeshBasicMaterial({ color: '#1a0f08' })), { em: li, pos: [0, .3, 0], proj: false, rec: false }); li.position.set(31, 14, -10); li.rotation.z = -.62; macro.add(li);
  }

  /* ── Micro: fibras, barita e cristais (1 unidade = 10 µm) ── */
  function fibras() {
    const fs = [], n = Math.round(330 * (.5 + .5 * q.dens)), p = V();
    for (let i = 0; i < n; i++) {
      const L = 60 + r() * 110, a = r() * Math.PI, cx = (r() - .5) * 230, cz = (r() - .5) * 230, y = -13 + 11 * Math.pow(i / n, .8), R = 1.15 + r() * 1.25, f = r() * 9, cv = (r() - .5) * 26;
      const c = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, k) => { const t = k / 8 - .5; return V(cx + Math.cos(a) * L * t - Math.sin(a) * cv * (t * t * 4 - .3), y + 1.1 * Math.sin(t * 9 + f), cz + Math.sin(a) * L * t + Math.cos(a) * cv * (t * t * 4 - .3)); }));
      const g = tubo(c, t => R * Math.pow(Math.sin(Math.PI * clamp(t, .0, 1)), .16) * (.86 + .22 * Math.sin(t * 23 + f)), 56, 10), q2 = g.attributes.position; for (let k = 0; k < q2.count; k++) { p.fromBufferAttribute(q2, k); const m = c.getPoint(clamp(Math.floor(k / 11) / 56)); q2.setY(k, m.y + (p.y - m.y) * .55); } g.computeVertexNormals(); fs.push(g);
    }
    const CM = `uniform float uCaus,uD;float causM(vec2 p){vec2 w=p*.030+vec2(uT*.05,-uT*.035);float a=vn(w+vn(w*1.7+uT*.08)*1.6),b=vn(w*1.8-uT*.06+a*2.);return .62+uCaus*(pow(1.-abs(2.*a-1.),6.)*1.0+pow(1.-abs(2.*b-1.),8.)*.7);}`;
    M.CM = CM;
    const mF = mat({ color: '#e9dfcb', roughness: .5, clearcoat: .5, clearcoatRoughness: .25, sheen: .3 }, 'fibra', { u: U, fpars: CM + 'float Hb(vec2 p){return vn(p*vec2(9.,150.))*.7+vn(p*vec2(26.,30.))*.5+pow(vn(p*vec2(3.,240.)),2.);}', cor: 'diffuseColor.rgb*=.70+.4*fbm(vUq*vec2(6.,40.));float prof=smoothstep(-15.,-1.,vWq.y);diffuseColor.rgb*=mix(.22,1.,prof);', nor: 'RELEVO(Hb,vUq,.22);', luz: 'reflectedLight.directDiffuse*=causM(vWq.xz);reflectedLight.directDiffuse+=atravessa(normal,diffuseColor.rgb,.35);', df: 'dfc=uDFc*(pow(fz,2.4)*.75)*prof+vec3(.01,.004,.003);' });
    M.fib = malha(junta(fs), mF, { em: micro });
    malha(new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2), mat({ color: '#6d5c4c', roughness: 1 }, 'fundo-pap', { cor: 'diffuseColor.rgb*=.25+.3*fbm(vWq.xz*.12);' }), { em: micro, pos: [0, -15, 0], proj: false });
    /* Barita: pó branco nos vãos */
    const ba = []; for (let i = 0; i < 5200 * q.dens; i++) { const x = (r() - .5) * 210, z = (r() - .5) * 210; if (noise(x * .05, z * .05, 3) < .42) continue; ba.push({ pos: [x, -7 + r() * 5.4, z], esc: .22 + r() * .5, rot: [r() * 6, r() * 6, 0] }); }
    M.bar = instancia(new THREE.IcosahedronGeometry(1, 0), mat({ color: '#f6f2ea', roughness: .75, flatShading: true }, 'barita', { u: U, fpars: CM, luz: 'reflectedLight.directDiffuse*=causM(vWq.xz);' }), ba, { em: micro, proj: false });
    /* Cristais de haleto. Latência: borda diagonal entre copa escura e céu claro da foto */
    const n2 = Math.round(mix(1200, 2300, clamp((q.dens - .4) / .6))), ls = [], lat = new Float32Array(n2);
    for (let i = 0; i < n2; i++) { let x, z, t = 0; do { const d = Math.pow(r(), .6) * 118, a = r() * TAU; x = Math.cos(a) * d; z = Math.sin(a) * d; } while (t++ < 14 && Math.min(Math.hypot(x + 7, z - 5), Math.hypot(x - 15, z - 4)) > 10 && fbm(x * .055 + 4, z * .055, 2) < .50 + r() * .06); const c = sstep(-26, 26, x * .8 - z * .35 + 30 * (fbm(x * .03, z * .03, 7) - .5)); lat[i] = clamp(mix(.96, .10, c) + (r() - .5) * .34, .02, 1); const e = .5 + Math.pow(r(), 2) * 1.35; ls.push({ pos: [x, -1.4 + r() * 3.4 + (r() < .2 ? 1.6 : 0), z], rot: [(r() - .5) * 1.5, r() * 6, (r() - .5) * 1.5], esc: e }); }
    const perto = [], longe = []; ls.forEach((o, i) => (Math.hypot(o.pos[0], o.pos[2]) < 40 ? perto : longe).push(i));
    const geoG = (det, ids) => { const g = mergeVertices(new THREE.IcosahedronGeometry(1, det).deleteAttribute('uv')); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); g.setAttribute('aL', new THREE.InstancedBufferAttribute(Float32Array.from(ids, i => lat[i]), 1)); return g; };
    M.lat = lat;
    const MORF = { vpars: 'attribute float aL;uniform float uD,uGama;varying float vD,vS;', v: `{vS=h21(instanceMatrix[3].xz);float al=pow(aL,uGama);float d=smoothstep(0.,1.,clamp((uD*1.55-(1.-al)*1.15-.10*vS)/.42,0.,1.))*smoothstep(.10,.32,al);vD=d;vec3 p=position;
        vec2 ax=abs(p.xz);float hx=max(ax.x*.866+ax.y*.5,ax.y);vec3 cr=p/max(max(hx,1e-3),abs(p.y)/.42);cr*=.92;float am=.62;
        vec3 s=p*2.3+vS*30.;float f1=vn(s)-.5,f2=vn(s*2.3+4.)-.5,f3=1.-abs(2.*vn(s*1.6+9.)-1.);vec3 pr=p*(.78+f1*1.1+f2*.7+f3*.42);transformed=mix(cr,pr*1.22,d)*(1.+.12*d);}` };
    const mG = mat({ roughness: .3, metalness: 0, clearcoat: .6, clearcoatRoughness: .1 }, 'grao-ag', { u: U, ...MORF, fpars: CM + 'varying float vD,vS;float Hg(vec3 p){return vn(p*5.+vS*20.)*.6+vn(p*13.)*.4;}',
      cor: 'vec3 hal=mix(vec3(.93,.84,.62),vec3(.98,.93,.80),vS);float ox=.7+.6*vn(vO*4.+vS*9.);diffuseColor.rgb=mix(hal,vec3(.085,.080,.080)*ox,vD);',
      nor: 'vec3 fn=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));if(dot(fn,normal)<0.)fn=-fn;normal=normalize(mix(normal,fn,mix(1.,.55,vD)));if(vD>.05)RELEVO(Hg,vO,.16*vD);metalnessFactor=vD*.82;roughnessFactor=mix(.12,.42,vD);',
      luz: 'reflectedLight.directDiffuse*=mix(.55,1.,vD)*causM(vWq.xz);reflectedLight.directDiffuse+=atravessa(normal,vec3(1.,.80,.50),.9)*(1.-vD);reflectedLight.indirectDiffuse*=mix(1.25,1.,vD);',
      df: 'dfc=mix(uDFc*(pow(fz,2.)*1.1+.10),vec3(1.,.90,.82)*(pow(fz,1.6)*1.1+totalSpecular*3.),vD);' });
    M.gr = instancia(geoG(q.dens > .6 ? 4 : 2, perto), mG, perto.map(i => ls[i]), { em: micro }); M.grL = instancia(geoG(1, longe), mG, longe.map(i => ls[i]), { em: micro });
    /* Campo largo: só aparece perto da membrana, com malhas simples */
    M.largo = new THREE.Group(); micro.add(M.largo); {
      const lf = [], nf = Math.round(900 * (.4 + .6 * q.dens));
      for (let i = 0; i < nf; i++) { let cx, cz; do { cx = (r() - .5) * 640; cz = (r() - .5) * 640; } while (Math.max(Math.abs(cx), Math.abs(cz)) < 95); const L = 70 + r() * 120, a = r() * Math.PI, y = -11 + 9 * i / nf, R = 1.3 + r() * 1.5, cv = (r() - .5) * 34; lf.push(tubo(curva([cx - Math.cos(a) * L / 2, y, cz - Math.sin(a) * L / 2], [cx - Math.sin(a) * cv, y + 1, cz + Math.cos(a) * cv], [cx + Math.cos(a) * L / 2, y, cz + Math.sin(a) * L / 2]), t => R * Math.pow(Math.sin(Math.PI * clamp(t)), .16), 14, 6)); }
      malha(junta(lf), mF, { em: M.largo, proj: false });
      const ids = [], pl2 = [], ll = []; for (let i = 0; i < 6500 * q.dens; i++) { const d = 112 + Math.sqrt(r()) * 215, a = r() * TAU, x = Math.cos(a) * d, z = Math.sin(a) * d; if (fbm(x * .055 + 4, z * .055, 2) < .5) continue; const c = sstep(-26, 26, x * .8 - z * .35 + 30 * (fbm(x * .03, z * .03, 7) - .5)); ids.push(pl2.length); ll.push(clamp(mix(.96, .10, c) + (r() - .5) * .34, .02, 1)); pl2.push({ pos: [x, -1 + r() * 3, z], rot: [r(), r() * 6, r()], esc: .7 + r() * 1.5 }); }
      const g = mergeVertices(new THREE.IcosahedronGeometry(1, 1).deleteAttribute('uv')); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); g.setAttribute('aL', new THREE.InstancedBufferAttribute(Float32Array.from(ll), 1)); instancia(g, mG, pl2, { em: M.largo, proj: false });
    }
    /* Gelatina molhada por cima */
    M.gel = malha(new THREE.PlaneGeometry(1200, 1200, 1, 1).rotateX(-Math.PI / 2), mat({ color: '#fff', roughness: .05, transmission: 1, ior: 1.18, thickness: 3, attenuationColor: hex('#ffcf9c'), attenuationDistance: 40, specularIntensity: 1 }, 'gel', { fpars: 'float Hgl(vec2 p){return fbm(p*.045+uT*.012)*3.2+vn(p*.22-uT*.03)*.35;}', nor: 'RELEVO(Hgl,vWq.xz,1.);', df: 'dfc=outgoingLight*.9;' }), { em: micro, pos: [0, 5.6, 0], proj: false, rec: false }); M.gel.raycast = () => { };
    /* Bolhas presas */
    const bs = []; for (let i = 0; i < 26; i++) { const e = 1 + Math.pow(r(), 2) * 4.6; bs.push({ pos: [(r() - .5) * 150, 5.6 - e * .2, (r() - .5) * 150], esc: e }); } M.bm = instancia(new THREE.SphereGeometry(1, 36, 24), mat({ color: '#fff', roughness: .02, transparent: true, depthWrite: false, envMapIntensity: 1.8, iridescence: .6 }, 'bolha-m', { fim: 'float fb=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);diffuseColor.a=clamp(.05+fb*.8,0.,1.);outgoingLight=totalSpecular*1.2;' }), bs, { em: micro, proj: false, rec: false });
    const pl = () => new THREE.Plane(V(0, 0, -1), 2);
    criaCorte({ grupo: micro, plano: pl(), malhas: [M.fib], soCorta: [M.bar, M.gel, M.bm], tampa: mat({ roughness: .7 }, 'tp-fib', { cor: 'diffuseColor.rgb=mix(vec3(.93,.84,.68),vec3(.66,.50,.34),smoothstep(.4,.6,vn(vWq.xy*3.)));', emi: 'totalEmissiveRadiance+=diffuseColor.rgb*.12;' }), tam: 520, recuo: -200 });
    criaCorte({ grupo: micro, plano: pl(), malhas: [M.gr, M.grL], tampa: mat({ roughness: .3, metalness: .4 }, 'tp-gr', { cor: 'diffuseColor.rgb=mix(vec3(.25,.24,.25),vec3(.92,.86,.7),step(.55,vn(vWq.xy*2.4)));', emi: 'totalEmissiveRadiance+=diffuseColor.rgb*.1;' }), tam: 520, recuo: -200 });
  }

  const _a = V(), _b = V(), _c = new THREE.Color(), p = V();
  const noPapel = (u, v) => o => o.set((u - .5) * PW, 1.1, (.5 - v) * PH).applyMatrix4(M.papel.matrixWorld);
  const progressoMicro = () => 1 - Math.exp(-Math.pow(tRev / 52, 1.7));
  const W = {
    macro, micro, pontos: null, grade: { expo: 1.05, brilho: .16, sat: 1.18, con: .4, vinheta: .62 }, brilhoLim: 1.5,
    async init() {
      G.uDFc.value.set('#ff9a78');
      await ctx.passo(.05, 'Vedando a sala');
      envs = [ambiente({ topo: '#1c0504', meio: '#1d0605', base: '#050101', paineis: [{ cor: '#ff3a1c', i: 34, pos: [-12, 11, -12], tam: [5, 5], disco: true }, { cor: '#ff4a2a', i: 9, pos: [6, 14, -9], tam: [13, 1.2], giro: .5 }, { cor: '#ff7a55', i: 5, pos: [14, 9, 4], tam: [2, 9] }, { cor: '#ffb59c', i: 1.1, pos: [0, 16, 5], tam: [16, 12] }] }),
        ambiente({ topo: '#c9d6df', meio: '#8f938f', base: '#3b342e', paineis: [{ cor: '#eef6ff', i: 9, pos: [-13, 11, -10], tam: [10, 12] }, { cor: '#fff3de', i: 3, pos: [12, 12, 6], tam: [8, 8] }, { cor: '#1a1a1a', i: 1, pos: [-12.6, 10.6, -9.7], tam: [.5, 12] }] })];
      await ctx.passo(.14, 'Expondo o negativo'); assaFoto();
      await ctx.passo(.3, 'Preparando o revelador');
      ondas = new Ondas({ nx: 200, ny: 155, lx: A * 2, ly: B * 2, c: 26, atrito: .55, mascara: 'float M(vec2 p){vec2 q=abs(p-.5)*vec2(32.,24.8)-vec2(13.4,9.8);return step(length(max(q,0.))+min(max(q.x,q.y),0.),2.55);}' }); U.uOnda.value = ondas.a.texture;
      criaRevelacao(); await ctx.passo(.42, 'Moldando a bandeja'); bandeja();
      await ctx.passo(.55, 'Montando o ampliador'); sala();
      await ctx.passo(.7, 'Entrelaçando fibras'); fibras();
      luz = new THREE.DirectionalLight('#ff4022', 3); luz.position.set(-26, 40, -24); luz.castShadow = true; luz.shadow.mapSize.set(q.sombra, q.sombra); Object.assign(luz.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 5, far: 120 }); luz.shadow.bias = -.0006; luz.shadow.normalBias = .04; luz.shadow.radius = 5; macro.add(luz);
      M.poca = new THREE.PointLight('#ff2410', 1500, 0, 2); M.poca.position.set(-15, 21, -13); macro.add(M.poca);
      luzU = luz.clone(); luzU.position.set(-90, 120, -50); Object.assign(luzU.shadow.camera, { left: -95, right: 95, top: 95, bottom: -95, near: 10, far: 340 }); luzU.shadow.normalBias = .12; micro.add(luzU);
      spot = new THREE.SpotLight('#ffb35c', 0, 90, .62, .7, 1.4); spot.position.set(29.500, 14.500, -9.500); spot.target.position.set(1, 1, 1); macro.add(spot, spot.target); spotU = new THREE.DirectionalLight('#ffb35c', 0); spotU.position.set(100, 50, 10); micro.add(spotU);
      M.hemi = [new THREE.HemisphereLight('#ff8a70', '#200604', .6), new THREE.HemisphereLight('#ff9a80', '#2a0a06', .7)]; macro.add(M.hemi[0]); micro.add(M.hemi[1]);
      vaiTempo(est.v.tempo ?? 46);
      const naB = (x, y, z) => () => p.set(x, y, z).applyMatrix4(M.bandeja.matrixWorld);
      W.pontos = {
        macro: [
          { nome: 'Imagem latente', selo: 'real', sub: 'Cristais expostos', pos: () => noPapel(.34, .5)(p), texto: 'Poucos átomos de prata por cristal bastam para guiar o revelador. As sombras surgem primeiro.' },
          { nome: 'Revelador', selo: 'ilustrativo', sub: 'Águas rasas', pos: naB(-12.5, NIV, 4), texto: 'O líquido refrata pela lei de Snell. As ondas renovam a química e aceleram a reação onde passam.' },
          { nome: 'Menisco', selo: 'real', sub: 'Tensão superficial', pos: naB(-15.7, NIV + .1, -3), texto: 'A borda do líquido sobe pela parede molhada.' },
          { nome: 'Pinça', selo: 'real', sub: 'Aço e borracha', pos: () => p.set(-14, 5.8, -8).applyMatrix4(carr.matrixWorld), texto: 'Uma pinça por banho evita contaminar o fixador.' }],
        micro: [
          { nome: 'Prata metálica', selo: 'ilustrativo', sub: 'Filamentos ampliados', pos: () => p.set(-7, 1, 5), texto: 'O cristal reduzido cresce como um novelo de filamentos. Por absorver luz em todas as direções, parece preto.' },
          { nome: 'Haleto não exposto', selo: 'ilustrativo', sub: 'Cristal translúcido', pos: () => p.set(16, 1, 3), texto: 'Sem exposição, o cristal quase não reage. O fixador o dissolveria depois.' },
          { nome: 'Fibra de celulose', selo: 'real', sub: 'Base do papel', pos: () => p.set(6, -2.5, -9), texto: 'Fibras achatadas de vinte a trinta micrômetros dão corpo ao papel.' },
          { nome: 'Barita', selo: 'real', sub: 'Sulfato de bário', pos: () => p.set(-13, -3.5, -9), texto: 'Pó branco que nivela o papel e devolve a luz.' }]
      };
    },
    vista(s, realm, o) {
      if (realm === 'macro') { const t = sstep(.05, .42, s), c = sstep(0, 1, est.corteV) * (1 - t); noPapel(.42, .47)(o.alvo); o.alvo.lerp(_a.set(-.8, 1.5, .2), 1 - t); o.az = mix(-.10, -.32, t) - c * .32; o.el = mix(.86, .78, t) - c * .30; }
      else { const t = sstep(.5, 1, s); o.alvo.set(mix(2, -3, t), .6, mix(0, 3, t)); o.az = mix(-.32, .1, t); o.el = mix(.98, .62, t); }
    },
    limita(c, realm) { if (realm === 'micro') c.y = Math.max(c.y, 7); else c.y = Math.max(c.y, 3.6); },
    onScaleChange(s) { if (M.largo) M.largo.visible = s < .72; },
    onAction(id, v) {
      if (id === 'tempo') { if (rev) vaiTempo(v); } else if (id === 'contraste') { U.uGama.value = mix(.62, 1.75, v); if (rev && Math.abs(v - (M.gAnt ?? v)) > .004) { const t = tRev; zeraRev(); vaiTempo(t); } M.gAnt = v; }
      else if (id === 'agitar') { inclX.v += .42; inclZ.v -= .5; for (let i = 0; i < 3; i++) ondas.gota(.15 + Math.random() * .7, .2 + Math.random() * .6, .035, .16); agito = 1; }
      else if (id === 'inspecao') { if (v?.inicio) { segura = true; pulso = 1.6; } else if (v?.fim) segura = false; }
      else if (id === 'gel') { M.gel.visible = M.bm.visible = v; }
    },
    tocar(raio, realm) { if (realm === 'macro') { const h = raio.intersectObject(M.alvoLiq)[0]; if (h) { ondas.gota(h.uv.x, 1 - h.uv.y, .022, -.42); agito = Math.max(agito, .5); } } else { agito = 1; } },
    setAtmosphere(m, ja) { if (ja) est.atmV = m; },
    update(dt, t) {
      const a = est.atmV, da = sstep(0, 1, a), le = Math.abs(1 - 2 * a) * .8 + .2, e = envs[a > .5 ? 1 : 0], df = 1 - est.df * .82; for (const c of [macro, micro]) { c.environment = e; c.environmentIntensity = le * (a > .5 ? .62 : .5) * df; }
      _c.set('#ff2a12').lerp(_b2.set('#fff4e6'), da); luz.color.copy(_c); luzU.color.set('#ff4426').lerp(_b2, da); M.poca.intensity = mix(1500, 0, da) * df; luz.intensity = mix(1.25, 2.6, da) * df; luzU.intensity = mix(2.5, 2.9, da) * df; G.uSol.value.copy(est.s < .5 ? luz.position : luzU.position).normalize(); G.uSolC.value.copy(est.s < .5 ? luz.color : luzU.color).multiplyScalar(.9 * df);
      M.hemi[0].color.set('#ff8f78').lerp(_b2.set('#dfeaf4'), da); M.hemi[1].color.copy(M.hemi[0].color); M.hemi[0].intensity = mix(.10, .8, da) * df; M.hemi[1].intensity = mix(.22, .9, da) * df; M.bulbo.material.color.set('#ff2a12').multiplyScalar(mix(9, .5, da));
      pulso = Math.max(0, pulso - dt); inspe.alvo = segura || pulso > 0 ? 1 : 0; const li = Math.max(0, inspe.passo(est.pausa ? 1 / 60 : dt)); spot.intensity = 1500 * li * df; spotU.intensity = 5 * li * df; M.amb.material.color.setRGB(.1 + 17 * li, .06 + 10 * li, .03 + 4 * li);
      if (dt > 0) {
        agito = Math.max(0, agito - dt * .35); const ag = est.v.agita; fase += dt * 3.1; inclX.alvo = Math.sin(fase) * .034 * ag; inclZ.alvo = Math.cos(fase * .77) * .030 * ag; inclX.passo(dt); inclZ.passo(dt);
        ondas.incl.set(clamp(inclX.x, -.14, .14), clamp(inclZ.x, -.14, .14)); if (Math.random() < dt * ag * 2.4) ondas.gota(Math.random(), Math.random(), .02 + Math.random() * .02, (Math.random() - .5) * .14); ondas.passo(dt);
        rev.acum += dt; if (rev.acum > .05 && tRev < 120) { passoRev(rev.acum); rev.acum = 0; } renderer.setRenderTarget(null);
        const ct = META.campos[1]; if (Math.abs(est.v.tempo - tRev) > .25 && document.activeElement?.id !== 'c-tempo') ct.poe(tRev, false);
      }
      M.bandeja.rotation.set(-clamp(inclZ.x, -.12, .12), 0, clamp(inclX.x, -.12, .12)); U.uCaus.value = .5 + .55 * est.v.agita + agito * .5; U.uD.value = progressoMicro(); U.uGr.value += ((est.v.graos ? 1 : 0) - U.uGr.value) * .12; if (M.pont) M.pont.rotation.z = -tRev / 60 * TAU;
      W.grade.expo = mix(.9, 1.0, da); W.grade.sat = mix(1.42, 1.12, da); W.grade.vinheta = mix(.85, .5, da);
    },
    reinicia() { zeraRev(); vaiTempo(META.campos[1].val); inclX.v = inclZ.v = 0; },
    dispose() { }
  };
  const _b2 = new THREE.Color();
  return W;
}
