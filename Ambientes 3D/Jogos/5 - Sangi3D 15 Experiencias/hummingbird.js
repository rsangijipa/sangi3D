import { THREE, clamp, rng } from './runtime.js';
import { atmosphereAudio } from './navigation.js';
import { mat, surfaceMaterial, mesh, box, orb, group, batch, trees, specks, atmosphere } from './scenery.js';

// ─────────────────────────────────────────────────────────────────────────────
// O voo suspenso do beija-flor — passe visual + sistema de voo observável.
//
// Aproximações declaradas (sem precisão científica):
// - O batimento das asas usa uma função analítica (frequência por estado); não é
//   uma simulação aerodinâmica. As amplitudes servem à leitura em câmera lenta.
// - A iridescência é uma leitura de fresnel/iridescence por ângulo, não espectro.
// - A mira do bico na corola usa um volume esférico; a corola não se deforma.
// ─────────────────────────────────────────────────────────────────────────────

export function hummingbird(ctx) {
  const scene = ctx.scene;
  const random = rng(1717);
  const wobble = ctx.reduced ? 0 : 1;

  // ─── Ambiente e céu suave ───────────────────────────────────────────────
  atmosphere(ctx, 0xcfe3ef, 0x5c6f43, 0xfff3e0, { fog: .02, intensity: 2.9, sky: 0xbfd8ef, fill: 1.8 });
  const skyGeo = new THREE.SphereGeometry(90, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x7fb6e6) },
      bottom: { value: new THREE.Color(0xecf2df) },
      sun: { value: new THREE.Vector3(-.35, .55, .5).normalize() },
    },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vDir; uniform vec3 top; uniform vec3 bottom; uniform vec3 sun;
      void main(){
        float h = clamp(vDir.y*.5+.5,0.,1.);
        vec3 c = mix(bottom, top, pow(h,.72));
        float sd = max(dot(normalize(vDir), normalize(sun)),0.);
        c += vec3(1.,.92,.74) * pow(sd, 240.) * 1.5;
        c += vec3(1.,.88,.66) * pow(sd, 5.) * .16;
        gl_FragColor = vec4(c,1.); }`,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  // ─── Iluminação cinematográfica motivada pelo ambiente ──────────────────
  const sun = new THREE.DirectionalLight(0xffe8c8, 3.6);
  sun.position.set(-5, 8, 4.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(ctx.low ? 1024 : 2048, ctx.low ? 1024 : 2048);
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 42;
  sun.shadow.camera.left = -11; sun.shadow.camera.right = 11;
  sun.shadow.camera.top = 11; sun.shadow.camera.bottom = -11;
  sun.shadow.bias = -.0006;
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xbfe0ff, .75);
  rim.position.set(7, 5, -8);
  scene.add(rim);
  const keyFill = new THREE.PointLight(0xffe6c0, .3, 10, 2);
  keyFill.position.set(0, 2.3, 3.4);
  scene.add(keyFill);

  // ─── Terreno e quintal em profundidade ──────────────────────────────────
  const yard = group(scene);
  const grass = surfaceMaterial(0x3f6a2c, 'soil', 14, { bumpScale: .09 });
  const lawn = mesh(yard, new THREE.PlaneGeometry(48, 48, 1, 1), grass, [0, 0, -6]);
  lawn.rotation.x = -Math.PI / 2;
  lawn.receiveShadow = true;
  const path = mesh(yard, new THREE.PlaneGeometry(2.6, 26), surfaceMaterial(0x8a7a58, 'stone', 5), [0, 0.016, 4]);
  path.rotation.x = -Math.PI / 2;
  path.receiveShadow = true;
  const soilMat = surfaceMaterial(0x6b5a3e, 'soil', 9, { bumpScale: .12 });
  for (const [x, z, w, d] of [[-3.4, -2, 4.4, 2.8], [3.6, -2.4, 4.0, 2.6], [-4.6, 3.2, 2.8, 3.8], [4.8, 3.4, 2.6, 3.6]]) {
    const bed = mesh(yard, new THREE.PlaneGeometry(w, d, 8, 8), soilMat, [x, 0.022, z]);
    bed.rotation.x = -Math.PI / 2;
    bed.receiveShadow = true;
  }

  // ─── Vegetação: arbustos, samambaias, árvores de fundo ──────────────────
  const dark = surfaceMaterial(0x2f5a26, 'soil', 10, { bumpScale: .11 });
  const light = surfaceMaterial(0x527a34, 'soil', 8, { bumpScale: .1 });
  const bushes = [];
  const bushTint = [0x3c5e35, 0x4a6a3c, 0x365a3a, 0x52703e, 0x2f5233];
  for (let i = 0; i < 28; i++) {
    const a = random() * Math.PI * 2, r = 6 + random() * 15;
    bushes.push([Math.cos(a) * r, .5 + random() * .5, -3 + Math.sin(a) * r, .9 + random() * .8, .8 + random() * .5, .9 + random() * .7, random() * 6.28, bushTint[i % bushTint.length]]);
  }
  const bushMesh = batch(scene, new THREE.IcosahedronGeometry(1, 2), dark, bushes);
  bushMesh.material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, metalness: 0, bumpMap: dark.bumpMap, bumpScale: .14, map: dark.map });
  const fronds = [];
  for (let i = 0; i < 46; i++) {
    const a = random() * Math.PI * 2, r = 4 + random() * 16;
    fronds.push([Math.cos(a) * r, .3 + random() * .3, -3 + Math.sin(a) * r, .1 + random() * .12, .5 + random() * .6, .1 + random() * .12, random() * 6.28]);
  }
  batch(scene, new THREE.ConeGeometry(1, 1, 5), light, fronds);
  trees(scene, [
    [-9, 0, -13, 7.5, .4], [8.5, 0, -15, 9, 1.2], [-2, 0, -18, 11, 2.1],
    [13, 0, -11, 7, 2.8], [-13, 0, -10, 8, .9], [3, 0, -20, 12, 1.6],
  ], 'broad');

  // ─── Muro do quintal com trepadeiras (limite navegável) ─────────────────
  const stucco = surfaceMaterial(0xbcae94, 'stone', 6);
  box(scene, stucco, 0, 1.35, -22, 44, 2.7, .5);
  box(scene, stucco, 0, 1.35, 12, 16, 2.7, .5);
  box(scene, stucco, -9.5, 1.35, 0, .5, 2.7, 24);
  box(scene, stucco, 9.5, 1.35, 0, .5, 2.7, 24);
  const vine = [];
  for (let i = 0; i < 80; i++) {
    const t = random(), side = Math.floor(random() * 4);
    let x, z;
    if (side === 0) { x = -22 + t * 44; z = -21.8; }
    else if (side === 1) { x = -8 + t * 16; z = 12; }
    else if (side === 2) { x = -9.3; z = -12 + t * 24; }
    else { x = 9.3; z = -12 + t * 24; }
    vine.push([x, .3 + random() * 2.4, z, .2 + random() * .25, .2 + random() * .2, .2 + random() * .2, random() * 6.28]);
  }
  batch(scene, new THREE.IcosahedronGeometry(1, 1), dark, vine);

  // ─── Flores tubulares (objeto de atenção) ───────────────────────────────
  const flowers = [];
  const petalCache = new Map();
  function petalMaterial(color, sheen) {
    const key = color + ':' + sheen;
    if (!petalCache.has(key)) {
      petalCache.set(key, new THREE.MeshPhysicalMaterial({
        color, roughness: .32, metalness: 0, sheen: .7,
        sheenColor: new THREE.Color(sheen), sheenRoughness: .45,
        transmission: .08, thickness: .05, side: THREE.DoubleSide, clearcoat: .25,
      }));
    }
    return petalCache.get(key);
  }

  function tubularFlower(spec) {
    const g = group(scene, spec.x, 0, spec.z);
    const stemMat = mat(0x3f6d34, { roughness: .82 });
    const stem = mesh(g, new THREE.CylinderGeometry(.028, .042, spec.height, 8, 4), stemMat, [0, spec.height / 2, 0]);
    stem.castShadow = true;
    const leafMat = surfaceMaterial(0x3a6b2e, 'soil', 4, { side: THREE.DoubleSide });
    for (let i = 0; i < 3; i++) {
      const lf = mesh(g, new THREE.PlaneGeometry(.44, .17), leafMat, [0, spec.height * (.32 + i * .2), 0]);
      lf.rotation.y = random() * 6.28;
      lf.rotation.x = -.55;
      lf.position.x = Math.cos(random() * 6.28) * .14;
      lf.position.z = Math.sin(random() * 6.28) * .14;
    }
    const H = spec.tubeLength, steps = 12;
    const profile = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      profile.push(new THREE.Vector2(spec.mouth * t * t + .005, H * (1 - t * .06)));
    }
    const petalMat = petalMaterial(spec.color, spec.sheen);
    const corolla = new THREE.Mesh(new THREE.LatheGeometry(profile, 20), petalMat);
    corolla.geometry.computeVertexNormals();
    corolla.castShadow = true;
    const head = group(g);
    head.position.y = spec.height;
    head.rotation.set(spec.tilt ?? .35, spec.yaw ?? 0, 0, 'YXZ');
    head.add(corolla);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const lobe = mesh(head, new THREE.SphereGeometry(spec.mouth * .62, 8, 6), petalMat, [Math.cos(a) * spec.mouth * .5, H * .96, Math.sin(a) * spec.mouth * .5]);
      lobe.scale.setScalar(.5 + random() * .2);
      lobe.castShadow = true;
    }
    mesh(head, new THREE.CylinderGeometry(.006, .006, H * 1.08, 5), mat(0xf3e08a, { roughness: .6 }), [0, H * .5, 0]);
    g.updateMatrixWorld(true);
    const anchorWorld = head.localToWorld(new THREE.Vector3(0, H * 1.06, 0));
    const rec = { id: spec.id, name: spec.name, group: g, head, corolla, anchorWorld, base: new THREE.Vector3(spec.x, 0, spec.z), color: spec.color, specTube: H, nectar: 1 };
    flowers.push(rec);
    return rec;
  }

  tubularFlower({ id: 'abelia', name: 'Abélia', x: -1.9, z: 1.4, height: 1.35, tubeLength: .56, mouth: .085, color: 0xe8d6c0, sheen: 0xfff2d8, tilt: .5, yaw: .8 });
  tubularFlower({ id: 'salvia', name: 'Sálvia vermelha', x: 1.6, z: 1.1, height: 1.5, tubeLength: .62, mouth: .07, color: 0xd2273a, sheen: 0xffb0a8, tilt: .55, yaw: -.5 });
  tubularFlower({ id: 'hibisco', name: 'Hibisco', x: -3.2, z: -1.6, height: 1.85, tubeLength: .5, mouth: .11, color: 0xe25a3a, sheen: 0xffd0a0, tilt: .32, yaw: 2.2 });
  tubularFlower({ id: 'lobelia', name: 'Lobélia', x: 3.0, z: -2.2, height: 1.1, tubeLength: .44, mouth: .06, color: 0x6a5cd8, sheen: 0xd0c8ff, tilt: .6, yaw: -1.6 });
  tubularFlower({ id: 'laranjeira', name: 'Flor de laranjeira', x: -4.6, z: 2.8, height: 2.1, tubeLength: .4, mouth: .05, color: 0xf7f2e6, sheen: 0xffffff, tilt: .22, yaw: 1.1 });

  // galho de repouso ancorado a um tronco (ramo com forquilha)
  const barkMat = surfaceMaterial(0x5a4632, 'bark', 3);
  const perch = group(scene, 5.4, 0, 5.4);
  const trunk = mesh(perch, new THREE.CylinderGeometry(.12, .18, 2.6, 10), barkMat, [0, 1.3, 0]);
  trunk.castShadow = true;
  const bough = mesh(perch, new THREE.CylinderGeometry(.04, .06, 1.5, 9), barkMat, [-.42, 2.35, 0]);
  bough.rotation.z = 1.15; bough.rotation.x = -.12; bough.castShadow = true;
  const fork = mesh(perch, new THREE.CylinderGeometry(.022, .034, .8, 8), barkMat, [-.75, 2.6, .08]);
  fork.rotation.z = .8; fork.rotation.x = .18; fork.castShadow = true;
  const twig = mesh(perch, new THREE.CylinderGeometry(.012, .018, .5, 6), barkMat, [-.2, 2.5, -.1]);
  twig.rotation.z = 1.5; twig.castShadow = true;

  // ─── Beija-flor ─────────────────────────────────────────────────────────
  const bird = buildBird();
  // escala de leitura: um beija-flor real tem ~9 cm; ampliado para legibilidade
  // editorial em close (aproximação declarada, não escala real).
  bird.root.scale.setScalar(1.6);
  bird.root.position.set(6, 2.4, 6);
  scene.add(bird.root);

  // ─── Poeira/pólen no ar (microescala) ───────────────────────────────────
  const moteCount = ctx.low ? 120 : 320;
  const moteCoords = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    moteCoords[i * 3] = (random() - .5) * 20;
    moteCoords[i * 3 + 1] = .3 + random() * 4;
    moteCoords[i * 3 + 2] = (random() - .5) * 20 - 2;
  }
  const motes = specks(scene, moteCoords, 0xfff6dc, .022, .5);
  motes.material.blending = THREE.AdditiveBlending;
  const bobOrigin = moteCoords.slice();

  // ─── Áudio ambiente opcional ────────────────────────────────────────────
  const audio = atmosphereAudio(ctx, { cutoff: 900 });

  // ─── Diário de campo ────────────────────────────────────────────────────
  const goals = [
    { id: 'hover', label: 'Observar o voo pairado' },
    { id: 'slow', label: 'Revelar o bater das asas em câmera lenta' },
    { id: 'move', label: 'Reposicionar uma flor' },
    { id: 'follow', label: 'Acompanhar o beija-flor sem perseguição' },
    { id: 'visit', label: 'Conduzir o beija-flor a todas as flores' },
  ];
  const visited = new Set();

  // ─── Sistema de voo: estados explícitos ─────────────────────────────────
  const S = { REST: 'repouso', APPROACH: 'aproximacao', HOVER: 'pairado', DEPART: 'afastamento' };
  const state = {
    mode: S.REST, t: 0, flower: null, hoverTime: 0, wingPhase: 0,
    speedScale: 1, targetSpeedScale: 1, follow: true, cameraMode: 'observador',
    nectar: {},
  };
  flowers.forEach(f => state.nectar[f.id] = f.nectar);
  const flowerHome = flowers.map(f => ({ id: f.id, x: f.group.position.x, z: f.group.position.z }));

  const restHome = new THREE.Vector3(4.85, 2.5, 5.45);
  const from = new THREE.Vector3(), to = new THREE.Vector3(), departPoint = new THREE.Vector3();
  const hoverPoint = new THREE.Vector3(), tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
  let lookYaw = 0, bank = 0, restBob = 0;

  // ponto de pairar: alinha o eixo do tubo; o bico (≈0.32 do corpo à ponta)
  // fica a poucos centímetros da boca da corola, sem atravessá-la.
  const BEAK_REACH = .52;
  function hoverSlot(f, out = new THREE.Vector3()) {
    const dir = tmpA.copy(f.anchorWorld).sub(f.base).normalize();
    // aproxima a vertical sem elevar demais: bico alinha-se ao eixo do tubo
    dir.y = dir.y * .35 + .1;
    dir.normalize();
    return out.copy(f.anchorWorld).addScaledVector(dir, BEAK_REACH);
  }
  function enterState(next, flower) {
    if (state.mode !== next || state.flower !== flower) { state.mode = next; state.t = 0; state.flower = flower; }
  }
  function beginApproach(f) {
    if (!f) return;
    state.flower = f;
    from.copy(bird.root.position);
    to.copy(hoverSlot(f, tmpB));
    enterState(S.APPROACH, f);
    ctx.say('O beija-flor aproxima-se de ' + f.name + '.');
  }
  function chooseNextFlower(exclude) {
    const pool = flowers.filter(f => f !== exclude);
    return pool.length ? pool[Math.floor(random() * pool.length)] : flowers[0];
  }

  // ─── Câmera ─────────────────────────────────────────────────────────────
  // enquadramento inicial composto: o beija-flor no galho ao lado do canteiro,
  // com o muro/vegetação abrindo profundidade ao fundo.
  const cam = {
    yaw: -2.5, pitch: .16, dist: 4.6, target: new THREE.Vector3(3.4, 1.75, 3.4),
    fixed: new THREE.Vector3(8.4, 4.2, 9.8), fixedTarget: new THREE.Vector3(2.2, 1.7, 3.2),
  };
  const camSmooth = cam.target.clone();
  ctx.camera.position.set(cam.target.x + Math.sin(cam.yaw) * 4.6, cam.target.y + 2.2, cam.target.z + Math.cos(cam.yaw) * 4.6);
  function updateCamera(dt) {
    const k = 1 - Math.pow(.0015, dt);
    if (state.cameraMode === 'fixo') {
      ctx.camera.position.lerp(cam.fixed, clamp(k * .6, 0, 1));
      camSmooth.lerp(cam.fixedTarget, clamp(k * .6, 0, 1));
    } else if (state.follow && state.mode !== S.REST && state.flower) {
      const focus = tmpB.copy(bird.root.position).lerp(state.flower.anchorWorld, .5);
      camSmooth.lerp(focus, clamp(k * .8, 0, 1));
      const flat = Math.cos(cam.pitch) * cam.dist;
      const desired = tmpA.set(
        camSmooth.x + Math.sin(cam.yaw) * flat,
        camSmooth.y + Math.sin(cam.pitch) * cam.dist + .9,
        camSmooth.z + Math.cos(cam.yaw) * flat,
      );
      ctx.camera.position.lerp(desired, clamp(k, 0, 1));
    } else {
      camSmooth.lerp(cam.target, clamp(k, 0, 1));
      const flat = Math.cos(cam.pitch) * cam.dist;
      ctx.camera.position.set(
        camSmooth.x + Math.sin(cam.yaw) * flat,
        camSmooth.y + Math.sin(cam.pitch) * cam.dist,
        camSmooth.z + Math.cos(cam.yaw) * flat,
      );
    }
    ctx.camera.lookAt(camSmooth);
    ctx.camera.updateMatrixWorld();
  }
  ctx.move(p => {
    if (state.cameraMode === 'fixo') return;
    cam.yaw -= p.dx * .006;
    cam.pitch = clamp(cam.pitch + p.dy * .005, -.35, 1.15);
    state.follow = false;
  });
  ctx.on(ctx.canvas, 'wheel', event => {
    if (event.ctrlKey) return;
    event.preventDefault();
    cam.dist = clamp(cam.dist * Math.exp(event.deltaY * .0012), 2, 15);
  }, { passive: false });

  // ─── Passo de voo ───────────────────────────────────────────────────────
  function flightStep(dt) {
    state.t += dt;
    if (state.mode === S.REST) {
      restBob += dt;
      tmpA.copy(restHome);
      tmpA.y += Math.sin(restBob * 1.4) * .06 * wobble;
      tmpA.x += Math.sin(restBob * .7) * .1 * wobble;
      bird.root.position.lerp(tmpA, clamp(1 - Math.pow(.002, dt), 0, 1));
      lookYaw = Math.atan2(tmpB.copy(camSmooth).sub(bird.root.position).x, tmpB.z);
      if (state.t > 4.5 && flowers.length) beginApproach(chooseNextFlower(null));
    } else if (state.mode === S.APPROACH) {
      const u = clamp(state.t / 2.6, 0, 1);
      const e = u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      bird.root.position.lerpVectors(from, to, e);
      bird.root.position.y += Math.sin(e * Math.PI) * .45 * wobble;
      if (state.flower) lookYaw = Math.atan2(state.flower.anchorWorld.x - bird.root.position.x, state.flower.anchorWorld.z - bird.root.position.z);
      if (u >= 1) {
        enterState(S.HOVER, state.flower);
        if (state.flower) {
          state.hoverTime = 2.6 + random() * 2.4;
          visited.add(state.flower.id);
          if (visited.size === flowers.length) ctx.goal('visit');
        }
      }
    } else if (state.mode === S.HOVER) {
      const f = state.flower;
      hoverSlot(f, hoverPoint);
      const dir = tmpA.copy(f.anchorWorld).sub(f.base).normalize();
      const probe = .012 + Math.sin(state.t * .9) * .022;
      hoverPoint.addScaledVector(dir, probe + Math.sin(state.t * 3.1) * .022 * wobble);
      hoverPoint.y += Math.sin(state.t * 4.6) * .012 * wobble;
      bird.root.position.lerp(hoverPoint, clamp(1 - Math.pow(.0006, dt), 0, 1));
      lookYaw = Math.atan2(f.anchorWorld.x - bird.root.position.x, f.anchorWorld.z - bird.root.position.z);
      ctx.goal('hover');
      state.nectar[f.id] = clamp(state.nectar[f.id] - dt * .012, 0, 1);
      state.hoverTime -= dt;
      if (state.hoverTime <= 0) {
        departPoint.copy(bird.root.position).addScaledVector(dir, -.55).setY(bird.root.position.y + .3);
        from.copy(bird.root.position);
        enterState(S.DEPART, f);
      }
    } else if (state.mode === S.DEPART) {
      const u = clamp(state.t / 1.1, 0, 1);
      bird.root.position.lerpVectors(from, departPoint, 1 - Math.pow(1 - u, 3));
      if (state.flower) lookYaw = Math.atan2(bird.root.position.x - state.flower.anchorWorld.x, bird.root.position.z - state.flower.anchorWorld.z);
      if (u >= 1) beginApproach(chooseNextFlower(state.flower));
    }

    const dy = ((lookYaw - bird.root.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    bird.root.rotation.y += dy * clamp(dt * 3.5, 0, 1);
    bank += ((-clamp(dy, -.6, .6)) - bank) * clamp(dt * 2, 0, 1);
    bird.root.rotation.z = bank * .5;
    bird.root.rotation.x = state.mode === S.HOVER ? 0 : clamp(-.1 + Math.sin(state.t * 5) * .03, -.3, .3);

    const baseFreq = state.mode === S.REST ? 9 : state.mode === S.HOVER ? 42 : 30;
    state.wingPhase = (state.wingPhase + dt * baseFreq * state.speedScale * Math.PI * 2) % (Math.PI * 2);
    animateBird(bird, state.wingPhase, state);
  }

  // ─── Atualização por tempo decorrido ────────────────────────────────────
  function update(dt, time) {
    state.speedScale += (state.targetSpeedScale - state.speedScale) * clamp(dt * 4, 0, 1);
    flightStep(dt);
    updateCamera(dt);
    const pos = motes.geometry.attributes.position;
    const step = ctx.low ? 2 : 1;
    for (let i = 0; i < pos.count; i += step) {
      pos.array[i * 3] = bobOrigin[i * 3] + Math.sin(time * .3 + i) * .25;
      pos.array[i * 3 + 1] = bobOrigin[i * 3 + 1] + Math.sin(time * .5 + i * 1.3) * .18;
      pos.array[i * 3 + 2] = bobOrigin[i * 3 + 2] + Math.cos(time * .25 + i * .7) * .25;
    }
    pos.needsUpdate = true;
    audio.set(.03 + (state.mode === S.HOVER ? .02 : 0), 700 + Math.sin(time * .4) * 200);
    refreshNectar();
    refreshActive();
    const reading = document.querySelector('.readout');
    if (reading) reading.textContent = 'Velocidade: ' + state.speedScale.toFixed(2) + '× · ' + state.mode;
  }

  // ─── Painel de flores ───────────────────────────────────────────────────
  const grid = document.getElementById('flower-grid');
  const items = new Map();
  flowers.forEach(f => {
    const card = document.createElement('div');
    card.className = 'flower-item';
    const h3 = document.createElement('h3'); h3.textContent = f.name;
    const p = document.createElement('p');
    const row = document.createElement('div'); row.className = 'row';
    const go = document.createElement('button'); go.type = 'button'; go.textContent = 'Visitar';
    const move = document.createElement('button'); move.type = 'button'; move.textContent = 'Mover';
    row.append(go, move); card.append(h3, p, row); grid.append(card);
    items.set(f.id, card);
    ctx.on(go, 'click', () => { beginApproach(f); state.follow = true; state.cameraMode = 'observador'; refreshActive(); });
    ctx.on(move, 'click', () => { moveFlower(f); ctx.goal('move'); });
  });
  const caption = document.getElementById('flower-caption');
  function refreshActive() {
    items.forEach((card, id) => card.classList.toggle('active', state.flower?.id === id));
  }
  function refreshNectar() {
    flowers.forEach(f => {
      const card = items.get(f.id);
      if (card) card.querySelector('p').textContent = 'Néctar · ' + Math.round(state.nectar[f.id] * 100) + '%' + (visited.has(f.id) ? ' · visitada' : '');
    });
  }
  function moveFlower(f) {
    const a = random() * Math.PI * 2, r = 1.8 + random() * 2.4;
    const nx = clamp(Math.cos(a) * r, -5.5, 5.5);
    const nz = clamp(Math.sin(a) * r - 1, -4.5, 5.5);
    f.group.position.set(nx, 0, nz);
    f.base.set(nx, 0, nz);
    f.group.updateMatrixWorld(true);
    f.anchorWorld.copy(f.head.localToWorld(new THREE.Vector3(0, f.specTube * 1.06, 0)));
    if (caption) caption.textContent = f.name + ' reposicionada · o beija-flor ajustará o percurso.';
    ctx.say('A ' + f.name + ' foi reposicionada.');
  }

  // ─── UI: câmera lenta, modos, inspeção ──────────────────────────────────
  const slowBtn = document.getElementById('slow');
  ctx.on(slowBtn, 'click', () => {
    const slow = state.targetSpeedScale === 1;
    state.targetSpeedScale = slow ? .22 : 1;
    slowBtn.setAttribute('aria-pressed', String(slow));
    if (slow) ctx.goal('slow');
    ctx.say(slow ? 'Câmera lenta ativa: o bater das asas fica explícito.' : 'Velocidade normal restaurada.');
  });
  ctx.select('Modo de câmera', ['Observador (acompanha)', 'Fixo (composto)'], i => {
    state.cameraMode = i === 1 ? 'fixo' : 'observador';
    state.follow = i === 0;
    if (state.follow) ctx.goal('follow');
    ctx.say(i === 1 ? 'Enquadramento fixo: composição editorial bloqueada.' : 'Modo observador: a câmera acompanha suavemente.');
  });
  ctx.button('Seguir o beija-flor', () => {
    state.follow = true; state.cameraMode = 'observador'; ctx.goal('follow');
    ctx.say('Câmera seguindo o beija-flor. Arraste para retomar o controle.');
  });
  ctx.button('Controle manual da câmera', () => {
    state.follow = false; cam.target.copy(bird.root.position);
    ctx.say('Controle manual da câmera.');
  });
  ctx.button('Conduzir às flores', () => { beginApproach(chooseNextFlower(null)); state.follow = true; });
  ctx.button('Repousar no galho', () => { enterState(S.REST, null); ctx.say('O beija-flor recolhe-se ao galho.'); });
  ctx.group();
  ctx.reading('Velocidade: 1.00× · repouso');

  // inspeção por clique
  const inspectPanel = document.getElementById('inspect-panel');
  const inspectTitle = document.getElementById('inspect-title');
  const inspectDesc = document.getElementById('inspect-desc');
  const inspectStateEl = document.getElementById('inspect-state');
  document.getElementById('inspect-close').addEventListener('click', () => inspectPanel.classList.remove('visible'));
  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
  ctx.on(ctx.canvas, 'pointerup', event => {
    if (Math.abs(event.movementX || 0) > 6) return;
    const box = ctx.canvas.getBoundingClientRect();
    ndc.set(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1);
    raycaster.setFromCamera(ndc, ctx.camera);
    const hit = raycaster.intersectObjects(flowers.map(f => f.corolla), false)[0];
    if (hit) {
      const f = flowers.find(x => x.corolla === hit.object);
      inspectTitle.textContent = f.name;
      inspectDesc.textContent = 'Corola tubular · ponto de mira do bico';
      inspectStateEl.textContent = 'Néctar: ' + Math.round(state.nectar[f.id] * 100) + '% · posição ' + f.base.x.toFixed(1) + ', ' + f.base.z.toFixed(1);
      inspectPanel.classList.add('visible');
      beginApproach(f); state.follow = true; refreshActive();
    } else {
      inspectPanel.classList.remove('visible');
    }
  });

  ctx.hint('Arraste para orbitar, use a roda para aproximar. Clique numa flor para conduzir o beija-flor.');
  ctx.cleanup.push(() => { skyGeo.dispose(); skyMat.dispose(); });

  return {
    goals, fov: 52,
    mute: audio.mute, dispose: audio.dispose,
    tutorial: [
      'Acompanhe o beija-flor: ele se aproxima, paira diante da corola e recua continuamente.',
      'Clique numa flor (ou use Visitar) para conduzi-lo. Mover reposiciona o canteiro.',
      'Ative Câmera lenta para ver o bater das asas; escolha o enquadramento fixo para compor.',
    ],
    update(dt, time) { update(dt, time); },
    reset() {
      state.mode = S.REST; state.t = 0; state.flower = null; state.hoverTime = 0;
      state.targetSpeedScale = 1; state.speedScale = 1; state.follow = true; state.cameraMode = 'observador';
      slowBtn.setAttribute('aria-pressed', 'false');
      visited.clear();
      flowers.forEach((f, i) => {
        const home = flowerHome[i];
        f.group.position.set(home.x, 0, home.z);
        f.base.set(home.x, 0, home.z);
        f.group.updateMatrixWorld(true);
        f.anchorWorld.copy(f.head.localToWorld(new THREE.Vector3(0, f.specTube * 1.06, 0)));
      });
      bird.root.position.copy(restHome);
      inspectPanel.classList.remove('visible');
      ctx.say('Cena restaurada. O beija-flor volta ao repouso.');
    },
    qa: {
      state: () => ({ mode: state.mode, flower: state.flower?.id ?? null, speed: +state.speedScale.toFixed(2), follow: state.follow, camera: state.cameraMode, visited: visited.size }),
      flowers: () => flowers.map(f => ({ id: f.id, x: +f.base.x.toFixed(2), z: +f.base.z.toFixed(2) })),
      bird: () => bird.root.position.toArray().map(n => +n.toFixed(3)),
      wingAngle: () => bird.qa.wingAngle(),
      forceApproach: (id) => { const f = id ? flowers.find(x => x.id === id) : chooseNextFlower(null); beginApproach(f); return f?.id ?? null; },
      step: (dt) => { state.speedScale += (state.targetSpeedScale - state.speedScale) * clamp(dt * 4, 0, 1); flightStep(dt); updateCamera(dt); },
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Construção do beija-flor: penas em camadas, bico estreito, asas deformáveis.
// ─────────────────────────────────────────────────────────────────────────────
function buildBird() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Plumagem: dorso verde-esmeralda iridescente; garganta rubi; ventre pálido.
  const iriGreen = new THREE.MeshPhysicalMaterial({
    color: 0x1c5334, roughness: .3, metalness: .3, clearcoat: .65, clearcoatRoughness: .28,
    sheen: .5, sheenColor: new THREE.Color(0x6fffb4), sheenRoughness: .4,
    iridescence: 1, iridescenceIOR: 1.5, iridescenceThicknessRange: [140, 460],
  });
  const iriRuby = new THREE.MeshPhysicalMaterial({
    color: 0x8a0f22, roughness: .24, metalness: .35, clearcoat: .85,
    sheen: .65, sheenColor: new THREE.Color(0xff6a5a),
    iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [220, 640],
  });
  const pale = new THREE.MeshPhysicalMaterial({ color: 0xece7da, roughness: .62, sheen: .35, sheenColor: new THREE.Color(0xffffff) });
  const darkMat = new THREE.MeshPhysicalMaterial({ color: 0x241c15, roughness: .55 });
  const wingMats = new THREE.MeshPhysicalMaterial({
    color: 0x1b3327, roughness: .42, metalness: .15, side: THREE.DoubleSide, flatShading: false,
    sheen: .5, sheenColor: new THREE.Color(0x8affcc), transmission: .12, thickness: .015,
    iridescence: .7, iridescenceIOR: 1.35,
  });
  const beakMat = new THREE.MeshPhysicalMaterial({ color: 0x141110, roughness: .3, clearcoat: .55, clearcoatRoughness: .3 });
  const eyeMat = new THREE.MeshPhysicalMaterial({ color: 0x050505, roughness: .12, clearcoat: 1, clearcoatRoughness: .04 });
  const boneMat = mat(0x3a2d20, { roughness: .75 });

  // ── Corpo compacto (esfera alongada de raio ~0.085) ──────────────────────
  const torso = new THREE.Group();
  body.add(torso);
  const belly = mesh(torso, new THREE.SphereGeometry(.085, 20, 16), pale);
  belly.scale.set(1, 1.15, 1.35);
  belly.position.set(0, -.005, -.01);
  belly.castShadow = true;

  // manto dorsal em 4 camadas (penas sobrepostas)
  for (let i = 0; i < 4; i++) {
    const t = i / 3;
    const layer = mesh(torso, new THREE.SphereGeometry(.088 - t * .006, 16, 12), iriGreen, [0, .022 - t * .03, -.01 - t * .012]);
    layer.scale.set(.96, .78, 1.3 - t * .12);
    layer.rotation.x = -.08 - t * .06;
    layer.castShadow = true;
  }

  // garganta rubi (gorget) — placas sobrepostas no papo
  for (let i = 0; i < 5; i++) {
    const a = -.7 + i * .35;
    const g = mesh(torso, new THREE.SphereGeometry(.05, 12, 10), iriRuby, [Math.sin(a) * .05, .03 + Math.cos(a) * .012, .075]);
    g.scale.set(1, 1.05, .5);
    g.rotation.y = a * .5;
    g.castShadow = true;
  }

  // ── Cabeça pequena, coroa, olhos ────────────────────────────────────────
  const head = new THREE.Group();
  head.position.set(0, .085, .055);
  body.add(head);
  const skull = mesh(head, new THREE.SphereGeometry(.058, 20, 16), iriGreen);
  skull.scale.set(1, .98, 1.08);
  skull.castShadow = true;
  const crown = mesh(head, new THREE.SphereGeometry(.04, 14, 10), iriGreen, [0, .028, -.012]);
  crown.scale.set(1.15, .55, 1.05);
  for (const s of [-1, 1]) {
    mesh(head, new THREE.SphereGeometry(.02, 12, 10), darkMat, [s * .04, .012, .03]).scale.set(.7, 1, 1);
    mesh(head, new THREE.SphereGeometry(.012, 12, 10), eyeMat, [s * .046, .014, .036]);
    mesh(head, new THREE.SphereGeometry(.005, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), [s * .05, .019, .041]);
  }

  // ── Bico: agulha longa e fina (≈ 0.5 comprimento) ───────────────────────
  const beakGroup = new THREE.Group();
  beakGroup.position.set(0, -.006, .06);
  beakGroup.rotation.x = .12;
  head.add(beakGroup);
  const beak = mesh(beakGroup, new THREE.ConeGeometry(.011, .5, 10), beakMat, [0, 0, .25]);
  beak.rotation.x = Math.PI / 2;
  beak.scale.set(1, 1, .82);
  beak.castShadow = true;
  mesh(beakGroup, new THREE.ConeGeometry(.005, .5, 8), beakMat, [0, -.004, .252]).rotation.x = Math.PI / 2;
  // base do bico (culmen) integrado à cabeça
  const culmen = mesh(beakGroup, new THREE.SphereGeometry(.018, 10, 8), beakMat, [0, 0, .01]);
  culmen.scale.set(1, 1, 1.4);

  // ── Cauda em tesoura (7 penas, levemente fendida) ───────────────────────
  const tail = new THREE.Group();
  tail.position.set(0, -.035, -.12);
  tail.rotation.x = .18;
  body.add(tail);
  const tailFeathers = [];
  for (let i = 0; i < 7; i++) {
    const k = i - 3;
    const f = mesh(tail, new THREE.BoxGeometry(.024, .008, .26 - Math.abs(k) * .028), k % 2 ? iriGreen : darkMat, [k * .014, 0, -.11]);
    f.scale.z = 1;
    f.rotation.y = k * .045;
    f.castShadow = true;
    tailFeathers.push(f);
  }

  // ── Asas: leque de penas varrido (planforme realista) ───────────────────
  // Cada asa: 10 penas de comprimento decrescente, ancoradas num leque que
  // varre para trás. O grupo 'shoulder' bate no eixo Z e varre no eixo Y.
  function buildWing(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * .062, .045, .01);
    body.add(shoulder);

    // ossos visíveis recolhidos no ombro (úmero → antebraço → mão)
    const arm = new THREE.Group();
    shoulder.add(arm);
    mesh(arm, new THREE.CylinderGeometry(.006, .005, .07, 6), boneMat, [side * .035, 0, 0]).rotation.z = Math.PI / 2;

    const feathers = [];
    const N = 13;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      // planforme: penas primárias longas na ponta, encurtando para a axila
      const len = .055 + Math.sin(clamp(t * .8 + .2, 0, 1) * Math.PI * .82) * .17;
      // pena estreita e fina, ancorada no leque, varrida para trás
      const along = t * .08;
      const f = mesh(arm, new THREE.BoxGeometry(.009, .0028, len), wingMats, [side * (.008 + along), t * .002 - .002, 0]);
      f.position.z = .015 + len / 2 - t * .035;
      f.rotation.y = side * (.36 + t * .34);          // varredura marcada para trás
      f.rotation.z = side * (.04 + t * .08);
      f.rotation.x = -.05 * t;
      f.castShadow = true;
      feathers.push({ mesh: f, baseY: f.rotation.y, baseZ: f.rotation.z, side });
    }
    // corda de coberteiras cobrindo a base das penas
    for (let i = 0; i < 5; i++) {
      const c = mesh(shoulder, new THREE.BoxGeometry(.016, .004, .04), iriGreen, [side * (.012 + i * .009), .01, .012 - i * .009]);
      c.rotation.y = side * .45;
      c.castShadow = true;
    }
    return { side, shoulder, arm, feathers };
  }
  const wingL = buildWing(-1);
  const wingR = buildWing(1);

  // ── Patas minúsculas recolhidas ─────────────────────────────────────────
  for (const s of [-1, 1]) {
    const leg = mesh(torso, new THREE.CylinderGeometry(.004, .003, .05, 6), darkMat, [s * .028, -.075, -.01]);
    leg.rotation.x = .7;
    mesh(torso, new THREE.BoxGeometry(.012, .004, .028), darkMat, [s * .032, -.1, .005]);
  }

  let lastFlap = 0;
  function animate(phase, st) {
    let amp, sweep, twist;
    if (st.mode === 'pairado') { amp = 1.25; sweep = 1.0; twist = .35; }
    else if (st.mode === 'repouso') { amp = .55; sweep = .5; twist = .2; }
    else { amp = 1.05; sweep = .85; twist = .3; }
    const drive = Math.sin(phase);
    // golpe assimétrico: descida rápida, recuperação mais lenta
    const shaped = Math.sign(drive) * Math.pow(Math.abs(drive), .62);
    const flap = shaped * amp;
    for (const w of [wingL, wingR]) {
      const side = w.side;
      // batida principal (sobe/desce) + varredura no plano horizontal
      w.shoulder.rotation.z = side * (flap * .95);
      w.shoulder.rotation.y = side * (-.22 * Math.sin(phase - Math.PI / 2) * sweep);
      w.shoulder.rotation.x = -shaped * sweep * .18;
      w.arm.rotation.z = side * (flap * .22);
      // penas flexionam: a ponta da asa “chicoteia” defasada do ombro
      w.feathers.forEach((fe, i) => {
        const lag = 1 - i / w.feathers.length;
        fe.mesh.rotation.z = fe.baseZ + side * flap * (.28 * lag);
        fe.mesh.rotation.y = fe.baseY + side * flap * (.14 * lag);
      });
    }
    tailFeathers.forEach((f, i) => { f.rotation.x = .18 + clamp(-flap * .1, -.18, .18) * (1 + Math.abs(i - 3) * .08); });
    lastFlap = flap;
  }

  return { root, body, head, tail, wingL, wingR, animate, qa: { wingAngle: () => +lastFlap.toFixed(3) } };
}

function animateBird(bird, phase, state) {
  bird.animate(phase, state);
}
