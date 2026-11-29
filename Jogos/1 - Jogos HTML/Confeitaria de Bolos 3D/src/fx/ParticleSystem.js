export function createParticleSystem(THREE, scene, qualityManager) {
  const maxPool = 260;
  const geo = new THREE.SphereGeometry(0.018, 6, 5);
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.75,
    transparent: true,
    opacity: 0.9,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, maxPool);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(mesh);

  const particles = [];
  const dummy = new THREE.Object3D();
  const colorObj = new THREE.Color();

  // Gentle ambient dust motes near the atelier window
  const dustMotes = Array.from({ length: 24 }, (_, i) => ({
    x: -3.8 + (i % 6) * 0.45,
    y: 2.0 + ((i * 7) % 10) * 0.22,
    z: -3.2 + (i % 4) * 0.65,
    phase: i * 0.9,
  }));

  function spawnBurst(origin, type, count = 18) {
    const budget = Math.min(qualityManager.maxParticles, maxPool - 24);
    const specs = {
      flour: { color: '#faf4e6', size: 0.9, speed: 0.9, gravity: 1.4, drag: 2.2, life: 1.4 },
      sugar: { color: '#ffffff', size: 0.7, speed: 1.0, gravity: 2.2, drag: 1.8, life: 1.1 },
      crumb: { color: '#c89253', size: 1.25, speed: 1.4, gravity: 8.5, drag: 0.5, life: 0.9 },
      milk: { color: '#fcf8ef', size: 1.0, speed: 1.6, gravity: 9.2, drag: 0.4, life: 0.65 },
      chocolate: { color: '#4a281f', size: 1.1, speed: 1.2, gravity: 9.0, drag: 0.4, life: 0.7 },
      steam: { color: '#f4efe9', size: 2.4, speed: 0.45, gravity: -0.9, drag: 1.4, life: 1.8 },
    };
    const s = specs[type] || specs.crumb;

    for (let i = 0; i < count; i++) {
      if (particles.length >= budget) particles.shift();
      const angle = Math.random() * Math.PI * 2;
      const spd = s.speed * (0.4 + Math.random() * 0.8);
      particles.push({
        x: origin.x + (Math.random() - 0.5) * 0.25,
        y: origin.y + (Math.random() - 0.5) * 0.12,
        z: origin.z + (Math.random() - 0.5) * 0.25,
        vx: Math.cos(angle) * spd,
        vy: (type === 'steam' ? 0.5 : 0.9) * spd + Math.random() * 0.4,
        vz: Math.sin(angle) * spd,
        gravity: s.gravity,
        drag: s.drag,
        life: s.life * (0.7 + Math.random() * 0.5),
        age: 0,
        size: s.size * (0.7 + Math.random() * 0.6),
        color: s.color,
      });
    }
  }

  function update(dt, timeSec) {
    let idx = 0;
    const budget = qualityManager.maxParticles;

    // Update active burst particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      const damp = Math.max(0, 1 - p.drag * dt);
      p.vx *= damp;
      p.vz *= damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 1.05 && p.vy < 0) {
        p.y = 1.05;
        p.vy *= -0.25;
      }

      if (idx < budget) {
        const fade = 1 - p.age / p.life;
        dummy.position.set(p.x, p.y, p.z);
        dummy.scale.setScalar(p.size * fade);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx, dummy.matrix);
        mesh.setColorAt(idx, colorObj.set(p.color));
        idx++;
      }
    }

    // Window dust motes (only if budget allows)
    if (budget >= 80) {
      for (const m of dustMotes) {
        if (idx >= maxPool) break;
        dummy.position.set(
          m.x + Math.sin(timeSec * 0.35 + m.phase) * 0.14,
          m.y + Math.cos(timeSec * 0.28 + m.phase) * 0.1,
          m.z + Math.sin(timeSec * 0.22 + m.phase) * 0.12,
        );
        dummy.scale.setScalar(0.45);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx, dummy.matrix);
        mesh.setColorAt(idx, colorObj.set('#fff5e0'));
        idx++;
      }
    }

    mesh.count = idx;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  function dispose() {
    geo.dispose();
    mat.dispose();
  }

  return {
    spawnBurst,
    update,
    get activeCount() {
      return particles.length;
    },
    dispose,
  };
}
