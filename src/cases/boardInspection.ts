import { DirectionalLight, MathUtils, type GridHelper, type MeshStandardMaterial, type PerspectiveCamera, type Scene, type Vector3 } from 'three'

// Display-only underside cutaway. The original material settings are restored on
// the top side; only the ground sheet and dielectric layers fade, never the traces.
export function createBoardInspection(scene: Scene, grid: GridHelper, ground: MeshStandardMaterial, media: MeshStandardMaterial[]) {
  const fill = new DirectionalLight(0xfff1db, 2.4)
  fill.position.set(-4, -12, 5)
  scene.add(fill)
  const originalOpacity = media.map(m => m.opacity)
  return (camera: PerspectiveCamera, target: Vector3, enabled: boolean) => {
    // sin(elevation) is independent of zoom. Ease through an oblique rear view
    // rather than swapping materials abruptly as the user orbits the board.
    const below = (target.y - camera.position.y) / Math.max(0.001, camera.position.distanceTo(target))
    const fade = enabled ? MathUtils.smoothstep(below, 0, 0.46) : 0
    const blending = fade > 0
    if (ground.transparent !== blending) {
      ground.transparent = blending
      ground.depthWrite = !blending
      ground.needsUpdate = true
    }
    ground.opacity = 1 - 0.83 * fade
    media.forEach((m, i) => { m.opacity = originalOpacity[i] * (1 - 0.67 * fade) })
    // A reference grid below the PCB must not sit in front of it in bottom view.
    grid.visible = camera.position.y > grid.position.y
  }
}
