/**
 * Three.js scene orchestration for neural-style graph visualization.
 */
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { animateEdgeGrowth, animateSignalPulse } from './animations'

interface Node {
  id: string
  name: string
  type: string
  degree?: number
}

interface Edge {
  from: string
  to: string
  predicate: string
  confidence: number
  created_at: string
}

export default class GraphScene {
  private canvas: HTMLCanvasElement
  private scene: THREE.Scene
  private camera: THREE.PerspectiveCamera
  private renderer: THREE.WebGLRenderer
  private controls: OrbitControls
  private composer: EffectComposer
  
  private nodes: Map<string, THREE.Mesh> = new Map()
  private edges: Map<string, THREE.Line> = new Map()
  private nodePositions: Map<string, THREE.Vector3> = new Map()
  private nodeData: Map<string, Node> = new Map()
  
  private raycaster: THREE.Raycaster
  private mouse: THREE.Vector2
  private hoveredNode: THREE.Mesh | null = null
  private onHoverCallback?: (node: Node | null) => void

  constructor(canvas: HTMLCanvasElement, onHover?: (node: Node | null) => void) {
    this.canvas = canvas
    this.raycaster = new THREE.Raycaster()
    this.mouse = new THREE.Vector2()
    this.onHoverCallback = onHover

    // Scene setup
    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0x0a0a0a)
    this.scene.fog = new THREE.Fog(0x0a0a0a, 50, 200)

    // Camera setup
    this.camera = new THREE.PerspectiveCamera(
      75,
      canvas.clientWidth / canvas.clientHeight,
      0.1,
      1000
    )
    this.camera.position.z = 50

    // Renderer setup
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
    })
    this.renderer.setSize(canvas.clientWidth, canvas.clientHeight)
    this.renderer.setPixelRatio(window.devicePixelRatio)

    // Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.05

    // Post-processing with bloom
    this.composer = new EffectComposer(this.renderer)
    const renderPass = new RenderPass(this.scene, this.camera)
    this.composer.addPass(renderPass)

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(canvas.clientWidth, canvas.clientHeight),
      1.5, // strength
      0.4, // radius
      0.85 // threshold
    )
    this.composer.addPass(bloomPass)

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5)
    this.scene.add(ambientLight)

    const pointLight = new THREE.PointLight(0x00ffff, 1, 100)
    pointLight.position.set(10, 10, 10)
    this.scene.add(pointLight)

    // Handle resize
    window.addEventListener('resize', () => this.onWindowResize())

    // Handle mouse events
    canvas.addEventListener('mousemove', (e) => this.onMouseMove(e))
    canvas.addEventListener('click', (e) => this.onClick(e))
  }

  public animate(): void {
    requestAnimationFrame(() => this.animate())
    this.controls.update()
    this.composer.render()
  }

  public addNode(node: Node): void {
    if (this.nodes.has(node.id)) return

    // Create sphere for node
    const size = Math.max(0.5, (node.degree || 1) * 0.1)
    const geometry = new THREE.SphereGeometry(size, 32, 32)
    
    // Color by type
    const color = this.getColorForType(node.type)
    const material = new THREE.MeshPhongMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.5,
    })

    const mesh = new THREE.Mesh(geometry, material)
    
    // Position (simple force-directed layout approximation)
    const position = this.calculateNodePosition(node.id)
    mesh.position.copy(position)
    
    this.nodes.set(node.id, mesh)
    this.nodePositions.set(node.id, position)
    this.nodeData.set(node.id, node)
    this.scene.add(mesh)

    console.log(`Added node: ${node.name} at`, position)
  }

  public addEdge(edge: Edge): void {
    const edgeKey = `${edge.from}-${edge.to}`
    if (this.edges.has(edgeKey)) return

    const fromPos = this.nodePositions.get(edge.from)
    const toPos = this.nodePositions.get(edge.to)

    if (!fromPos || !toPos) {
      console.warn(`Cannot create edge: missing node positions for ${edge.from} or ${edge.to}`)
      return
    }

    // Create line for edge
    const geometry = new THREE.BufferGeometry().setFromPoints([fromPos, toPos])
    const material = new THREE.LineBasicMaterial({
      color: 0x00ffff,
      opacity: edge.confidence,
      transparent: true,
      linewidth: 2,
    })

    const line = new THREE.Line(geometry, material)
    this.edges.set(edgeKey, line)
    this.scene.add(line)

    // Animate edge growth
    animateEdgeGrowth(line, 500)

    console.log(`Added edge: ${edge.from} -> ${edge.to}`)
  }

  public animatePath(path: string[], intensity: number): void {
    console.log('Animating path:', path)
    
    const positions: THREE.Vector3[] = []
    for (const nodeId of path) {
      const pos = this.nodePositions.get(nodeId)
      if (pos) positions.push(pos)
    }

    if (positions.length < 2) return

    animateSignalPulse(this.scene, positions, intensity, 2000)
  }

  public loadGraph(nodes: Node[], edges: Edge[]): void {
    // Clear existing graph
    this.clearGraph()

    // Add all nodes first
    nodes.forEach((node) => this.addNode(node))

    // Then add edges
    edges.forEach((edge) => this.addEdge(edge))

    // Center camera on graph
    this.centerCamera()
  }

  public clearGraph(): void {
    this.nodes.forEach((mesh) => {
      this.scene.remove(mesh)
      mesh.geometry.dispose()
      ;(mesh.material as THREE.Material).dispose()
    })
    this.nodes.clear()

    this.edges.forEach((line) => {
      this.scene.remove(line)
      line.geometry.dispose()
      ;(line.material as THREE.Material).dispose()
    })
    this.edges.clear()

    this.nodePositions.clear()
    this.nodeData.clear()
  }

  public dispose(): void {
    this.clearGraph()
    this.renderer.dispose()
    this.composer.dispose()
  }

  private calculateNodePosition(_nodeId: string): THREE.Vector3 {
    // Simple circular layout for now
    const index = this.nodes.size
    const radius = 20
    const angle = (index / 10) * Math.PI * 2
    
    return new THREE.Vector3(
      Math.cos(angle) * radius + (Math.random() - 0.5) * 5,
      (Math.random() - 0.5) * 10,
      Math.sin(angle) * radius + (Math.random() - 0.5) * 5
    )
  }

  private getColorForType(type: string): number {
    const colors: Record<string, number> = {
      PERSON: 0x00ffff,
      ORG: 0xff00ff,
      GPE: 0xffff00,
      LOC: 0x00ff00,
      DATE: 0xff8800,
      EVENT: 0xff0088,
    }
    return colors[type] || 0xffffff
  }

  private centerCamera(): void {
    if (this.nodePositions.size === 0) return

    const center = new THREE.Vector3()
    this.nodePositions.forEach((pos) => center.add(pos))
    center.divideScalar(this.nodePositions.size)

    this.controls.target.copy(center)
    this.camera.position.set(center.x, center.y, center.z + 50)
  }

  private onWindowResize(): void {
    const width = this.canvas.clientWidth
    const height = this.canvas.clientHeight

    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()

    this.renderer.setSize(width, height)
    this.composer.setSize(width, height)
  }

  private onMouseMove(event: MouseEvent): void {
    const rect = this.canvas.getBoundingClientRect()
    this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1

    // Check for hover
    this.raycaster.setFromCamera(this.mouse, this.camera)
    const intersects = this.raycaster.intersectObjects(Array.from(this.nodes.values()))

    // Reset previous hovered node
    if (this.hoveredNode) {
      this.hoveredNode.scale.set(1, 1, 1)
      this.hoveredNode = null
    }

    if (intersects.length > 0) {
      const hoveredMesh = intersects[0].object as THREE.Mesh
      this.hoveredNode = hoveredMesh
      
      // Scale up hovered node
      hoveredMesh.scale.set(1.3, 1.3, 1.3)
      
      // Find node data
      for (const [nodeId, mesh] of this.nodes.entries()) {
        if (mesh === hoveredMesh) {
          const nodeInfo = this.nodeData.get(nodeId)
          if (nodeInfo && this.onHoverCallback) {
            this.onHoverCallback(nodeInfo)
          }
          break
        }
      }
      
      this.canvas.style.cursor = 'pointer'
    } else {
      if (this.onHoverCallback) {
        this.onHoverCallback(null)
      }
      this.canvas.style.cursor = 'default'
    }
  }

  private onClick(_event: MouseEvent): void {
    this.raycaster.setFromCamera(this.mouse, this.camera)
    
    const intersects = this.raycaster.intersectObjects(Array.from(this.nodes.values()))
    
    if (intersects.length > 0) {
      console.log('Clicked node:', intersects[0].object)
      // Emit event for inspector
    }
  }
}
