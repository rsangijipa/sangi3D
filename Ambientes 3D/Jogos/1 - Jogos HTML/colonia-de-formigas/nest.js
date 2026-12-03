/**
 * Procedural PBR textures, 3D sedimentary cross-section nest,
 * chambers (royal/nursery, fungus garden, storage, refuse),
 * hanging roots, surface mound, vegetation, insects, and rain.
 */

function valueNoise2D(x, y, seed = 101) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const h = (ix, iy) => {
    let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  return (h(xi, yi) + (h(xi + 1, yi) - h(xi, yi)) * u) +
    ((h(xi, yi + 1) - h(xi, yi)) + (h(xi, yi) - h(xi + 1, yi) - h(xi, yi + 1) + h(xi + 1, yi + 1)) * u) * v;
}

function fbm(x, y, oct = 4, seed = 101) {
  let val = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) {
    val += amp * valueNoise2D(x * f, y * f, seed + i * 71);
    f *= 2.04; amp *= 0.5;
  }
  return val;
}

function makeNormalFromHeight(T, height, w, h, strength = 2.6) {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const ym = (y - 1 + h) % h, yp = (y + 1) % h;
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w, xp = (x + 1) % w;
      const dx = (height[y * w + xp] - height[y * w + xm]) * strength;
      const dy = (height[yp * w + x] - height[ym * w + x]) * strength;
      let nx = -dx, ny = -dy, nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      const idx = (y * w + x) * 4;
      data[idx] = Math.round((nx / len * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny / len * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz / len * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new T.DataTexture(data, w, h, T.RGBAFormat);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export function createSoilTextures(T) {
  const w = 512, h = 512;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const heightArr = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    const v = y / h; // 0 = top humus, 1 = deep clay
    const strataWave = Math.sin(v * 22 + fbm(0, v * 8, 2, 17) * 2.5) * 0.5 + 0.5;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const idx = y * w + x;
      const coarse = fbm(u * 12, v * 12, 4, 211);
      const grain = valueNoise2D(u * 95, v * 95, 311);
      const sand = valueNoise2D(u * 160, v * 160, 419);

      // Sedimentary color profile: dark humus -> warm sandy loam -> rich clay -> deep earth
      let r = 132, g = 92, b = 58;
      if (v < 0.16) {
        r = 88; g = 66; b = 42;
      } else if (v < 0.48) {
        r = 152 + strataWave * 18; g = 108 + strataWave * 12; b = 68 + strataWave * 8;
      } else if (v < 0.78) {
        r = 128 + strataWave * 16; g = 82 + strataWave * 10; b = 52;
      } else {
        r = 86; g = 58; b = 40;
      }

      const grit = 0.74 + coarse * 0.34 + grain * 0.16 + (sand > 0.85 ? 0.12 : 0);
      const p = idx * 4;
      img.data[p]     = Math.min(255, Math.round(r * grit));
      img.data[p + 1] = Math.min(255, Math.round(g * grit));
      img.data[p + 2] = Math.min(255, Math.round(b * grit));
      img.data[p + 3] = 255;

      heightArr[idx] = coarse * 0.55 + grain * 0.3 + sand * 0.15;
    }
  }
  ctx.putImageData(img, 0, 0);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;

  const normalMap = makeNormalFromHeight(T, heightArr, w, h, 3.0);
  return { map, normalMap };
}

export function createLeafFragmentTexture(T) {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);

  const grad = ctx.createLinearGradient(12, 12, s - 12, s - 12);
  grad.addColorStop(0, '#8ec848');
  grad.addColorStop(0.55, '#68a632');
  grad.addColorStop(1, '#4b8222');
  ctx.fillStyle = grad;

  // Crescent/serrated cut leaf fragment (like Photo 2)
  ctx.beginPath();
  ctx.moveTo(20, 96);
  ctx.quadraticCurveTo(18, 32, 74, 18);
  ctx.quadraticCurveTo(112, 42, 102, 98);
  ctx.quadraticCurveTo(64, 112, 20, 96);
  ctx.closePath();
  ctx.fill();

  // Veins
  ctx.strokeStyle = 'rgba(215, 245, 165, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(24, 92);
  ctx.quadraticCurveTo(62, 58, 92, 34);
  for (let i = 0; i < 4; i++) {
    const t = 0.25 + i * 0.18;
    const x = 24 + (92 - 24) * t;
    const y = 92 + (34 - 92) * t;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 16, y - 18);
    ctx.moveTo(x, y);
    ctx.lineTo(x + 18, y + 12);
  }
  ctx.stroke();

  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

export function buildNestAndEcosystem(T, scene, AntSim) {
  const { nodes, edges, point, rng } = AntSim;
  const rand = rng(126);
  const soilTex = createSoilTextures(T);

  const soilMat = new T.MeshStandardMaterial({
    map: soilTex.map,
    normalMap: soilTex.normalMap,
    normalScale: new T.Vector2(1.2, 1.2),
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
    side: T.DoubleSide
  });

  // 1. Back soil block + sedimentary cross-section front wall
  const backBox = new T.Mesh(new T.BoxGeometry(9.6, 5.6, 1.5), new T.MeshStandardMaterial({
    map: soilTex.map,
    normalMap: soilTex.normalMap,
    color: '#7a563c',
    roughness: 0.96
  }));
  backBox.position.set(0, -2.25, -1.16);
  backBox.receiveShadow = true;
  scene.add(backBox);

  // Sculpted cross-section relief with carved galleries & chambers
  function distToNetwork(x, y) {
    let minD = Infinity;
    for (let i = 2; i < 13; i++) {
      const e = edges[i];
      const a = nodes[e.a], b = nodes[e.b];
      const dx = b.x - a.x, dy = b.y - a.y;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));
      const p = point(e, t);
      minD = Math.min(minD, Math.hypot(x - p.x, y - p.y));
    }
    for (let i = 3; i < 10; i++) {
      const n = nodes[i];
      const scaleX = i === 5 ? 0.55 : 0.72; // Wide royal nursery chamber (Photo 1)
      const scaleY = i === 5 ? 1.45 : 1.55;
      minD = Math.min(minD, Math.hypot((x - n.x) * scaleX, (y - n.y) * scaleY));
    }
    return minD;
  }

  const cutGeo = new T.PlaneGeometry(9.6, 5.6, 170, 100);
  const pos = cutGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) - 2.25;
    const d = distToNetwork(x, y);
    const recess = Math.max(0, Math.min(1, (0.35 - d) / 0.14));
    const micro = (fbm(x * 3.5 + 8, y * 3.5 + 8, 3, 77) - 0.5) * 0.08;
    const z = 0.38 - recess * 0.72 + micro;
    pos.setXYZ(i, x, y, z);

    const c = new T.Color();
    if (recess > 0.35) {
      c.set('#3d281b').multiplyScalar(0.85 + rand() * 0.25);
    } else {
      c.set('#c49872').multiplyScalar(0.85 + Math.sin(y * 6.5) * 0.08 + rand() * 0.15);
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  cutGeo.setAttribute('color', new T.BufferAttribute(colors, 3));
  cutGeo.computeVertexNormals();

  const cutMesh = new T.Mesh(cutGeo, soilMat);
  cutMesh.castShadow = true;
  cutMesh.receiveShadow = true;
  scene.add(cutMesh);

  // 2. Central Royal Brood (Eggs, Larvae, Pupae) in Câmara Real (node 5)
  const broodMat = new T.MeshPhysicalMaterial({
    color: '#f5ebd4',
    roughness: 0.32,
    clearcoat: 0.45,
    clearcoatRoughness: 0.25
  });
  const eggGeo = new T.SphereGeometry(0.032, 8, 6);
  eggGeo.scale(1.45, 0.9, 0.9);
  const broodMesh = new T.InstancedMesh(eggGeo, broodMat, 75);
  const dummy = new T.Object3D();
  for (let i = 0; i < 75; i++) {
    const ang = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand()) * 0.56;
    dummy.position.set(
      nodes[5].x + Math.cos(ang) * rad * 1.35,
      nodes[5].y - 0.12 + rand() * 0.09,
      nodes[5].z + 0.06 + Math.sin(ang) * rad * 0.35
    );
    dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    const sc = 0.7 + rand() * 0.75;
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    broodMesh.setMatrixAt(i, dummy.matrix);
  }
  broodMesh.instanceMatrix.needsUpdate = true;
  scene.add(broodMesh);

  // 3. Spongy Fungus Garden in Câmara de Fungos (node 6)
  const fungusMat = new T.MeshStandardMaterial({
    color: '#c9cbb8',
    roughness: 0.92,
    bumpScale: 0.02
  });
  const fungusGroup = new T.Group();
  fungusGroup.position.set(nodes[6].x, nodes[6].y - 0.05, nodes[6].z + 0.05);
  const fGeo = new T.DodecahedronGeometry(0.11, 1);
  for (let i = 0; i < 18; i++) {
    const m = new T.Mesh(fGeo, fungusMat);
    m.position.set((rand() - 0.5) * 0.48, (rand() - 0.3) * 0.22, (rand() - 0.5) * 0.18);
    m.scale.set(0.8 + rand() * 0.9, 0.7 + rand() * 0.6, 0.8 + rand() * 0.8);
    m.castShadow = true;
    fungusGroup.add(m);
  }
  scene.add(fungusGroup);

  // 4. Refuse / Waste Pile in Área de Descarte (node 8) & Storage Seeds (node 7)
  const wasteMat = new T.MeshStandardMaterial({ color: '#5c4b36', roughness: 0.95 });
  const seedMat = new T.MeshStandardMaterial({ color: '#cfa35a', roughness: 0.65 });
  for (let i = 0; i < 12; i++) {
    const w = new T.Mesh(new T.DodecahedronGeometry(0.045, 0), wasteMat);
    w.position.set(nodes[8].x + (rand() - 0.5) * 0.4, nodes[8].y - 0.1 + rand() * 0.06, nodes[8].z + 0.08);
    scene.add(w);

    const sd = new T.Mesh(new T.SphereGeometry(0.036, 6, 5), seedMat);
    sd.scale.set(1.3, 0.8, 0.8);
    sd.position.set(nodes[7].x + (rand() - 0.5) * 0.4, nodes[7].y - 0.1 + rand() * 0.06, nodes[7].z + 0.08);
    scene.add(sd);
  }

  // 5. Branching Subterranean Plant Roots penetrating soil strata (Photo 1)
  const rootMat = new T.MeshStandardMaterial({ color: '#6b4e34', roughness: 0.88 });
  const rootAnchors = [-2.2, -0.8, 0.9, 2.5, -3.4, 3.6];
  for (const rx of rootAnchors) {
    const pts = [
      new T.Vector3(rx, 0.52, 0.25),
      new T.Vector3(rx + (rand() - 0.5) * 0.35, -0.4, 0.22),
      new T.Vector3(rx + (rand() - 0.5) * 0.55, -1.6, 0.18),
      new T.Vector3(rx + (rand() - 0.5) * 0.75, -2.9, 0.16)
    ];
    const rCurve = new T.CatmullRomCurve3(pts);
    const rMesh = new T.Mesh(new T.TubeGeometry(rCurve, 14, 0.022, 6, false), rootMat);
    rMesh.castShadow = true;
    scene.add(rMesh);

    // Fine secondary rootlets
    for (let k = 0; k < 2; k++) {
      const p0 = rCurve.getPointAt(0.35 + k * 0.35);
      const p1 = p0.clone().add(new T.Vector3((rand() - 0.5) * 0.45, -0.45, 0.05));
      const sr = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([p0, p1]), 6, 0.008, 4, false), rootMat);
      scene.add(sr);
    }
  }

  // 6. Surface Forest Floor, Central Ant Mound (Murundu), Vegetation, Twigs & Stones
  const surfMat = new T.MeshStandardMaterial({ color: '#4d5d32', roughness: 0.92 });
  const surf = new T.Mesh(new T.BoxGeometry(9.6, 0.18, 1.6), surfMat);
  surf.position.set(0, 0.48, -0.95);
  surf.receiveShadow = true;
  scene.add(surf);

  // Central excavated mound (Photo 3)
  const moundGeo = new T.SphereGeometry(1.15, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52);
  const moundMat = new T.MeshStandardMaterial({
    map: soilTex.map,
    normalMap: soilTex.normalMap,
    color: '#8a6244',
    roughness: 0.96
  });
  const mound = new T.Mesh(moundGeo, moundMat);
  mound.position.set(0, 0.45, -0.22);
  mound.scale.set(1.25, 0.42, 0.72);
  mound.castShadow = true;
  mound.receiveShadow = true;
  scene.add(mound);

  // Embedded soil stones & surface pebbles (instanced)
  const pebbleGeo = new T.DodecahedronGeometry(0.055, 0);
  const pebbleMat = new T.MeshStandardMaterial({ color: '#968b7c', roughness: 0.86 });
  const pebbles = new T.InstancedMesh(pebbleGeo, pebbleMat, 360);
  for (let i = 0; i < 360; i++) {
    const isSub = i < 120;
    const x = (rand() - 0.5) * 9.0;
    const y = isSub ? -0.2 - rand() * 4.2 : 0.56 + rand() * 0.04;
    const z = isSub ? 0.25 + rand() * 0.14 : -1.55 + rand() * 1.3;
    dummy.position.set(x, y, z);
    dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    const s = 0.4 + rand() * 1.1;
    dummy.scale.set(s, s * 0.65, s * 1.2);
    dummy.updateMatrix();
    pebbles.setMatrixAt(i, dummy.matrix);
  }
  pebbles.instanceMatrix.needsUpdate = true;
  scene.add(pebbles);

  // Curved grass blades & twigs on surface
  const grassGeo = new T.ConeGeometry(0.022, 0.36, 4);
  const grassMat = new T.MeshStandardMaterial({ color: '#618b38', roughness: 0.76 });
  const grassMesh = new T.InstancedMesh(grassGeo, grassMat, 140);
  for (let i = 0; i < 140; i++) {
    const x = (rand() - 0.5) * 9.0;
    const z = -1.6 + rand() * 1.35;
    const h = 0.5 + rand() * 1.1;
    dummy.position.set(x, 0.56 + h * 0.14, z);
    dummy.rotation.set((rand() - 0.5) * 0.4, rand() * 3, (rand() - 0.5) * 0.5);
    dummy.scale.set(1, h, 1);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(i, dummy.matrix);
  }
  grassMesh.instanceMatrix.needsUpdate = true;
  scene.add(grassMesh);

  // Pine needles / twigs around mound
  const twigGeo = new T.CylinderGeometry(0.006, 0.008, 0.42, 4);
  twigGeo.rotateZ(Math.PI / 2);
  const twigs = new T.InstancedMesh(twigGeo, rootMat, 48);
  for (let i = 0; i < 48; i++) {
    dummy.position.set((rand() - 0.5) * 4.5, 0.60 + rand() * 0.12, -0.7 + rand() * 0.7);
    dummy.rotation.set((rand() - 0.5) * 0.3, rand() * Math.PI, (rand() - 0.5) * 0.3);
    dummy.scale.setScalar(0.7 + rand() * 0.8);
    dummy.updateMatrix();
    twigs.setMatrixAt(i, dummy.matrix);
  }
  twigs.instanceMatrix.needsUpdate = true;
  scene.add(twigs);

  // Surface food leaf piles (Folhas Oeste & Leste)
  const leafTex = createLeafFragmentTexture(T);
  const leafFragGeo = new T.PlaneGeometry(0.14, 0.14);
  const leafFragMat = new T.MeshStandardMaterial({
    map: leafTex,
    alphaTest: 0.35,
    side: T.DoubleSide,
    roughness: 0.65
  });
  const foodGroups = [];
  for (const nIdx of [1, 2]) {
    const fg = new T.Group();
    fg.position.set(nodes[nIdx].x, 0.60, 0.12);
    for (let i = 0; i < 28; i++) {
      const lm = new T.Mesh(leafFragGeo, leafFragMat);
      lm.position.set((rand() - 0.5) * 0.65, rand() * 0.14, (rand() - 0.5) * 0.35);
      lm.rotation.set(-Math.PI / 2 + (rand() - 0.5) * 0.7, rand() * 6, (rand() - 0.5) * 0.6);
      lm.castShadow = true;
      fg.add(lm);
    }
    scene.add(fg);
    foodGroups.push(fg);
  }

  // Surface Beetles (2 small crawling beetles on forest floor)
  const beetleMat = new T.MeshStandardMaterial({ color: '#243a2c', roughness: 0.3, metalness: 0.35 });
  const beetleGeo = new T.SphereGeometry(0.045, 7, 5);
  beetleGeo.scale(1.3, 0.7, 0.95);
  const beetles = [];
  for (let i = 0; i < 2; i++) {
    const b = new T.Mesh(beetleGeo, beetleMat);
    b.position.set(i === 0 ? -1.8 : 2.1, 0.60, -0.35);
    scene.add(b);
    beetles.push({ mesh: b, baseX: b.position.x, phase: i * 2.4 });
  }

  // Pheromone trail tubes + blockades + excavation tunnels
  const routeMeshes = [];
  const barriers = [];
  const digMeshes = [];

  for (const e of edges) {
    const curve = new T.CatmullRomCurve3([0, 0.25, 0.5, 0.75, 1].map((t) => {
      const p = point(e, t);
      return new T.Vector3(p.x, p.y, p.z + 0.06);
    }));
    const tube = new T.Mesh(
      new T.TubeGeometry(curve, 18, 0.028, 6, false),
      new T.MeshStandardMaterial({
        color: '#c2e878',
        emissive: '#588224',
        transparent: true,
        opacity: 0,
        depthWrite: false
      })
    );
    tube.userData.edge = e.i;
    scene.add(tube);
    routeMeshes.push(tube);

    const mid = point(e, 0.5);
    const block = new T.Mesh(
      new T.DodecahedronGeometry(0.19),
      new T.MeshStandardMaterial({ color: '#a8654c', roughness: 0.9 })
    );
    block.position.set(mid.x, mid.y, mid.z + 0.12);
    block.scale.set(1.2, 1.0, 1.0);
    block.castShadow = true;
    scene.add(block);
    barriers.push(block);

    if (e.i >= 13) {
      const tunnel = new T.Mesh(
        new T.TubeGeometry(curve, 20, 0.17, 9, false),
        new T.MeshStandardMaterial({ color: '#3b281c', roughness: 0.95 })
      );
      tunnel.position.z = -0.06;
      scene.add(tunnel);
      digMeshes.push(tunnel);
    }
  }

  // Dynamic Rain System on surface
  const rainCount = 260;
  const rainGeo = new T.CylinderGeometry(0.004, 0.004, 0.28, 4);
  const rainMat = new T.MeshBasicMaterial({ color: '#c4e2f8', transparent: true, opacity: 0.45 });
  const rainMesh = new T.InstancedMesh(rainGeo, rainMat, rainCount);
  rainMesh.visible = false;
  const rainDrops = [];
  for (let i = 0; i < rainCount; i++) {
    rainDrops.push({ x: (rand() - 0.5) * 10, y: rand() * 5, z: (rand() - 0.5) * 2.5, speed: 6 + rand() * 4 });
  }
  scene.add(rainMesh);

  return {
    foodGroups,
    routeMeshes,
    barriers,
    digMeshes,
    leafTex,
    update(dt, time, sim) {
      // Update beetles
      for (const b of beetles) {
        b.mesh.position.x = b.baseX + Math.sin(time * 0.45 + b.phase) * 0.85;
        b.mesh.rotation.y = Math.cos(time * 0.45 + b.phase) > 0 ? 0 : Math.PI;
      }

      // Rain droplets
      rainMesh.visible = sim.rainIntensity > 0.05;
      if (rainMesh.visible) {
        rainMat.opacity = sim.rainIntensity * 0.48;
        for (let i = 0; i < rainCount; i++) {
          const rd = rainDrops[i];
          rd.y -= rd.speed * dt;
          if (rd.y < 0.55) {
            rd.y = 4.5;
            rd.x = (Math.random() - 0.5) * 10;
          }
          dummy.position.set(rd.x, rd.y, rd.z);
          dummy.rotation.set(0, 0, -0.08);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          rainMesh.setMatrixAt(i, dummy.matrix);
        }
        rainMesh.instanceMatrix.needsUpdate = true;
      }
    }
  };
}
