import * as THREE from 'three';
import type { QualityProfile } from '../core/quality';
import { ValueNoise } from '../core/textures';
import type { FoodState, PhysarumNetwork } from '../sim/network';

interface FoodVisual {
  state: FoodState;
  group: THREE.Group;
  halo: THREE.Mesh;
  ring: THREE.Mesh;
  light: THREE.PointLight;
  pick: THREE.Mesh;
  materials: THREE.Material[];
  scale: number;
}

/**
 * Fontes de alimento: pequenos grãos de aveia sobre a placa úmida, com halo
 * quente que marca a zona de influência e permite ler o papel de cada fonte.
 */
export class FoodField {
  readonly group = new THREE.Group();
  readonly pickables: THREE.Mesh[] = [];

  private visuals = new Map<number, FoodVisual>();
  private overrides = new Map<number, { x: number; z: number }>();
  private noise = new ValueNoise(17);
  private grainGeometry: THREE.BufferGeometry;
  private grainMaterial: THREE.MeshStandardMaterial;
  private haloMaterial: THREE.MeshBasicMaterial;
  private ringMaterial: THREE.MeshBasicMaterial;
  private haloGeometry: THREE.PlaneGeometry;
  private ringGeometry: THREE.RingGeometry;
  private pickGeometry: THREE.SphereGeometry;
  private pickMaterial: THREE.MeshBasicMaterial;

  constructor(private profile: QualityProfile, haloTexture: THREE.Texture) {
    this.grainGeometry = new THREE.IcosahedronGeometry(1, 1);
    this.grainMaterial = new THREE.MeshStandardMaterial({
      color: 0xcdb98e,
      roughness: 0.44,
      metalness: 0,
      envMapIntensity: 0.9,
      emissive: 0x1a1206,
      emissiveIntensity: 1,
    });
    this.haloGeometry = new THREE.PlaneGeometry(1, 1);
    this.haloMaterial = new THREE.MeshBasicMaterial({
      map: haloTexture,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      color: 0xffbe63,
    });
    this.ringGeometry = new THREE.RingGeometry(0.052, 0.06, 40);
    this.ringMaterial = new THREE.MeshBasicMaterial({
      color: 0xffd08a,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.pickGeometry = new THREE.SphereGeometry(0.055, 8, 6);
    this.pickMaterial = new THREE.MeshBasicMaterial({ visible: false });
  }

  private createVisual(state: FoodState): FoodVisual {
    const group = new THREE.Group();
    const materials: THREE.Material[] = [];

    const count = this.profile.name === 'desktop' ? 6 : 4;
    for (let i = 0; i < count; i++) {
      const material = this.grainMaterial.clone();
      const tone = 0.82 + this.noise.at(state.seed * 13 + i, 2.3) * 0.4;
      material.color = new THREE.Color(0xcdb98e).multiplyScalar(tone);
      materials.push(material);
      const mesh = new THREE.Mesh(this.grainGeometry, material);
      const s = 0.011 + this.noise.at(i * 3.7, state.seed * 5.1) * 0.011;
      mesh.scale.set(s * (0.8 + this.noise.at(i, 9) * 0.5), s * 0.72, s * (0.8 + this.noise.at(i, 4) * 0.5));
      mesh.position.set(
        (this.noise.at(i * 2.1, 1.1) - 0.5) * 0.028,
        s * 0.5,
        (this.noise.at(i * 1.7, 6.4) - 0.5) * 0.028,
      );
      mesh.rotation.set(this.noise.at(i, 3) * 3, this.noise.at(i, 7) * 3, this.noise.at(i, 8) * 3);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }

    const halo = new THREE.Mesh(this.haloGeometry, this.haloMaterial.clone());
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.0016;
    halo.scale.setScalar(0.19);
    halo.renderOrder = 3;
    materials.push(halo.material as THREE.Material);
    group.add(halo);

    const ring = new THREE.Mesh(this.ringGeometry, this.ringMaterial.clone());
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.0022;
    ring.renderOrder = 4;
    materials.push(ring.material as THREE.Material);
    group.add(ring);

    const light = new THREE.PointLight(0xffc178, 0.22, 0.42, 2);
    light.position.set(0, 0.035, 0);
    group.add(light);

    const pick = new THREE.Mesh(this.pickGeometry, this.pickMaterial);
    pick.position.y = 0.02;
    pick.userData.foodId = state.id;
    group.add(pick);
    this.pickables.push(pick);

    group.position.set(state.x, 0, state.z);
    this.group.add(group);

    return { state, group, halo, ring, light, pick, materials, scale: 1 };
  }

  /** Mantém os visuais em sincronia com o estado da rede. */
  sync(network: PhysarumNetwork, time: number, selectedId: number): void {
    const alive = new Set<number>();
    for (const state of network.foods) {
      alive.add(state.id);
      let visual = this.visuals.get(state.id);
      if (!visual) {
        visual = this.createVisual(state);
        this.visuals.set(state.id, visual);
      }
      const dissolve = state.dying > 0 ? Math.max(0, 1 - state.dying) : 1;
      const selected = state.id === selectedId ? 1 : 0;
      const override = this.overrides.get(state.id);
      visual.group.position.x = override ? override.x : state.x;
      visual.group.position.z = override ? override.z : state.z;
      visual.group.scale.setScalar(dissolve * (1 + selected * 0.08));

      const pulse = 0.5 + 0.5 * Math.sin(time * 1.15 + state.seed * 6.28);
      const haloMaterial = visual.halo.material as THREE.MeshBasicMaterial;
      haloMaterial.opacity = (0.34 + pulse * 0.16 + selected * 0.35) * dissolve;
      visual.halo.scale.setScalar(0.185 + pulse * 0.02 + selected * 0.03);
      const ringMaterial = visual.ring.material as THREE.MeshBasicMaterial;
      ringMaterial.opacity = (0.2 + pulse * 0.12 + selected * 0.5) * dissolve;
      visual.ring.scale.setScalar(1 + pulse * 0.05 + selected * 0.12);
      visual.light.intensity = (0.16 + pulse * 0.08 + selected * 0.12) * dissolve;
      visual.light.distance = 0.36 + pulse * 0.05;
    }

    for (const [id, visual] of this.visuals) {
      if (alive.has(id)) continue;
      this.group.remove(visual.group);
      for (const material of visual.materials) material.dispose();
      const pickIndex = this.pickables.indexOf(visual.pick);
      if (pickIndex >= 0) this.pickables.splice(pickIndex, 1);
      this.visuals.delete(id);
    }
  }

  /** World position of a food (used by the camera for the macro shot). */
  positionOf(foodId: number): THREE.Vector3 | null {
    const visual = this.visuals.get(foodId);
    return visual ? visual.group.position.clone() : null;
  }

  /** Posição provisória enquanto o usuário arrasta a fonte. */
  setOverride(foodId: number, x: number, z: number): void {
    this.overrides.set(foodId, { x, z });
  }

  clearOverrides(): void {
    this.overrides.clear();
  }

  dispose(): void {
    for (const visual of this.visuals.values()) {
      for (const material of visual.materials) material.dispose();
    }
    this.visuals.clear();
    this.pickables.length = 0;
    this.grainGeometry.dispose();
    this.grainMaterial.dispose();
    this.haloMaterial.dispose();
    this.ringMaterial.dispose();
    this.haloGeometry.dispose();
    this.ringGeometry.dispose();
    this.pickGeometry.dispose();
    this.pickMaterial.dispose();
  }
}
