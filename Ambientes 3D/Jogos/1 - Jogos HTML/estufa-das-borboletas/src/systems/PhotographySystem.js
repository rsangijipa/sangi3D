/**
 * Sistema de fotografia profissional integrado ao renderizador 3D.
 * Captura imagens reais do canvas WebGL, identifica espécies no enquadramento,
 * armazena o álbum em IndexedDB (sem sobrecarregar localStorage) e exporta PNG/JPEG.
 */

import * as THREE from 'three';
import { BUTTERFLY_SPECIES, PLANT_SPECIES, BED_COORDS } from '../data/species.js';

const DB_NAME = 'estufa_album_db';
const STORE_NAME = 'photos';

export class PhotographySystem {
  constructor() {
    this.active = false;
    this.zoom = 1.0; // 1.0x .. 3.5x
    this.aperture = 4.0; // f/1.8 .. f/16
    this.exposureBias = 0; // -1 .. +1 EV
    this.manualFocus = false;
    this.focusDist = 2.5;
    this.showGrid = true;
    this.macro = false;
    this.photos = [];
    this.db = null;
    this._initDB();
  }

  async _initDB() {
    if (typeof indexedDB === 'undefined') return;
    try {
      this.db = await new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      await this.loadPhotos();
    } catch {
      this.db = null;
    }
  }

  async loadPhotos() {
    if (!this.db) return this.photos;
    try {
      const items = await new Promise((resolve, reject) => {
        const tx = this.db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
      this.photos = items.sort((a, b) => b.timestamp - a.timestamp);
    } catch {
      // Fallback em memória
    }
    return this.photos;
  }

  identifySubject(camera, simState, behaviorSystem) {
    if (!camera || !simState) return { subject: 'Estufa das Borboletas', detail: 'Vista geral' };
    const camDir = new THREE.Vector3();
    camera.getWorldDirection(camDir);
    const camPos = camera.position;

    let best = null;
    let bestScore = -Infinity;

    // Avalia borboletas adultas visíveis próximas ao centro do enquadramento
    if (behaviorSystem) {
      for (const rt of behaviorSystem.agents.values()) {
        const p = new THREE.Vector3(rt.body.pos.x, rt.body.pos.y, rt.body.pos.z);
        const toObj = p.clone().sub(camPos);
        const dist = toObj.length();
        if (dist > 14 || dist < 0.15) continue;
        const dot = toObj.normalize().dot(camDir);
        if (dot > 0.86) {
          const score = dot * 10 - dist * 0.5;
          if (score > bestScore) {
            bestScore = score;
            const sp = BUTTERFLY_SPECIES[rt.species];
            best = {
              subject: `${sp.commonName} (${sp.scientific})`,
              speciesId: sp.id,
              detail: rt.state === 'feed' ? 'Em alimentação' : rt.state === 'rest' || rt.state === 'bask' ? 'Pousada' : 'Em voo'
            };
          }
        }
      }
    }

    if (best) return best;

    // Caso não haja borboleta no centro, identifica o canteiro/planta mais alinhado
    for (let i = 0; i < 12; i++) {
      const p = simState.plants[i];
      if (!p) continue;
      const c = BED_COORDS[i];
      const pos = new THREE.Vector3(c.x, 1.05, c.z);
      const toObj = pos.clone().sub(camPos);
      const dist = toObj.length();
      const dot = toObj.normalize().dot(camDir);
      if (dot > 0.85 && dist < 12) {
        const sp = PLANT_SPECIES[p.type];
        return {
          subject: `${sp.name} (${sp.scientific})`,
          detail: `Canteiro ${i + 1} · ${sp.role}`
        };
      }
    }

    return { subject: 'Arquitetura da Estufa', detail: 'Jardim tropical' };
  }

  async capture(renderer, scene, camera, simState, behaviorSystem) {
    if (!renderer || !scene || !camera) return null;
    // Renderiza frame limpo imediatamente antes de capturar
    renderer.render(scene, camera);
    const dataUrl = renderer.domElement.toDataURL('image/jpeg', 0.9);
    const idInfo = this.identifySubject(camera, simState, behaviorSystem);

    const record = {
      id: `ph_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      day: Number(simState.day.toFixed(1)),
      weather: simState.env.weather,
      subject: idInfo.subject,
      speciesId: idInfo.speciesId || null,
      detail: idInfo.detail,
      zoom: this.zoom,
      aperture: this.aperture,
      dataUrl
    };

    this.photos.unshift(record);
    if (this.photos.length > 48) this.photos.pop();

    if (simState.stats) {
      simState.stats.photosTaken = (simState.stats.photosTaken || 0) + 1;
      if (idInfo.speciesId && !simState.stats.speciesObserved.includes(idInfo.speciesId)) {
        simState.stats.speciesObserved.push(idInfo.speciesId);
      }
    }

    if (this.db) {
      try {
        await new Promise((resolve, reject) => {
          const tx = this.db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).put(record);
          tx.oncomplete = resolve;
          tx.onerror = () => reject(tx.error);
        });
      } catch {
        // Segue em memória se quota exceder
      }
    }

    return record;
  }

  async deletePhoto(id) {
    this.photos = this.photos.filter((p) => p.id !== id);
    if (this.db) {
      try {
        const tx = this.db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(id);
      } catch {}
    }
  }

  exportPhoto(photo, format = 'png') {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
      const url = c.toDataURL(mime, 0.94);
      const a = document.createElement('a');
      a.href = url;
      a.download = `estufa-dia${photo.day}-${photo.id}.${format}`;
      a.click();
    };
    img.src = photo.dataUrl;
  }
}
