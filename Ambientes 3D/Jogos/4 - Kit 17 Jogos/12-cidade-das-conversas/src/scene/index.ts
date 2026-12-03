import * as THREE from 'three'
import { createMaterials } from './materials.ts'
import { buildMiniatureCity, ZONE_CENTERS } from './miniature-city.ts'
import { buildVillageCharacters, type CharacterRigs } from './village-characters.ts'
import type { LocationId } from '../game/state.ts'

export interface SceneCallbacks {
  onPointerAction?: () => void
}

export class CityScene {
  private container: HTMLElement
  private canvas: HTMLCanvasElement
  private renderer: THREE.WebGLRenderer
  private scene: THREE.Scene
  private camera: THREE.PerspectiveCamera
  private mats: ReturnType<typeof createMaterials>
  private characters: CharacterRigs
  private sunLight: THREE.DirectionalLight
  private ambientLight: THREE.AmbientLight
  private isDisposed = false
  private animFrameId: number | null = null
  private lastTime = 0
  public isSpeaking = true

  // Anchor point in 3D for the speech bubble
  private speechAnchor3D = new THREE.Vector3(0.42, 1.42, 0.05)
  private activeLocation: LocationId = 'padaria'
  private reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  private cameraFrom = new THREE.Vector3()
  private cameraTo = new THREE.Vector3()
  private targetFrom = new THREE.Vector3()
  private targetTo = new THREE.Vector3()
  private transitionElapsed = 0
  private transitionDuration = 0
  private readonly lookTarget = new THREE.Vector3()

  constructor(container: HTMLElement, canvas: HTMLCanvasElement, _callbacks?: SceneCallbacks) {
    this.container = container
    this.canvas = canvas

    // Test WebGL2 support safely before instantiating renderer
    const gl = canvas.getContext('webgl2', {
      powerPreference: 'high-performance',
      antialias: true,
      alpha: false
    })

    if (!gl) {
      throw new Error('WebGL2 is not supported on this device/environment')
    }

    const width = container.clientWidth || window.innerWidth
    const height = container.clientHeight || window.innerHeight

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      context: gl,
      antialias: true,
      powerPreference: 'high-performance'
    })
    this.renderer.setSize(width, height)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width < 768 ? 1.5 : 2))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.08
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap

    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0xe8ddc8)

    // Camera: Focal length ~42° for cozy diorama perspective
    this.camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 60)
    this.updateCameraLayout()

    // Materials
    this.mats = createMaterials()

    // 1. Build Diorama Environment
    const diorama = buildMiniatureCity(this.mats)
    this.scene.add(diorama)

    // 2. Build Characters (Player & Baker)
    this.characters = buildVillageCharacters(this.scene, this.mats)

    // 3. Lighting setup
    this.ambientLight = new THREE.AmbientLight(0xf4ead7, 1.05)
    this.scene.add(this.ambientLight)

    // Main warm sunlight motivada por aberturas
    this.sunLight = new THREE.DirectionalLight(0xffe7c7, 2.7)
    this.sunLight.position.set(-5.8, 9.2, 7.4)
    this.sunLight.target.position.set(0, 0.6, -0.8)
    this.sunLight.castShadow = true
    this.sunLight.shadow.mapSize.width = 2048
    this.sunLight.shadow.mapSize.height = 2048
    this.sunLight.shadow.camera.near = 0.5
    this.sunLight.shadow.camera.far = 28
    this.sunLight.shadow.camera.left = -9
    this.sunLight.shadow.camera.right = 9
    this.sunLight.shadow.camera.top = 9
    this.sunLight.shadow.camera.bottom = -9
    this.sunLight.shadow.bias = -0.00018
    this.sunLight.shadow.normalBias = 0.025
    this.scene.add(this.sunLight)
    this.scene.add(this.sunLight.target)

    // Sky fill light
    const skyFill = new THREE.HemisphereLight(0xfbf4e8, 0x7d8058, 0.62)
    this.scene.add(skyFill)

    // Bind event listeners
    this.onResize = this.onResize.bind(this)
    window.addEventListener('resize', this.onResize)

    // Start render loop
    this.lastTime = performance.now()
    this.animate(this.lastTime)
  }

  public updateCameraLayout() {
    const width = this.container.clientWidth || window.innerWidth
    const isMobile = width < 768
    const center = ZONE_CENTERS[this.activeLocation]
    const offset = isMobile ? new THREE.Vector3(-1.3, 3.35, 6.9) : new THREE.Vector3(-2.2, 4.25, 8.2)
    this.camera.position.copy(center).add(offset)
    this.lookTarget.copy(center).add(new THREE.Vector3(-0.25, 0.92, -0.1))
    this.camera.lookAt(this.lookTarget)
    this.camera.fov = isMobile ? 42 : 38
    this.camera.aspect = (this.container.clientWidth || window.innerWidth) / (this.container.clientHeight || window.innerHeight)
    this.camera.updateProjectionMatrix()
    this.transitionDuration = 0
  }

  public setActiveLocation(location: LocationId) {
    if (location === this.activeLocation) return
    this.activeLocation = location
    this.characters.setLocation(location)
    const width = this.container.clientWidth || window.innerWidth
    const offset = width < 768 ? new THREE.Vector3(-1.3, 3.35, 6.9) : new THREE.Vector3(-2.2, 4.25, 8.2)
    this.cameraFrom.copy(this.camera.position)
    this.targetFrom.copy(this.lookTarget)
    this.cameraTo.copy(ZONE_CENTERS[location]).add(offset)
    this.targetTo.copy(ZONE_CENTERS[location]).add(new THREE.Vector3(-0.25, 0.92, -0.1))
    this.transitionElapsed = 0
    this.transitionDuration = this.reducedMotion ? 0 : 0.48
    if (!this.transitionDuration) {
      this.camera.position.copy(this.cameraTo)
      this.lookTarget.copy(this.targetTo)
      this.camera.lookAt(this.lookTarget)
    }
  }

  public setActiveNPC(npcName: string) {
    this.characters.setActiveNPC(npcName)
    this.speechAnchor3D.copy(this.characters.getSpeechAnchor())
  }

  public setReducedMotion(enabled: boolean) {
    this.reducedMotion = enabled
    if (enabled && this.transitionDuration > 0) {
      this.camera.position.copy(this.cameraTo)
      this.lookTarget.copy(this.targetTo)
      this.camera.lookAt(this.lookTarget)
      this.transitionDuration = 0
    }
  }

  public greetActiveNPC() {
    this.characters.greet()
  }

  public getSpeechScreenCoords(): { x: number; y: number; visible: boolean } {
    this.speechAnchor3D.copy(this.characters.getSpeechAnchor())
    const pos = this.speechAnchor3D.clone()
    pos.project(this.camera)

    const width = this.canvas.clientWidth
    const height = this.canvas.clientHeight

    const x = ((pos.x + 1) * width) / 2
    const y = ((-pos.y + 1) * height) / 2
    const visible = pos.z < 1.0

    return { x, y, visible }
  }

  public setLowStimulation(enabled: boolean) {
    if (enabled) {
      this.renderer.toneMappingExposure = 0.92
      this.sunLight.intensity = 1.2
      this.ambientLight.intensity = 0.95
    } else {
      this.renderer.toneMappingExposure = 1.08
      this.sunLight.intensity = 1.9
      this.ambientLight.intensity = 0.9
    }
  }

  private onResize() {
    if (isNaN(this.container.clientWidth) || this.container.clientWidth === 0) return
    const width = this.container.clientWidth || window.innerWidth
    const height = this.container.clientHeight || window.innerHeight

    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.updateCameraLayout()
    this.renderer.setSize(width, height)
  }

  private animate(now: number) {
    if (this.isDisposed) return
    this.animFrameId = requestAnimationFrame(t => this.animate(t))

    const delta = Math.min((now - this.lastTime) / 1000, 0.1)
    this.lastTime = now

    if (this.transitionDuration > 0) {
      this.transitionElapsed += delta
      const t = Math.min(1, this.transitionElapsed / this.transitionDuration)
      const eased = t * t * (3 - 2 * t)
      this.camera.position.lerpVectors(this.cameraFrom, this.cameraTo, eased)
      this.lookTarget.lerpVectors(this.targetFrom, this.targetTo, eased)
      this.camera.lookAt(this.lookTarget)
      if (t >= 1) this.transitionDuration = 0
    }

    // Update characters idle & speaking rigs
    this.characters.update(delta, this.isSpeaking)

    // Render scene
    this.renderer.render(this.scene, this.camera)
  }

  public dispose() {
    this.isDisposed = true
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId)
    }
    window.removeEventListener('resize', this.onResize)
    this.characters.dispose()
    const geometries = new Set<THREE.BufferGeometry>()
    const materials = new Set<THREE.Material>()
    const textures = new Set<THREE.Texture>()
    this.scene.traverse(object => {
      const mesh = object as THREE.Mesh
      if (!mesh.isMesh) return
      geometries.add(mesh.geometry)
      for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        materials.add(mat)
        for (const value of Object.values(mat)) {
          if (value instanceof THREE.Texture) textures.add(value)
        }
      }
    })
    for (const texture of textures) texture.dispose()
    for (const material of materials) material.dispose()
    for (const geometry of geometries) geometry.dispose()
    this.renderer.dispose()
  }
}
