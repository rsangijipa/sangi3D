// Render polish: image-based lighting from a procedural room, warm pendant
// lamps over the benches, and optional bloom for the upper graphics profiles.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/** Local fills along the rear wall. The benches stay clear in overhead views. */
export const LAMPS: Array<[number, number, number]> = [
  [-2.35, 2.17, -2.36],
  [0.1, 2.17, -2.36],
  [2.35, 2.17, -2.36],
];

export interface Pipeline {
  render(): void;
  setSize(w: number, h: number): void;
  setBloom(on: boolean): void;
  dispose(): void;
}

export function createPipeline(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): Pipeline {
  // Background as a scene colour so it stays colour-managed through the composer.
  scene.background = new THREE.Color(0x24352a);
  // Soft reflections for glass, glaze and metal.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment(renderer);
  const environment = pmrem.fromScene(room, 0.04);
  scene.environment = environment.texture;
  room.dispose();
  pmrem.dispose();

  const fixtures = LAMPS.map(([x, y, z]) => {
    const light = new THREE.PointLight(0xffc990, 2.4, 5, 1.8);
    light.position.set(x, y, z);
    return light;
  });
  scene.add(...fixtures);

  let composer: EffectComposer | null = null;
  function releaseBloom() {
    if (!composer) return;
    composer.passes.forEach((pass) => pass.dispose());
    composer.dispose();
    composer = null;
  }
  return {
    render: () => (composer ? composer.render() : renderer.render(scene, camera)),
    setBloom(on) {
      if (!on) {
        releaseBloom();
      } else if (!composer) {
        composer = new EffectComposer(renderer);
        composer.addPass(new RenderPass(scene, camera));
        composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.35, 0.97));
        composer.addPass(new OutputPass());
      }
    },
    setSize: (w, h) => {
      composer?.setPixelRatio(renderer.getPixelRatio());
      composer?.setSize(w, h);
    },
    dispose() {
      releaseBloom();
      scene.remove(...fixtures);
      scene.environment = null;
      environment.dispose();
    },
  };
}
