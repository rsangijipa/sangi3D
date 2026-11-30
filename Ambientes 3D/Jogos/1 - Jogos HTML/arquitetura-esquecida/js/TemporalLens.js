import * as THREE from 'three';

/**
 * TemporalLens — Circular overlay showing the historical scene
 * rendered to a WebGLRenderTarget, composited via a canvas overlay.
 *
 * Usage:
 *   const lens = new TemporalLens(renderer, histScene, camera);
 *   lens.mount(containerEl);  // appends canvas overlay
 *   lens.enable(true);
 *   // In render loop, BEFORE main render:
 *   lens.renderHistorical(camera);
 *   // After main render, update overlay:
 *   lens.composite();
 */
export class TemporalLens {
  constructor(renderer, histScene, camera) {
    this.renderer = renderer;
    this.histScene = histScene;  // scene showing only historical objects
    this.camera = camera;
    this.enabled = false;
    this.radius = 160;   // px
    this.posX = 0.5;     // normalized 0–1 from left
    this.posY = 0.5;     // normalized 0–1 from top
    this._tHistorical = 1; // timeline value used for hist scene

    // Render target — 350×350 is fast and sharp enough for the lens circle
    this._rt = new THREE.WebGLRenderTarget(350, 350, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });

    // Canvas overlay
    this._canvas = document.createElement('canvas');
    this._canvas.style.cssText = `
      position:absolute; top:0; left:0; width:100%; height:100%;
      pointer-events:none; z-index:12;
    `;
    this._ctx = this._canvas.getContext('2d');
    this._mounted = false;

    this._readPixels = new Uint8Array(350 * 350 * 4);
    this._imageData = null;
  }

  mount(container) {
    if (this._mounted) return;
    container.appendChild(this._canvas);
    this._mounted = true;
    this._resize();
    window.addEventListener('resize', () => this._resize());
  }

  _resize() {
    this._canvas.width = this._canvas.offsetWidth || window.innerWidth;
    this._canvas.height = this._canvas.offsetHeight || window.innerHeight;
  }

  enable(on = true) {
    this.enabled = Boolean(on);
    if (!on && this._mounted) {
      const c = this._ctx;
      c.clearRect(0, 0, this._canvas.width, this._canvas.height);
    }
  }

  setPosition(nx, ny) {
    this.posX = Math.max(0.05, Math.min(0.95, nx));
    this.posY = Math.max(0.05, Math.min(0.95, ny));
  }

  setRadius(r) {
    this.radius = Math.max(60, Math.min(320, r));
  }

  /**
   * Render the historical scene to the render target.
   * Call this BEFORE the main scene render, only when enabled.
   */
  renderHistorical() {
    if (!this.enabled) return;
    const prevTarget = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this._rt);
    this.renderer.clear();
    this.renderer.render(this.histScene, this.camera);
    this.renderer.setRenderTarget(prevTarget);

    // Read pixels for canvas compositing
    this.renderer.readRenderTargetPixels(this._rt, 0, 0, 350, 350, this._readPixels);
    this._imageData = new ImageData(
      new Uint8ClampedArray(this._readPixels.buffer),
      350, 350
    );
  }

  /**
   * Draw the circular lens overlay using canvas2D.
   * Call AFTER the main WebGL render.
   */
  composite() {
    if (!this.enabled || !this._imageData || !this._mounted) return;

    const W = this._canvas.width;
    const H = this._canvas.height;
    if (W === 0 || H === 0) return;

    const c = this._ctx;
    c.clearRect(0, 0, W, H);

    const cx = this.posX * W;
    const cy = this.posY * H;
    const r  = this.radius;

    // Clip circle
    c.save();
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.clip();

    // Draw historical render target (flipped Y because WebGL is bottom-up)
    // Create offscreen canvas from ImageData
    const off = document.createElement('canvas');
    off.width = 350; off.height = 350;
    const offCtx = off.getContext('2d');
    offCtx.putImageData(this._imageData, 0, 0);

    // Mirror Y
    c.save();
    c.translate(cx, cy + r);
    c.scale(1, -1);
    c.drawImage(off, -r, 0, r * 2, r * 2);
    c.restore();

    c.restore();

    // Lens border
    c.save();
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.strokeStyle = '#d6ba84';
    c.lineWidth = 3;
    c.stroke();

    // Label
    c.font = 'bold 13px Georgia, serif';
    c.fillStyle = '#d6ba84';
    c.textAlign = 'center';
    c.fillText('1924', cx, cy + r + 18);

    c.restore();
  }

  dispose() {
    this._rt.dispose();
    if (this._mounted && this._canvas.parentElement) {
      this._canvas.parentElement.removeChild(this._canvas);
    }
  }
}
