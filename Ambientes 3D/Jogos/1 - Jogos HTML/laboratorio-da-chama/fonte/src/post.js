// Pós-processamento próprio: profundidade de campo (cena opaca) → chama em resolução adaptativa
// → brilho em pirâmide → composição ACES. Assim a chama volumétrica recebe oclusão e foco corretos.
import * as THREE from 'three';
const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }';
const mk = (fs, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: fs, uniforms, defines, depthTest: false, depthWrite: false });
const rt = (w, h, extra = {}) => new THREE.WebGLRenderTarget(Math.max(2, w), Math.max(2, h), { type: THREE.HalfFloatType, depthBuffer: false, ...extra });

export class Post {
  constructor(renderer, q) {
    this.r = renderer; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.scene = new THREE.Scene(); this.scene.add(this.quad);
    this.dof = mk(/* glsl */`varying vec2 vUv; uniform sampler2D tColor,tDepth; uniform vec2 uTexel; uniform float uNear,uFar,uFocus,uAmount;
      float lin(float d){ float z=d*2.0-1.0; return 2.0*uNear*uFar/(uFar+uNear-z*(uFar-uNear)); }
      float coc(float z){ return clamp(abs(1.0 - uFocus/z)*uAmount, 0.0, 1.0); }
      void main(){
        float zc = lin(texture2D(tDepth,vUv).x); float c = coc(zc);
        vec3 sum = texture2D(tColor,vUv).rgb; float wsum = 1.0;
        if(uAmount > 0.001){
          for(int i=1;i<=TAPS;i++){
            float rr = sqrt(float(i)/float(TAPS)); float a = float(i)*2.399963;
            vec2 off = vec2(cos(a),sin(a))*rr*c*18.0*uTexel;
            float zs = lin(texture2D(tDepth,vUv+off).x);
            float w = zs < zc ? 1.0 : clamp(coc(zs)/max(c,0.001),0.15,1.0);
            sum += texture2D(tColor,vUv+off).rgb*w; wsum += w;
          }
        }
        gl_FragColor = vec4(sum/wsum, 1.0);
      }`, { tColor: { value: null }, tDepth: { value: null }, uTexel: { value: new THREE.Vector2() }, uNear: { value: .1 }, uFar: { value: 600 }, uFocus: { value: 20 }, uAmount: { value: .4 } }, { TAPS: q.dofTaps });
    this.compose = mk(/* glsl */`varying vec2 vUv; uniform sampler2D tScene,tFlame; uniform vec2 uTexel; uniform float uBlur,uSceneMul,uMono;
      void main(){
        vec4 f = vec4(0.0);
        if(uBlur < 0.05) f = texture2D(tFlame,vUv);
        else { for(int i=0;i<16;i++){ float rr=sqrt((float(i)+0.5)/16.0); float a=float(i)*2.399963; f += texture2D(tFlame, vUv+vec2(cos(a),sin(a))*rr*uBlur*uTexel*16.0); } f/=16.0; }
        vec3 s = texture2D(tScene,vUv).rgb;
        s = mix(s, vec3(dot(s,vec3(0.2126,0.7152,0.0722))), uMono)*uSceneMul;
        gl_FragColor = vec4(s*(1.0-clamp(f.a,0.0,1.0)) + f.rgb, 1.0);
      }`, { tScene: { value: null }, tFlame: { value: null }, uTexel: { value: new THREE.Vector2() }, uBlur: { value: 0 }, uSceneMul: { value: 1 }, uMono: { value: 0 } });
    this.down = mk(/* glsl */`varying vec2 vUv; uniform sampler2D t; uniform vec2 uTexel; uniform float uThr;
      vec3 s(vec2 o){ vec3 c = texture2D(t,vUv+o*uTexel).rgb; if(uThr>0.0){ float l=max(c.r,max(c.g,c.b)); c *= max(l-uThr,0.0)/max(l,0.0001); } return c; }
      void main(){ gl_FragColor = vec4((s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*0.25, 1.0); }`, { t: { value: null }, uTexel: { value: new THREE.Vector2() }, uThr: { value: 0 } });
    this.up = mk(/* glsl */`varying vec2 vUv; uniform sampler2D t; uniform vec2 uTexel;
      void main(){ vec3 c = vec3(0.0); for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) c += texture2D(t,vUv+vec2(x,y)*uTexel).rgb * (x==0?2.0:1.0)*(y==0?2.0:1.0); gl_FragColor = vec4(c/16.0, 1.0); }`, { t: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;
    this.final = mk(/* glsl */`varying vec2 vUv; uniform sampler2D tColor,tBloom; uniform float uBloom,uExposure,uGrain,uTime,uHaze,uVig,uAspect; uniform vec2 uHazeA,uHazeB;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0); }
      void main(){
        vec2 uv = vUv;
        if(uHaze > 0.0){ // ondulação do ar quente acima da chama
          vec2 ab = uHazeB-uHazeA; float len = max(length(ab),0.001); vec2 dir = ab/len;
          vec2 p = (uv-uHazeA)*vec2(uAspect,1.0); vec2 d = vec2(dir.x*uAspect, dir.y); d /= max(length(d),0.001);
          float al = dot(p,d)/max(len,0.001); float side = abs(p.x*d.y-p.y*d.x);
          float m = smoothstep(-0.05,0.3,al)*(1.0-smoothstep(0.8,1.7,al))*exp(-pow(side/(len*(0.12+0.18*al)),2.0));
          uv.x += (noise(vec2(uv.x*95.0, uv.y*48.0 - uTime*17.0))-0.5)*0.0062*m*uHaze;
        }
        vec3 c = texture2D(tColor,uv).rgb + texture2D(tBloom,uv).rgb*uBloom;
        c = aces(c*uExposure);
        vec2 q = vUv-0.5; c *= 1.0 - uVig*smoothstep(0.25,0.85,length(q));
        c = mix(c*12.92, 1.055*pow(c,vec3(1.0/2.4))-0.055, step(0.0031308,c));
        c += (hash(vUv*913.0+fract(uTime*3.1))-0.5)*uGrain + (hash(vUv*311.0)-0.5)/255.0;
        gl_FragColor = vec4(c,1.0);
      }`, { tColor: { value: null }, tBloom: { value: null }, uBloom: { value: .55 }, uExposure: { value: 1 }, uGrain: { value: .022 }, uTime: { value: 0 }, uHaze: { value: 1 }, uVig: { value: .55 }, uAspect: { value: 1 }, uHazeA: { value: new THREE.Vector2() }, uHazeB: { value: new THREE.Vector2() } });
    this.targets = [];
  }
  setSize(w, h, q) {
    this.disposeTargets();
    this.depth = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.sceneRT = rt(w, h, { depthBuffer: true, depthTexture: this.depth });
    this.dofRT = rt(w, h); this.compRT = rt(w, h);
    this.flameRT = rt(Math.round(w * q.flameScale), Math.round(h * q.flameScale));
    this.mips = []; let mw = w >> 1, mh = h >> 1;
    for (let i = 0; i < q.bloom && mw > 4 && mh > 4; i++) { this.mips.push(rt(mw, mh)); mw >>= 1; mh >>= 1; }
    this.targets = [this.sceneRT, this.dofRT, this.compRT, this.flameRT, ...this.mips];
    this.dof.uniforms.uTexel.value.set(1 / w, 1 / h); this.compose.uniforms.uTexel.value.set(1 / w, 1 / h);
    if (this.dof.defines.TAPS !== q.dofTaps) { this.dof.defines.TAPS = q.dofTaps; this.dof.needsUpdate = true; }
  }
  pass(mat, target, clear = false) { this.quad.material = mat; this.r.setRenderTarget(target); if (clear) this.r.clear(); this.r.render(this.scene, this.cam); }
  bloomAndFinal() {
    let src = this.compRT;
    this.mips.forEach((m, i) => { this.down.uniforms.t.value = src.texture; this.down.uniforms.uTexel.value.set(1 / src.width, 1 / src.height); this.down.uniforms.uThr.value = i === 0 ? 0.9 : 0; this.pass(this.down, m); src = m; });
    this.r.autoClear = false;
    for (let i = this.mips.length - 1; i > 0; i--) { this.up.uniforms.t.value = this.mips[i].texture; this.up.uniforms.uTexel.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); this.pass(this.up, this.mips[i - 1]); }
    this.r.autoClear = true;
    this.final.uniforms.tColor.value = this.compRT.texture; this.final.uniforms.tBloom.value = this.mips[0].texture;
    this.pass(this.final, null);
  }
  disposeTargets() { this.targets.forEach(t => t.dispose()); this.depth?.dispose(); this.targets = []; }
  dispose() { this.disposeTargets(); [this.dof, this.compose, this.down, this.up, this.final].forEach(m => m.dispose()); this.quad.geometry.dispose(); }
}
