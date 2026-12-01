import * as T from 'three';
// Depth-aware lens pass. Only geometry beyond the focal subject is blurred;
// all source pixels come from the procedural 3D scene.
export class FocusPass{
 constructor(renderer){this.renderer=renderer;this.stats={calls:0,triangles:0};this.target=new T.WebGLRenderTarget(1,1,{minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true});this.target.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);this.target.texture.colorSpace=T.SRGBColorSpace;this.scene=new T.Scene();this.camera=new T.OrthographicCamera(-1,1,1,-1,0,1);this.uniforms={image:{value:this.target.texture},depth:{value:this.target.depthTexture},resolution:{value:new T.Vector2(1,1)},near:{value:.025},far:{value:70},focus:{value:5},strength:{value:1}};this.material=new T.ShaderMaterial({uniforms:this.uniforms,depthTest:false,depthWrite:false,vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:`
 uniform sampler2D image,depth;uniform vec2 resolution;uniform float near,far,focus,strength;varying vec2 vUv;
 float linearDepth(float d){return near*far/(far-d*(far-near));}
 void main(){float d=linearDepth(texture2D(depth,vUv).x);float blur=smoothstep(focus+.9,focus+5.,d)*strength;vec3 c=texture2D(image,vUv).rgb;float total=1.;for(int i=0;i<16;i++){float a=float(i)*2.399963;vec2 offset=vec2(cos(a),sin(a))*sqrt((float(i)+.5)/16.)*blur*18./resolution;float sd=linearDepth(texture2D(depth,vUv+offset).x);float w=smoothstep(focus+.5,focus+1.5,sd);c+=texture2D(image,vUv+offset).rgb*w;total+=w;}gl_FragColor=vec4(c/total,1.);
 #include <colorspace_fragment>
 }`});this.quad=new T.Mesh(new T.PlaneGeometry(2,2),this.material);this.scene.add(this.quad);}
 resize(w,h){this.target.setSize(w,h);this.uniforms.resolution.value.set(w,h);}
 render(scene,camera,focus,strength=1){this.uniforms.focus.value=focus;this.uniforms.strength.value=strength;const renderer=this.renderer;renderer.setRenderTarget(this.target);renderer.render(scene,camera);this.stats.calls=renderer.info.render.calls;this.stats.triangles=renderer.info.render.triangles;renderer.setRenderTarget(null);renderer.render(this.scene,this.camera);}
 dispose(){this.target.dispose();this.target.depthTexture.dispose();this.quad.geometry.dispose();this.material.dispose();}
}
