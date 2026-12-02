import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import data from '../data/qr-grid-patch.json'
import { siteIdentity } from '../site-config'
import BLCCase, { BLCArt } from './BLCCase'
import QRDownloads from './QRDownloads'
import { bindSceneTheme } from '../theme'
import { createBoardInspection } from './boardInspection'

type CurveId = keyof typeof data.curves
type SolverId = keyof typeof data.metrics
const slug = 'qr-grid-patch'
const curveStyles: Record<CurveId, { label: string; color: string; dash?: string }> = {
  measurement: { label: '论文实测 · 数字化', color: 'var(--curve-measurement)' },
  paperFEM: { label: '论文 FEM · 数字化', color: 'var(--curve-paper)', dash: '2 5' },
  hfss: { label: 'HFSS / FEM', color: 'var(--curve-hfss)' },
  cst: { label: 'CST / FIT', color: 'var(--curve-cst)', dash: '8 4' },
  feko: { label: 'FEKO / MoM', color: 'var(--curve-feko)', dash: '8 3 2 3' },
}
const curveIds = Object.keys(curveStyles) as CurveId[]
const solverIds: SolverId[] = ['hfss', 'cst', 'feko']
const layers = ['底部馈线', '下基板', '开槽地板', '粘接层', '上基板', '像素贴片']
const fmt = (value: number | null, digits = 1) => value === null ? '未达到阈值' : value.toFixed(digits)
const oneDecimal = (value: number) => (Math.round((value + 1e-9) * 10) / 10).toFixed(1)

function PixelArt({ compact = false }: { compact?: boolean }) {
  return <svg viewBox="0 0 380 245" role="img" aria-label="依据复现参数绘制的 72 单元像素贴片俯视示意" className={`pixel-art ${compact ? 'compact' : ''}`}>
    <defs><pattern id="pixel-grid" width="19" height="19" patternUnits="userSpaceOnUse"><path d="M19 0H0V19" fill="none" stroke="currentColor" strokeOpacity=".09" /></pattern></defs>
    <rect width="380" height="245" fill="url(#pixel-grid)" />
    <rect x="34" y="31" width="312" height="184" rx="3" fill="var(--svg-board)" stroke="var(--svg-edge)" />
    {data.geometry.matrix.map((row, r) => [...row].map((value, c) => value === '1' && <rect key={`${r}-${c}`} x={38 + c * 19} y={39 + (7 - r) * 19} width="19" height="19" fill="currentColor" fillOpacity={.5 + r * .05} />))}
    <path d="M166 222H214M190 223V239" stroke="var(--warm)" strokeWidth="1" />
    <text x="37" y="21" fill="var(--muted)" fontSize="10" fontFamily="monospace">48 × 24 mm / 16 × 8 GRID</text>
    <text x="228" y="234" fill="var(--muted)" fontSize="10" fontFamily="monospace">y=0 / FEED SIDE</text>
  </svg>
}

function SourceBlock() {
  return <aside className="case-source" aria-label="原论文来源">
    <span className="case-kicker">ORIGINAL PAPER / 原论文来源</span>
    <h2>{data.source.title}</h2>
    <p>{data.source.authors}</p>
    <p><cite>{data.source.journal}</cite> · {data.source.year}, {data.source.volume}({data.source.issue}): {data.source.pages}</p>
    <div className="source-links"><a href={data.source.url} target="_blank" rel="noreferrer">IEEE Xplore 原文 ↗</a><a href={`https://doi.org/${data.source.doi}`} target="_blank" rel="noreferrer">DOI: {data.source.doi} ↗</a></div>
    <p className="source-credit">原设计与拓扑优化：Ma 等。终态结构复现：Lavax（AI 辅助）；未重新优化或调参。</p>
  </aside>
}

function AntennaModel() {
  const host = useRef<HTMLDivElement>(null)
  const api = useRef<{ update: (spread: number, visible: boolean[], rotate: boolean, inspect: boolean) => void; reset: () => void; view: (preset: 'top' | 'side' | 'bottom') => void } | null>(null)
  const [spread, setSpread] = useState(0.65)
  const [visible, setVisible] = useState(layers.map(() => true))
  const [rotate, setRotate] = useState(false)
  const [inspect, setInspect] = useState(true)
  const [fallback, setFallback] = useState(false)

  useEffect(() => {
    const stage = host.current
    if (!stage) return
    let renderer: THREE.WebGLRenderer
    try { renderer = new THREE.WebGLRenderer({ antialias: true }) } catch { setFallback(true); return }
    setFallback(false)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 0.9
    stage.appendChild(renderer.domElement)
    renderer.domElement.setAttribute('aria-label', '天线三维结构，拖动旋转，滚轮缩放；可用视角按钮操作')
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#081925')
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 800)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.07
    controls.minDistance = 70
    controls.maxDistance = 230
    controls.autoRotate = false
    controls.autoRotateSpeed = 0.45
    const resetCamera = () => {
      camera.position.set(90, 78, 90)
      controls.target.set(0, 12, 0)
      // Clear both pending damping and the old orbit state.
      const damping = controls.enableDamping
      controls.enableDamping = false
      controls.update()
      controls.enableDamping = damping
    }
    resetCamera()
    scene.add(new THREE.HemisphereLight(0xe2fff5, 0x152c46, 2.5))
    const light = new THREE.DirectionalLight(0xffffff, 2.4)
    light.position.set(40, 85, 35)
    scene.add(light)
    const rim = new THREE.DirectionalLight(0x65e7d1, 1.4)
    rim.position.set(-60, 35, -45)
    scene.add(rim)
    const grid = new THREE.GridHelper(100, 20, 0x355c64, 0x16303c)
    grid.position.y = -5
    scene.add(grid)
    const unbindTheme = bindSceneTheme(scene, grid)
    const groups = layers.map(() => { const group = new THREE.Group(); scene.add(group); return group })
    const metal = new THREE.MeshStandardMaterial({ color: 0xe4c79a, metalness: 0.65, roughness: 0.36, side: THREE.DoubleSide })
    const dielectric = new THREE.MeshStandardMaterial({ color: 0x367a7d, roughness: 0.62, transparent: true, opacity: 0.45, depthWrite: false })
    const bond = new THREE.MeshStandardMaterial({ color: 0xadc9ca, roughness: 0.8, transparent: true, opacity: 0.65, depthWrite: false })
    const plane = (group: THREE.Group, x: number, y: number, width: number, height: number, z: number, angle = 0) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), metal)
      mesh.rotation.set(-Math.PI / 2, 0, THREE.MathUtils.degToRad(angle))
      mesh.position.set(x + width / 2, z, 30 - y - height / 2)
      group.add(mesh)
    }
    const box = (group: THREE.Group, height: number, center: number, material: THREE.Material) => {
      const geometry = new THREE.BoxGeometry(60, height, 60)
      const mesh = new THREE.Mesh(geometry, material)
      mesh.position.y = center
      group.add(mesh)
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial({ color: 0x7db1b0, transparent: true, opacity: 0.45 }))
      edges.position.copy(mesh.position)
      group.add(edges)
    }
    const feed = data.geometry.feed
    plane(groups[0], -feed.stem_width_x_mm / 2, 0, feed.stem_width_x_mm, feed.stem_length_y_mm, 0)
    plane(groups[0], -feed.crossbar_outer_width_x_mm / 2, 15, feed.crossbar_outer_width_x_mm, feed.crossbar_height_y_mm, 0)
    plane(groups[0], -7, 17, feed.arm_width_x_mm, feed.arm_length_y_mm, 0)
    plane(groups[0], 5.5, 17, feed.arm_width_x_mm, feed.arm_length_y_mm, 0)
    box(groups[1], 2.5, 1.25, dielectric)
    const ground = new THREE.Shape()
    ground.moveTo(-30, -30); ground.lineTo(30, -30); ground.lineTo(30, 30); ground.lineTo(-30, 30); ground.closePath()
    const hole = new THREE.Path()
    const slotPoints = [[-18.5, 23], [-14, 23], [-14, 24], [14, 24], [14, 23], [18.5, 23], [18.5, 26], [14, 26], [14, 25], [-14, 25], [-14, 26], [-18.5, 26]]
    slotPoints.forEach(([x, y], i) => i ? hole.lineTo(x, y - 30) : hole.moveTo(x, y - 30))
    hole.closePath(); ground.holes.push(hole)
    const groundMesh = new THREE.Mesh(new THREE.ShapeGeometry(ground), metal.clone())
    const inspectBack = createBoardInspection(scene, grid, groundMesh.material, [dielectric, bond])
    let inspectionEnabled = true
    groundMesh.rotation.x = -Math.PI / 2
    groundMesh.position.y = 2.5
    groups[2].add(groundMesh)
    box(groups[3], 0.1, 2.55, bond)
    box(groups[4], 2.5, 3.85, dielectric)
    data.geometry.matrix.forEach((row, r) => [...row].forEach((value, c) => {
      if (value === '1') plane(groups[5], -24 + c * 3, 14 + r * 3, 3, 3, 5.1)
    }))
    data.geometry.bridges.forEach((bridge) => plane(groups[5], bridge.x - .05, bridge.y - .05, .1, .1, 5.1, bridge.rotation))
    const resize = () => {
      const width = Math.max(1, stage.clientWidth), height = Math.max(1, stage.clientHeight)
      camera.aspect = width / height; camera.updateProjectionMatrix(); renderer.setSize(width, height, false)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(stage); resize()
    api.current = {
      update: (value, visibility, auto, inspectGround) => { groups.forEach((group, i) => { group.position.y = i * value * 7; group.visible = visibility[i] }); controls.autoRotate = auto; inspectionEnabled = inspectGround && visibility[2] },
      reset: resetCamera,
      view: (preset) => {
        controls.enableDamping = false; controls.update()
        controls.target.set(0, 12, 0)
        if (preset === 'side') camera.position.set(110, 30, 110)
        else camera.position.set(0, 12 + (preset === 'top' ? 138 : -138), .01)
        controls.update(); controls.enableDamping = true
      },
    }
    api.current.update(0.65, layers.map(() => true), false, true)
    let frame = 0, inView = true
    const intersection = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting })
    intersection.observe(stage)
    const tick = () => {
      frame = requestAnimationFrame(tick)
      if (inView && !document.hidden) { controls.update(); inspectBack(camera, controls.target, inspectionEnabled); renderer.render(scene, camera) }
    }
    tick()
    const onLost = (event: Event) => { event.preventDefault(); setFallback(true) }
    renderer.domElement.addEventListener('webglcontextlost', onLost)
    return () => {
      cancelAnimationFrame(frame); unbindTheme(); observer.disconnect(); intersection.disconnect(); controls.dispose(); api.current = null
      const materials = new Set<THREE.Material>()
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
          object.geometry.dispose()
          const list = Array.isArray(object.material) ? object.material : [object.material]
          list.forEach((material) => materials.add(material))
        }
      })
      materials.forEach((material) => material.dispose())
      renderer.domElement.removeEventListener('webglcontextlost', onLost)
      renderer.dispose(); renderer.domElement.remove()
    }
  }, [])
  useEffect(() => { api.current?.update(spread, visible, rotate, inspect) }, [spread, visible, rotate, inspect])
  const reset = () => { setSpread(.65); setVisible(layers.map(() => true)); setRotate(false); setInspect(true); api.current?.reset() }
  return <div className="structure-layout">
    <figure className="model-card">
      <div className="model-status"><span>结构模型</span><span>mm / PEC</span></div>
      <div className="antenna-stage" ref={host} hidden={fallback} />
      {fallback && <div className="model-fallback"><PixelArt /><p>三维显示不可用 · 参数重绘俯视示意</p></div>}
      <div className="model-bottom"><span>拖动旋转 · 滚轮 / 双指缩放</span><span>72 个金属像素 · 16 处角接桥</span></div>
      <figcaption>据工程参数重绘。背面透视与层间展开仅作示意；端口夹具与空气域未绘出。</figcaption>
    </figure>
    <div className="model-controls">
      <h3>介质与金属层</h3>
      <label className="spread-control">层叠展开 <span>{spread === 0 ? '实际层间距' : `${Math.round(spread * 100)}% · 示意`}</span><input disabled={fallback} type="range" min="0" max="1" step=".01" value={spread} onChange={(event) => setSpread(Number(event.target.value))} /></label>
      <div className="layer-toggles">{layers.map((name, i) => <label key={name}><input disabled={fallback} type="checkbox" checked={visible[i]} onChange={() => setVisible((old) => old.map((v, j) => i === j ? !v : v))} /><span className="layer-number">0{i + 1}</span>{name}</label>)}</div>
      <div className="model-actions"><button disabled={fallback} aria-pressed={rotate} onClick={() => setRotate(!rotate)}>Auto rotate · {rotate ? 'ON' : 'OFF'}</button><button disabled={fallback} onClick={() => api.current?.view('top')}>俯视</button><button disabled={fallback} onClick={() => api.current?.view('side')}>侧视</button><button disabled={fallback} onClick={() => api.current?.view('bottom')}>底视</button><button disabled={fallback} onClick={reset}>重置结构与视角 ↺</button></div>
      <label className="inspection-toggle"><input type="checkbox" disabled={fallback || !visible[2]} checked={inspect} onChange={e => setInspect(e.target.checked)}/>透视接地面</label>
      <p className="case-small">基板：60 × 60 mm，双层 F4BM220（各 2.5 mm，εr = 2.2）<br />粘接层：F4-PP250（0.1 mm，εr = 2.5）<br />导体为零厚度 PEC，未建模 SMA。</p>
    </div>
  </div>
}

function S11Chart() {
  const plotHost = useRef<HTMLDivElement>(null)
  const [plotWidth, setPlotWidth] = useState(910)
  const [shown, setShown] = useState<CurveId[]>(['measurement', 'hfss', 'cst', 'feko'])
  const [windowIndex, setWindowIndex] = useState(-1)
  const [cursor, setCursor] = useState(3.975)
  const range = windowIndex < 0 ? [2, 7.5] : data.windows[windowIndex]
  const [low, high] = range
  useEffect(() => {
    if (!plotHost.current) return
    const observer = new ResizeObserver(([entry]) => setPlotWidth(Math.max(280, entry.contentRect.width)))
    observer.observe(plotHost.current)
    return () => observer.disconnect()
  }, [])
  const right = plotWidth - 42
  const plotSpan = right - 68
  const tickCount = plotWidth < 500 ? 4 : 7
  const x = (f: number) => 68 + (f - low) / (high - low) * plotSpan
  const y = (db: number) => 30 + (5 - db) / 55 * 290
  const points = useMemo(() => Object.fromEntries(curveIds.map((id) => [id, data.curves[id].filter(([f]) => f >= low - 1e-6 && f <= high + 1e-6)])) as Record<CurveId, number[][]>, [low, high])
  const closest = (id: CurveId) => points[id].reduce((best, point) => Math.abs(point[0] - cursor) < Math.abs(best[0] - cursor) ? point : best)
  const chooseWindow = (index: number) => { setWindowIndex(index); const next = index < 0 ? [2, 7.5] : data.windows[index]; setCursor((next[0] + next[1]) / 2) }
  const toggle = (id: CurveId) => setShown((old) => old.includes(id) ? old.filter((v) => v !== id) : [...old, id])
  return <figure className="chart-card">
    <div className="chart-toolbar"><h2>S₁₁ 幅频响应</h2><a className="chart-sampling" href={`${import.meta.env.BASE_URL}cases/qr-grid-patch/s11-comparison.svg`} target="_blank" rel="noreferrer">静态图（SVG）</a></div>
    <div className="range-tabs" aria-label="查看频段"><button aria-pressed={windowIndex === -1} onClick={() => chooseWindow(-1)}>全频段</button>{data.windows.map(([a, b], i) => <button key={a} aria-pressed={windowIndex === i} onClick={() => chooseWindow(i)}>{a}–{b} GHz</button>)}</div>
    <div className="plot-wrap" ref={plotHost}><svg viewBox={`0 0 ${plotWidth} 365`} role="img" aria-label={`S11 对比图，频率 ${low} 至 ${high} GHz，纵轴 -50 至 5 dB`}>
      <defs><clipPath id="s11-clip"><rect x="68" y="30" width={plotSpan} height="290" /></clipPath></defs>
      {[-50, -40, -30, -20, -10, 0].map((db) => <g key={db}><line x1="68" x2={right} y1={y(db)} y2={y(db)} className="plot-grid" /><text x="54" y={y(db) + 4} textAnchor="end">{db}</text></g>)}
      {Array.from({ length: tickCount }, (_, i) => low + (high - low) * i / (tickCount - 1)).map((f) => <g key={f}><line x1={x(f)} x2={x(f)} y1="30" y2="320" className="plot-grid" /><text x={x(f)} y="342" textAnchor="middle">{f.toFixed(windowIndex < 0 ? 1 : 3)}</text></g>)}
      <text x="18" y="19">|S₁₁| (dB)</text><text x={right} y="362" textAnchor="end">Frequency (GHz)</text>
      <g clipPath="url(#s11-clip)">
        {windowIndex < 0 && data.windows.map(([a, b]) => <rect key={a} x={x(a)} y="30" width={x(b) - x(a)} height="290" fill="#65e7d1" opacity=".035" />)}
        {[-6, -10].map((db) => <g key={db}><line x1="68" x2={right} y1={y(db)} y2={y(db)} stroke="#54707b" strokeDasharray="3 5" /><text x={right - 5} y={y(db) - 5} textAnchor="end">{db} dB</text></g>)}
        {shown.map((id) => <path key={id} d={points[id].map(([f, db], i) => `${i ? 'L' : 'M'}${x(f).toFixed(3)},${y(db).toFixed(3)}`).join(' ')} fill="none" stroke={curveStyles[id].color} strokeWidth={id === 'measurement' ? 2.2 : 1.8} strokeDasharray={curveStyles[id].dash} />)}
        <line x1={x(cursor)} x2={x(cursor)} y1="30" y2="320" stroke="#8ea7aa" strokeDasharray="3 4" />
        {shown.map((id) => { const p = closest(id); return <circle key={id} cx={x(p[0])} cy={y(p[1])} r="3.5" fill={curveStyles[id].color} stroke="var(--surface)" strokeWidth="1.5" /> })}
      </g>
      <rect x="68" y="30" width={plotSpan} height="290" fill="transparent" onPointerMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect()
        setCursor(low + Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)) * (high - low))
      }} />
    </svg></div>
    <div className="curve-toggles" aria-label="曲线显示开关">{curveIds.map((id) => <button key={id} aria-pressed={shown.includes(id)} onClick={() => toggle(id)} style={{ '--curve-color': curveStyles[id].color } as React.CSSProperties}><span className="curve-dot" />{curveStyles[id].label}</button>)}</div>
    <label className="frequency-control">频率读数 <input aria-label="频率读数位置" type="range" min={low} max={high} step=".001" value={cursor} onChange={(event) => setCursor(Number(event.target.value))} /><output>{cursor.toFixed(3)} GHz</output></label>
    <div className="chart-readouts" aria-live="polite">{shown.map((id) => { const p = closest(id); return <div key={id}><span style={{ color: curveStyles[id].color }}>{curveStyles[id].label}</span><strong>{p[1].toFixed(2)} <small>dB</small></strong><small>采样频率 {p[0].toFixed(3)} GHz</small></div> })}</div>
    {shown.length === 0 && <p className="case-small empty-curves">曲线已全部隐藏，可点击图例重新显示。</p>}
    <figcaption>实测与论文 FEM 曲线：原论文图 16 数字化，非原始测量数据。复现曲线：各求解器导出；游标取最近采样点。</figcaption>
  </figure>
}

const solverContent: Record<SolverId, { title: string; method: string; settings: [string, string][] }> = {
  hfss: { title: 'HFSS', method: 'Finite Element Method', settings: [['端口', '单模 Wave Port · 本征 Zpi · PEC 背板'], ['开域', 'CreateRegion + Radiation 边界'], ['离散', '86,041 四面体 · 11 次自适应'], ['求解', '7 GHz 自适应 · MaxDeltaS < 0.02'], ['网格', '贴片 1 mm · 馈线 / 地板 0.5 mm']] },
  cst: { title: 'CST', method: 'Finite Integration Technique', settings: [['端口', 'ymin 边界 Waveguide Port · 无 HFSS 背板'], ['开域', '开放边界 / 时域计算域'], ['离散', '六面体 PBA · 20 lines / λ'], ['求解', '时域收敛 −40 dB'], ['网格', '贴片 1 mm · 馈线 / 槽 0.5 mm']] },
  feko: { title: 'FEKO', method: 'Method of Moments / SEP', settings: [['端口', '50 Ω Edge Port · 蝶形过渡'], ['接口', '仅下基板端部局部避让'], ['离散', '1,124 PEC + 2,512 介质表面三角形'], ['未知量', '10,374 MoM 未知量'], ['频率', '求解采样 56 点 · 导出曲线 1101 点']] },
}

function SolverComparison() {
  const [solver, setSolver] = useState<SolverId>('hfss')
  const [band, setBand] = useState(0)
  const current = solverContent[solver]
  return <>
    <div className="solver-layout"><div className="solver-card">
      <div className="solver-tabs" role="tablist" aria-label="求解器设置">{solverIds.map((id) => <button role="tab" aria-controls={`solver-${id}`} aria-selected={solver === id} key={id} onClick={() => setSolver(id)}>{solverContent[id].title}</button>)}</div>
      <div role="tabpanel" id={`solver-${solver}`}><span className="case-kicker">{current.method}</span><h3>{current.title} <em>/ {solver.toUpperCase() === 'CST' ? 'FIT' : solver === 'hfss' ? 'FEM' : 'MoM + SEP'}</em></h3><dl>{current.settings.map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl></div>
    </div><div className="metric-card"><h3>S₁₁ 幅度均方根误差</h3><p className="case-small">2–7.5 GHz，dB 域 RMSE；参考：论文实测曲线（数字化）。</p><div className="rmse-bars">{solverIds.map((id) => <div key={id}><div><span>{solverContent[id].title}</span><strong>{data.metrics[id].rmse.toFixed(2)} <small>dB</small></strong></div><span className="rmse-track"><span style={{ width: `${data.metrics[id].rmse / 6 * 100}%`, background: curveStyles[id].color }} /></span></div>)}</div><p className="case-small">端口激励、参考阻抗与夹具不等效；RMSE 不代表算法精度排名。</p></div></div>
    <div className="band-table-card"><div className="chart-toolbar"><h3>分频段匹配指标</h3><label>目标窗口 <select aria-label="选择指标频段" value={band} onChange={(event) => setBand(Number(event.target.value))}>{data.windows.map(([a, b], i) => <option value={i} key={i}>{a}–{b} GHz</option>)}</select></label></div>
      <div className="table-scroll"><table><caption className="sr-only">目标窗口最低值、频移与阈值带宽</caption><thead><tr><th scope="col">来源</th><th scope="col">谷值频率 (GHz)</th><th scope="col">|S₁₁| (dB)</th><th scope="col">Δf (MHz)</th><th scope="col">−6 dB 带宽 MHz</th><th scope="col">−10 dB 带宽 MHz</th><th scope="col">判定</th></tr></thead><tbody>{data.bands.filter((row) => row.window === data.bands[band * 5].window).map((row) => <tr key={row.curve}><th scope="row">{curveStyles[row.curve as CurveId].label}</th><td>{row.frequency.toFixed(3)}</td><td>{row.minimum.toFixed(2)}</td><td>{row.interior ? fmt(row.shift) : '—'}</td><td>{fmt(row.bandwidth6)}</td><td>{fmt(row.bandwidth10)}</td><td><span className={`minimum-status ${row.interior ? '' : 'boundary'}`}>{row.interior ? '窗内' : '窗界'}</span></td></tr>)}</tbody></table></div>
      <p className="case-small">Δf = 谷值频率 − 论文实测谷值频率。窗界最低值不计入谐振频偏；带宽取包含谷值的连续阈值区间，可跨窗。</p>
    </div>
  </>
}

export default function CaseStudies({ selected }: { selected: string | null }) {
  const detail = selected === slug
  const goTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
  useEffect(() => { document.getElementById('cases')?.scrollTo({ top: 0, behavior: 'instant' }); document.title = selected === 'blc-baseline' ? `单节分支线耦合器 · baseline | ${siteIdentity.name}` : detail ? `二维码网格贴片天线复现 · Lavax | ${siteIdentity.name}` : `Case Studies · ${siteIdentity.name}`; return () => { document.title = siteIdentity.title } }, [detail, selected])
  if (selected === 'blc-baseline') return <BLCCase />
  if (selected && !detail) return <div className="panel-inner case-page"><h1>未找到这个案例</h1><a className="back-link" href="#cases">← Back to Case Studies</a></div>
  if (!detail) return <div className="panel-inner case-page case-gallery-page">
    <h1 className="case-gallery-title">Case Studies</h1>
    <div className="case-gallery-grid">
    <a className="case-feature" href={`#/cases/${slug}`}><div className="case-cover"><PixelArt /><span className="cover-number">CASE / 001</span><span className="cover-label">MULTIBAND PATCH ANTENNA</span></div><div className="case-feature-copy"><div className="case-badges"><span>论文复现</span><span>AI 辅助</span><span>可下载</span></div><h3>二维码网格贴片天线</h3></div></a>
    <a className="case-feature blc-gallery-card" href="#/cases/blc-baseline"><div className="case-cover"><BLCArt /><span className="cover-number">MODEL / 002</span><span className="cover-label">BRANCH-LINE COUPLER / BASELINE</span></div><div className="case-feature-copy"><div className="case-badges"><span>HFSS 模型</span><span>baseline</span><span>可下载</span></div><h3>单节 3 dB 分支线耦合器</h3></div></a>
    </div>
  </div>
  return <div className="panel-inner case-page case-detail qr-detail">
    <a className="back-link" href="#cases">← 案例目录</a>
    <header className="case-hero"><div><h1>二维码网格贴片天线</h1>
      <p className="case-lede">缝隙耦合馈电 · 多频段贴片 · 对比频段 2–7.5 GHz</p>
      <div className="case-badges"><span>HFSS / FEM</span><span>CST / FIT</span><span>FEKO / MoM–SEP</span></div>
    </div><div className="case-hero-art"><PixelArt compact /></div></header>
    <SourceBlock />
    <nav className="case-toc" aria-label="案例章节导航">{[['case-structure', '天线结构'], ['case-results', 'S₁₁ 曲线'], ['case-solvers', '求解设置与误差'], ['case-download', '工程下载']].map(([id, text]) => <button onClick={() => goTo(id)} key={id}>{text}</button>)}</nav>
    <section id="case-structure" className="case-section"><div className="case-section-heading"><h2>天线结构</h2><p>像素设计域：48 × 24 mm；16 × 8 网格，单元边长 3 mm。</p></div><AntennaModel /></section>
    <section id="case-results" className="case-section"><S11Chart /></section>
    <section id="case-solvers" className="case-section"><div className="case-section-heading"><h2>求解设置与误差</h2></div><SolverComparison />
      <p className="case-small">HFSS：{data.metrics.hfss.validResonances} 个窗内谷值相对论文实测的频率 MAE 为 {oneDecimal(data.metrics.hfss.frequencyMAE)} MHz。5.42–6.36 GHz 存在多个谷值，最深谷不一定对应同一模态。</p>
    </section>
    <section id="case-download" className="case-section"><QRDownloads /></section>
  </div>
}
