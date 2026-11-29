import * as THREE from 'three';

// Estúdio fotográfico profissional com proporções, grade, distância focal,
// fundo transparente opcional e galeria local em IndexedDB.
export class PhotographyStudio {
  constructor(renderer, scene, camera, audio) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.audio = audio;

    this.aspect = '4:5'; // 'free' | '1:1' | '4:5' | '9:16' | '16:9'
    this.showGrid = false;
    this.transparentBg = false;
    this.focalMm = 50;
    this.resolutionScale = 1.5;

    this.dbName = 'florista_photos_v3';
    this.storeName = 'photos';
    this._dbPromise = this._openDB();
  }

  _openDB() {
    if (!window.indexedDB) return Promise.resolve(null);
    return new Promise((resolve) => {
      const req = indexedDB.open(this.dbName, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(this.storeName)) {
          db.createObjectStore(this.storeName, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
  }

  setFocalMm(mm) {
    this.focalMm = Math.max(24, Math.min(135, mm));
    // Aproximação de FOV vertical para sensor 35mm full-frame (altura 24mm)
    const fovRad = 2 * Math.atan(24 / (2 * this.focalMm));
    this.camera.fov = THREE.MathUtils.radToDeg(fovRad);
    this.camera.updateProjectionMatrix();
  }

  getAspectValue() {
    switch (this.aspect) {
      case '1:1': return 1;
      case '4:5': return 4 / 5;
      case '9:16': return 9 / 16;
      case '16:9': return 16 / 9;
      default: return null;
    }
  }

  captureDataURL({ transparent = this.transparentBg, width = 1200 } = {}) {
    const prevBg = this.scene.background;
    const prevClearAlpha = this.renderer.getClearAlpha();
    const prevSize = new THREE.Vector2();
    this.renderer.getSize(prevSize);
    const prevPixelRatio = this.renderer.getPixelRatio();
    const prevAspect = this.camera.aspect;

    const targetRatio = this.getAspectValue() || (prevSize.x / Math.max(1, prevSize.y));
    const maxDim = Math.min(2400, Math.max(400, width));
    const outW = Math.round(maxDim);
    const outH = Math.round(maxDim / targetRatio);

    if (transparent) {
      this.scene.background = null;
      this.renderer.setClearAlpha(0);
    }

    this.renderer.setPixelRatio(1);
    this.renderer.setSize(outW, outH, false);
    this.camera.aspect = outW / outH;
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);

    const dataUrl = this.renderer.domElement.toDataURL('image/png');

    // Restaura estado original
    this.scene.background = prevBg;
    this.renderer.setClearAlpha(prevClearAlpha);
    this.renderer.setPixelRatio(prevPixelRatio);
    this.renderer.setSize(prevSize.x, prevSize.y, false);
    this.camera.aspect = prevAspect;
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);

    this.audio?.play('shutter');
    return dataUrl;
  }

  async saveToGallery(title, dataUrl) {
    const entry = {
      id: `ph_${Date.now()}`,
      title: title || 'Arranjo Flor de Ipê',
      createdAt: new Date().toISOString(),
      aspect: this.aspect,
      dataUrl,
    };
    const db = await this._dbPromise;
    if (!db) return entry;
    await new Promise((resolve) => {
      const tx = db.transaction(this.storeName, 'readwrite');
      tx.objectStore(this.storeName).put(entry);
      tx.oncomplete = resolve;
      tx.onerror = resolve;
    });
    return entry;
  }

  async listGallery() {
    const db = await this._dbPromise;
    if (!db) return [];
    return new Promise((resolve) => {
      const tx = db.transaction(this.storeName, 'readonly');
      const req = tx.objectStore(this.storeName).getAll();
      req.onsuccess = () => resolve((req.result || []).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      req.onerror = () => resolve([]);
    });
  }

  async deletePhoto(id) {
    const db = await this._dbPromise;
    if (!db) return;
    await new Promise((resolve) => {
      const tx = db.transaction(this.storeName, 'readwrite');
      tx.objectStore(this.storeName).delete(id);
      tx.oncomplete = resolve;
      tx.onerror = resolve;
    });
  }
}
