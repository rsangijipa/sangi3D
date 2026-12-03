import * as THREE from 'three'
import type { LocationId } from '../game/state.ts'
import type { createMaterials } from './materials.ts'

export const ZONE_CENTERS: Record<LocationId, THREE.Vector3> = {
  padaria: new THREE.Vector3(0.35, 0, 1.35),
  escola: new THREE.Vector3(-4.55, 0, -4.1),
  biblioteca: new THREE.Vector3(4.55, 0, -4.15),
  praca: new THREE.Vector3(-4.7, 0, 1.1),
  ponto_onibus: new THREE.Vector3(4.55, 0, 1.15)
}

type Materials = ReturnType<typeof createMaterials>

function roundedBox(width: number, height: number, depth: number, radius: number): THREE.BufferGeometry {
  const w = width / 2
  const h = height / 2
  const r = Math.min(radius, w, h)
  const shape = new THREE.Shape()
  shape.moveTo(-w + r, -h)
  shape.lineTo(w - r, -h)
  shape.quadraticCurveTo(w, -h, w, -h + r)
  shape.lineTo(w, h - r)
  shape.quadraticCurveTo(w, h, w - r, h)
  shape.lineTo(-w + r, h)
  shape.quadraticCurveTo(-w, h, -w, h - r)
  shape.lineTo(-w, -h + r)
  shape.quadraticCurveTo(-w, -h, -w + r, -h)
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: depth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: Math.min(radius * 0.45, depth * 0.18),
    bevelThickness: Math.min(radius * 0.45, depth * 0.18)
  })
  geometry.translate(0, 0, -depth / 2)
  geometry.computeVertexNormals()
  return geometry
}

function addMesh(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position: THREE.Vector3,
  options: { rotation?: THREE.Euler; scale?: THREE.Vector3; castShadow?: boolean; receiveShadow?: boolean } = {}
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.copy(position)
  if (options.rotation) mesh.rotation.copy(options.rotation)
  if (options.scale) mesh.scale.copy(options.scale)
  mesh.castShadow = options.castShadow ?? true
  mesh.receiveShadow = options.receiveShadow ?? true
  parent.add(mesh)
  return mesh
}

function labelTexture(title: string, background: string, foreground: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = background
  ctx.beginPath()
  ctx.roundRect(5, 8, 502, 112, 22)
  ctx.fill()
  ctx.strokeStyle = 'rgba(76, 48, 28, 0.5)'
  ctx.lineWidth = 5
  ctx.stroke()
  ctx.fillStyle = foreground
  ctx.font = 'bold 48px Georgia, serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(title, 256, 66, 460)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function addSign(parent: THREE.Object3D, title: string, x: number, y: number, z: number, width: number, wood: THREE.Material) {
  const board = addMesh(parent, roundedBox(width, 0.38, 0.07, 0.07), wood, new THREE.Vector3(x, y, z))
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 0.91, 0.27),
    new THREE.MeshBasicMaterial({ map: labelTexture(title, '#ead6ae', '#263522'), transparent: true })
  )
  sign.position.set(x, y, z + 0.078)
  parent.add(sign)
  return board
}

function addWindow(parent: THREE.Object3D, x: number, y: number, z: number, width: number, height: number, frame: THREE.Material, glass: THREE.Material) {
  addMesh(parent, roundedBox(width + 0.12, height + 0.12, 0.12, 0.06), frame, new THREE.Vector3(x, y, z))
  addMesh(parent, roundedBox(width, height, 0.04, 0.04), glass, new THREE.Vector3(x, y, z + 0.1))
  addMesh(parent, roundedBox(0.035, height, 0.045, 0.015), frame, new THREE.Vector3(x, y, z + 0.13))
  addMesh(parent, roundedBox(width, 0.035, 0.045, 0.015), frame, new THREE.Vector3(x, y, z + 0.13))
}

function addHouse(
  root: THREE.Group,
  center: THREE.Vector3,
  title: string,
  wallColor: number,
  roofColor: number,
  wood: THREE.Material,
  glass: THREE.Material,
  mats: Materials
) {
  const group = new THREE.Group()
  group.position.copy(center)
  root.add(group)
  const walls = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.88, bumpMap: mats.woodMat.bumpMap, bumpScale: 0.006 })
  const roof = new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.88, metalness: 0 })
  addMesh(group, roundedBox(2.5, 1.9, 1.45, 0.1), walls, new THREE.Vector3(0, 1.03, -0.3))

  const roofGeo = new THREE.BufferGeometry()
  const vertices = new Float32Array([
    -1.42, 1.86, -1.12, 1.42, 1.86, -1.12, 0, 2.82, -1.12,
    -1.42, 1.86, 0.55, 1.42, 1.86, 0.55, 0, 2.82, 0.55,
    -1.42, 1.86, -1.12, 0, 2.82, -1.12, 0, 2.82, 0.55,
    0, 2.82, -1.12, 1.42, 1.86, -1.12, 1.42, 1.86, 0.55,
    0, 2.82, -1.12, 1.42, 1.86, 0.55, 0, 2.82, 0.55,
    -1.42, 1.86, -1.12, -1.42, 1.86, 0.55, 0, 2.82, 0.55,
    -1.42, 1.86, -1.12, 0, 2.82, 0.55, 0, 2.82, -1.12
  ])
  roofGeo.setAttribute('position', new THREE.BufferAttribute(vertices, 3))
  roofGeo.computeVertexNormals()
  addMesh(group, roofGeo, roof, new THREE.Vector3(0, 0, 0))
  addWindow(group, -0.68, 1.05, 0.48, 0.58, 0.72, wood, glass)
  addWindow(group, 0.68, 1.05, 0.48, 0.58, 0.72, wood, glass)
  addMesh(group, roundedBox(0.54, 1.15, 0.12, 0.08), mats.darkWoodMat, new THREE.Vector3(0, 0.57, 0.49))
  addMesh(group, new THREE.SphereGeometry(0.035, 12, 8), mats.brassMat, new THREE.Vector3(0.18, 0.58, 0.57))
  addSign(group, title, 0, 1.82, 0.62, 1.65, wood)
  return group
}

function addBakery(root: THREE.Group, mats: Materials) {
  const center = ZONE_CENTERS.padaria
  const bakery = new THREE.Group()
  bakery.name = 'zone-padaria'
  bakery.position.copy(center)
  root.add(bakery)
  const wood = mats.woodMat
  const dark = mats.darkWoodMat
  const wall = new THREE.MeshStandardMaterial({ color: 0xb77e4e, roughness: 0.86, bumpMap: mats.woodMat.bumpMap, bumpScale: 0.01 })

  addMesh(bakery, roundedBox(3.5, 2.45, 0.2, 0.1), wall, new THREE.Vector3(0, 1.24, -0.72))
  for (const x of [-1.55, 1.55]) {
    addMesh(bakery, new THREE.CylinderGeometry(0.075, 0.09, 2.4, 16), wood, new THREE.Vector3(x, 1.2, 0.44))
    addMesh(bakery, new THREE.TorusGeometry(0.09, 0.018, 8, 20), dark, new THREE.Vector3(x, 2.35, 0.44))
  }
  addMesh(bakery, roundedBox(3.25, 0.12, 1.35, 0.12), dark, new THREE.Vector3(0, 2.16, 0.28), { rotation: new THREE.Euler(-0.08, 0, 0) })

  const canopy = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 1.45, 28, 8), mats.awningMat)
  const positions = canopy.geometry.attributes.position
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i)
    const y = positions.getY(i)
    positions.setZ(i, -0.07 * Math.cos((x / 3.5) * Math.PI) - 0.035 * Math.sin(y * 7))
  }
  canopy.geometry.computeVertexNormals()
  canopy.position.set(0, 2.06, 0.92)
  canopy.rotation.x = -1.1
  canopy.castShadow = true
  bakery.add(canopy)
  for (let i = 0; i < 9; i++) {
    const x = -1.55 + i * 0.39
    const scallop = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 12), i % 2 ? mats.awningMat : mats.awningMat)
    scallop.scale.set(0.86, 0.37, 0.24)
    scallop.position.set(x, 1.46, 1.5)
    scallop.castShadow = true
    bakery.add(scallop)
  }
  addSign(bakery, 'Padaria', 0, 2.6, 0.78, 2.2, wood)

  // Deep service counter with a separate glass display keeps the working surface legible.
  addMesh(bakery, roundedBox(3.2, 0.84, 0.62, 0.09), wood, new THREE.Vector3(0, 0.48, 0.45))
  addMesh(bakery, roundedBox(3.35, 0.1, 0.76, 0.06), dark, new THREE.Vector3(0, 0.95, 0.45))
  const caseFrame = new THREE.MeshStandardMaterial({ color: 0x7c5031, roughness: 0.72 })
  addMesh(bakery, roundedBox(1.7, 0.52, 0.56, 0.08), caseFrame, new THREE.Vector3(0.77, 1.27, 0.46))
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xf8eedb, roughness: 0.16, transmission: 0.26, transparent: true, opacity: 0.42, depthWrite: false })
  addMesh(bakery, new THREE.BoxGeometry(1.58, 0.38, 0.48), glass, new THREE.Vector3(0.77, 1.33, 0.46), { castShadow: false })
  const bread = new THREE.MeshStandardMaterial({ color: 0xc98b48, roughness: 0.82, bumpMap: mats.woodMat.bumpMap, bumpScale: 0.018 })
  const loafGeo = new THREE.SphereGeometry(0.19, 24, 16)
  for (let i = 0; i < 5; i++) {
    const loaf = addMesh(bakery, loafGeo, bread, new THREE.Vector3(0.2 + (i % 3) * 0.48, 1.15 + Math.floor(i / 3) * 0.11, 0.34))
    loaf.scale.set(1.35, 0.7, 0.78)
    loaf.rotation.y = (i - 2) * 0.12
  }
  const basketMat = (mats.darkWoodMat as THREE.MeshStandardMaterial).clone()
  basketMat.side = THREE.DoubleSide
  addMesh(bakery, new THREE.CylinderGeometry(0.2, 0.16, 0.34, 24, 1, true), basketMat, new THREE.Vector3(-1.05, 1.13, 0.4))
  for (let i = 0; i < 3; i++) {
    const baguette = addMesh(bakery, new THREE.CapsuleGeometry(0.055, 0.56, 5, 12), bread, new THREE.Vector3(-1.1 + i * 0.09, 1.37, 0.38))
    baguette.rotation.z = (i - 1) * 0.16
  }
  for (let shelf = 0; shelf < 2; shelf++) {
    addMesh(bakery, roundedBox(2.8, 0.07, 0.34, 0.045), wood, new THREE.Vector3(0, 1.4 + shelf * 0.42, -0.53))
    for (let i = 0; i < 6; i++) {
      const loaf = addMesh(bakery, loafGeo, bread, new THREE.Vector3(-1.1 + i * 0.44, 1.54 + shelf * 0.42, -0.48))
      loaf.scale.set(1.25, 0.64, 0.72)
    }
  }
  addMesh(bakery, new THREE.CylinderGeometry(0.06, 0.08, 0.24, 20), dark, new THREE.Vector3(-0.7, 1.12, 0.39))
  addMesh(bakery, new THREE.CylinderGeometry(0.018, 0.018, 0.26, 8), mats.brassMat, new THREE.Vector3(0.3, 2.0, 0.85))
  addMesh(bakery, new THREE.ConeGeometry(0.2, 0.15, 24, 1, true), mats.brassMat, new THREE.Vector3(0.3, 1.82, 0.85), { rotation: new THREE.Euler(Math.PI, 0, 0) })

  // A low stone threshold and planter visually tie the shop to the street.
  addMesh(bakery, roundedBox(3.65, 0.13, 0.32, 0.06), mats.cobbleMat, new THREE.Vector3(0, 0.04, 1.22))
  return bakery
}

function addPark(root: THREE.Group, mats: Materials) {
  const group = new THREE.Group()
  group.name = 'zone-praca'
  group.position.copy(ZONE_CENTERS.praca)
  root.add(group)
  addMesh(group, new THREE.CircleGeometry(1.72, 48), new THREE.MeshStandardMaterial({ color: 0x87976b, roughness: 0.95 }), new THREE.Vector3(0, 0.025, 0), { rotation: new THREE.Euler(-Math.PI / 2, 0, 0) })
  const beamMat = new THREE.MeshStandardMaterial({ color: 0x88613c, roughness: 0.85, bumpMap: mats.woodMat.bumpMap, bumpScale: 0.01 })
  for (const [x, sign] of [[-0.85, -1], [0.85, 1]] as const) {
    addMesh(group, new THREE.CylinderGeometry(0.07, 0.09, 2.15, 16), beamMat, new THREE.Vector3(x, 1.08, -0.3), { rotation: new THREE.Euler(0, 0, sign * 0.22) })
    addMesh(group, new THREE.CylinderGeometry(0.07, 0.09, 2.15, 16), beamMat, new THREE.Vector3(x, 1.08, 0.3), { rotation: new THREE.Euler(0, 0, sign * 0.22) })
  }
  addMesh(group, new THREE.CylinderGeometry(0.065, 0.075, 1.9, 16), beamMat, new THREE.Vector3(0, 2.08, 0), { rotation: new THREE.Euler(0, 0, Math.PI / 2) })
  for (const x of [-0.32, 0.32]) {
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.46, 8), mats.brassMat)
    chain.position.set(x, 1.28, 0.14)
    group.add(chain)
  }
  addMesh(group, roundedBox(0.72, 0.09, 0.35, 0.07), darkMaterial(mats), new THREE.Vector3(0, 0.52, 0.14))
  addBench(group, new THREE.Vector3(-1.1, 0, 0.82), mats)
  return group
}

function darkMaterial(mats: Materials): THREE.Material {
  return new THREE.MeshStandardMaterial({ color: 0x725139, roughness: 0.84, map: mats.woodMat.map, bumpMap: mats.woodMat.bumpMap, bumpScale: 0.01 })
}

function addBench(parent: THREE.Object3D, position: THREE.Vector3, mats: Materials) {
  const metal = new THREE.MeshStandardMaterial({ color: 0x485650, roughness: 0.55, metalness: 0.52 })
  const group = new THREE.Group()
  group.position.copy(position)
  parent.add(group)
  for (let i = 0; i < 4; i++) {
    addMesh(group, roundedBox(1.12, 0.065, 0.12, 0.035), mats.woodMat, new THREE.Vector3(0, 0.49 + (i > 1 ? 0.26 : 0), i < 2 ? (i - 0.5) * 0.13 : -0.12))
  }
  for (const x of [-0.42, 0.42]) {
    addMesh(group, new THREE.CylinderGeometry(0.035, 0.045, 0.52, 12), metal, new THREE.Vector3(x, 0.29, 0))
    addMesh(group, new THREE.CylinderGeometry(0.035, 0.045, 0.38, 12), metal, new THREE.Vector3(x, 0.62, -0.15), { rotation: new THREE.Euler(-0.2, 0, 0) })
  }
}

function addBusStop(root: THREE.Group, mats: Materials) {
  const group = new THREE.Group()
  group.name = 'zone-ponto-onibus'
  group.position.copy(ZONE_CENTERS.ponto_onibus)
  root.add(group)
  const metal = new THREE.MeshStandardMaterial({ color: 0x54645e, roughness: 0.54, metalness: 0.38 })
  const shelter = new THREE.MeshStandardMaterial({ color: 0xe6ddca, roughness: 0.83 })
  addMesh(group, roundedBox(2.5, 0.1, 1.35, 0.1), shelter, new THREE.Vector3(0, 2.05, -0.1))
  for (const x of [-1.12, 1.12]) {
    addMesh(group, new THREE.CylinderGeometry(0.045, 0.06, 2.0, 14), metal, new THREE.Vector3(x, 1, -0.52))
    addMesh(group, new THREE.CylinderGeometry(0.045, 0.06, 2.0, 14), metal, new THREE.Vector3(x, 1, 0.52))
  }
  addMesh(group, roundedBox(2.18, 1.18, 0.06, 0.035), shelter, new THREE.Vector3(0, 1.06, -0.52))
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xd8e3df, roughness: 0.24, transparent: true, opacity: 0.48, depthWrite: false })
  addMesh(group, roundedBox(1.96, 1.2, 0.035, 0.025), glass, new THREE.Vector3(0, 1.06, 0.52), { castShadow: false })
  addBench(group, new THREE.Vector3(0, 0, 0.04), mats)
  addMesh(group, new THREE.CylinderGeometry(0.035, 0.04, 1.75, 14), metal, new THREE.Vector3(1.45, 0.88, 0.28))
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.62), new THREE.MeshBasicMaterial({ map: labelTexture('ÔNIBUS', '#315c74', '#fff3d8') }))
  sign.position.set(1.45, 1.95, 0.31)
  group.add(sign)
  return group
}

function addLeafCanopy(root: THREE.Group, mats: Materials) {
  const leafShape = new THREE.Shape()
  leafShape.moveTo(0, 0)
  leafShape.quadraticCurveTo(0.11, 0.05, 0.2, 0.02)
  leafShape.quadraticCurveTo(0.11, 0.14, 0, 0.2)
  leafShape.quadraticCurveTo(-0.1, 0.13, 0, 0)
  const leafGeo = new THREE.ShapeGeometry(leafShape, 8)
  const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, side: THREE.DoubleSide, vertexColors: true, emissive: 0x273619, emissiveIntensity: 0.15 })
  const instanced = new THREE.InstancedMesh(leafGeo, leafMat, 420)
  instanced.name = 'canopy-leaves'
  const matrix = new THREE.Matrix4()
  const rotation = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  const position = new THREE.Vector3()
  const colors = [0x718651, 0x82965b, 0x657a49, 0x9ca268, 0x596d45].map(color => new THREE.Color(color))
  let seed = 92017
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)
  for (let i = 0; i < 420; i++) {
    const side = i % 2 ? -1 : 1
    const x = side * (6.35 + rand() * 0.5)
    const z = -4.7 + rand() * 6.4
    const y = 2.8 + rand() * 1.45
    position.set(x, y, z)
    rotation.setFromEuler(new THREE.Euler((rand() - 0.5) * 0.8, rand() * Math.PI * 2, (rand() - 0.5) * 1.2))
    scale.set(0.65 + rand() * 1.1, 0.65 + rand() * 1.1, 0.7 + rand() * 0.4)
    matrix.compose(position, rotation, scale)
    instanced.setMatrixAt(i, matrix)
    instanced.setColorAt(i, colors[Math.floor(rand() * colors.length)])
  }
  instanced.instanceMatrix.needsUpdate = true
  if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true
  root.add(instanced)

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x62452f, roughness: 0.9, map: mats.woodMat.map, bumpMap: mats.woodMat.bumpMap, bumpScale: 0.022 })
  for (const x of [-6.4, 6.4]) {
    const trunk = addMesh(root, new THREE.CylinderGeometry(0.18, 0.3, 4.8, 20), trunkMat, new THREE.Vector3(x, 1.5, -1.5), { rotation: new THREE.Euler(0, 0, x < 0 ? -0.14 : 0.16) })
    trunk.scale.set(1, 1, 0.86)
  }
}

export function buildMiniatureCity(mats: Materials): THREE.Group {
  const root = new THREE.Group()
  root.name = 'miniature-conversation-city'

  const baseShape = new THREE.Shape()
  baseShape.moveTo(-6.8, -5.55)
  baseShape.quadraticCurveTo(-7.55, -5.45, -7.5, -4.7)
  baseShape.lineTo(-7.25, 4.75)
  baseShape.quadraticCurveTo(-7.15, 5.55, -6.3, 5.6)
  baseShape.lineTo(6.45, 5.35)
  baseShape.quadraticCurveTo(7.35, 5.25, 7.35, 4.35)
  baseShape.lineTo(7.15, -4.8)
  baseShape.quadraticCurveTo(7.05, -5.6, 6.2, -5.65)
  baseShape.closePath()
  const baseGeo = new THREE.ExtrudeGeometry(baseShape, { depth: 0.44, bevelEnabled: true, bevelSegments: 4, steps: 1, bevelSize: 0.18, bevelThickness: 0.12 })
  baseGeo.translate(0, 0, -0.22)
  baseGeo.rotateX(-Math.PI / 2)
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x76563c, roughness: 0.88, bumpMap: mats.woodMat.bumpMap, bumpScale: 0.02 })
  addMesh(root, baseGeo, baseMat, new THREE.Vector3(0, -0.27, 0))

  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(14.1, 10.5), new THREE.MeshStandardMaterial({ color: 0x899367, roughness: 0.97 }))
  lawn.rotation.x = -Math.PI / 2
  lawn.position.y = -0.005
  lawn.receiveShadow = true
  root.add(lawn)

  // Winding pale stone avenue links all five places without flattening them into one facade.
  const roadPoints = [
    new THREE.Vector3(0.2, 0.015, 5.2),
    new THREE.Vector3(-1.7, 0.015, 3.9),
    new THREE.Vector3(-2.1, 0.015, 1.6),
    new THREE.Vector3(-1.1, 0.015, -0.3),
    new THREE.Vector3(0, 0.015, -2.1),
    new THREE.Vector3(-1.8, 0.015, -4.0),
    new THREE.Vector3(0.2, 0.015, -4.65),
    new THREE.Vector3(2.2, 0.015, -4.1),
    new THREE.Vector3(2.6, 0.015, -1.7),
    new THREE.Vector3(1.8, 0.015, 0.7),
    new THREE.Vector3(2.4, 0.015, 3.8),
    new THREE.Vector3(0.2, 0.015, 5.2)
  ]
  const curve = new THREE.CatmullRomCurve3(roadPoints, false, 'centripetal')
  const roadVertices: number[] = []
  const roadIndices: number[] = []
  const samples = 120
  for (let i = 0; i <= samples; i++) {
    const t = i / samples
    const point = curve.getPoint(t)
    const tangent = curve.getTangent(t)
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize().multiplyScalar(0.56)
    roadVertices.push(point.x - side.x, point.y, point.z - side.z, point.x + side.x, point.y, point.z + side.z)
    if (i < samples) {
      const a = i * 2
      roadIndices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const roadGeo = new THREE.BufferGeometry()
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadVertices, 3))
  roadGeo.setIndex(roadIndices)
  roadGeo.computeVertexNormals()
  const roadMat = new THREE.MeshStandardMaterial({ color: 0xc6bba7, roughness: 0.92, map: mats.cobbleMat.map, bumpMap: mats.cobbleMat.bumpMap, bumpScale: 0.025, side: THREE.DoubleSide })
  const road = addMesh(root, roadGeo, roadMat, new THREE.Vector3(0, 0, 0), { castShadow: false })
  road.receiveShadow = true

  addBakery(root, mats)

  const school = addHouse(root, ZONE_CENTERS.escola, 'Escola', 0xe7d7b9, 0xb76b4b, mats.woodMat, mats.glassMat, mats)
  addMesh(school, new THREE.ConeGeometry(0.14, 0.32, 20), mats.brassMat, new THREE.Vector3(0, 2.98, 0.62))

  const library = addHouse(root, ZONE_CENTERS.biblioteca, 'Biblioteca', 0xd4c6a9, 0x66745a, mats.darkWoodMat, mats.glassMat, mats)
  for (let i = 0; i < 4; i++) {
    addMesh(library, roundedBox(0.48, 0.055, 0.05, 0.02), mats.roofTileMat, new THREE.Vector3(-0.71 + i * 0.48, 0.76, 0.56))
  }
  addPark(root, mats)
  addBusStop(root, mats)

  // Small flower beds and irregular stone edging add scale cues around the path.
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xcfc4af, roughness: 0.92, map: mats.cobbleMat.map, bumpMap: mats.cobbleMat.bumpMap, bumpScale: 0.025 })
  const stoneGeo = roundedBox(0.15, 0.065, 0.12, 0.035)
  let seed = 48017
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)
  const stones = new THREE.InstancedMesh(stoneGeo, stoneMat, 160)
  const dummy = new THREE.Object3D()
  for (let i = 0; i < 160; i++) {
    const t = (i + 0.5) / 160
    const point = curve.getPoint(t)
    const tangent = curve.getTangent(t)
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize()
    const edge = i % 2 ? 0.69 : -0.69
    const variation = (rand() - 0.5) * 0.08
    dummy.position.set(point.x + side.x * (edge + variation), 0.045, point.z + side.z * (edge + variation))
    dummy.rotation.set(0, Math.atan2(tangent.x, tangent.z) + (rand() - 0.5) * 0.18, 0)
    const s = 0.68 + rand() * 0.32
    dummy.scale.set(s, 0.7 + rand() * 0.25, s)
    dummy.updateMatrix()
    stones.setMatrixAt(i, dummy.matrix)
    stones.setColorAt(i, new THREE.Color().setHSL(0.095 + rand() * 0.025, 0.11 + rand() * 0.05, 0.58 + rand() * 0.14))
  }
  stones.instanceMatrix.needsUpdate = true
  root.add(stones)

  addLeafCanopy(root, mats)

  // A quiet painted backdrop avoids fog hiding the architectural silhouettes.
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(30, 12), new THREE.MeshBasicMaterial({ color: 0xe8ddc8, side: THREE.DoubleSide }))
  backdrop.position.set(0, 5, -8.2)
  backdrop.receiveShadow = false
  root.add(backdrop)
  return root
}
