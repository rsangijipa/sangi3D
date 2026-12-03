import * as THREE from 'three'
import type { LocationId } from '../game/state.ts'
import type { createMaterials } from './materials.ts'
import { ZONE_CENTERS } from './miniature-city.ts'

type Materials = ReturnType<typeof createMaterials>

interface FigureConfig {
  name: string
  location: LocationId
  offset: [number, number, number]
  skin: number
  hair: number
  clothes: number
  lower: number
  apron?: number
  hairStyle: 'curls' | 'bun' | 'short' | 'wave' | 'ponytail' | 'silver' | 'cap'
  accessory?: 'backpack' | 'glasses' | 'scarf'
  scale?: number
}

interface Rig {
  group: THREE.Group
  torso: THREE.Group
  head: THREE.Group
  leftArm: THREE.Group
  rightArm: THREE.Group
  baseLeftArm: number
  baseRightArm: number
  activeTime: number
  greeting: number
  location: LocationId
}

export interface CharacterRigs {
  playerGroup: THREE.Group
  setLocation: (location: LocationId) => void
  setActiveNPC: (npcName: string) => void
  getSpeechAnchor: () => THREE.Vector3
  greet: () => void
  update: (delta: number, isSpeaking: boolean) => void
  dispose: () => void
}

const NPC_CONFIGS: FigureConfig[] = [
  { name: 'Padeira Helena', location: 'padaria', offset: [0.76, 0, -0.28], skin: 0xc8875f, hair: 0x49352b, clothes: 0xe2d6c0, lower: 0x3d5542, apron: 0x596b4a, hairStyle: 'bun', accessory: 'scarf' },
  { name: 'Colega Lucas', location: 'escola', offset: [-0.8, 0, -0.18], skin: 0xa96d4c, hair: 0x352a24, clothes: 0x5b7180, lower: 0x4b5147, hairStyle: 'short' },
  { name: 'Professora Marina', location: 'escola', offset: [0.8, 0, -0.18], skin: 0xe1b697, hair: 0x49362a, clothes: 0x77856b, lower: 0x625b52, hairStyle: 'wave', accessory: 'scarf' },
  { name: 'Bibliotecário Carlos', location: 'biblioteca', offset: [0.68, 0, -0.16], skin: 0xc88767, hair: 0x6f6860, clothes: 0x485e4c, lower: 0x49453e, hairStyle: 'silver', accessory: 'glasses' },
  { name: 'Amiga Sofia', location: 'praca', offset: [0.72, 0, -0.08], skin: 0xf0c8a2, hair: 0x774b31, clothes: 0xc18b48, lower: 0x526c56, hairStyle: 'ponytail' },
  { name: 'Vizinho Seu Antônio', location: 'praca', offset: [-0.82, 0, -0.08], skin: 0xc58e70, hair: 0xaaa18f, clothes: 0x728075, lower: 0x58564c, hairStyle: 'cap', accessory: 'glasses', scale: 1.04 },
  { name: 'Passageira Dona Rosa', location: 'ponto_onibus', offset: [-0.72, 0, -0.18], skin: 0x966248, hair: 0xaba092, clothes: 0xa96e56, lower: 0x4f5b50, hairStyle: 'bun', accessory: 'scarf' }
]

function material(base: THREE.Material, color: number, roughness?: number): THREE.MeshStandardMaterial {
  const clone = (base as THREE.MeshStandardMaterial).clone()
  clone.color.setHex(color)
  clone.metalness = 0
  if (roughness !== undefined) clone.roughness = roughness
  return clone
}

function mesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, mat: THREE.Material, position: THREE.Vector3, scale?: THREE.Vector3) {
  const object = new THREE.Mesh(geometry, mat)
  object.position.copy(position)
  if (scale) object.scale.copy(scale)
  object.castShadow = true
  object.receiveShadow = true
  parent.add(object)
  return object
}

function limb(parent: THREE.Object3D, start: THREE.Vector3, end: THREE.Vector3, radiusA: number, radiusB: number, mat: THREE.Material) {
  const delta = end.clone().sub(start)
  const geometry = new THREE.CylinderGeometry(radiusB, radiusA, delta.length(), 18, 1)
  const object = new THREE.Mesh(geometry, mat)
  object.position.copy(start).add(end).multiplyScalar(0.5)
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize())
  object.castShadow = true
  object.receiveShadow = true
  parent.add(object)
  return object
}

function curveTube(parent: THREE.Object3D, points: THREE.Vector3[], radius: number, mat: THREE.Material) {
  const curve = new THREE.CatmullRomCurve3(points)
  mesh(parent, new THREE.TubeGeometry(curve, 18, radius, 8, false), mat, new THREE.Vector3())
}

function makeHair(head: THREE.Group, color: THREE.Material, style: FigureConfig['hairStyle']) {
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.245, 32, 22, 0, Math.PI * 2, 0, style === 'cap' ? Math.PI * 0.43 : Math.PI * 0.62),
    color
  )
  cap.position.set(0, 0.1, -0.015)
  cap.castShadow = true
  head.add(cap)

  const curlGeometry = new THREE.SphereGeometry(0.073, 16, 12)
  if (style === 'curls' || style === 'wave') {
    const count = style === 'curls' ? 17 : 8
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2
      const curl = new THREE.Mesh(curlGeometry, color)
      curl.position.set(Math.cos(angle) * 0.19, 0.08 + (i % 3) * 0.035, Math.sin(angle) * 0.15 - 0.01)
      curl.scale.set(1 + (i % 2) * 0.12, 0.88 + (i % 3) * 0.08, 0.9)
      curl.castShadow = true
      head.add(curl)
    }
  }
  if (style === 'bun' || style === 'silver') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.105, 20, 16), color)
    bun.position.set(0.02, 0.21, -0.18)
    bun.scale.set(1.08, 0.9, 0.88)
    bun.castShadow = true
    head.add(bun)
  }
  if (style === 'ponytail') {
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.105, 20, 16), color)
    tail.position.set(-0.19, 0.05, -0.14)
    tail.scale.set(0.62, 1.45, 0.72)
    tail.rotation.z = -0.4
    tail.castShadow = true
    head.add(tail)
  }
  if (style === 'cap') {
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.027, 8, 28), color)
    brim.rotation.x = Math.PI / 2
    brim.position.set(0, 0.05, 0.015)
    head.add(brim)
  }
}

function buildFigure(config: FigureConfig, mats: Materials, isPlayer = false): Rig {
  const group = new THREE.Group()
  group.name = `character-${config.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
  group.scale.setScalar(config.scale ?? 1)

  const skin = material(mats.skinMat, config.skin, 0.73)
  const hair = material(mats.hairMat, config.hair, 0.88)
  const clothes = material(mats.sweaterMat, config.clothes, 0.91)
  const lower = new THREE.MeshStandardMaterial({ color: config.lower, roughness: 0.92, map: mats.linenMat.map, bumpMap: mats.linenMat.bumpMap, bumpScale: 0.012, metalness: 0 })
  const shoe = new THREE.MeshStandardMaterial({ color: 0x584333, roughness: 0.84, metalness: 0 })
  const eye = new THREE.MeshStandardMaterial({ color: 0x302720, roughness: 0.8, metalness: 0 })
  const warmDark = new THREE.MeshStandardMaterial({ color: 0x49372c, roughness: 0.82, metalness: 0 })

  // Low shoes and tapered trouser legs use joined silhouettes rather than box limbs.
  for (const side of [-1, 1]) {
    const x = side * 0.105
    limb(group, new THREE.Vector3(x, 0.12, 0), new THREE.Vector3(x * 0.92, 0.57, 0.015), 0.09, 0.075, lower)
    const foot = mesh(group, new THREE.SphereGeometry(0.12, 22, 16), shoe, new THREE.Vector3(x, 0.105, 0.085), new THREE.Vector3(0.78, 0.56, 1.38))
    foot.rotation.x = -0.06
  }

  const torso = new THREE.Group()
  group.add(torso)
  const torsoProfile = [
    new THREE.Vector2(0.115, 0.0), new THREE.Vector2(0.155, 0.08), new THREE.Vector2(0.17, 0.25),
    new THREE.Vector2(0.22, 0.4), new THREE.Vector2(0.255, 0.52), new THREE.Vector2(0.23, 0.59),
    new THREE.Vector2(0.15, 0.64), new THREE.Vector2(0.12, 0.67)
  ]
  const bodyGeo = new THREE.LatheGeometry(torsoProfile, 32)
  bodyGeo.computeVertexNormals()
  mesh(torso, bodyGeo, clothes, new THREE.Vector3(0, 0.6, 0))

  const neck = mesh(torso, new THREE.CylinderGeometry(0.075, 0.09, 0.16, 20), skin, new THREE.Vector3(0, 1.23, 0))
  neck.scale.z = 0.9
  const head = new THREE.Group()
  head.position.set(0, 1.36, 0.005)
  torso.add(head)
  const skull = mesh(head, new THREE.SphereGeometry(0.222, 32, 24), skin, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.88, 1.08, 0.86))
  skull.scale.y *= 1.02

  // Cheeks and ears soften the face profile; the nose projects just enough to read in the diorama.
  for (const side of [-1, 1]) {
    mesh(head, new THREE.SphereGeometry(0.074, 18, 14), skin, new THREE.Vector3(side * 0.122, -0.055, 0.105), new THREE.Vector3(1, 0.78, 0.75))
    mesh(head, new THREE.SphereGeometry(0.052, 16, 12), skin, new THREE.Vector3(side * 0.208, -0.005, -0.005), new THREE.Vector3(0.52, 0.82, 0.5))
    mesh(head, new THREE.SphereGeometry(0.026, 14, 10), eye, new THREE.Vector3(side * 0.075, 0.035, 0.188), new THREE.Vector3(0.8, 1, 0.55))
    mesh(head, new THREE.SphereGeometry(0.009, 10, 8), new THREE.MeshBasicMaterial({ color: 0xf2e5d4 }), new THREE.Vector3(side * 0.078 - 0.005, 0.044, 0.197))
    const brow = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.122, 0.095, 0.17),
      new THREE.Vector3(side * 0.08, 0.108, 0.185),
      new THREE.Vector3(side * 0.035, 0.098, 0.18)
    ])
    mesh(head, new THREE.TubeGeometry(brow, 8, 0.009, 6, false), hair, new THREE.Vector3())
  }
  mesh(head, new THREE.SphereGeometry(0.045, 18, 14), skin, new THREE.Vector3(0, -0.005, 0.205), new THREE.Vector3(0.74, 0.8, 1.2))
  const mouth = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.047, -0.095, 0.174), new THREE.Vector3(-0.02, -0.11, 0.185),
    new THREE.Vector3(0.02, -0.11, 0.185), new THREE.Vector3(0.047, -0.095, 0.174)
  ])
  mesh(head, new THREE.TubeGeometry(mouth, 12, 0.0065, 6, false), warmDark, new THREE.Vector3())
  makeHair(head, hair, config.hairStyle)

  // Sleeves are tapered, jointed and slightly bent so arms do not read as straight tubes.
  const leftArm = new THREE.Group()
  leftArm.position.set(-0.22, 1.1, 0.005)
  torso.add(leftArm)
  const rightArm = new THREE.Group()
  rightArm.position.set(0.22, 1.1, 0.005)
  torso.add(rightArm)
  for (const [pivot, side] of [[leftArm, -1], [rightArm, 1]] as const) {
    const elbow = new THREE.Vector3(side * 0.025, -0.22, 0.045)
    const wrist = new THREE.Vector3(side * 0.055, -0.43, 0.09)
    limb(pivot, new THREE.Vector3(0, 0, 0), elbow, 0.09, 0.073, clothes)
    mesh(pivot, new THREE.SphereGeometry(0.075, 18, 14), clothes, elbow)
    limb(pivot, elbow, wrist, 0.073, 0.052, clothes)
    mesh(pivot, new THREE.SphereGeometry(0.061, 18, 14), skin, wrist, new THREE.Vector3(0.88, 0.8, 0.82))
    for (let finger = 0; finger < 3; finger++) {
      const fx = (finger - 1) * 0.027
      limb(pivot, wrist.clone().add(new THREE.Vector3(fx, -0.025, 0.018)), wrist.clone().add(new THREE.Vector3(fx, -0.075, 0.03)), 0.014, 0.011, skin)
    }
  }

  if (config.apron !== undefined) {
    const apron = new THREE.MeshStandardMaterial({ color: config.apron, roughness: 0.95, map: mats.apronMat.map, bumpMap: mats.apronMat.bumpMap, bumpScale: 0.014, metalness: 0 })
    mesh(torso, new THREE.CylinderGeometry(0.19, 0.25, 0.42, 32, 1, false), apron, new THREE.Vector3(0, 0.86, 0.115), new THREE.Vector3(1, 1, 0.42))
    for (const side of [-1, 1]) {
      limb(torso, new THREE.Vector3(side * 0.12, 1.17, 0.12), new THREE.Vector3(side * 0.17, 1.01, 0.12), 0.022, 0.018, apron)
    }
    mesh(torso, new THREE.SphereGeometry(0.025, 12, 10), mats.brassMat, new THREE.Vector3(0, 0.74, 0.22))
  }

  if (config.accessory === 'backpack' || isPlayer) {
    const packMat = material(mats.linenMat, 0xc1a77e, 0.96)
    const pack = mesh(torso, new THREE.SphereGeometry(0.2, 24, 18), packMat, new THREE.Vector3(0, 0.82, -0.16), new THREE.Vector3(0.82, 1.08, 0.46))
    pack.rotation.x = 0.06
    mesh(torso, new THREE.SphereGeometry(0.11, 18, 14), packMat, new THREE.Vector3(0, 1.02, -0.14), new THREE.Vector3(0.9, 0.55, 0.48))
    for (const side of [-1, 1]) {
      curveTube(torso, [new THREE.Vector3(side * 0.2, 1.0, 0.13), new THREE.Vector3(side * 0.23, 0.85, 0.2), new THREE.Vector3(side * 0.18, 0.62, 0.19)], 0.018, packMat)
    }
  }

  if (config.accessory === 'glasses') {
    const frame = new THREE.MeshStandardMaterial({ color: 0x5a4933, metalness: 0.35, roughness: 0.48 })
    for (const side of [-1, 1]) {
      const lens = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.006, 6, 24), frame)
      lens.position.set(side * 0.075, 0.034, 0.19)
      head.add(lens)
    }
    limb(head, new THREE.Vector3(-0.025, 0.034, 0.19), new THREE.Vector3(0.025, 0.034, 0.19), 0.006, 0.006, frame)
  }

  if (config.accessory === 'scarf') {
    const scarf = material(mats.apronMat, config.clothes === 0xe2d6c0 ? 0x7a5940 : 0x7e8062, 0.9)
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.035, 8, 28), scarf)
    collar.rotation.x = Math.PI / 2
    collar.position.set(0, 1.19, 0.01)
    torso.add(collar)
  }

  group.add(torso)
  group.position.copy(ZONE_CENTERS[config.location]).add(new THREE.Vector3(config.offset[0], config.offset[1], config.offset[2]))
  if (isPlayer) group.rotation.y = Math.PI
  else group.rotation.y = 0

  return {
    group,
    torso,
    head,
    leftArm,
    rightArm,
    baseLeftArm: 0.07,
    baseRightArm: -0.07,
    activeTime: 0,
    greeting: 0,
    location: config.location
  }
}

export function buildVillageCharacters(scene: THREE.Scene, mats: Materials): CharacterRigs {
  const playerConfig: FigureConfig = {
    name: 'Jogador', location: 'padaria', offset: [-1.35, 0, 1.25],
    skin: 0xd8a47e, hair: 0x563b2c, clothes: 0xb96b4c, lower: 0x4b4943,
    hairStyle: 'curls', accessory: 'backpack'
  }
  const player = buildFigure(playerConfig, mats, true)
  player.group.name = 'character-player'
  scene.add(player.group)

  const rigs = NPC_CONFIGS.map(config => {
    const rig = buildFigure(config, mats)
    rig.group.visible = config.name === 'Padeira Helena'
    scene.add(rig.group)
    return { config, rig }
  })
  let activeNpc = rigs.find(item => item.config.name === 'Padeira Helena')!.rig
  let activeLocation: LocationId = 'padaria'
  let elapsed = 0

  const setLocation = (location: LocationId) => {
    activeLocation = location
    const center = ZONE_CENTERS[location]
    const playerOffset = location === 'padaria' ? new THREE.Vector3(-1.35, 0, 1.25) : new THREE.Vector3(-0.88, 0, 0.75)
    player.group.position.copy(center).add(playerOffset)
    player.group.rotation.y = Math.PI
    if (activeNpc.location !== location) {
      const available = rigs.find(item => item.config.location === location)
      if (available) setActiveNPC(available.config.name)
    }
  }

  const setActiveNPC = (npcName: string) => {
    const normalized = npcName.toLocaleLowerCase('pt-BR')
    const match = rigs.find(item => item.config.name.toLocaleLowerCase('pt-BR') === normalized)
      ?? rigs.find(item => item.config.location === activeLocation)
    if (!match) return
    activeNpc = match.rig
    activeLocation = match.config.location
    for (const item of rigs) item.rig.group.visible = item === match
    setLocationPosition()
  }

  const setLocationPosition = () => {
    const center = ZONE_CENTERS[activeLocation]
    const playerOffset = activeLocation === 'padaria' ? new THREE.Vector3(-1.35, 0, 1.25) : new THREE.Vector3(-0.88, 0, 0.75)
    player.group.position.copy(center).add(playerOffset)
    player.group.rotation.y = Math.PI
  }

  return {
    playerGroup: player.group,
    setLocation,
    setActiveNPC,
    getSpeechAnchor: () => activeNpc.group.localToWorld(new THREE.Vector3(0, 1.68, 0.03)),
    greet: () => { activeNpc.greeting = 1.05 },
    update(delta, isSpeaking) {
      elapsed += delta
      player.torso.position.y = Math.sin(elapsed * 1.8) * 0.008
      for (const { rig } of rigs) {
        rig.activeTime += delta
        rig.torso.position.y = Math.sin(rig.activeTime * 1.65 + 0.7) * 0.008
        rig.head.rotation.y = isSpeaking && rig === activeNpc ? Math.sin(rig.activeTime * 2.7) * 0.045 : Math.sin(rig.activeTime * 0.8) * 0.015
        rig.head.rotation.x = isSpeaking && rig === activeNpc ? Math.sin(rig.activeTime * 2.1) * 0.018 : 0
        if (rig.greeting > 0) {
          rig.greeting = Math.max(0, rig.greeting - delta)
          const progress = 1 - rig.greeting / 1.05
          rig.rightArm.rotation.z = -0.07 - Math.sin(progress * Math.PI) * 0.95
          rig.rightArm.rotation.x = -Math.sin(progress * Math.PI * 2) * 0.24
        } else {
          rig.rightArm.rotation.z = -0.07 + (isSpeaking && rig === activeNpc ? Math.sin(rig.activeTime * 3.4) * 0.06 : 0)
          rig.rightArm.rotation.x = 0
        }
        rig.leftArm.rotation.z = 0.07 + (isSpeaking && rig === activeNpc ? Math.sin(rig.activeTime * 3.1 + 1) * 0.035 : 0)
      }
    },
    dispose() {
      for (const item of rigs) item.rig.group.removeFromParent()
      player.group.removeFromParent()
    }
  }
}
