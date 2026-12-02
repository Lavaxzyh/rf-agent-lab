import { useState } from 'react'
import downloads from '../data/qr-downloads.json'

export default function QRDownloads() {
  const [selected, setSelected] = useState(downloads[0].id)
  const current = downloads.find((item) => item.id === selected) ?? downloads[0]
  return <aside className="qr-downloads" aria-labelledby="qr-downloads-title">
    <div className="qr-downloads-intro">
      <h2 id="qr-downloads-title">仿真工程下载</h2>
      <p className="case-small">原生工程文件，不含完整求解结果、缓存及论文原文。</p>
    </div>
    <div className="qr-downloads-controls">
      <label htmlFor="qr-download-version">求解器 / 方法 · 工程修订号</label>
      <select id="qr-download-version" value={selected} onChange={(event) => setSelected(event.target.value)} aria-describedby="qr-download-version-note">
        {downloads.map((item) => <option key={item.id} value={item.id}>{item.label} · {item.revision}</option>)}
      </select>
      <div className="qr-download-info" aria-live="polite" aria-atomic="true">
        <p id="qr-download-version-note">软件版本：{current.software} <span>· ZIP · {(current.bytes / 1024).toFixed(1)} KiB</span></p>
        <p>归档：{current.archiveDate}</p>
        <ul>{current.files.map((file) => <li key={file.name}>{file.name}</li>)}</ul>
      </div>
      <a className="button button-primary qr-download-button" href={`${import.meta.env.BASE_URL}models/qr-grid-patch/${current.filename}`} download={current.filename} aria-label={`下载 ${current.label} ${current.revision} 工程`}>下载 {current.label.split(' / ')[0]} 工程 <span aria-hidden="true">↓</span></a>
    </div>
  </aside>
}
