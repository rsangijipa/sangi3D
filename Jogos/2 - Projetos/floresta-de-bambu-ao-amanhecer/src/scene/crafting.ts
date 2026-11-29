import * as THREE from 'three';
import type { BambooTextureLibrary } from './pbr';
import { buildCraftModel, type CraftModelInstance } from './model';
import {
  groundHeightAt,
  PLAYABLE_RADIUS,
  WATER_LEVEL,
  type BridgeSpec,
} from './terrain';
import { CRAFT_CATALOG, type CraftType, type PlacedStructureInfo } from '../types';

const STORAGE_KEY = 'floresta-bambu:estruturas-v1';

interface SavedCraftRecord {
  id: string;
  type: CraftType;
  x: number;
  z: number;
  rotationY: number;
  active: boolean;
}

interface PlacedCraftRuntime {
  info: PlacedStructureInfo;
  model: CraftModelInstance;
  rockerCycle: number;
  chimeCooldown: number;
  walkwaySpec?: BridgeSpec;
}

export interface CraftingSystem {
  group: THREE.Group;
  previewGroup: THREE.Group;
  getPlacedList: () => PlacedStructureInfo[];
  getSelectedInfo: () => PlacedStructureInfo | null;
  getExtraWalkways: () => BridgeSpec[];
  setPreviewType: (type: CraftType) => void;
  setPreviewVisible: (visible: boolean) => void;
  rotatePreview: (deltaRad?: number) => void;
  updatePreviewPosition: (worldPos: THREE.Vector3) => boolean;
  placeAtPreview: () => PlacedStructureInfo | null;
  selectByRaycaster: (raycaster: THREE.Raycaster) => PlacedStructureInfo | null;
  clearSelection: () => void;
  rotateSelected: () => boolean;
  triggerSelected: (onSound: (type: CraftType, pos: THREE.Vector3) => void) => string | null;
  removeSelected: () => boolean;
  clearAll: () => void;
  getSelectedEyeView: () => { position: THREE.Vector3; lookAt: THREE.Vector3; hideObject: THREE.Object3D } | null;
  update: (
    elapsed: number,
    dt: number,
    windStrength: number,
    lanternBoost: number,
    cameraPos: THREE.Vector3,
    onChime: (dist: number) => void,
    onShishiKnock: (dist: number) => void
  ) => void;
  dispose: () => void;
}

function getCraftLabel(type: CraftType): string {
  return CRAFT_CATALOG.find((c) => c.id === type)?.label ?? 'Estrutura de Bambu';
}

export function createCraftingSystem(textures: BambooTextureLibrary): CraftingSystem {
  const group = new THREE.Group();
  group.name = 'CraftedStructures';

  const previewGroup = new THREE.Group();
  previewGroup.name = 'CraftPreview';
  previewGroup.visible = false;

  const placed: PlacedCraftRuntime[] = [];
  let selectedId: string | null = null;
  let activePreviewType: CraftType = 'torii';
  let previewRotationY = 0;
  let previewValid = false;
  let previewMesh: THREE.Group | null = null;

  // Soft golden placement / selection ground ring
  const ringGeo = new THREE.RingGeometry(0.75, 0.92, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const previewRingMat = new THREE.MeshBasicMaterial({
    color: '#9ee0a8',
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const previewRing = new THREE.Mesh(ringGeo, previewRingMat);
  previewRing.position.y = 0.04;
  previewRing.userData.noAO = true;
  previewGroup.add(previewRing);

  const selectRingMat = new THREE.MeshBasicMaterial({
    color: '#e8c97e',
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const selectRing = new THREE.Mesh(ringGeo.clone(), selectRingMat);
  selectRing.visible = false;
  selectRing.userData.noAO = true;
  group.add(selectRing);

  const previewGhostMat = new THREE.MeshStandardMaterial({
    color: '#a9e6b2',
    emissive: '#3c7a48',
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.48,
    roughness: 0.4,
    depthWrite: false,
  });

  function rebuildPreviewGhost(type: CraftType) {
    if (previewMesh) {
      previewGroup.remove(previewMesh);
      previewMesh.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.geometry.dispose();
      });
    }
    const built = buildCraftModel(type, textures);
    built.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.material = previewGhostMat;
        obj.castShadow = false;
        obj.receiveShadow = false;
        obj.userData.noAO = true;
      } else if (obj instanceof THREE.PointLight) {
        obj.visible = false;
      }
    });
    previewMesh = built.group;
    previewGroup.add(previewMesh);

    const radius = CRAFT_CATALOG.find((c) => c.id === type)?.footprintRadius ?? 0.9;
    previewRing.scale.setScalar(radius);
  }

  function saveToStorage() {
    try {
      const records: SavedCraftRecord[] = placed.map((p) => ({
        id: p.info.id,
        type: p.info.type,
        x: p.info.x,
        z: p.info.z,
        rotationY: p.info.rotationY,
        active: p.info.active,
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch {
      // Ignore storage quota errors
    }
  }

  function instantiateRecord(rec: SavedCraftRecord): PlacedCraftRuntime {
    const model = buildCraftModel(rec.type, textures);
    const y =
      rec.type === 'passarela'
        ? Math.max(WATER_LEVEL + 0.16, groundHeightAt(rec.x, rec.z))
        : groundHeightAt(rec.x, rec.z);

    model.group.position.set(rec.x, y, rec.z);
    model.group.rotation.y = rec.rotationY;
    model.group.userData.craftId = rec.id;
    model.group.traverse((o) => {
      o.userData.craftId = rec.id;
    });
    group.add(model.group);

    const runtime: PlacedCraftRuntime = {
      info: {
        id: rec.id,
        type: rec.type,
        label: getCraftLabel(rec.type),
        x: rec.x,
        y,
        z: rec.z,
        rotationY: rec.rotationY,
        active: rec.active,
      },
      model,
      rockerCycle: Math.random() * 6,
      chimeCooldown: 0,
      walkwaySpec:
        rec.type === 'passarela'
          ? {
              id: rec.id,
              centerX: rec.x,
              centerZ: rec.z,
              angle: rec.rotationY,
              length: 2.6,
              width: 1.25,
              archHeight: 0.05,
              deckBaseY: y + 0.08,
            }
          : undefined,
    };

    placed.push(runtime);
    return runtime;
  }

  function loadFromStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as SavedCraftRecord[];
      if (!Array.isArray(parsed)) return;
      for (const rec of parsed.slice(0, 24)) {
        if (rec && typeof rec.x === 'number' && typeof rec.z === 'number' && rec.type) {
          instantiateRecord(rec);
        }
      }
    } catch {
      // Ignore corrupt storage
    }
  }

  function validatePlacement(x: number, z: number, type: CraftType): boolean {
    const r = Math.hypot(x, z);
    if (r > PLAYABLE_RADIUS - 2.0) return false;
    const gh = groundHeightAt(x, z);
    // Passarela can span shallow creek water; others require dry ground above water
    if (type !== 'passarela' && gh < WATER_LEVEL + 0.04) return false;

    const myRad = CRAFT_CATALOG.find((c) => c.id === type)?.footprintRadius ?? 0.9;
    for (const p of placed) {
      const otherRad = CRAFT_CATALOG.find((c) => c.id === p.info.type)?.footprintRadius ?? 0.9;
      if (Math.hypot(p.info.x - x, p.info.z - z) < (myRad + otherRad) * 0.68) {
        return false;
      }
    }
    return true;
  }

  function updateSelectionRing() {
    const found = placed.find((p) => p.info.id === selectedId);
    if (!found) {
      selectRing.visible = false;
      return;
    }
    const rad = CRAFT_CATALOG.find((c) => c.id === found.info.type)?.footprintRadius ?? 0.9;
    selectRing.position.set(found.info.x, found.info.y + 0.045, found.info.z);
    selectRing.scale.setScalar(rad * 1.12);
    selectRing.visible = true;
  }

  rebuildPreviewGhost(activePreviewType);
  loadFromStorage();

  return {
    group,
    previewGroup,
    getPlacedList: () => placed.map((p) => ({ ...p.info })),
    getSelectedInfo: () => {
      const found = placed.find((p) => p.info.id === selectedId);
      return found ? { ...found.info } : null;
    },
    getExtraWalkways: () =>
      placed.filter((p) => p.walkwaySpec).map((p) => p.walkwaySpec!),
    setPreviewType: (type: CraftType) => {
      activePreviewType = type;
      rebuildPreviewGhost(type);
    },
    setPreviewVisible: (visible: boolean) => {
      previewGroup.visible = visible;
    },
    rotatePreview: (deltaRad = Math.PI / 4) => {
      previewRotationY = (previewRotationY + deltaRad) % (Math.PI * 2);
      previewGroup.rotation.y = previewRotationY;
    },
    updatePreviewPosition: (worldPos: THREE.Vector3) => {
      const y =
        activePreviewType === 'passarela'
          ? Math.max(WATER_LEVEL + 0.16, groundHeightAt(worldPos.x, worldPos.z))
          : groundHeightAt(worldPos.x, worldPos.z);
      previewGroup.position.set(worldPos.x, y, worldPos.z);
      previewGroup.rotation.y = previewRotationY;
      previewValid = validatePlacement(worldPos.x, worldPos.z, activePreviewType);
      const col = previewValid ? '#9ee0a8' : '#e08578';
      previewGhostMat.color.set(col);
      previewGhostMat.emissive.set(previewValid ? '#3c7a48' : '#7a2c24');
      previewRingMat.color.set(col);
      return previewValid;
    },
    placeAtPreview: () => {
      if (!previewGroup.visible || !previewValid || placed.length >= 24) return null;
      const rec: SavedCraftRecord = {
        id: `craft_${Date.now()}_${Math.floor(Math.random() * 999)}`,
        type: activePreviewType,
        x: previewGroup.position.x,
        z: previewGroup.position.z,
        rotationY: previewRotationY,
        active: true,
      };
      const item = instantiateRecord(rec);
      selectedId = item.info.id;
      updateSelectionRing();
      saveToStorage();
      return { ...item.info };
    },
    selectByRaycaster: (raycaster: THREE.Raycaster) => {
      const roots = placed.map((p) => p.model.group);
      const hits = raycaster.intersectObjects(roots, true);
      if (hits.length === 0) return null;
      const craftId = hits[0].object.userData.craftId as string | undefined;
      if (!craftId) return null;
      selectedId = craftId;
      updateSelectionRing();
      const found = placed.find((p) => p.info.id === craftId);
      return found ? { ...found.info } : null;
    },
    clearSelection: () => {
      selectedId = null;
      selectRing.visible = false;
    },
    rotateSelected: () => {
      const found = placed.find((p) => p.info.id === selectedId);
      if (!found) return false;
      found.info.rotationY = (found.info.rotationY + Math.PI / 4) % (Math.PI * 2);
      found.model.group.rotation.y = found.info.rotationY;
      if (found.walkwaySpec) {
        found.walkwaySpec.angle = found.info.rotationY;
      }
      saveToStorage();
      return true;
    },
    triggerSelected: (onSound) => {
      const found = placed.find((p) => p.info.id === selectedId);
      if (!found) return null;
      const pos = new THREE.Vector3(found.info.x, found.info.y + 1, found.info.z);
      if (found.info.type === 'lanterna') {
        found.info.active = !found.info.active;
        saveToStorage();
        onSound('lanterna', pos);
        return found.info.active ? 'Lanterna artesanal acesa' : 'Lanterna apagada suavemente';
      }
      if (found.info.type === 'fonte') {
        found.rockerCycle = 5.4; // trigger immediate tip
        onSound('fonte', pos);
        return 'O bambu da fonte basculou com toque oco';
      }
      if (found.info.type === 'sino') {
        found.chimeCooldown = 0;
        onSound('sino', pos);
        return 'Os tubos do sino ressoaram na brisa';
      }
      onSound(found.info.type, pos);
      return `${found.info.label} ajustado no lugar`;
    },
    removeSelected: () => {
      const idx = placed.findIndex((p) => p.info.id === selectedId);
      if (idx === -1) return false;
      const [removed] = placed.splice(idx, 1);
      group.remove(removed.model.group);
      removed.model.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      selectedId = null;
      selectRing.visible = false;
      saveToStorage();
      return true;
    },
    clearAll: () => {
      for (const p of placed) {
        group.remove(p.model.group);
        p.model.group.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
            else obj.material.dispose();
          }
        });
      }
      placed.length = 0;
      selectedId = null;
      selectRing.visible = false;
      saveToStorage();
    },
    getSelectedEyeView: () => {
      const found = placed.find((p) => p.info.id === selectedId);
      if (!found) return null;
      const eyeH = found.info.type === 'banco' ? 1.15 : found.info.type === 'torii' ? 1.65 : 1.38;
      const pos = new THREE.Vector3(found.info.x, found.info.y + eyeH, found.info.z);
      const forward = new THREE.Vector3(
        Math.sin(found.info.rotationY),
        -0.06,
        Math.cos(found.info.rotationY)
      );
      const lookAt = pos.clone().addScaledVector(forward, 6.0);
      return { position: pos, lookAt, hideObject: found.model.group };
    },
    update: (elapsed, dt, windStrength, lanternBoost, cameraPos, onChime, onShishiKnock) => {
      for (const p of placed) {
        // Animate bamboo wind chime tubes
        if (p.model.chimeTubes) {
          const sway = 0.08 + windStrength * 0.36;
          p.model.chimeTubes.forEach((tube, idx) => {
            tube.rotation.z = Math.sin(elapsed * (2.2 + idx * 0.35) + idx) * sway;
            tube.rotation.x = Math.cos(elapsed * (1.8 + idx * 0.28) + idx * 1.4) * sway * 0.7;
          });
          p.chimeCooldown -= dt;
          if (p.chimeCooldown <= 0 && windStrength > 0.25 && Math.random() < windStrength * dt * 0.8) {
            p.chimeCooldown = 1.4 + Math.random() * 2.2;
            const dist = Math.hypot(cameraPos.x - p.info.x, cameraPos.z - p.info.z);
            onChime(dist);
          }
        }

        // Animate placed shishi-odoshi rocker cycle
        if (p.model.rockerPivot) {
          const prev = p.rockerCycle;
          p.rockerCycle = (p.rockerCycle + dt) % 6.2;
          let angle = -0.24;
          if (p.rockerCycle > 4.6 && p.rockerCycle < 5.35) {
            const u = (p.rockerCycle - 4.6) / 0.75;
            angle = -0.24 + Math.sin(u * Math.PI * 0.5) * 0.62;
          } else if (p.rockerCycle >= 5.35 && p.rockerCycle < 5.72) {
            const u = (p.rockerCycle - 5.35) / 0.37;
            angle = 0.38 - u * 0.62;
          }
          if (prev < 5.68 && p.rockerCycle >= 5.68) {
            const dist = Math.hypot(cameraPos.x - p.info.x, cameraPos.z - p.info.z);
            onShishiKnock(dist);
          }
          p.model.rockerPivot.rotation.z = angle;
        }

        // Animate placed artisanal bamboo lantern flicker
        if (p.model.flameMesh && p.model.pointLight) {
          const mat = p.model.flameMesh.material as THREE.MeshStandardMaterial;
          if (p.info.active) {
            const flicker =
              0.88 + Math.sin(elapsed * 7.4 + p.info.x) * 0.08 + Math.cos(elapsed * 12.1 + p.info.z) * 0.05;
            mat.emissiveIntensity = (1.4 + lanternBoost * 0.55) * flicker;
            p.model.pointLight.intensity = (1.6 + lanternBoost * 1.4) * flicker;
          } else {
            mat.emissiveIntensity = 0.04;
            p.model.pointLight.intensity = 0;
          }
        }
      }
    },
    dispose: () => {
      ringGeo.dispose();
      previewRingMat.dispose();
      selectRingMat.dispose();
      previewGhostMat.dispose();
      placed.forEach((p) => {
        p.model.group.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
            else obj.material.dispose();
          }
        });
      });
    },
  };
}
