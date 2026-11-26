import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import './cases/cases.css'
import { isPanelEnabled, siteIdentity, type PanelId } from './site-config'
import { bindSceneTheme, setTheme, useTheme } from './theme'
const CaseStudies = lazy(() => import('./cases/CaseStudies'))
const DocsPage = lazy(() => import('./docs/DocsPage'))
// Retain the original demo-blog implementation without publishing its examples.
const legacyDocsEnabled = false

type Article = {
  slug: string
  title: string
  description: string
  date: string
  category: string
  tags: string[]
  readingTime: string
  featured: boolean
  body: string
}

type Skill = {
  name: string
  description: string
  level: string
  tags: string[]
  href?: string
}

type MCPItem = {
  name: string
  description: string
  status: string
  flow: string
  href?: string
  featured?: boolean
  published: boolean
}

type WorkflowStep = {
  number: string
  title: string
  description: string
}

const panelIds: PanelId[] = ['hero', 'mcp', 'cases', 'skills', 'demos', 'paper2hfss', 'docs']
const visiblePanelIds = panelIds.filter(isPanelEnabled)

type ArrayParameters = {
  nx: number
  ny: number
  dx: number
  dy: number
  theta: number
  phi: number
}

const defaultArrayParameters: ArrayParameters = {
  nx: 8,
  ny: 8,
  dx: 0.5,
  dy: 0.5,
  theta: 30,
  phi: 45,
}

const defaultCameraPosition = { x: 2.35, y: 1.35, z: -2.35 }
const defaultCameraTarget = { x: 0, y: 0.42, z: 0 }

function arrayFactor(size: number, phase: number) {
  if (Math.abs(phase) < 1e-6) return 1
  return Math.sin(size * phase / 2) / (size * Math.sin(phase / 2))
}

function ArrayPatternDemo() {
  const [parameters, setParameters] = useState<ArrayParameters>(defaultArrayParameters)
  const [autoRotate, setAutoRotate] = useState(false)
  const [webglUnavailable, setWebglUnavailable] = useState(false)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const updatePatternRef = useRef<(next: ArrayParameters) => void>(() => undefined)
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const controlsRef = useRef<OrbitControls | null>(null)

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#06131f')
    scene.fog = new THREE.Fog('#06131f', 3.2, 6.2)

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100)
    camera.position.set(defaultCameraPosition.x, defaultCameraPosition.y, defaultCameraPosition.z)
    cameraRef.current = camera

    let renderer: THREE.WebGLRenderer
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false }) }
    catch { cameraRef.current = null; setWebglUnavailable(true); return }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    stage.appendChild(renderer.domElement)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.055
    controls.autoRotate = false
    controls.autoRotateSpeed = 0.42
    controls.minDistance = 1.45
    controls.maxDistance = 5.5
    controls.target.set(defaultCameraTarget.x, defaultCameraTarget.y, defaultCameraTarget.z)
    controlsRef.current = controls

    const hemisphereLight = new THREE.HemisphereLight(0xbdeee6, 0x06131f, 1.35)
    scene.add(hemisphereLight)
    const keyLight = new THREE.DirectionalLight(0xe9fff9, 2.4)
    scene.add(keyLight)
    const rimLight = new THREE.PointLight(0x65e7d1, 7, 5)
    rimLight.position.set(-1.7, 1.4, -1.2)
    scene.add(rimLight)

    const polarGrid = new THREE.PolarGridHelper(1.18, 12, 4, 64, 0x39727a, 0x163b49)
    polarGrid.position.y = -0.015
    scene.add(polarGrid)

    const origin = new THREE.Vector3(0, 0, 0)
    scene.add(new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), origin, 1.35, 0x65e7d1, 0.08, 0.045))
    scene.add(new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), origin, 1.35, 0xe4c79a, 0.08, 0.045))
    scene.add(new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), origin, 1.35, 0x8ea7aa, 0.08, 0.045))

    const thetaSteps = 200
    const phiSteps = 200
    const vertexCount = (thetaSteps + 1) * (phiSteps + 1)
    const positions = new Float32Array(vertexCount * 3)
    const colors = new Float32Array(vertexCount * 3)
    const magnitudes = new Float64Array(vertexCount)
    const indices: number[] = []

    for (let thetaIndex = 0; thetaIndex < thetaSteps; thetaIndex += 1) {
      for (let phiIndex = 0; phiIndex < phiSteps; phiIndex += 1) {
        const a = thetaIndex * (phiSteps + 1) + phiIndex
        const b = a + phiSteps + 1
        indices.push(a, b, b + 1, a, b + 1, a + 1)
      }
    }

    const geometry = new THREE.BufferGeometry()
    geometry.setIndex(indices)
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))

    const material = new THREE.MeshPhongMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      shininess: 95,
      specular: new THREE.Color('#b9cccc'),
    })
    const patternMesh = new THREE.Mesh(geometry, material)
    patternMesh.scale.setScalar(1.12)
    scene.add(patternMesh)

    const wireMaterial = new THREE.MeshBasicMaterial({
      color: '#b9cccc',
      wireframe: true,
      transparent: true,
      opacity: 0.055,
    })
    const wireMesh = new THREE.Mesh(geometry, wireMaterial)
    wireMesh.scale.copy(patternMesh.scale)
    scene.add(wireMesh)

    const deepColor = new THREE.Color('#123c55')
    const midColor = new THREE.Color('#38a99f')
    const peakColor = new THREE.Color('#e4c79a')
    const sampleColor = new THREE.Color()

    const updateColors = () => {
      const colorAttribute = geometry.getAttribute('color') as THREE.BufferAttribute
      for (let vertex = 0; vertex < vertexCount; vertex += 1) {
        const magnitude = magnitudes[vertex]
        if (magnitude < 0.55) {
          sampleColor.lerpColors(deepColor, midColor, magnitude / 0.55)
        } else {
          sampleColor.lerpColors(midColor, peakColor, (magnitude - 0.55) / 0.45)
        }
        colorAttribute.setXYZ(vertex, sampleColor.r, sampleColor.g, sampleColor.b)
      }
      colorAttribute.needsUpdate = true
    }

    const updatePattern = (next: ArrayParameters) => {
      const theta0 = THREE.MathUtils.degToRad(next.theta)
      const phi0 = THREE.MathUtils.degToRad(next.phi)
      const positionAttribute = geometry.getAttribute('position') as THREE.BufferAttribute
      let vertex = 0

      for (let thetaIndex = 0; thetaIndex <= thetaSteps; thetaIndex += 1) {
        const theta = thetaIndex / thetaSteps * Math.PI / 2
        const sinTheta = Math.sin(theta)
        const cosTheta = Math.cos(theta)

        for (let phiIndex = 0; phiIndex <= phiSteps; phiIndex += 1) {
          const phi = phiIndex / phiSteps * Math.PI * 2
          const psiX = 2 * Math.PI * next.dx * (
            sinTheta * Math.cos(phi) - Math.sin(theta0) * Math.cos(phi0)
          )
          const psiY = 2 * Math.PI * next.dy * (
            sinTheta * Math.sin(phi) - Math.sin(theta0) * Math.sin(phi0)
          )
          const magnitude = Math.abs(arrayFactor(next.nx, psiX) * arrayFactor(next.ny, psiY))

          positionAttribute.setXYZ(
            vertex,
            magnitude * sinTheta * Math.cos(phi),
            magnitude * cosTheta,
            magnitude * sinTheta * Math.sin(phi),
          )

          magnitudes[vertex] = magnitude
          vertex += 1
        }
      }

      positionAttribute.needsUpdate = true
      updateColors()
      geometry.computeVertexNormals()
      geometry.computeBoundingSphere()
    }

    updatePatternRef.current = updatePattern
    updatePattern(defaultArrayParameters)
    const unbindTheme = bindSceneTheme(scene, polarGrid, (theme) => {
      const light = theme === 'light'
      // Cool, restrained teal for the white UI; preserve the original dark palette.
      deepColor.set(light ? '#153e58' : '#123c55')
      midColor.set(light ? '#087b82' : '#38a99f')
      peakColor.set(light ? '#39b9b0' : '#e4c79a')
      material.specular.set(light ? '#31545d' : '#b9cccc')
      material.shininess = light ? 30 : 95
      hemisphereLight.intensity = light ? 1.1 : 1.35
      keyLight.intensity = light ? 1.25 : 2.4
      rimLight.intensity = light ? 1 : 7
      wireMaterial.color.set(light ? '#315b6a' : '#b9cccc')
      wireMaterial.opacity = light ? 0.035 : 0.055
      stage.dataset.beamPalette = light ? 'teal' : 'original'
      updateColors()
    })

    const resize = () => {
      const width = Math.max(1, stage.clientWidth)
      const height = Math.max(1, stage.clientHeight)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height, false)
    }
    resize()
    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(stage)

    let frame = 0
    const animate = () => {
      frame = window.requestAnimationFrame(animate)
      controls.update()
      keyLight.position.copy(camera.position)
      renderer.render(scene, camera)
    }
    animate()

    return () => {
      window.cancelAnimationFrame(frame)
      unbindTheme()
      delete stage.dataset.beamPalette
      resizeObserver.disconnect()
      controls.dispose()
      cameraRef.current = null
      controlsRef.current = null
      geometry.dispose()
      material.dispose()
      wireMaterial.dispose()
      renderer.dispose()
      renderer.domElement.remove()
      updatePatternRef.current = () => undefined
    }
  }, [])

  useEffect(() => {
    updatePatternRef.current(parameters)
  }, [parameters])

  useEffect(() => {
    if (controlsRef.current) controlsRef.current.autoRotate = autoRotate
  }, [autoRotate])

  const resetDemo = () => {
    setParameters(defaultArrayParameters)
    const camera = cameraRef.current
    const controls = controlsRef.current
    if (!camera || !controls) return

    camera.position.set(defaultCameraPosition.x, defaultCameraPosition.y, defaultCameraPosition.z)
    controls.target.set(defaultCameraTarget.x, defaultCameraTarget.y, defaultCameraTarget.z)
    controls.update()
  }

  const controls: Array<{ key: keyof ArrayParameters; label: string; unit: string; min: number; max: number; step: number }> = [
    { key: 'nx', label: 'Elements / X', unit: '', min: 1, max: 20, step: 1 },
    { key: 'ny', label: 'Elements / Y', unit: '', min: 1, max: 20, step: 1 },
    { key: 'dx', label: 'Spacing / X', unit: ' λ', min: 0.1, max: 2, step: 0.1 },
    { key: 'dy', label: 'Spacing / Y', unit: ' λ', min: 0.1, max: 2, step: 0.1 },
    { key: 'theta', label: 'Elevation', unit: '°', min: 0, max: 90, step: 1 },
    { key: 'phi', label: 'Azimuth', unit: '°', min: 0, max: 360, step: 1 },
  ]

  return (
    <div className="array-demo-shell">
      <div className="demo-controls" aria-label="Planar array parameters">
        <div className="demo-control-header">
          <span className="status-pill">LIVE DEMO</span>
          <div className="demo-control-actions">
            <button
              type="button"
              className={`rotate-toggle ${autoRotate ? 'enabled' : ''}`}
              aria-pressed={autoRotate}
              onClick={() => setAutoRotate((current) => !current)}
            >
              <span className="toggle-dot" />
              AUTO ROTATE {autoRotate ? 'ON' : 'OFF'}
            </button>
            <button type="button" onClick={resetDemo}>Reset</button>
          </div>
        </div>
        {controls.map((control) => (
          <label className="range-control" key={control.key}>
            <span>{control.label}<strong>{parameters[control.key]}{control.unit}</strong></span>
            <input
              type="range"
              min={control.min}
              max={control.max}
              step={control.step}
              value={parameters[control.key]}
              onChange={(event) => setParameters((current) => ({ ...current, [control.key]: Number(event.target.value) }))}
            />
          </label>
        ))}
        <p className="demo-hint">调整阵元数量、间距与扫描方向，实时观察三维归一化阵因子。拖动波束查看空间形态；此演示用于直观理解，不替代全波仿真。</p>
      </div>
      <div className="array-canvas-wrap">
        {webglUnavailable && <p className="webgl-notice" role="status">当前浏览器无法启用 WebGL，三维波束展示暂不可用。其他栏目仍可正常阅读。</p>}
        <div
          ref={stageRef}
          className="array-three-stage"
          aria-label="Interactive three-dimensional planar array radiation pattern"
          role="img"
        />
        <div className="demo-readout">
          <div className="demo-readout-row"><span>NX × NY</span><strong>{parameters.nx} × {parameters.ny}</strong></div>
          <div className="demo-readout-row"><span>SCAN</span><strong>θ {parameters.theta}° / φ {parameters.phi}°</strong></div>
        </div>
        <span className="demo-gesture">DRAG · ROTATE / WHEEL · ZOOM</span>
      </div>
    </div>
  )
}

const articleFiles = import.meta.glob('../content/articles/*.md', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>

function parseArticle(raw: string, path: string): Article {
  const match = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
  const meta: Record<string, string> = {}
  const body = match?.[2]?.trim() ?? raw.trim()

  match?.[1]?.split('\n').forEach((line) => {
    const index = line.indexOf(':')
    if (index > -1) {
      meta[line.slice(0, index).trim()] = line.slice(index + 1).trim().replace(/^['"]|['"]$/g, '')
    }
  })

  return {
    slug: path.split('/').pop()?.replace(/\.md$/, '') ?? 'article',
    title: meta.title ?? 'Untitled note',
    description: meta.description ?? '',
    date: meta.date ?? '',
    category: meta.category ?? 'Technical Notes',
    tags: (meta.tags ?? '').split(',').map((tag) => tag.trim()).filter(Boolean),
    readingTime: meta.readingTime ?? '5 min',
    featured: meta.featured === 'true',
    body,
  }
}

const articles = Object.entries(articleFiles)
  .map(([path, raw]) => parseArticle(raw, path))
  .sort((a, b) => b.date.localeCompare(a.date))

const skills: Skill[] = [
  {
    name: 'Codex Profile Switch',
    description: 'A compact workflow switcher for separate Codex profiles and local development contexts.',
    level: 'Featured',
    tags: ['Codex', 'Workflow'],
    href: 'https://github.com/Lavaxzyh/codex-profile-switch',
  },
]

const mcps: MCPItem[] = [
  {
    name: 'ads-mcp',
    description: '面向 Keysight ADS 的开源 MCP 服务，以无界面工作流连接原理图构建、网表生成、hpeesofsim 仿真、S 参数读取与 Touchstone 导出。运行需要本机已授权的 ADS。',
    status: 'Open Source',
    flow: 'Schematic → Simulation → S-parameters',
    href: 'https://github.com/Lavaxzyh/ads-mcp',
    featured: true,
    published: true,
  },
  {
    name: 'AEDT / HFSS MCP',
    published: false,
    description: 'Expose local HFSS control as a reviewable engineering tool instead of a black box action.',
    status: 'Planned',
    flow: 'Paper -> HFSS',
  },
  {
    name: 'PyAEDT Automation',
    published: false,
    description: 'Parameterize geometry, ports and setup definitions for minimal-repeatability experiments.',
    status: 'Planned',
    flow: 'Script -> Model',
  },
  {
    name: 'Paper Parsing Agent',
    published: false,
    description: 'Extract geometry, material and simulation clues from PDF pages, figures and tables.',
    status: 'Planned',
    flow: 'Paper -> Params',
  },
  {
    name: 'Simulation Verification',
    published: false,
    description: 'Compare simulated curves and metrics with paper evidence before claiming a match.',
    status: 'Planned',
    flow: 'Run -> Evidence',
  },
  {
    name: 'Result Extraction',
    published: false,
    description: 'Convert S-parameters, gain, efficiency and plots into structured data for review.',
    status: 'Planned',
    flow: 'HFSS -> Report',
  },
  {
    name: 'Optimization Loop',
    published: false,
    description: 'Iterate inside explicit bounds and keep every decision traceable for later inspection.',
    status: 'Planned',
    flow: 'Metric -> Iterate',
  },
]

const workflow: WorkflowStep[] = [
  {
    number: '01',
    title: 'Paper understanding',
    description: 'Read the structure, application scene and key assumptions described in the paper.',
  },
  {
    number: '02',
    title: 'Engineering parameters',
    description: 'Extract dimensions, materials, frequency bands, boundaries and excitation conditions.',
  },
  {
    number: '03',
    title: 'HFSS model generation',
    description: 'Use PyAEDT to generate a local, parameterized and inspectable engineering model.',
  },
  {
    number: '04',
    title: 'Local simulation',
    description: 'Run mesh, solve and convergence checks inside the user’s local HFSS installation.',
  },
  {
    number: '05',
    title: 'Paper-result comparison',
    description: 'Compare the simulation output with the paper figures and reported metrics.',
  },
  {
    number: '06',
    title: 'Automatic optimization',
    description: 'Iterate inside explicit constraints until the reproduction quality is acceptable.',
  },
]

function renderMarkdown(body: string) {
  return body.split('\n\n').map((block, index) => {
    if (block.startsWith('## ')) {
      return <h3 key={index}>{block.replace('## ', '')}</h3>
    }

    if (block.startsWith('```')) {
      return (
        <pre key={index}>
          <code>{block.replace(/```[\w-]*\n?|```/g, '')}</code>
        </pre>
      )
    }

    return (
      <p key={index}>
        {block.split('\n').map((line, lineIndex) => (
          <span key={lineIndex}>
            {line}
            {lineIndex < block.split('\n').length - 1 && <br />}
          </span>
        ))}
      </p>
    )
  })
}

export default function App() {
  const theme = useTheme()
  const [activeArticle, setActiveArticle] = useState<string | null>(null)
  const [activeCase, setActiveCase] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All')
  const [activePanel, setActivePanel] = useState<PanelId>('hero')
  const panelRefs = useRef<Record<PanelId, HTMLElement | null>>({
    hero: null,
    skills: null,
    mcp: null,
    demos: null,
    paper2hfss: null,
    cases: null,
    docs: null,
  })

  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash
      const requested = hash === '#/docs' || hash.startsWith('#/docs/') ? 'docs'
        : hash.startsWith('#/cases/') ? 'cases' : hash.slice(1) as PanelId
      const panel = visiblePanelIds.includes(requested) ? requested : 'hero'
      setActivePanel(panel)
      setActiveArticle(panel === 'docs' && hash.startsWith('#/docs/') ? hash.slice('#/docs/'.length) : null)
      setActiveCase(panel === 'cases' && hash.startsWith('#/cases/') ? hash.slice('#/cases/'.length) : null)
      if (panelIds.includes(requested) && !isPanelEnabled(requested)) {
        window.history.replaceState(null, '', '#hero')
      }
    }

    onHashChange()
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useEffect(() => {
    const docsPanel = panelRefs.current.docs
    if (!isPanelEnabled('docs') || !activeArticle || !docsPanel) return

    setActivePanel('docs')
    docsPanel.scrollTo({ top: 0, behavior: 'smooth' })
  }, [activeArticle])

  useEffect(() => {
    const revealActive = () => document.querySelector('.nav-links button.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
    revealActive()
    window.addEventListener('resize', revealActive)
    return () => window.removeEventListener('resize', revealActive)
  }, [activePanel])

  const categories = ['All', '复现案例', ...Array.from(new Set(articles.map((article) => article.category)))]
  const showCaseInDocs = (category === 'All' || category === '复现案例') &&
    '二维码 网格 贴片 天线 论文 复现 AI HFSS CST FEKO S11'.toLowerCase().includes(query.trim().toLowerCase())

  const filteredArticles = useMemo(() => {
    const term = query.toLowerCase()
    return articles.filter((article) => {
      const matchesCategory = category === 'All' || article.category === category
      const haystack = `${article.title} ${article.description} ${article.tags.join(' ')}`.toLowerCase()
      return matchesCategory && haystack.includes(term)
    })
  }, [category, query])

  const article = activeArticle ? articles.find((item) => item.slug === activeArticle) : undefined

  const scrollToPanel = (id: PanelId) => {
    const target = isPanelEnabled(id) ? id : 'hero'
    setActivePanel(target)
    window.location.hash = target
  }

  return (
    <div className="site-shell">
      <header className="topbar">
        <a className="brand" href="#hero" aria-label={`${siteIdentity.name} home`} onClick={() => scrollToPanel('hero')}>
          <span className="brand-mark">⌬</span>
          <span>{siteIdentity.name}</span>
          <small>by Lavax</small>
        </a>

        <nav className="nav-links" aria-label="Primary navigation">
          {visiblePanelIds.filter((id) => id !== 'hero').map((id) => (
            <button
              key={id}
              className={activePanel === id ? 'active' : ''}
              onClick={() => scrollToPanel(id)}
              aria-label={`Go to ${id}`}
            >
              {id === 'paper2hfss' ? 'Paper2HFSS' : id === 'demos' ? 'Visual Lab' : id === 'cases' ? 'Case Studies' : id}
            </button>
          ))}
        </nav>

        <button className="theme-toggle" type="button" aria-label={theme === 'dark' ? '切换到浅色主题' : '切换到深色主题'} title={theme === 'dark' ? '切换到浅色主题' : '切换到深色主题'} aria-pressed={theme === 'light'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">{theme === 'dark' ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></> : <path d="M20 14.5A8.6 8.6 0 0 1 9.5 4 8.6 8.6 0 1 0 20 14.5Z" />}</svg>
          <span>{theme === 'dark' ? '浅色' : '深色'}</span>
        </button>
        <a className="nav-github" href="https://github.com/Lavaxzyh" target="_blank" rel="noreferrer">
          GitHub →
        </a>
      </header>

      <main className="viewport">
        <div className="panel-track">
          <section
            id="hero"
            ref={(node) => {
              panelRefs.current.hero = node
            }}
            className={`panel hero-panel ${activePanel === 'hero' ? 'panel-active' : ''}`}
          >
            <div className="panel-inner hero-inner">
              <div className="hero-grid">
                <div className="hero-copy">
                  <p className="eyebrow">AI × RF × ANTENNA ENGINEERING</p>
                  <h1>
                    Connecting AI to<br />
                    <em>RF Engineering.</em>
                  </h1>
                  <p className="hero-lede">
                    Tools, agents and reproducible research for RF, microwave and antenna engineering.
                    Explore open-source workflows, interactive experiments and traceable results.
                  </p>
                  <div className="hero-actions">
                    <button className="button button-primary" onClick={() => scrollToPanel('skills')}>
                      Explore Skills <span>→</span>
                    </button>
                    <button className="button button-quiet" onClick={() => scrollToPanel(isPanelEnabled('docs') ? 'docs' : 'cases')}>
                      {isPanelEnabled('docs') ? 'Read Technical Notes' : 'Explore Case Studies'} <span>→</span>
                    </button>
                  </div>
                  <div className="hero-meta">
                    <span>Researcher / Builder</span>
                    <span className="meta-dot" />
                    <span>Research Preview · 2026</span>
                  </div>
                </div>

                <div className="hero-visual" aria-label="Abstract electromagnetic field visualization" role="img">
                  <div className="field-orbit orbit-one" />
                  <div className="field-orbit orbit-two" />
                  <div className="field-orbit orbit-three" />
                  <div className="field-core">
                    <span>AI × RF</span>
                    <small>ENGINEERING LAB</small>
                  </div>
                  <span className="visual-label label-top">S11 / S21 / f0</span>
                  <span className="visual-label label-bottom">PARAMETRIC · TRACEABLE · ITERATIVE</span>
                </div>
              </div>

              <section className="intro-strip">
                <p>
                  Engineering notes for people who want to understand <strong>why</strong> a simulation can be
                  trusted.
                </p>
                <span>01 · 05</span>
              </section>
            </div>
          </section>

          <section
            id="skills"
            ref={(node) => {
              panelRefs.current.skills = node
            }}
            className={`panel ${activePanel === 'skills' ? 'panel-active' : ''}`}
          >
            <div className="panel-inner panel-content-only">
              <h1 className="visually-hidden">Skills</h1>

              <div className="card-grid skills-grid">
                {skills.map((skill, index) => {
                  const isFeatured = index === 0
                  return (
                    <article className="skill-card" key={skill.name}>
                      <div className="card-top">
                        <span className="index-label">SKILL</span>
                        <span className="status-pill">{skill.level}</span>
                      </div>
                      <h3>{skill.name}</h3>
                      <p>{skill.description}</p>
                      <div className="tag-row">
                        {skill.tags.map((tag) => (
                          <span key={tag}>#{tag}</span>
                        ))}
                      </div>
                      <a
                        href={skill.href ?? '#docs'}
                        onClick={skill.href ? undefined : () => scrollToPanel('docs')}
                        target={skill.href ? '_blank' : undefined}
                        rel={skill.href ? 'noreferrer' : undefined}
                      >
                        {isFeatured ? 'View project' : 'Explore notes'} <span>→</span>
                      </a>
                    </article>
                  )
                })}
              </div>
            </div>
          </section>

          <section
            id="mcp"
            ref={(node) => {
              panelRefs.current.mcp = node
            }}
            className={`panel panel-tinted ${activePanel === 'mcp' ? 'panel-active' : ''}`}
          >
            <div className="panel-inner panel-content-only">
              <h1 className="visually-hidden">MCP</h1>

              <div className="card-grid mcp-grid">
                {mcps.filter((mcp) => mcp.published).map((mcp, index) => (
                  <article className={`mcp-card ${mcp.featured ? 'mcp-card-featured' : ''}`} key={mcp.name}>
                    <div className="mcp-number">0{index + 1}</div>
                    <div>
                      <div className="card-top">
                        <span className={`status-pill status-${mcp.status.toLowerCase().replace(/\s+/g, '-')}`}>{mcp.status}</span>
                        <span className="flow-label">{mcp.flow}</span>
                      </div>
                      {mcp.featured && <span className="mcp-pinned">PINNED / 置顶项目</span>}
                      <h3>{mcp.name}</h3>
                      <p>{mcp.description}</p>
                      {mcp.href ? <a href={mcp.href} target="_blank" rel="noreferrer">View GitHub project <span>↗</span></a>
                        : <span className="mcp-planned-note">规划中 · 项目入口待补充</span>}
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>

          <section
            id="demos"
            ref={(node) => {
              panelRefs.current.demos = node
            }}
            className={`panel demo-panel ${activePanel === 'demos' ? 'panel-active' : ''}`}
          >
            <div className="panel-inner demo-inner panel-content-only">
              <h1 className="visually-hidden">Visual Lab</h1>
              <div className="demo-directory">
                <span>DEMO INDEX</span>
                <button type="button" className="active" aria-current="page">01 · Planar Array Factor</button>
              </div>
              <ArrayPatternDemo />
            </div>
          </section>

          {isPanelEnabled('paper2hfss') && <section
            id="paper2hfss"
            ref={(node) => {
              panelRefs.current.paper2hfss = node
            }}
            className={`panel ${activePanel === 'paper2hfss' ? 'panel-active' : ''}`}
          >
            <div className="panel-inner">
              <div className="product-header">
                <div>
                  <p className="eyebrow">05 / RESEARCH PREVIEW</p>
                  <h2>Paper2HFSS</h2>
                  <p className="product-tagline">
                    Not PDF to HFSS.
                    <br />
                    <em>Paper to verified engineering loop.</em>
                  </p>
                </div>
                <span className="research-badge">IN DEVELOPMENT</span>
              </div>

              <div className="workflow-grid">
                {workflow.map((step) => (
                  <div className="workflow-step" key={step.number}>
                    <span>{step.number}</span>
                    <h3>{step.title}</h3>
                    <p>{step.description}</p>
                  </div>
                ))}
              </div>

              <div className="product-footer">
                <div>
                  <strong>Expected output</strong>
                  <span>.aedt project · parameter sheet · simulation evidence · reproduction report</span>
                </div>
                <a className="button button-primary" href="mailto:hello@paper2hfss.dev?subject=Paper2HFSS%20updates">
                  Follow Paper2HFSS <span>→</span>
                </a>
              </div>
              <a className="case-teaser" href="#/cases/qr-grid-patch">
                <div><p className="eyebrow">FEATURED CASE / AI 辅助研究实践</p><strong>二维码网格贴片天线 · 跨三种求解器的论文复现</strong><p>共同的几何与材料，三种数值方法。探索真实结构、S11 曲线与误差分析。</p></div><span>↗</span>
              </a>
            </div>
          </section>}

          <section id="cases" ref={(node) => { panelRefs.current.cases = node }} className={`panel ${activePanel === 'cases' ? 'panel-active' : ''}`}>
            {activePanel === 'cases' && <Suspense fallback={<div className="panel-inner"><p className="eyebrow">Loading case studies…</p></div>}><CaseStudies selected={activeCase} /></Suspense>}
          </section>

          {isPanelEnabled('docs') && <section
            id="docs"
            ref={(node) => {
              panelRefs.current.docs = node
            }}
            className={`panel panel-tinted ${activePanel === 'docs' ? 'panel-active' : ''}`}
          >
            <div className={`panel-inner docs-inner ${activeArticle ? '' : 'panel-content-only'}`}>
              {activePanel === 'docs' && <Suspense fallback={<p className="eyebrow">Loading technical docs…</p>}><DocsPage selected={activeArticle} /></Suspense>}
              {legacyDocsEnabled && <>
              <div className="section-heading">
                <div>
                  <p className="eyebrow">06 / TECHNICAL NOTES</p>
                  <h2>
                    Make the process<br />
                    <em>shareable.</em>
                  </h2>
                </div>
                <p className="section-note">
                  Short, practical notes on HFSS automation, antenna reasoning and the evidence behind a result.
                </p>
              </div>

              {!article && (
                <>
                  <div className="docs-toolbar">
                    <label className="search-box">
                      <span>⌕</span>
                      <input
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Search notes, tags, topics..."
                        aria-label="Search technical notes"
                      />
                    </label>
                    <div className="category-filters">
                      {categories.map((item) => (
                        <button
                          className={category === item ? 'active' : ''}
                          onClick={() => setCategory(item)}
                          key={item}
                        >
                          {item}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="article-list">
                    {showCaseInDocs && <a className="article-row featured" href="#/cases/qr-grid-patch"><div className="article-date">2026-08-04<span>交互案例</span></div><div><span className="article-category">复现案例 · AI 辅助</span><h3>二维码网格贴片天线：跨三种求解器的论文复现</h3><p>来源明确的真实研究案例：三维层叠结构、HFSS / CST / FEKO 曲线与误差分析。</p><div className="tag-row"><span>#HFSS</span><span>#CST</span><span>#FEKO</span><span>#S11</span></div></div><span className="article-arrow">→</span></a>}
                    {filteredArticles.map((item) => (
                      <a
                        className={`article-row ${item.featured ? 'featured' : ''}`}
                        href={`#/docs/${item.slug}`}
                        onClick={() => setActivePanel('docs')}
                        key={item.slug}
                      >
                        <div className="article-date">
                          {item.date}
                          <span>{item.readingTime}</span>
                        </div>
                        <div>
                          <span className="article-category">{item.category}</span>
                          <h3>{item.title}</h3>
                          <p>{item.description}</p>
                          <div className="tag-row">
                            {item.tags.map((tag) => (
                              <span key={tag}>#{tag}</span>
                            ))}
                          </div>
                        </div>
                        <span className="article-arrow">→</span>
                      </a>
                    ))}
                    {filteredArticles.length === 0 && !showCaseInDocs && <p className="empty-state">No notes match this search yet.</p>}
                  </div>
                </>
              )}

              {article && (
                <article className="article-detail">
                  <a className="back-link" href="#/docs" onClick={() => scrollToPanel('docs')}>
                    ← Back to notes
                  </a>
                  <p className="eyebrow">
                    {article.category} · {article.date} · {article.readingTime}
                  </p>
                  <h2>{article.title}</h2>
                  <p className="article-intro">{article.description}</p>
                  <div className="article-body">{renderMarkdown(article.body)}</div>
                  <div className="tag-row">
                    {article.tags.map((tag) => (
                      <span key={tag}>#{tag}</span>
                    ))}
                  </div>
                </article>
              )}

              <footer className="footer docs-footer">
                <div>
                  <a className="brand" href="#hero" onClick={() => scrollToPanel('hero')}>
                    <span className="brand-mark">⌬</span>
                    <span>{siteIdentity.name}</span>
                  </a>
                  <p>© 2026 Lavax · Technical notes and project materials for research and education.</p>
                </div>
                <div className="footer-links">
                  <a href="https://github.com/Lavaxzyh/rf-agent-lab" target="_blank" rel="noreferrer">
                    GitHub →
                  </a>
                  <a href="mailto:hello@paper2hfss.dev">Email →</a>
                </div>
              </footer>
              </>}
            </div>
          </section>}
        </div>
      </main>
    </div>
  )
}
