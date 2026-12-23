// WebGL scene for the workshop. The Canvas renderer shares its procedural meshes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { profile, dynamicScale, onQualityChange } from '../core/Quality';
import { G } from '../core/state.js';
import { cameraProjection, screenToPlane } from '../environments/locations.js';
import { particles, MAX_PARTICLES, setParticleLimit } from '../physics/GranularSystem';
import { burnTip } from '../physics/MaterialFX';
import { DynamicMeshes } from './DynamicMeshes';
import { createMaterialLibrary, addBoxUVs, classify } from './MaterialLibrary';
import { createPipeline } from './RenderPipeline';
import { particleInRoom } from './animated.js';
import { canvas } from './canvasRenderer.js';
import { roomMeshes, dynamic } from './geometry.js';

const roomBackground = { bench: 0x26392f, workshop: 0x3a3027, garden: 0x31453c, market: 0x45342a };

window.THREE = THREE;

function partGeometry(part) {
  const geometry = new THREE.BufferGeometry();
  const triangles = [];
  for (const face of part.f) {
    for (let i = 1; i < face.length - 1; i++) triangles.push(face[0], face[i], face[i + 1]);
  }
  if (part.s) geometry.setIndex(triangles);
  const points = part.s ? part.v : triangles.map((index) => part.v[index]);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  geometry.computeVertexNormals();
  addBoxUVs(THREE, geometry);
  return geometry.index ? geometry.toNonIndexed() : geometry;
}

/**
 * One mesh per material for a room's static parts (S3D-01): hundreds of tiny meshes
 * became a few dozen draw calls.
 */
function buildRoomMeshes(parts, materials) {
  const groups = new Map();
  const meshes = [];
  const tint = new THREE.Color();
  for (const part of parts) {
    if (part.k !== 'glass' && typeof part.c === 'string') {
      // Opaque parts share one material per surface; the colour travels as a vertex attribute.
      const material = materials.tinted(classify(part.c, part.k));
      const geometry = partGeometry(part);
      tint.set(part.c);
      const colors = new Float32Array(geometry.getAttribute('position').count * 3);
      for (let i = 0; i < colors.length; i += 3) { colors[i] = tint.r; colors[i + 1] = tint.g; colors[i + 2] = tint.b; }
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      if (!groups.has(material)) groups.set(material, []);
      groups.get(material).push(geometry);
      continue;
    }
    const material = materials.get(part.c, part.k);
    if (part.k === 'glass') {
      // Kept per part so transparent jars stay depth-sorted.
      const mesh = new THREE.Mesh(partGeometry(part), material);
      mesh.receiveShadow = true;
      meshes.push(mesh);
      continue;
    }
    if (!groups.has(material)) groups.set(material, []);
    groups.get(material).push(partGeometry(part));
  }
  for (const [material, geometries] of groups) {
    const merged = mergeGeometries(geometries, false);
    geometries.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    meshes.push(mesh);
  }
  return meshes;
}

function plumeTexture() {
  const image = document.createElement('canvas');
  image.width = image.height = 64;
  const context = image.getContext('2d');
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.5, 'rgba(255,255,255,.35)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(image);
}

export function initThree() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-5, 5, 4, -4, 0.1, 100);
    scene.fog = new THREE.Fog(0x24352a, 16, 30);

    // Cooler fill preserves the colour of tools and foliage around the warm window and lamps.
    scene.add(new THREE.HemisphereLight(0xdde9df, 0x39483c, 1.25));
    const daylight = new THREE.DirectionalLight(0xffe2b6, 2.0);
    daylight.position.set(-4, 8, 5);
    daylight.shadow.bias = -0.0004;
    daylight.shadow.normalBias = 0.02;
    Object.assign(daylight.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 25 });
    scene.add(daylight);

    const windowLight = new THREE.SpotLight(0xffdba6, 25, 12, 0.5, 0.8, 1.4);
    windowLight.position.set(-1.8, 2.6, -4.2);
    windowLight.target.position.set(-0.6, 1, 0.8);
    windowLight.shadow.bias = -0.0005;
    scene.add(windowLight, windowLight.target);

    const ember = new THREE.PointLight(0xff8a3d, 0, 2.4, 2);
    scene.add(ember);
    const fill = new THREE.PointLight(0xc1dfcc, 2.1, 5, 2);
    fill.position.set(2.3, 2.2, -1.2);
    scene.add(fill);

    const materials = createMaterialLibrary(THREE, renderer.capabilities.getMaxAnisotropy());
    const pipeline = createPipeline(renderer, scene, camera);
    const rooms = Object.fromEntries(Object.entries(roomMeshes).map(([name, parts]) => {
      const room = new THREE.Group();
      room.add(...buildRoomMeshes(parts, materials));
      room.visible = false;
      scene.add(room);
      return [name, room];
    }));
    const group = new THREE.Group();
    scene.add(group);
    const workshopProps = new DynamicMeshes(group, (part) => materials.get(part.c, part.k, true));

    const soft = plumeTexture();
    const smoke = new THREE.Group();
    smoke.visible = false;
    for (let i = 0; i < 40; i++) {
      smoke.add(new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: 0xe6e2d0, transparent: true, depthWrite: false, opacity: 0 })));
    }
    scene.add(smoke);
    const motes = new THREE.Group();
    for (let i = 0; i < 60; i++) {
      const mote = new THREE.Sprite(new THREE.SpriteMaterial({
        map: soft, color: 0xffd9a0, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, opacity: 0.5,
      }));
      mote.scale.setScalar(0.03);
      mote.userData = { x: -2.6 + Math.random() * 2, y: 1.1 + Math.random() * 1.4, z: -2.3 + Math.random() * 2.6, p: Math.random() * 6 };
      motes.add(mote);
    }
    scene.add(motes);

    const particleMesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ roughness: 0.9 }),
      MAX_PARTICLES,
    );
    particleMesh.count = 0;
    particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    particleMesh.frustumCulled = false;
    scene.add(particleMesh);

    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    const rotation = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const position = new THREE.Vector3();
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let plumeCount = smoke.children.length;
    let moteCount = motes.children.length;
    let activeRoom = null;

    function resize() {
      renderer.setSize(G.W, G.H, false);
      pipeline.setSize(G.W, G.H);
    }

    const view = {
      pick(cx, cy, y) {
        const bounds = renderer.domElement.getBoundingClientRect();
        return screenToPlane(cx - bounds.left, cy - bounds.top, y, cameraProjection(G));
      },
      resize,
      info: renderer.info,
      rebuildRooms(names) {
        for (const name of names) {
          const room = rooms[name];
          for (const mesh of room.children) mesh.geometry.dispose();
          room.clear();
          room.add(...buildRoomMeshes(roomMeshes[name], materials));
        }
      },
      draw(t) {
        const { room = 'bench', station = null } = G.location ?? {};
        if (activeRoom !== room) {
          if (activeRoom) rooms[activeRoom].visible = false;
          rooms[room].visible = true;
          activeRoom = room;
          // The Império keeps one backdrop, so the panels sit on the same green in every room.
          const backdrop = roomBackground[G.S.tycoon ? 'bench' : room];
          scene.background.setHex(backdrop);
          scene.fog.color.setHex(backdrop);
        }
        workshopProps.sync(dynamic);

        const view = cameraProjection(G);
        camera.left = -view.centerX / view.scale;
        camera.right = (view.cssWidth - view.centerX) / view.scale;
        camera.top = view.centerY / view.scale;
        camera.bottom = (view.centerY - view.cssHeight) / view.scale;
        camera.updateProjectionMatrix();
        const distance = 14;
        camera.position.set(view.x + distance * view.sinYaw * view.cosElevation,
          view.y + distance * view.sinElevation, view.z + distance * view.cosYaw * view.cosElevation);
        camera.lookAt(view.x, view.y, view.z);

        smoke.visible = room === 'bench' && G.S.step === 6 && Boolean(G.S.burn);
        ember.intensity = 0;
        if (smoke.visible) {
          const [x, y, z] = burnTip();
          ember.position.set(x, y, z);
          ember.intensity = reducedMotion.matches ? 1.6 : 1.6 + Math.sin(t * 0.013) * 0.35 + Math.sin(t * 0.031) * 0.2;
          const motionTime = reducedMotion.matches ? 0 : t;
          const count = reducedMotion.matches ? Math.min(10, plumeCount) : plumeCount;
          smoke.children.forEach((sprite, i) => {
            sprite.visible = i < count;
            if (!sprite.visible) return;
            const progress = (motionTime * 0.00012 + (i + 0.5) / count) % 1;
            const curl = motionTime * 0.0007 + i * 1.7;
            sprite.position.set(
              x + Math.sin(progress * 7 + curl) * progress * 0.28 + progress * progress * 0.25,
              y + progress * 2.1,
              z + Math.cos(progress * 5 + curl * 0.8) * progress * 0.22,
            );
            sprite.scale.setScalar(0.05 + progress * 0.58);
            sprite.material.opacity = 0.36 * Math.min(1, progress * 7) * (1 - progress) ** 2;
            sprite.material.rotation = curl * 0.3;
          });
        }

        motes.visible = room === 'bench' && station == null && !reducedMotion.matches && moteCount > 0;
        if (motes.visible) {
          motes.children.forEach((sprite, i) => {
            sprite.visible = i < moteCount;
            if (!sprite.visible) return;
            const { x, y, z, p } = sprite.userData;
            sprite.position.set(x + Math.sin(t * 0.0002 + p) * 0.15, y + Math.sin(t * 0.00031 + p * 2) * 0.12, z);
            sprite.material.opacity = 0.25 + 0.25 * Math.sin(t * 0.001 + p);
          });
        }

        let displayed = 0;
        for (const particle of particles) {
          if (!particleInRoom(particle, room)) continue;
          position.set(particle.x, particle.y, particle.z);
          scale.setScalar(particle.r);
          matrix.compose(position, rotation, scale);
          particleMesh.setMatrixAt(displayed, matrix);
          particleMesh.setColorAt(displayed, color.set(particle.c));
          displayed++;
        }
        particleMesh.count = displayed;
        if (displayed) {
          particleMesh.instanceMatrix.needsUpdate = true;
          particleMesh.instanceColor.needsUpdate = true;
        }
        pipeline.render();
      },
      applyQuality() {
        const quality = profile();
        const pixelRatio = Math.min(devicePixelRatio, quality.pixelRatio) * dynamicScale;
        const shadowModeChanged = quality.shadows !== renderer.shadowMap.enabled;
        const resizeNeeded = pixelRatio !== renderer.getPixelRatio();

        renderer.shadowMap.enabled = quality.shadows;
        if (resizeNeeded) renderer.setPixelRatio(pixelRatio);
        for (const [light, size] of [[daylight, quality.shadowSize], [windowLight, Math.min(2048, quality.shadowSize / 2)]]) {
          light.castShadow = quality.shadows;
          if (light.shadow.mapSize.x !== size) {
            light.shadow.mapSize.set(size, size);
            light.shadow.map?.dispose();
            light.shadow.map = null;
          }
        }
        if (shadowModeChanged) {
          // A change to shader defines is needed only when shadows are enabled or disabled.
          scene.traverse((object) => {
            if (object.material) object.material.needsUpdate = true;
          });
        }
        particleMesh.castShadow = quality.shadows && quality.id !== 'medio';
        moteCount = quality.id === 'economico' ? 0 : quality.id === 'medio' ? 24 : motes.children.length;
        plumeCount = quality.id === 'economico' ? 12 : quality.id === 'medio' ? 24 : smoke.children.length;
        pipeline.setBloom(quality.bloom);
        setParticleLimit(quality.particles);
        if (resizeNeeded) resize();
      },
    };

    renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    canvas.parentElement.insertBefore(renderer.domElement, canvas);
    G.three = view;
    view.applyQuality();
    resize();
    canvas.style.opacity = '0';
    onQualityChange(() => G.three?.applyQuality());
    renderer.domElement.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      G.three = null;
      renderer.domElement.remove();
      canvas.style.opacity = '1';
      workshopProps.dispose();
      for (const room of Object.values(rooms)) room.traverse((object) => object.geometry?.dispose());
      pipeline.dispose();
      renderer.dispose();
    }, { once: true });
  } catch (error) {
    G.three = null;
    renderer?.domElement.remove();
    renderer?.dispose();
    canvas.style.opacity = '1';
    console.warn('Three.js indisponível; modo local ativo', error);
  }
}
