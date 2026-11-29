import * as THREE from 'three';
import { PAPERS } from '../data/catalog.js';
import { BOUQUET_ANCHOR } from '../world/FloristWorld.js';

// Simulação deformável de papéis/tecidos de embrulho com vincos persistentes,
// rigidez por material e cartão 3D com texto realmente renderizado.
export class PaperSimulation {
  constructor(scene, materials) {
    this.scene = scene;
    this.materials = materials;
    this.group = new THREE.Group();
    this.group.name = 'PaperAndCard';
    this.scene.add(this.group);

    this.paperId = null;
    this.foldAmount = 0.65; // 0 = aberto, 1 = bem envolvido
    this.coneFlare = 0.55;
    this.creaseStrength = 0.35;

    this.wrapMesh = null;
    this.cardMesh = null;
    this.cardText = '';
    this.cardStyle = { font: 'Georgia, serif', align: 'center', color: '#253c31', bg: '#f7f0e2' };
  }

  setPaper(paperId, opts = {}) {
    this.paperId = paperId;
    if (typeof opts.foldAmount === 'number') this.foldAmount = opts.foldAmount;
    if (typeof opts.coneFlare === 'number') this.coneFlare = opts.coneFlare;
    if (typeof opts.creaseStrength === 'number') this.creaseStrength = opts.creaseStrength;
    this.rebuildWrap();
  }

  rebuildWrap() {
    if (this.wrapMesh) {
      this.wrapMesh.geometry.dispose();
      this.group.remove(this.wrapMesh);
      this.wrapMesh = null;
    }
    if (!this.paperId) return;

    const def = PAPERS.find((p) => p.id === this.paperId) || PAPERS[0];
    const mat = this.materials.getPaperMaterial(def);

    // Malha paramétrica de folha dobrável envolvente com vincos persistentes
    const segU = 28;
    const segV = 14;
    const positions = [];
    const uvs = [];
    const indices = [];

    const wrapSpan = Math.PI * (0.95 + this.foldAmount * 0.95);
    const height = 0.28;
    const baseY = BOUQUET_ANCHOR.y - 0.15;

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      // Colarinho mais alto atrás e decote frontal suave para exibir as flores
      const y = baseY + v * height;
      const neckPinch = Math.exp(-Math.pow((v - 0.25) * 4.2, 2)) * 0.04;
      const radius = 0.068 + Math.pow(v, 1.35) * (0.11 + this.coneFlare * 0.07) - neckPinch;

      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const theta = (u - 0.5) * wrapSpan - Math.PI * 0.5;
        const frontDip = Math.max(0, Math.sin(theta)) * 0.07 * v;
        // Vincos persistentes modulados pela memória de dobramento do material
        const crease = Math.sin(u * Math.PI * 6) * 0.012 * def.crease * this.creaseStrength * v;
        const foldLip = v > 0.82 ? Math.sin(u * Math.PI * 3) * 0.016 * (1 - def.stiffness * 0.5) : 0;
        const r = radius + crease + foldLip;

        const x = BOUQUET_ANCHOR.x + Math.cos(theta) * r;
        const z = BOUQUET_ANCHOR.z + Math.sin(theta) * r;
        positions.push(x, y - frontDip, z);
        uvs.push(u, v);
      }
    }

    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * (segU + 1) + iu;
        const b = a + 1;
        const c = a + (segU + 1);
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    this.wrapMesh = new THREE.Mesh(geo, mat);
    this.wrapMesh.castShadow = true;
    this.wrapMesh.receiveShadow = true;
    this.group.add(this.wrapMesh);
  }

  // Cartão 3D com texto realmente renderizado sobre textura de papel
  setCard(text, style = {}) {
    this.cardText = (text || '').trim();
    this.cardStyle = { ...this.cardStyle, ...style };
    if (this.cardMesh) {
      this.cardMesh.geometry.dispose();
      this.cardMesh.material.map?.dispose();
      this.cardMesh.material.dispose();
      this.group.remove(this.cardMesh);
      this.cardMesh = null;
    }
    if (!this.cardText) return;

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 320;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = this.cardStyle.bg;
    ctx.fillRect(0, 0, 512, 320);
    ctx.strokeStyle = '#d4ad55';
    ctx.lineWidth = 6;
    ctx.strokeRect(16, 16, 480, 288);

    ctx.fillStyle = this.cardStyle.color;
    ctx.font = `italic 28px ${this.cardStyle.font}`;
    ctx.textAlign = this.cardStyle.align;
    ctx.textBaseline = 'middle';

    const words = this.cardText.split(/\s+/);
    const lines = [];
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > 420) {
        lines.push(line);
        line = w;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);

    const anchorX = this.cardStyle.align === 'left' ? 44 : this.cardStyle.align === 'right' ? 468 : 256;
    const startY = 160 - ((lines.length - 1) * 34) / 2;
    lines.slice(0, 6).forEach((ln, i) => ctx.fillText(ln, anchorX, startY + i * 36));

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78, side: THREE.DoubleSide });
    const geo = new THREE.BoxGeometry(0.11, 0.072, 0.003);
    this.cardMesh = new THREE.Mesh(geo, mat);
    this.cardMesh.position.set(BOUQUET_ANCHOR.x + 0.095, BOUQUET_ANCHOR.y + 0.04, BOUQUET_ANCHOR.z + 0.11);
    this.cardMesh.rotation.set(-0.22, 0.32, 0.06);
    this.cardMesh.castShadow = true;
    this.group.add(this.cardMesh);
  }

  dispose() {
    this.setPaper(null);
    this.setCard('');
  }
}
