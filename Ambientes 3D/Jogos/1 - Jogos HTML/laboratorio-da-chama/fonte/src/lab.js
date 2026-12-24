import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { fieldTexture, benchTexture } from './textures.js';
import { CANDLE, FLAME, NIVEL, seg } from './config.js';

export const BENCH_R = 28;
const std = (o) => new THREE.MeshStandardMaterial(o);
function shadowed(obj, cast = true) { obj.traverse(m => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = true; } }); return obj; }
function mesh(g, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; }
function jitter(g, amt, seed = 1) { // irregularidade orgânica determinística
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = Math.sin(v.x * 4.1 + seed) * Math.sin(v.y * 2.7 + seed * 2) + Math.sin(v.z * 5.3 - seed) * 0.6; const r = Math.hypot(v.x, v.z); if (r > 0.01) { const s = 1 + n * amt / r; v.x *= s; v.z *= s; } p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}

export function buildLab(scene, q) {
  const grainRough = fieldTexture(512, 5, (u, v, f) => 120 + f(u, v, 24) * 110, false, 2);
  const grainBump = fieldTexture(512, 8, (u, v, f) => 90 + f(u, v, 48) * 150, false, 2);
  const brushed = fieldTexture(512, 23, (u, v, f) => 55 + f(u * 0.08, v, 64) * 90 + f(u, v, 6) * 40);

  // ---------- bancada e sala ----------
  const top = mesh(new THREE.CylinderGeometry(BENCH_R, BENCH_R, 1.2, seg(128)), [std({ color: 0x15171a, roughness: .55, metalness: .3 }), std({ map: benchTexture(BENCH_R), roughness: .78, roughnessMap: grainRough, bumpMap: grainBump, bumpScale: 0.35, metalness: 0.02 }), std({ color: 0x08090a })], 0, -0.6, 0);
  top.receiveShadow = true; scene.add(top);
  const rim = mesh(new THREE.TorusGeometry(BENCH_R + .15, .28, seg(10), seg(160)), std({ color: 0x8a6d3f, metalness: .9, roughness: .42, roughnessMap: brushed }), 0, -.2, 0); rim.rotation.x = Math.PI / 2; scene.add(rim);
  scene.add(mesh(new THREE.CylinderGeometry(5, 8, 36, seg(40)), std({ color: 0x0b0c0e, roughness: .6, metalness: .4 }), 0, -19.2, 0));
  const floor = mesh(new THREE.PlaneGeometry(500, 500), std({ color: 0x0a0b0d, roughness: .95 }), 0, -37, 0); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const plaster = fieldTexture(512, 41, (u, v, f) => { const k = 62 + f(u, v, 10) * 44; return [k * .9, k * .95, k]; }, true, 3);
  const wallMat = std({ map: plaster, roughness: .96, bumpMap: grainBump, bumpScale: .6, color: 0x8a93a0 });
  const back = mesh(new THREE.PlaneGeometry(300, 150), wallMat, 0, 25, -62); back.receiveShadow = true; scene.add(back);
  const left = mesh(new THREE.PlaneGeometry(260, 150), wallMat, -72, 25, 30); left.rotation.y = Math.PI / 2; left.receiveShadow = true; scene.add(left);
  // prateleira com frascos ao fundo
  const dark = std({ color: 0x17120d, roughness: .7, bumpMap: grainBump, bumpScale: .4 });
  const shelf = new THREE.Group(); shelf.add(mesh(new THREE.BoxGeometry(64, 1.2, 8), dark, 20, 9, -57));
  const flaskPts = [[0, 0], [3.2, 0], [3.4, .5], [1.1, 5], [.9, 8], [1.25, 8.4]].map(([x, y]) => new THREE.Vector2(x, y));
  const flaskGeo = new THREE.LatheGeometry(flaskPts, seg(32));
  const flaskMat = new THREE.MeshPhysicalMaterial({ color: 0x6f8c96, roughness: .08, transparent: true, opacity: .3, side: THREE.DoubleSide, clearcoat: 1 });
  [[-2, 1], [8, .75], [15, 1.1], [34, .9], [43, 1.2]].forEach(([x, s]) => { const f = mesh(flaskGeo, flaskMat, x, 9.6, -56); f.scale.setScalar(s); shelf.add(f); });
  scene.add(shelf);

  // ---------- vela ----------
  const candle = new THREE.Group();
  const waxMap = fieldTexture(512, 61, (u, v, f) => { const k = f(u, v, 6), s = f(u * 3, v * .4, 12); return [224 + k * 24, 206 + k * 24 + s * 6, 172 + k * 22]; }, true);
  const wax = new THREE.MeshPhysicalMaterial({ map: waxMap, roughness: .46, bumpMap: grainBump, bumpScale: .12, sheen: .3, sheenColor: new THREE.Color(0xffd8a8), emissive: new THREE.Color(0xff7a22), emissiveIntensity: 1 });
  // brilho subsuperficial aproximado: emissão que cai com a distância ao topo
  const sss = { value: 1 };
  wax.onBeforeCompile = (s) => {
    s.uniforms.uSSS = sss;
    s.vertexShader = 'varying float vWy;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWy = (modelMatrix*vec4(position,1.0)).y;');
    s.fragmentShader = 'varying float vWy; uniform float uSSS;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `totalEmissiveRadiance *= uSSS*(0.42*exp(-max(${CANDLE.height.toFixed(1)}-vWy,0.0)/0.85)+0.012);`);
  };
  const body = jitter(new THREE.CylinderGeometry(CANDLE.radius, CANDLE.radius * 1.03, CANDLE.height - .1, seg(72), seg(60), true), .022, 3);
  const pb = body.attributes.position;
  for (let i = 0; i < pb.count; i++) if (pb.getY(i) > (CANDLE.height - .1) / 2 - .01) { const a = Math.atan2(pb.getZ(i), pb.getX(i)); pb.setY(i, pb.getY(i) + .1 + .07 * Math.sin(a * 3 + 1) + .04 * Math.sin(a * 7)); }
  body.computeVertexNormals();
  candle.add(mesh(body, wax, 0, (CANDLE.height - .1) / 2, 0));
  const cup = [[0, -.32], [.35, -.3], [.65, -.22], [.88, -.02], [.99, .1], [1.055, .06]].map(([x, y]) => new THREE.Vector2(x, y));
  candle.add(mesh(new THREE.LatheGeometry(cup, seg(72)), wax, 0, CANDLE.height - .02, 0));
  const pool = mesh(new THREE.CircleGeometry(.8, seg(64)), new THREE.MeshPhysicalMaterial({ color: 0x9c6a2c, roughness: .04, transparent: true, opacity: .62, clearcoat: 1 }), 0, CANDLE.height - .13, 0); pool.rotation.x = -Math.PI / 2; candle.add(pool);
  [[0.4, 2.1, .15], [2.6, 1.1, .11], [4.4, 3.2, .13]].forEach(([a, len, r]) => { // escorridos
    const x = Math.cos(a), z = Math.sin(a), R = CANDLE.radius;
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(x * R * .97, 7.03, z * R * .97), new THREE.Vector3(x * (R + .06), 7 - len * .4, z * (R + .06)), new THREE.Vector3(x * (R + .02) + .07, 7 - len, z * (R + .02))]);
    candle.add(mesh(new THREE.TubeGeometry(curve, 24, r * .55, 10), wax)); const drop = mesh(new THREE.SphereGeometry(r, 14, 12), wax); drop.position.copy(curve.getPoint(1)); drop.scale.set(.9, 1.35, .9); candle.add(drop);
  });
  shadowed(candle); scene.add(candle);
  // pavios (sem sombra: ficam dentro da fonte de luz)
  const wickMat = std({ color: 0x0c0907, roughness: 1, bumpMap: grainBump, bumpScale: 1 });
  const emberMat = std({ color: 0x1a0702, emissive: 0xff4a0a, emissiveIntensity: 2.5, roughness: 1 });
  const makeWick = (dx, dz) => {
    const g = new THREE.Group();
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(dx, 6.65, dz), new THREE.Vector3(dx - .02, 7.35, dz), new THREE.Vector3(dx + .05, 7.76, dz), new THREE.Vector3(dx + .19, 7.94, dz)]);
    g.add(mesh(new THREE.TubeGeometry(c, 30, .055, 9), wickMat));
    const tip = mesh(new THREE.SphereGeometry(.062, 12, 10), emberMat); tip.position.copy(c.getPoint(1)); g.add(tip); return g;
  };
  scene.add(makeWick(0, 0));
  const extraWicks = new THREE.Group(); extraWicks.add(makeWick(-.17, .14), makeWick(-.12, -.18)); extraWicks.visible = false; scene.add(extraWicks);
  // castiçal torneado de latão
  const brass = std({ color: 0xb58a47, metalness: 1, roughness: .38, roughnessMap: brushed, bumpMap: grainBump, bumpScale: .05 });
  const holderPts = [[0, 0], [3.1, 0], [3.2, .18], [2.9, .38], [2.0, .46], [1.75, .62], [1.35, .66], [1.28, 1.05], [1.12, 1.1]].map(([x, y]) => new THREE.Vector2(x, y));
  scene.add(shadowed(mesh(new THREE.LatheGeometry(holderPts, seg(72)), brass)));

  // extras só no nível ultra: prateleiras ao fundo e poeira iluminada pela chama
  let dust = null;
  if (NIVEL === 'ultra') {
    const shelfAt=(x,y,z,ry)=>{const g=new THREE.Group();g.position.set(x,y,z);g.rotation.y=ry;g.add(mesh(new THREE.BoxGeometry(46,1,7),dark));let s=41;const r=()=>(s=(s*16807)%2147483647)/2147483647;const bk=[0x3a1f1a,0x1c2b33,0x2f2a18,0x23182c].map(c=>std({color:c,roughness:.75}));let px=-21;while(px<21){if(r()<.55){const k=3+Math.floor(r()*5);for(let j=0;j<k&&px<21;j++){const w=.7+r()*.8,h=4+r()*3;g.add(mesh(new THREE.BoxGeometry(w,h,4.6),bk[Math.floor(r()*4)],px+w/2,.5+h/2,0));px+=w+.06;}px+=1;}else{const m=mesh(flaskGeo,flaskMat,px+3,.6,0);m.scale.setScalar(.55+r()*.6);g.add(m);px+=6.5;}}scene.add(g);};
    shelfAt(14, 27, -58, 0); shelfAt(-46, 19, -58, 0); shelfAt(-68, 13, 6, Math.PI / 2);
    const n = 1400, a = new Float32Array(n * 3); let s = 13; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let j = 0; j < n; j++) { a[j * 3] = (r() - .5) * 56; a[j * 3 + 1] = 1 + r() * 30; a[j * 3 + 2] = (r() - .5) * 56; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    dust = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uScale: { value: 600 }, uLit: { value: 1 } },
      vertexShader: 'uniform float uTime,uScale,uLit;varying float vA;void main(){vec3 p=position;p.x+=sin(uTime*.11+position.y*.7)*1.3;p.y+=sin(uTime*.07+position.x*.9)*1.1;p.z+=cos(uTime*.09+position.x*.5)*1.3;vec4 mv=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;vec3 d=p-vec3(0.,9.5,0.);vA=uLit/(1.+dot(d,d)*.025)+.025;gl_PointSize=clamp(.07*uScale/max(-mv.z,.1),1.,9.);}',
      fragmentShader: 'varying float vA;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;gl_FragColor=vec4(vec3(1.,.62,.3)*vA*(1.-r)*.55,1.);}',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    dust.frustumCulled = false; dust.layers.set(3); scene.add(dust);
  }

  // ---------- objetos de estudo (arrastáveis) ----------
  const items = [];
  function addItem(id, nome, group, x, z, radius, rotY = 0) {
    group.position.set(x, 0, z); group.rotation.y = rotY; group.userData.item = { id, nome, radius, home: [x, z, rotY] };
    scene.add(group); items.push(group); return group;
  }
  const G = (...m) => { const g = new THREE.Group(); g.add(...m); return shadowed(g); };
  // esfera de latão polido com reflexo capturado da cena
  const cubeRT = new THREE.WebGLCubeRenderTarget(q.cube, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cubeCam = new THREE.CubeCamera(.2, 220, cubeRT); cubeCam.children.forEach(c => c.layers.enable(2)); scene.add(cubeCam);
  const sphereMat = std({ color: 0xd4b06a, metalness: 1, roughness: .09, envMap: cubeRT.texture, envMapIntensity: 1.15, roughnessMap: brushed });
  const sphere = mesh(new THREE.SphereGeometry(2.5, seg(64), seg(48)), sphereMat, 0, 3.15, 0);
  addItem('esfera', 'Esfera de latão polido', G(sphere, mesh(new THREE.CylinderGeometry(1.25, 1.55, .65, 48), brass, 0, .325, 0)), -7.6, 3.4, 2.7);
  // vaso de cerâmica
  const vasePts = [[0, 0], [1.7, 0], [2.35, .9], [2.55, 2.5], [2.05, 4.1], [1.05, 5.2], [.95, 6.1], [1.3, 6.65], [1.15, 6.7], [.78, 6.1]].map(([x, y]) => new THREE.Vector2(x, y));
  const cer = fieldTexture(512, 77, (u, v, f) => { const k = f(u, v, 12), sp = f(u + .5, v, 64) > .73 ? -80 : 0; return [196 + k * 34 + sp, 184 + k * 32 + sp, 166 + k * 30 + sp]; }, true);
  addItem('vaso', 'Vaso de cerâmica fosca', G(mesh(jitter(new THREE.LatheGeometry(vasePts, seg(72)), .035, 9), std({ map: cer, roughness: .88, bumpMap: grainBump, bumpScale: .3, side: THREE.DoubleSide }))), 8.8, -3.6, 2.7);
  // frasco âmbar (transparência aproximada, sem cáusticas)
  const bottlePts = [[0, 0], [1.65, 0], [1.8, .3], [1.8, 4.7], [1.5, 5.5], [.65, 6.1], [.62, 7.3], [.8, 7.45], [.8, 7.7], [.55, 7.72]].map(([x, y]) => new THREE.Vector2(x, y));
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xa5560f, roughness: .05, metalness: 0, transparent: true, opacity: .46, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false, envMap: cubeRT.texture, envMapIntensity: .5 });
  addItem('frasco', 'Frasco de vidro âmbar', G(mesh(new THREE.LatheGeometry(bottlePts, seg(64)), glass), mesh(new THREE.CylinderGeometry(.62, .56, .9, 32), std({ color: 0x6e4a2b, roughness: .95, bumpMap: grainBump, bumpScale: 1 }), 0, 8, 0)), 9.6, 6.6, 2);
  // tela vazada: projeta um padrão de sombras
  const sh = new THREE.Shape(); sh.moveTo(-4, 0); sh.lineTo(4, 0); sh.lineTo(4, 8); sh.quadraticCurveTo(0, 11.6, -4, 8); sh.lineTo(-4, 0);
  for (let row = 0; row < 6; row++) for (let col = 0; col < 5; col++) { const x = -2.8 + col * 1.4 + (row % 2) * .35 - .17, y = 1.5 + row * 1.25; const h = new THREE.Path(); h.moveTo(x, y - .48); h.lineTo(x + .43, y); h.lineTo(x, y + .48); h.lineTo(x - .43, y); h.closePath(); sh.holes.push(h); }
  const lattice = mesh(new THREE.ExtrudeGeometry(sh, { depth: .22, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 1 }), brass, 0, .45, 0);
  addItem('tela', 'Tela vazada de latão', G(lattice, mesh(new RoundedBoxGeometry(9, .5, 2, 3, .2), dark, 0, .25, .1)), -9.2, -7.2, 4.4, 0.9);
  // anteparo branco
  const paper = fieldTexture(512, 88, (u, v, f) => 222 + f(u, v, 64) * 26, true);
  addItem('anteparo', 'Anteparo branco', G(mesh(new RoundedBoxGeometry(11, 12, .35, 3, .12), std({ map: paper, roughness: .97, bumpMap: grainBump, bumpScale: .2 }), 0, 6.7, 0), mesh(new RoundedBoxGeometry(7, .7, 3, 3, .22), dark, 0, .35, 0)), 3.5, -15.5, 5.8, -0.18);
  // gnômon
  addItem('haste', 'Haste de sombra', G(mesh(new THREE.CylinderGeometry(.18, .22, 10, 24), brass, 0, 5.5, 0), mesh(new THREE.SphereGeometry(.46, 24, 18), brass, 0, 10.6, 0), mesh(new THREE.CylinderGeometry(1.3, 1.5, .6, 40), dark, 0, .3, 0)), 4.6, 5.4, 1.6);
  // espelho plano vertical
  const mirror = new Reflector(new THREE.PlaneGeometry(8.4, 12), { textureWidth: q.mirror, textureHeight: Math.round(q.mirror * 1.42), color: 0x8a8886, clipBias: .003, multisample: NIVEL === 'leve' ? 0 : 4 });
  mirror.camera.layers.enable(2); mirror.position.set(0, 7.2, .2);
  const frame = new THREE.Group();
  for (const [w, h, x, y] of [[9.4, .5, 0, 13.45], [9.4, .5, 0, .95], [.5, 12, -4.45, 7.2], [.5, 12, 4.45, 7.2]]) frame.add(mesh(new RoundedBoxGeometry(w, h, .6, 3, .14), brass, x, y, 0));
  frame.add(mesh(new RoundedBoxGeometry(9.4, 13, .25, 2, .1), dark, 0, 7.2, -.12), mesh(new RoundedBoxGeometry(7, .8, 3, 3, .2), dark, 0, .4, 0));
  shadowed(frame); frame.add(mirror);
  addItem('espelho', 'Espelho plano', frame, -13.2, 1.2, 4.6, 1.22);

  // ---------- soprador ----------
  const metal = std({ color: 0x565d66, metalness: .85, roughness: .42, roughnessMap: brushed });
  const blower = new THREE.Group();
  const tube = mesh(new THREE.CylinderGeometry(1.15, 1.15, 5, 40, 1, true), std({ color: 0x565d66, metalness: .85, roughness: .4, side: THREE.DoubleSide }), 0, 0, 0); tube.rotation.z = Math.PI / 2;
  const cone = mesh(new THREE.CylinderGeometry(.55, 1.15, 2, 40, 1, true), tube.material, 3.5, 0, 0); cone.rotation.z = -Math.PI / 2;
  const grip = mesh(new THREE.TorusGeometry(1.3, .2, 12, 48), brass, -2.3, 0, 0); grip.rotation.y = Math.PI / 2;
  const head = new THREE.Group(); head.add(tube, cone, grip); head.position.y = 9.2; blower.add(head);
  blower.add(mesh(new THREE.CylinderGeometry(.24, .24, 8, 16), metal, -.4, 4.1, 0), mesh(new THREE.CylinderGeometry(1.8, 2, .6, 40), metal, -.4, .3, 0));
  shadowed(blower); blower.userData.nozzle = true; scene.add(blower);

  // ---------- cata-vento de papel: reage à corrente de ar ----------
  const vanePivot = new THREE.Group();
  const stripGeo = new THREE.PlaneGeometry(.85, 4.2, 1, 12); stripGeo.translate(0, -2.1, 0);
  const strip = mesh(stripGeo, std({ map: paper, roughness: 1, side: THREE.DoubleSide, color: 0xd9cfba })); strip.castShadow = strip.receiveShadow = true;
  vanePivot.add(strip); const vane = new THREE.Group();
  vane.add(mesh(new THREE.CylinderGeometry(.12, .12, 12, 12), metal, 0, 6, -1.7), mesh(new THREE.CylinderGeometry(.07, .07, 1.8, 8), metal, 0, 12, -.85), mesh(new THREE.CylinderGeometry(1, 1.2, .45, 32), metal, 0, .22, -1.7));
  vane.children[1].rotation.x = Math.PI / 2; vanePivot.position.set(0, 12, 0); shadowed(vane); vane.add(vanePivot);
  addItem('fita', 'Fita indicadora de ar', vane, -4.4, -5.6, 1.4);
  const stripBase = stripGeo.attributes.position.array.slice();
  const vaneState = { x: 0, z: 0, vx: 0, vz: 0 };

  // ---------- câmera térmica de bancada (cenografia) ----------
  const cam = new THREE.Group();
  const shell = std({ color: 0x20242a, roughness: .5, metalness: .5, bumpMap: grainBump, bumpScale: .2 });
  const head2 = new THREE.Group(); head2.add(mesh(new RoundedBoxGeometry(6, 4.2, 4.4, 4, .6), shell));
  const lens = mesh(new THREE.CylinderGeometry(1.35, 1.55, 2.2, 40), metal, 0, 0, 3); lens.rotation.x = Math.PI / 2;
  const glassL = mesh(new THREE.CircleGeometry(1.05, 40), new THREE.MeshPhysicalMaterial({ color: 0x2a1238, metalness: .8, roughness: .05, clearcoat: 1 }), 0, 0, 4.12);
  head2.add(lens, glassL, mesh(new THREE.SphereGeometry(.16, 12, 8), std({ color: 0x220000, emissive: 0xff2a10, emissiveIntensity: 1.4 }), 2.2, 1.45, 2.25));
  head2.position.y = 9.4; cam.add(head2);
  for (let i = 0; i < 3; i++) { const a = i * 2.094; const c = new THREE.LineCurve3(new THREE.Vector3(0, 7.6, 0), new THREE.Vector3(Math.cos(a) * 3.4, .1, Math.sin(a) * 3.4)); cam.add(mesh(new THREE.TubeGeometry(c, 1, .22, 10), metal)); }
  shadowed(cam); cam.position.set(18, 0, -9); cam.lookAt(0, 0, 0); scene.add(cam);

  // ---------- termopar (sonda arrastável) ----------
  const probe = new THREE.Group();
  const rod = new THREE.Group();
  const sheathM = std({ color: 0xc3c8cd, metalness: 1, roughness: .28, roughnessMap: brushed });
  const needle = mesh(new THREE.CylinderGeometry(.045, .045, 4.4, 10), sheathM, 2.2, 0, 0); needle.rotation.z = Math.PI / 2;
  const handle = mesh(new THREE.CylinderGeometry(.3, .3, 3, 20), std({ color: 0x252a30, roughness: .6 }), 5.8, 0, 0); handle.rotation.z = Math.PI / 2;
  const bead = mesh(new THREE.SphereGeometry(.11, 14, 12), std({ color: 0x777777, metalness: .8, roughness: .4, emissive: 0xff3800, emissiveIntensity: 0 }));
  const hit = mesh(new THREE.SphereGeometry(.85, 8, 8), new THREE.MeshBasicMaterial({ visible: false }));
  rod.add(needle, handle, bead, hit); probe.add(rod); shadowed(rod, true); hit.castShadow = false; bead.castShadow = false;
  probe.position.set(3.3, 10.2, 1.2); scene.add(probe);

  // ---------- fotômetro (disco sensor) ----------
  const lux = new THREE.Group();
  const face = mesh(new THREE.CircleGeometry(.95, 40), std({ color: 0xe9e9e4, roughness: .9 }), 0, 4, .36);
  const bodyL = mesh(new THREE.CylinderGeometry(1.25, 1.25, .65, 40), shell, 0, 4, 0); bodyL.rotation.x = Math.PI / 2;
  lux.add(bodyL, face, mesh(new THREE.CylinderGeometry(.18, .18, 3, 12), metal, 0, 1.5, 0), mesh(new THREE.CylinderGeometry(1.2, 1.4, .4, 32), metal, 0, .2, 0));
  shadowed(lux); addItem('fotometro', 'Fotômetro virtual', lux, -3.2, 10.5, 1.6, Math.atan2(3.2, -10.5));

  return { dust, items, blower, probe, bead, lux, luxFace: face, mirror, cubeCam, cubeRT, sphere, sphereGroup: sphere.parent, extraWicks, emberMat, sss, pool, vanePivot, strip, stripBase, vaneState, camProp: cam, textures: [grainRough, grainBump, brushed] };
}

export function updateVane(lab, dt, w) {
  const s = lab.vaneState, vane = lab.vanePivot.parent;
  const lx = w.x * Math.cos(vane.rotation.y) - w.z * Math.sin(vane.rotation.y), lz = w.x * Math.sin(vane.rotation.y) + w.z * Math.cos(vane.rotation.y);
  s.vx += ((lx * 1.0 - s.x) * 60 - s.vx * 5) * dt; s.vz += ((lz * 1.0 - s.z) * 60 - s.vz * 5) * dt; s.x += s.vx * dt; s.z += s.vz * dt;
}
export function drawVane(lab, t, w) {
  const p = lab.strip.geometry.attributes.position, b = lab.stripBase, s = lab.vaneState;
  for (let i = 0; i < p.count; i++) {
    const y = b[i * 3 + 1], k = -y / 4.2, bendX = Math.max(-1.35, Math.min(1.35, s.x)) * (0.45 + 0.55 * k), bendZ = Math.max(-1.35, Math.min(1.35, s.z)) * (0.45 + 0.55 * k);
    const L = -y, flutter = Math.sin(t * 24 - k * 7) * w.mag * 0.16 * k;
    p.setXYZ(i, b[i * 3] + Math.sin(bendX) * L, -Math.cos(bendX) * Math.cos(bendZ) * L, Math.sin(bendZ) * L + flutter);
  }
  p.needsUpdate = true; lab.strip.geometry.computeVertexNormals();
}

// traçadores da corrente de ar (InstancedMesh)
export class Tracers {
  constructor(n = 140) {
    this.n = n; this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .025, .025), new THREE.MeshBasicMaterial({ color: 0x7fd6e8, transparent: true, opacity: .42, depthWrite: false }), n);
    this.p = []; let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) this.p.push({ x: (r() - .5) * 28, y: FLAME.baseY - 1 + r() * 8, z: (r() - .5) * 28, o: r() });
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.sc = new THREE.Vector3(); this.pos = new THREE.Vector3(); this.X = new THREE.Vector3(1, 0, 0);
    this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  update(dt, w) {
    if (!this.mesh.visible) return;
    this.p.forEach((a, i) => {
      a.x += w.x * 17 * dt * (0.7 + a.o * .6); a.z += w.z * 17 * dt * (0.7 + a.o * .6);
      if (Math.abs(a.x) > 14) a.x = -Math.sign(a.x) * 14; if (Math.abs(a.z) > 14) a.z = -Math.sign(a.z) * 14;
      const mag = Math.max(w.mag, .001); this.v.set(w.x / mag, 0, w.z / mag); this.q.setFromUnitVectors(this.X, this.v);
      this.m.compose(this.pos.set(a.x, a.y, a.z), this.q, this.sc.set(Math.min(2.4, .06 + mag * 1.9), 1, 1)); this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
