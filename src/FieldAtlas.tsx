import { useState } from 'react'

const entries = [
  ['MCP', 'ads-mcp', 'Keysight ADS', 'https://github.com/Lavaxzyh/ads-mcp', 'M3 13h7l2-6 4 12 3-6h8'],
  ['Case Studies', '二维码网格贴片天线', 'HFSS · CST · FEKO', '#/cases/qr-grid-patch', 'M5 4h6v6H5z M15 4h6v6h-6z M5 14h6v6H5z M15 14h3v3h4v4h-7z'],
  ['Case Studies', '单节分支线耦合器', 'HFSS · baseline', '#/cases/blc-baseline', 'M2 7h24 M2 18h24 M8 7v11 M20 7v11'],
  ['Skills', 'Codex Profile Switch', 'Codex · Workflow', 'https://github.com/Lavaxzyh/codex-profile-switch', 'M3 7h11m4 0h8 M3 17h5m5 0h13 M14 4v6h4V4z M8 14v6h5v-6z'],
  ['Visual Lab', '平面阵列波束', 'Three.js · 3D', '#demos', 'M6 20Q9 4 24 2Q21 15 6 20z M3 22l21-20'],
  ['Docs', 'PyAEDT 后处理手册', 'PyAEDT 1.9.0', '#/docs/pyaedt-postprocessing', 'M6 2h11l5 5v15H6z M16 2v6h6 M9 12h9 M9 16h7'],
] as const
const groups = ['全部', ...new Set(entries.map(e => e[0]))]
const rad = Math.PI / 180
const pt = (deg: number, radius: number) => [220 + Math.sin(deg * rad) * radius, 193 - Math.cos(deg * rad) * radius]
const xy = (deg: number, r: number) => pt(deg, r).map(n => n.toFixed(2)).join(' ')

function BeamCut() {
  const [angle, setAngle] = useState(20)
  // Uniform eight-element linear array, d = λ/2. Display amplitude on a clipped dB scale.
  const trace = Array.from({length: 361}, (_, i) => {
    const a = i / 2 - 90
    const u = Math.PI / 2 * (Math.sin(a * rad) - Math.sin(angle * rad))
    const af = Math.abs(u) < 1e-10 ? 1 : Math.abs(Math.sin(8 * u) / (8 * Math.sin(u)))
    const r = 163 * Math.max(0, 1 + 20 * Math.log10(Math.max(af, 1e-12)) / 36)
    return xy(a, r)
  }).join(' L')
  const peak = pt(angle, 163)
  return <section className="atlas-instrument" aria-label="均匀线阵交互实验">
    <div className="atlas-instrument-head"><span>ARRAY FACTOR</span><span>8 ELEMENTS · λ/2</span></div>
    <svg className="atlas-plot" viewBox="0 0 440 222" role="img" aria-label={`八阵元线阵归一化方向图，扫描角 ${angle} 度`}>
      <defs><linearGradient id="atlas-fill" x1="0" y1="0" x2="0" y2="1"><stop stopColor="var(--accent)" stopOpacity=".65"/><stop offset="1" stopColor="var(--accent)" stopOpacity=".12"/></linearGradient></defs>
      <g stroke="var(--line)" fill="none">{[1,2,3,4].map(n=><path key={n} d={`M${xy(-90,163*n/4)} a ${163*n/4} ${163*n/4} 0 0 1 ${326*n/4} 0`}/>)}{[-90,-60,-30,0,30,60,90].map(a=><path key={a} d={`M220 193 L${xy(a,163)}`}/>)}</g>
      <path d={`M220 193 L${trace} Z`} fill="url(#atlas-fill)" stroke="var(--accent)" strokeWidth="2"/>
      <path d={`M220 193 L${xy(angle,171)}`} stroke="var(--accent)" strokeDasharray="3 5"/>
      <circle cx={peak[0]} cy={peak[1]} r="4.5" fill="var(--accent)"/>
      <g fill="var(--muted)" fontSize="12" textAnchor="middle"><text x="220" y="20">0°</text><text x="56" y="211">−90°</text><text x="384" y="211">+90°</text><text x="220" y="211">−36 … 0 dB</text></g>
    </svg>
    <div className="atlas-control"><label htmlFor="atlas-angle">扫描角 θ</label><input id="atlas-angle" type="range" min="-60" max="60" value={angle} onChange={e=>setAngle(+e.target.value)} aria-valuetext={angle+' 度'}/><output htmlFor="atlas-angle">{angle > 0 ? '+' : ''}{angle}°</output></div>
  </section>
}

export default function FieldAtlas() {
  const [group, setGroup] = useState('全部')
  const filtered = entries.filter(([kind])=> group === '全部' || kind === group)
  return <div className="atlas-page">
    <div className="atlas-opening">
      <div className="atlas-copy">
        <h1>RF <em>Agent Lab</em></h1>
        <p className="atlas-intro">AI 工具、射频仿真案例与阵列方向图。</p>
        <a className="atlas-action" href="#demos">进入三维波束实验室</a>
      </div>
      <BeamCut/>
    </div>
    <section className="atlas-directory" aria-labelledby="atlas-index"><div className="atlas-directory-head"><h2 id="atlas-index">项目索引 <small>Field index</small></h2><span aria-live="polite">{filtered.length} 个项目</span></div>
      <div className="atlas-filters" aria-label="按栏目筛选项目" role="group">{groups.map(g=><button key={g} type="button" aria-pressed={g===group} onClick={()=>setGroup(g)}>{g}</button>)}</div>
      <div className="atlas-entries">{filtered.map(([kind,title,note,href,icon])=><a key={href} href={href} className="atlas-entry" {...(href.startsWith('https:') ? {target:'_blank',rel:'noreferrer'}:{})}>
        <span className="atlas-glyph"><svg viewBox="0 0 28 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d={icon}/></svg></span>
        <span><small>{kind} / {note}</small><strong>{title}</strong></span></a>)}</div>
    </section>
  </div>
}
