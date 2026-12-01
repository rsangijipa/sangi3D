/* ===== SceneManager ===== */
async function main() {
  const canvas = $('#view'), bar = $('#loadBar'), stage = $('#loadText');
  const say = (p, t) => { bar.style.width = Math.round(p * 100) + '%'; if (t) stage.textContent = t; };
  say(0.03, 'Abrindo o beco…');
  const forceGL = /forcewebgl/.test(location.hash);
  let renderer;
  try { renderer = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL: forceGL }); await renderer.init(); }
  catch (e) { console.warn('WebGPU falhou, tentando WebGL2', e); renderer = new THREE.WebGPURenderer({ canvas: canvas, antialias: true, forceWebGL: true }); await renderer.init(); }
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setSize(innerWidth, innerHeight, false);
  try { await Promise.race([Promise.all([document.fonts.load('800 40px "Big Shoulders Stencil Display"'), document.fonts.load('500 14px "Barlow"')]), new Promise((r) => setTimeout(r, 2500))]); } catch { /* fonte de reserva */ }
  const scene = new THREE.Scene();
  await buildMaterials((p, k) => say(0.05 + p * 0.7, 'Assentando materiais…'));
  say(0.78, 'Erguendo paredes, canos e telhados…'); await new Promise((r) => setTimeout(r, 20));
  buildAlley(); Arch.flush(); scene.add(Arch.root);
  say(0.86, 'Acendendo a tarde…'); Env.init(scene, renderer); await Env.buildEnvironment();
  say(0.9, 'Preparando as tintas…'); Paint.init(scene);
  Cam.init(innerWidth / innerHeight); Input.init(canvas, scene); UI.init(renderer, scene); UI.initJoystick(); Quality.apply(renderer);
  const restored = await Save.restore();
  Cam.setMode('walk');

  const resize = () => { renderer.setSize(innerWidth, innerHeight, false); Cam.persp.aspect = innerWidth / innerHeight; Cam.persp.updateProjectionMatrix(); Cam.update(0); };
  addEventListener('resize', resize);
  let last = performance.now(), t = 0, frame = 0;
  const loop = (now) => {
    const dt = clamp((now - last) / 1000, 0, 0.05); last = now; if (document.hidden) return; t += dt; frame++;
    Cam.update(dt); Input.update(dt); Paint.update(dt); Env.update(dt, t, frame); Sound.update(dt);
    if (Env.shadowDirty || (Quality.key !== 'baixa' && frame % (Quality.key === 'alta' ? 3 : 8) === 0)) { Env.sun.shadow.needsUpdate = true; Env.shadowDirty = false; }
    if (Cam.mode === 'maquete') scene.fog.density = 0; else if (scene.fog.density === 0) scene.fog.density = 0.009 + Env.rain * 0.018;
    renderer.render(scene, Cam.active); Quality.tick(dt);
  };
  Cam.update(0); Env.sun.shadow.needsUpdate = true;
  try { await renderer.compileAsync(scene, Cam.active); } catch { /* compila no primeiro quadro */ }
  renderer.setAnimationLoop(loop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { Input.finishStroke(); Paint.settle(); Save.flush(); Sound.ctx?.suspend(); } else if (Sound.on) Sound.ctx?.resume(); });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); UI.toast('O contexto gráfico foi perdido. Recarregue a página.'); });
  say(1, 'Pronto.'); $('#enter').hidden = false; $('#loadWrap').hidden = true;
  if (restored) $('#restored').hidden = false;
  $('#enter').onclick = () => { $('#intro').hidden = true; canvas.focus(); };
  /* contrato público para os passes 06–07 (vida urbana e sistemas interativos) e para testes */
  window.GaleriaAPI = Object.freeze({ version: '1.0', on: (e, f) => Bus.on(e, f), events: ['paint:commit', 'paint:history', 'camera:mode', 'weather:rain'], scene, renderer, walls: WALLS, paint: Paint, camera: Cam, env: Env, input: Input, ui: UI, quality: Quality, save: Save,
    stats: () => ({ backend: renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2', calls: renderer.info.render.drawCalls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, fps: Quality.fps }) });
}
main().catch((e) => { console.error(e); $('#loadText').textContent = 'Não foi possível abrir a cena 3D neste navegador. Atualize o navegador e recarregue. Detalhe: ' + e.message; $('#intro').classList.add('failed'); });
