/**
 * SceneManager.js — Three.js 0.160.0 rendering pipeline, 24h sky & lighting,
 * post-processing (MSAA + UnrealBloomPass + Color Grading + Macro Vignette),
 * WebGL context loss/recovery, and unified raycast interaction.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { WEATHER_TYPES } from '../core/Config.js';
import { MaterialLibrary } from './MaterialLibrary.js';
import { ApiaryBuilder } from './ApiaryBuilder.js';
import { HoneycombSystem } from './HoneycombSystem.js';
import { BeeModelSystem } from './BeeModelSystem.js';
import { BotanicalGarden } from './BotanicalGarden.js';
import { ObservationLab } from './ObservationLab.js';
import { SecondaryEcosystem } from './SecondaryEcosystem.js';
import { ParticleSystem } from './ParticleSystem.js';
import { CameraController } from './CameraController.js';

export class SceneManager {
  constructor({ container, core, bus, onInteract }) {
    this.container = container;
    this.core = core;
    this.bus = bus;
    this.onInteract = onInteract;

    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.controls = null;
    this.composer = null;
    this.bloom = null;
    this.grade = null;
    this.usePost = true;

    this.mats = null;
    this.apiary = null;
    this.honeycomb = null;
    this.bees = null;
    this.garden = null;
    this.lab = null;
    this.secondary = null;
    this.particles = null;
    this.camCtrl = null;

    this._raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();
    this._downPos = null;
    this._tool = '';
    this._time = 0;

    this._init();
  }

  _init() {
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xdccaa0, 0.022);
    scene.background = new THREE.Color(0xdccaa0);
    this.scene = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.04, 150);
    camera.position.set(4.8, 3.8, 7.2);
    this.camera = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.minDistance = 0.28;
    controls.maxDistance = 18;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.target.set(0.2, 0.85, 0.1);
    controls.update();
    this.controls = controls;

    // Lights
    this.hemi = new THREE.HemisphereLight(0xfff1d0, 0x56693a, 1.1);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xffdca8, 3.2);
    this.sun.position.set(-5, 7, 5);
    this.sun.castShadow = true;
    Object.assign(this.sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 0.2, far: 26 });
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.bias = -0.0002;
    scene.add(this.sun);

    this.rim = new THREE.DirectionalLight(0x9fc4ff, 0.55);
    this.rim.position.set(6, 3.5, -6);
    scene.add(this.rim);

    // Internal warm hive observation light
    this.hiveLight = new THREE.PointLight(0xffcb78, 0.65, 3.2);
    this.hiveLight.position.set(-1.8, 1.5, 0.85);
    scene.add(this.hiveLight);

    // Procedural Sky Dome
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color(0x6da4d8) },
        mid: { value: new THREE.Color(0xf6dba4) },
        bot: { value: new THREE.Color(0xd9c58d) },
        sunDir: { value: new THREE.Vector3(0.4, 0.6, 0.4) },
        nightMix: { value: 0 },
      },
      vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `
        uniform vec3 top,mid,bot,sunDir;
        uniform float nightMix;
        varying vec3 vP;
        void main(){
          float h=clamp(vP.y,-1.,1.);
          vec3 c=h>0.?mix(mid,top,pow(clamp(h*1.5,0.,1.),.72)):mix(mid,bot,clamp(-h*4.,0.,1.));
          float s=clamp(dot(normalize(vP),normalize(sunDir)),0.,1.);
          c+=vec3(1.,.82,.52)*(pow(s,64.)*1.25+pow(s,6.)*.16)*(1.-nightMix);
          gl_FragColor=vec4(c,1.);
        }
      `,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(65, 32, 16), this.skyMat);
    sky.renderOrder = -1;
    scene.add(sky);

    // Subsystems
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpuName = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '';
    if (/SwiftShader|llvmpipe|Software/i.test(gpuName)) {
      this.core.perf.setProfile('Econômico');
    }
    const pCfg = this.core.perf.getConfig();
    this.mats = new MaterialLibrary(renderer);
    this.apiary = new ApiaryBuilder(scene, this.mats);
    this.honeycomb = new HoneycombSystem(scene, this.mats);
    this.bees = new BeeModelSystem(scene, this.mats);
    this.garden = new BotanicalGarden(scene, this.mats, pCfg.grassCount);
    this.lab = new ObservationLab(scene, this.mats);
    this.secondary = new SecondaryEcosystem(scene);
    this.particles = new ParticleSystem(scene, pCfg.particles);
    this.camCtrl = new CameraController(camera, controls);

    // Post-processing
    const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.5, 0.92);
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, time: { value: 0 }, macroBlur: { value: 0 } },
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float time;
        varying vec2 vUv;
        void main(){
          vec4 t=texture2D(tDiffuse,vUv);
          vec3 c=t.rgb;
          if(any(notEqual(c,c)))c=vec3(0.);
          c=clamp(c,0.,32.);
          float l=dot(c,vec3(.2126,.7152,.0722));
          c=mix(vec3(l),c,1.08);
          c*=vec3(1.03,1.,.96);
          vec2 d=vUv-.5;
          c*=1.-clamp(dot(d,d)*.85,0.,1.)*.45;
          gl_FragColor=vec4(max(c,0.),1.);
        }
      `,
    });
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());

    this._bindEvents();
    this.applyQuality();
    this.resize();
    this.rebuildDynamic();
  }

  _bindEvents() {
    window.addEventListener('resize', () => this.resize());
    const dom = this.renderer.domElement;

    dom.addEventListener('pointerdown', (e) => {
      this._downPos = { x: e.clientX, y: e.clientY };
    });

    dom.addEventListener('pointerup', (e) => {
      if (!this._downPos || Math.hypot(e.clientX - this._downPos.x, e.clientY - this._downPos.y) > 8) return;
      this._downPos = null;
      const rect = dom.getBoundingClientRect();
      this._pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      this._raycaster.setFromCamera(this._pointer, this.camera);

      // Priority: bees -> cells -> frames -> plots -> lab
      const targets = [
        ...this.bees.hitboxes,
        ...this.honeycomb.hitboxes,
        ...this.garden.plotHitboxes,
        ...this.lab.hitboxes,
      ];
      const hits = this._raycaster.intersectObjects(targets, false);
      if (hits.length) {
        const hit = hits.find((h) => h.object.userData.kind === this._tool) || hits[0];
        this.onInteract?.(hit.object.userData);
      }
    });

    dom.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.core.setPaused(true);
      this.bus.emit('webgl:lost');
    });

    dom.addEventListener('webglcontextrestored', () => {
      this.bus.emit('webgl:restored');
      this.rebuildDynamic();
    });
  }

  setTool(t) {
    this._tool = t;
    this.renderer.domElement.style.cursor = ['frame', 'plant', 'water'].includes(t) ? 'crosshair' : 'grab';
  }

  applyQuality() {
    const cfg = this.core.perf.getConfig();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.dprMax));
    this.renderer.shadowMap.enabled = cfg.shadows;
    this.sun.shadow.mapSize.set(cfg.shadowSize, cfg.shadowSize);
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    this.usePost = cfg.post;
    this.bloom.enabled = cfg.bloom;
    this.particles.pollenPoints.visible = cfg.particles > 0.4;
    this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  rebuildDynamic() {
    const state = this.core.state;
    if (!state) return;
    this.honeycomb.rebuild(state);
    this.garden.rebuildFlowers(state);
  }

  draw(dt, paused) {
    const state = this.core.state;
    if (!state) return;
    if (!paused) this._time += dt;

    // 24h lighting & weather
    const dayNorm = state.dayTime / 24;
    const sunAngle = (dayNorm - 0.25) * Math.PI * 2;
    const sunY = Math.sin(sunAngle) * 9;
    const sunX = Math.cos(sunAngle) * -8;
    this.sun.position.set(sunX, Math.max(0.8, sunY), 4.5);

    const daylight = Math.max(0, Math.sin(sunAngle));
    const nightMix = 1 - Math.min(1, daylight * 2.2);
    const w = WEATHER_TYPES[state.weather] || WEATHER_TYPES.clear;
    const cloudDim = 1 - w.clouds * 0.45;

    this.sun.intensity = (0.35 + daylight * 3.1) * cloudDim;
    this.sun.color.setRGB(1, 0.72 + daylight * 0.24, 0.48 + daylight * 0.42);
    this.hemi.intensity = (0.28 + daylight * 0.85) * cloudDim;
    this.hiveLight.intensity = 0.4 + nightMix * 1.1;

    const fogDensity = state.weather === 'foggy' ? 0.075 : state.weather === 'heavy_rain' ? 0.045 : 0.018;
    this.scene.fog.density = fogDensity;

    this.skyMat.uniforms.sunDir.value.copy(this.sun.position).normalize();
    this.skyMat.uniforms.nightMix.value = nightMix;
    this.skyMat.uniforms.top.value.setRGB(0.08 + daylight * 0.38 * cloudDim, 0.12 + daylight * 0.52 * cloudDim, 0.22 + daylight * 0.62 * cloudDim);
    this.skyMat.uniforms.mid.value.setRGB(0.14 + daylight * 0.82 * cloudDim, 0.16 + daylight * 0.68 * cloudDim, 0.24 + daylight * 0.42 * cloudDim);
    this.scene.background.copy(this.skyMat.uniforms.mid.value);
    this.scene.fog.color.copy(this.skyMat.uniforms.mid.value);

    // Update 3D subsystems
    this.apiary.update(dt, state.hiveTemp, state.hiveHumidity);
    this.honeycomb.syncVisuals(state);
    this.bees.sync(state, this._time, paused);
    this.garden.update(state, this._time, dt);
    this.lab.update(state, dt);
    this.secondary.sync(state, this._time);
    this.particles.update(dt, state, this._time, paused);
    this.camCtrl.update(dt, state);

    if (this.usePost) {
      this.grade.uniforms.time.value = this._time % 100;
      this.composer.render(dt);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.mats.dispose();
    this.bees.dispose();
    this.particles.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
