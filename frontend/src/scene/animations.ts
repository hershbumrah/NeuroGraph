/**
 * Animation utilities for graph visualization.
 */
import * as THREE from 'three'

/**
 * Animate edge growth from start to end point.
 */
export function animateEdgeGrowth(line: THREE.Line, duration: number): void {
  const geometry = line.geometry as THREE.BufferGeometry
  const positions = geometry.attributes.position.array as Float32Array
  const originalEnd = new THREE.Vector3(
    positions[3],
    positions[4],
    positions[5]
  )
  
  const start = Date.now()
  
  function animate() {
    const elapsed = Date.now() - start
    const progress = Math.min(elapsed / duration, 1)
    
    // Interpolate end point
    positions[3] = positions[0] + (originalEnd.x - positions[0]) * progress
    positions[4] = positions[1] + (originalEnd.y - positions[1]) * progress
    positions[5] = positions[2] + (originalEnd.z - positions[2]) * progress
    
    geometry.attributes.position.needsUpdate = true
    
    if (progress < 1) {
      requestAnimationFrame(animate)
    }
  }
  
  animate()
}

/**
 * Animate signal pulse traveling along a path.
 */
export function animateSignalPulse(
  scene: THREE.Scene,
  path: THREE.Vector3[],
  intensity: number,
  duration: number
): void {
  if (path.length < 2) return
  
  // Create glowing sphere for pulse
  const geometry = new THREE.SphereGeometry(0.5, 16, 16)
  const material = new THREE.MeshBasicMaterial({
    color: 0x00ffff,
    transparent: true,
    opacity: intensity,
  })
  const pulse = new THREE.Mesh(geometry, material)
  
  // Add glow
  const glowGeometry = new THREE.SphereGeometry(1.5, 16, 16)
  const glowMaterial = new THREE.MeshBasicMaterial({
    color: 0x00ffff,
    transparent: true,
    opacity: intensity * 0.3,
  })
  const glow = new THREE.Mesh(glowGeometry, glowMaterial)
  pulse.add(glow)
  
  scene.add(pulse)
  
  const start = Date.now()
  
  function animate() {
    const elapsed = Date.now() - start
    const progress = Math.min(elapsed / duration, 1)
    
    // Calculate position along path
    const position = getPositionAlongPath(path, progress)
    pulse.position.copy(position)
    
    // Pulse the glow
    const pulseScale = 1 + Math.sin(elapsed * 0.01) * 0.3
    glow.scale.setScalar(pulseScale)
    
    if (progress < 1) {
      requestAnimationFrame(animate)
    } else {
      // Cleanup
      scene.remove(pulse)
      geometry.dispose()
      material.dispose()
      glowGeometry.dispose()
      glowMaterial.dispose()
    }
  }
  
  animate()
}

function calculatePathLength(path: THREE.Vector3[]): number {
  let length = 0
  for (let i = 0; i < path.length - 1; i++) {
    length += path[i].distanceTo(path[i + 1])
  }
  return length
}

function getPositionAlongPath(path: THREE.Vector3[], progress: number): THREE.Vector3 {
  const totalLength = calculatePathLength(path)
  const targetDistance = totalLength * progress
  
  let currentDistance = 0
  for (let i = 0; i < path.length - 1; i++) {
    const segmentLength = path[i].distanceTo(path[i + 1])
    
    if (currentDistance + segmentLength >= targetDistance) {
      // Interpolate within this segment
      const segmentProgress = (targetDistance - currentDistance) / segmentLength
      return new THREE.Vector3().lerpVectors(path[i], path[i + 1], segmentProgress)
    }
    
    currentDistance += segmentLength
  }
  
  return path[path.length - 1]
}
