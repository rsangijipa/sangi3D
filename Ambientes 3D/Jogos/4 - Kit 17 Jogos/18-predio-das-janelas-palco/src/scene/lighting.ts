/**
 * Iluminação do estúdio.
 *
 * Uma luz principal direcional (com sombra, vinda da direita — como no mockup,
 * projetando a sombra longa para a esquerda), preenchimento hemisférico e um
 * ambiente procedural (equiretangular gerada em código) para reflexos.
 * Nenhuma luz decorativa "sem fonte visível": a fonte principal é a luz do
 * estúdio, represented pelo piso claro e pelo contraste sombra/propriedade.
 */
import * as THREE from 'three';
import type { WebGPURenderer } from 'three/webgpu';

export interface Iluminacao {
  principal: THREE.DirectionalLight;
  preenchimento: THREE.HemisphereLight;
  ambiente: THREE.DirectionalLight;
  environment: THREE.Texture;
  dispose(): void;
}

/** Textura equiretangular procedural: céu de estúdio quente e piso bege. */
function criarEnvironment(renderer: WebGPURenderer): THREE.Texture {
  const largura = 128;
  const altura = 64;
  const dados = new Uint8Array(largura * altura * 4);
  for (let y = 0; y < altura; y += 1) {
    const v = y / (altura - 1);
    for (let x = 0; x < largura; x += 1) {
      const u = x / (largura - 1);
      // Gradiente vertical: topo claro e frio, base quente.
      let r = 236 - v * 34;
      let g = 232 - v * 44;
      let b = 222 - v * 58;
      // Janela de luz (fonte principal) à direita do horizonte.
      const d = Math.hypot((u - 0.78) * 2.1, (v - 0.28) * 1.5);
      const brilho = Math.max(0, 1 - d) ** 2.4;
      r = Math.min(255, r + brilho * 40);
      g = Math.min(255, g + brilho * 32);
      b = Math.min(255, b + brilho * 18);
      const i = (y * largura + x) * 4;
      dados[i] = r;
      dados[i + 1] = g;
      dados[i + 2] = b;
      dados[i + 3] = 255;
    }
  }
  const textura = new THREE.DataTexture(dados, largura, altura, THREE.RGBAFormat);
  textura.mapping = THREE.EquirectangularReflectionMapping;
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.needsUpdate = true;
  void renderer;
  return textura;
}

/** Monta as luzes da cena. */
export function criarIluminacao(scene: THREE.Scene, renderer: WebGPURenderer): Iluminacao {
  // Luz principal: vem da direita e de cima, com sombra longa e suave.
  const principal = new THREE.DirectionalLight(new THREE.Color('#fff3de'), 2.4);
  principal.position.set(6.2, 7.6, 5.4);
  principal.castShadow = true;
  principal.shadow.mapSize.set(2048, 2048);
  principal.shadow.camera.near = 1;
  principal.shadow.camera.far = 26;
  principal.shadow.camera.left = -5.5;
  principal.shadow.camera.right = 5.5;
  principal.shadow.camera.top = 7;
  principal.shadow.camera.bottom = -2;
  principal.shadow.bias = -0.0008;
  principal.shadow.normalBias = 0.02;
  principal.shadow.radius = 3;
  scene.add(principal);
  scene.add(principal.target);
  principal.target.position.set(-0.2, 1.9, 0);

  // Preenchimento do céu (frio) contra o rebote do piso (quente).
  const preenchimento = new THREE.HemisphereLight(
    new THREE.Color('#dbe6ee'),
    new THREE.Color('#9c7c58'),
    0.85,
  );
  scene.add(preenchimento);

  // Rebote frontal suave (sem sombra) para o rosto dos palcos.
  const ambiente = new THREE.DirectionalLight(new THREE.Color('#f6e2c4'), 0.35);
  ambiente.position.set(-2.4, 2.6, 6.5);
  scene.add(ambiente);

  const environment = criarEnvironment(renderer);
  scene.environment = environment;
  scene.environmentIntensity = 0.55;

  return {
    principal,
    preenchimento,
    ambiente,
    environment,
    dispose() {
      environment.dispose();
      scene.remove(principal);
      scene.remove(principal.target);
      scene.remove(preenchimento);
      scene.remove(ambiente);
    },
  };
}
