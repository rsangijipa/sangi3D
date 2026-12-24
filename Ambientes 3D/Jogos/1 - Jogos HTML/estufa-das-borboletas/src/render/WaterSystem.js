/**
 * Sistema de água e materiais dinâmicos:
 * Fonte de pedra natural, pequeno curso d'água, cascata discreta,
 * ondulações procedurais e orvalho/umidade.
 */

import * as THREE from 'three';

const NIVEL = (typeof window !== 'undefined' && window.S3D && window.S3D.nivel) || 'alto';
const LEVE = NIVEL === 'leve';
const ULTRA = NIVEL === 'ultra';

export class WaterSystem {
  constructor(scene, texLib) {
    this.group = new THREE.Group();
    scene.add(this.group);

    // Textura normal/ondulação procedural dinâmica
    const size = ULTRA ? 256 : 128;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    this.rippleCanvas = canvas;
    this.rippleCtx = canvas.getContext('2d');
    this.rippleCtx.scale(size / 128, size / 128);
    this.rippleTex = new THREE.CanvasTexture(canvas);
    this.rippleTex.wrapS = this.rippleTex.wrapT = THREE.RepeatWrapping;

    const waterParams = {
      color: 0x4b7d7c,
      roughness: 0.08,
      metalness: 0.12,
      transparent: true,
      opacity: 0.86,
      bumpMap: this.rippleTex,
      bumpScale: 0.018
    };
    // Transmissão exige um passe extra de render: só em alto e ultra
    if (!LEVE) Object.assign(waterParams, { clearcoat: 1.0, clearcoatRoughness: 0.06 });
    if (ULTRA || NIVEL === 'alto') waterParams.transmission = 0.35;
    this.waterMat = LEVE
      ? new THREE.MeshStandardMaterial(waterParams)
      : new THREE.MeshPhysicalMaterial(waterParams);

    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x7c7b6e,
      map: texLib.getSurface('stone'),
      roughness: 0.86
    });
    const wetStoneMat = new THREE.MeshStandardMaterial({
      color: 0x454a42,
      map: texLib.getSurface('stone'),
      roughness: 0.32, // Escurecimento e brilho sutil de pedra molhada
      metalness: 0.05
    });
    const mossMat = new THREE.MeshStandardMaterial({
      color: 0x5d7c46,
      map: texLib.getSurface('moss'),
      roughness: 0.94
    });

    // Bacia da fonte e espelho d'água ao norte do eixo central (z = -4.2)
    const rimGeo = new THREE.CylinderGeometry(1.02, 1.12, 0.36, ULTRA ? 56 : LEVE ? 14 : 20);
    const rim = new THREE.Mesh(rimGeo, wetStoneMat);
    rim.position.set(0, 0.18, -4.2);
    rim.castShadow = true;
    rim.receiveShadow = true;
    this.group.add(rim);

    const waterPool = new THREE.Mesh(new THREE.CircleGeometry(0.92, ULTRA ? 64 : LEVE ? 16 : 24), this.waterMat);
    waterPool.rotation.x = -Math.PI / 2;
    waterPool.position.set(0, 0.33, -4.2);
    waterPool.receiveShadow = true;
    this.group.add(waterPool);

    // Pedestal da cascata + filete de água
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.72, 12), wetStoneMat);
    pillar.position.set(0, 0.52, -4.55);
    pillar.castShadow = true;
    this.group.add(pillar);

    const upperBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.25, 0.16, 14), stoneMat);
    upperBowl.position.set(0, 0.88, -4.55);
    this.group.add(upperBowl);

    const cascadeGeo = new THREE.PlaneGeometry(0.24, 0.56, 4, 8);
    this.cascadeMat = new THREE.MeshPhysicalMaterial({
      color: 0xbfe3e6,
      transparent: true,
      opacity: 0.62,
      roughness: 0.12,
      side: THREE.DoubleSide
    });
    const cascade = new THREE.Mesh(cascadeGeo, this.cascadeMat);
    cascade.position.set(0, 0.60, -4.28);
    cascade.rotation.x = -0.26;
    this.cascade = cascade;
    this.group.add(cascade);

    // Pequeno canal d'água serpenteando junto aos canteiros do fundo
    const stream = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 2.2), this.waterMat);
    stream.rotation.x = -Math.PI / 2;
    stream.position.set(0, 0.045, -2.55);
    stream.receiveShadow = true;
    this.group.add(stream);

    // Pedras com musgo ao redor da fonte
    const rockGeo = new THREE.DodecahedronGeometry(0.22, ULTRA ? 3 : LEVE ? 0 : 1);
    const rockOffsets = [
      [-0.85, 0.14, -4.75, 1.3],
      [0.88, 0.12, -4.65, 1.1],
      [-0.95, 0.11, -3.75, 0.9],
      [0.92, 0.13, -3.8, 1.0]
    ];
    for (const [x, y, z, s] of rockOffsets) {
      const rock = new THREE.Mesh(rockGeo, s > 1.05 ? wetStoneMat : mossMat);
      rock.position.set(x, y, z);
      rock.scale.set(s, s * 0.65, s * 0.9);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.group.add(rock);
    }

    this.lastDraw = 0;
  }

  update(time) {
    // Atualiza ondulações a ~18 Hz para baixo custo em mobile
    if (time - this.lastDraw > 0.055) {
      this.lastDraw = time;
      const ctx = this.rippleCtx;
      const s = 128; // coordenadas lógicas; o contexto já está escalado
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 4; i++) {
        const r = ((time * 26 + i * 24) % 58) + 4;
        const alpha = Math.max(0, 1 - r / 62) * 0.45;
        ctx.strokeStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(s / 2, s / 2, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      this.rippleTex.needsUpdate = true;
    }

    this.waterMat.bumpMap.offset.y = -(time * 0.06) % 1;
    this.cascade.scale.x = 0.95 + Math.sin(time * 9) * 0.05;
    this.cascadeMat.opacity = 0.55 + Math.sin(time * 7) * 0.08;
  }

  dispose() {
    this.rippleTex.dispose();
    this.waterMat.dispose();
    this.cascadeMat.dispose();
    this.group.traverse((o) => {
      if (o.isMesh && o.geometry) o.geometry.dispose();
    });
  }
}
