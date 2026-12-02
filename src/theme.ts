import { useSyncExternalStore } from 'react'
import type { ArrowHelper, Color, GridHelper, Material, PolarGridHelper, Scene } from 'three'

export type Theme = 'dark' | 'light'
const storageKey = 'rf-agent-lab-theme'
export const getTheme = (): Theme => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f4f8fa' : '#07131f')
  try { localStorage.setItem(storageKey, theme) } catch { /* Theme still works when storage is unavailable. */ }
}

function subscribe(callback: () => void) {
  const observer = new MutationObserver(callback)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  const onStorage = (event: StorageEvent) => {
    if (event.key === storageKey || event.key === null) {
      const theme = event.newValue === 'dark' ? 'dark' : 'light'
      document.documentElement.dataset.theme = theme
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f4f8fa' : '#07131f')
    }
  }
  window.addEventListener('storage', onStorage)
  return () => { observer.disconnect(); window.removeEventListener('storage', onStorage) }
}

export const useTheme = () => useSyncExternalStore(subscribe, getTheme, () => 'light' as Theme)

// Recolor an existing scene, never recreate the renderer, camera or model controls.
export function bindSceneTheme(scene: Scene, grid: GridHelper | PolarGridHelper, onThemeChange?: (theme: Theme) => void) {
  const originalBackground = (scene.background as Color).clone()
  const arrows: { helper: ArrowHelper; color: Color }[] = []
  scene.traverse((object) => {
    if (object.type === 'ArrowHelper') {
      const helper = object as ArrowHelper
      arrows.push({ helper, color: (helper.line.material as Material & { color: Color }).color.clone() })
    }
  })
  const materials = (Array.isArray(grid.material) ? grid.material : [grid.material]) as (Material & { color: Color; vertexColors: boolean })[]
  const originals = materials.map((material) => ({ color: material.color.clone(), vertexColors: material.vertexColors }))
  const update = () => {
    const light = getTheme() === 'light'
    const background = light ? '#edf4f7' : originalBackground
    ;(scene.background as Color | null)?.set(background)
    scene.fog?.color.set(background)
    arrows.forEach(({ helper, color }, i) => helper.setColor(light ? ['#08796f', '#886225', '#506775'][i % 3] : color))
    materials.forEach((material, i) => {
      material.color.copy(originals[i].color)
      if (light) material.color.set('#afc5cd')
      material.vertexColors = light ? false : originals[i].vertexColors
      material.needsUpdate = true
    })
    onThemeChange?.(light ? 'light' : 'dark')
  }
  update()
  const observer = new MutationObserver(update)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  return () => observer.disconnect()
}
