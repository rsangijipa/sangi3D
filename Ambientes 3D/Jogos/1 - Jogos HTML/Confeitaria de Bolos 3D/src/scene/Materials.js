import { rng } from '../core/Utils.js';

export function createMaterials(THREE, renderer) {
  const textures = new Map();
  const mats = new Map();
  const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());

  function makeTexture(type, color, relief = false) {
    const key = `${type}:${color}:${relief}`;
    if (textures.has(key)) return textures.get(key);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const random = rng(3298 + type.length * 97);

    ctx.fillStyle = relief ? '#989898' : color;
    ctx.fillRect(0, 0, 256, 256);

    if (type === 'marble') {
      for (let i = 0; i < 24; i++) {
        ctx.beginPath();
        for (let x = -10; x <= 270; x += 2) {
          const y =
            i * 15 +
            Math.sin(x * 0.037 + i * 0.3) * (8 + (i % 7)) +
            Math.sin(x * 0.101 + i) * 2.5 -
            x * 0.31;
          if (x === -10) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = i % 4 ? '#9f88732a' : '#ac91714f';
        ctx.lineWidth = i % 4 ? 0.7 : 2.3;
        ctx.stroke();
      }
      for (let i = 0; i < 600; i++) {
        ctx.fillStyle = random() > 0.5 ? '#ffffff18' : '#7b665314';
        ctx.fillRect(random() * 256, random() * 256, 1.4, 1.4);
      }
    } else if (type === 'grain') {
      for (let y = 0; y < 256; y += 2) {
        const shade = Math.sin(y * 0.14 + Math.sin(y * 0.03) * 3) * 14;
        ctx.fillStyle = shade > 0 ? 'rgba(255,245,230,0.06)' : 'rgba(65,38,20,0.07)';
        ctx.fillRect(0, y, 256, 2);
      }
      for (let i = 0; i < 2600; i++) {
        ctx.fillStyle = random() > 0.5 ? '#ffffff18' : '#3a21121a';
        ctx.fillRect(random() * 256, random() * 256, 2 + random() * 8, 1);
      }
    } else if (type === 'cake') {
      // Irregular porosity, air cavities, golden crumb variation
      const count = 9200;
      for (let i = 0; i < count; i++) {
        const x = random() * 256;
        const y = random() * 256;
        const r = 0.25 + random() * (relief ? 2.1 : 1.75);
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * (0.55 + random() * 0.45), random() * Math.PI, 0, Math.PI * 2);
        if (relief) {
          ctx.fillStyle = random() > 0.35 ? '#35353555' : '#e0e0e038';
        } else {
          ctx.fillStyle = random() > 0.56 ? '#fff2d82e' : '#2a15093a';
        }
        ctx.fill();
      }
      // Subtle air pockets
      for (let i = 0; i < 95; i++) {
        ctx.beginPath();
        ctx.arc(random() * 256, random() * 256, 1.5 + random() * 2.5, 0, Math.PI * 2);
        ctx.fillStyle = relief ? '#20202060' : '#3a1d0d2e';
        ctx.fill();
      }
    } else if (type === 'cream') {
      // Soft spatula streaks & creamy micro-sheen
      for (let i = 0; i < 3600; i++) {
        const x = random() * 256;
        const y = random() * 256;
        const r = 0.25 + random() * 0.7;
        ctx.fillStyle = random() > 0.5 ? (relief ? '#dcdcdc26' : '#ffffff26') : (relief ? '#60606024' : '#3b241618');
        ctx.fillRect(x, y, r * 3.0, r * 0.85);
      }
      // Curved buttercream swirl strokes for tactile spatula finish
      for (let i = 0; i < 42; i++) {
        const sx = random() * 256;
        const sy = random() * 256;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(sx + 18 + random() * 24, sy + (random() - 0.5) * 14, sx + 38 + random() * 28, sy + (random() - 0.5) * 10);
        ctx.strokeStyle = relief ? (i % 2 ? '#e2e2e233' : '#58585828') : (i % 2 ? '#ffffff22' : '#4a2c1814');
        ctx.lineWidth = 1.6 + random() * 2.2;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    } else if (type === 'tile') {
      ctx.strokeStyle = '#d9c6b4';
      ctx.lineWidth = 3;
      for (let y = 0; y < 256; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(256, y);
        ctx.stroke();
        const offset = (y / 32) % 2 ? 32 : 0;
        for (let x = offset; x < 256; x += 64) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + 32);
          ctx.stroke();
        }
      }
    } else if (type === 'fruit') {
      for (let i = 0; i < 3000; i++) {
        const x = random() * 256;
        const y = random() * 256;
        ctx.fillStyle = random() > 0.5 ? '#ffffff22' : '#00000018';
        ctx.fillRect(x, y, 1.4, 1.4);
      }
    }

    const result = new THREE.CanvasTexture(canvas);
    result.wrapS = result.wrapT = THREE.RepeatWrapping;
    result.colorSpace = relief ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    result.anisotropy = maxAniso;
    textures.set(key, result);
    return result;
  }

  function mat(color, roughness = 0.6, metalness = 0, type = '') {
    const key = `${color}:${roughness}:${metalness}:${type}`;
    if (mats.has(key)) return mats.get(key);

    const options = { color: type ? '#ffffff' : color, roughness, metalness };
    if (type) options.map = makeTexture(type, color);

    if (type === 'cake' || type === 'cream' || type === 'grain' || type === 'tile' || type === 'marble') {
      options.bumpMap = makeTexture(type, '#989898', true);
      options.bumpScale = type === 'cake' ? 0.026 : type === 'tile' ? 0.012 : type === 'grain' ? 0.008 : type === 'cream' ? 0.007 : 0.003;
    }

    let material;
    if (type === 'cream') {
      material = new THREE.MeshPhysicalMaterial({
        ...options,
        clearcoat: 0.18,
        clearcoatRoughness: 0.42,
        sheen: 0.38,
        sheenRoughness: 0.62,
        sheenColor: new THREE.Color('#fff7ee'),
      });
    } else if (type === 'marble') {
      material = new THREE.MeshPhysicalMaterial({
        ...options,
        clearcoat: 0.48,
        clearcoatRoughness: 0.18,
      });
    } else if (type === 'tile') {
      material = new THREE.MeshPhysicalMaterial({
        ...options,
        clearcoat: 0.62,
        clearcoatRoughness: 0.14,
      });
    } else if (type === 'chocolate_melted') {
      material = new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.14,
        metalness: 0.02,
        clearcoat: 0.85,
        clearcoatRoughness: 0.12,
      });
    } else if (type === 'fruit') {
      material = new THREE.MeshPhysicalMaterial({
        ...options,
        clearcoat: 0.42,
        clearcoatRoughness: 0.25,
        sheen: 0.25,
        sheenColor: new THREE.Color('#ffffff'),
      });
    } else {
      material = new THREE.MeshStandardMaterial(options);
    }

    mats.set(key, material);
    return material;
  }

  function glassMat(tint = '#eef6f8', opacity = 0.24) {
    const key = `glass:${tint}:${opacity}`;
    if (mats.has(key)) return mats.get(key);
    const m = new THREE.MeshPhysicalMaterial({
      color: tint,
      roughness: 0.05,
      metalness: 0.0,
      transparent: true,
      opacity,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      depthWrite: false,
    });
    mats.set(key, m);
    return m;
  }

  function dispose() {
    for (const tex of textures.values()) tex.dispose();
    for (const m of mats.values()) m.dispose();
    textures.clear();
    mats.clear();
  }

  return { mat, glassMat, makeTexture, dispose };
}
