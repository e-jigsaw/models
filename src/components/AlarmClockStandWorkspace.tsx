import { useMemo, useState } from 'react'
import { clockStandFootprint, createClockStandAssembly, createClockStandPrint, defaultClockStandParameters, validateClockStand, type ClockStandParameters } from '../alarmClockStand/model'
import { downloadClockStand3mf, downloadStl } from '../export/download'
import { NumberControl } from './Controls'
import { Preview } from './Preview'

export function AlarmClockStandWorkspace() {
  const [parameters, setParameters] = useState(defaultClockStandParameters)
  const [print, setPrint] = useState(false)
  const errors = validateClockStand(parameters).filter((m) => m.level === 'error')
  const valid = errors.length === 0
  const parts = useMemo(() => valid ? createClockStandAssembly(parameters, print) : [], [parameters, print, valid])
  const footprint = valid ? clockStandFootprint(parameters) : undefined
  const setNumber = (name: keyof ClockStandParameters, value: number) => {
    if (Number.isFinite(value)) setParameters({ ...parameters, [name]: value })
  }
  return <div className="workspace">
    <aside className="sidebar"><div className="controls"><section>
      <h2>目覚まし時計スタンド</h2>
      <NumberControl label="時計の幅" name="clockWidth" value={parameters.clockWidth} min={60} max={260} step={1} onChange={setNumber} />
      <NumberControl label="時計の奥行き" name="clockDepth" value={parameters.clockDepth} min={40} max={220} step={1} onChange={setNumber} />
      <NumberControl label="余白" name="margin" value={parameters.margin} min={0} max={30} step={1} onChange={setNumber} />
      <NumberControl label="全高" name="height" value={parameters.height} min={100} max={320} step={5} onChange={setNumber} />
      <NumberControl label="脚の太さ" name="legSize" value={parameters.legSize} min={12} max={40} step={1} onChange={setNumber} />
      <NumberControl label="脚の開き" name="splay" value={parameters.splay} min={0} max={60} step={1} onChange={setNumber} />
      <NumberControl label="筋交いの太さ" name="braceSize" value={parameters.braceSize} min={6} max={20} step={1} onChange={setNumber} />
      <NumberControl label="天板の厚さ" name="topThickness" value={parameters.topThickness} min={3} max={15} step={0.5} onChange={setNumber} />
      <p>天板 + 4本脚 + 斜め筋交いの一体成形。縁なし。</p>
    </section></div></aside>
    <section className="stage">
      <div className="preview-card">
        <Preview parts={parts} framing="clock" />
        <div className="keycap-view-toggle"><button className={!print ? 'active' : ''} onClick={() => setPrint(false)}>使用時</button><button className={print ? 'active' : ''} onClick={() => setPrint(true)}>印刷向き</button></div>
        <div className="view-hint">{print ? '天板を下にして印刷・サポートなし' : '時計は表示対象外'}</div>
      </div>
      <div className="readout-grid">
        <div className="readout"><span>天板</span><strong>{footprint ? `${footprint.topWidth} × ${footprint.topDepth}` : '—'}<small> mm</small></strong></div>
        <div className="readout"><span>床面</span><strong>{footprint ? `${footprint.floorWidth} × ${footprint.floorDepth}` : '—'}<small> mm</small></strong></div>
        <div className="readout"><span>全高</span><strong>{parameters.height}<small> mm</small></strong></div>
        <div className="readout"><span>脚の太さ</span><strong>{parameters.legSize}<small> mm</small></strong></div>
      </div>
      <div className="bottom-row">
        <div className="validation-card"><h2>製造チェック</h2>{valid ? <p>形状パラメータに問題なし。実物の安定性と印刷の成否は未確認。</p> : errors.map((e) => <p key={e.message}>{e.message}</p>)}</div>
        <div className="export-card"><h2>モデル出力</h2><div className="export-actions">
          <button disabled={!valid} onClick={() => downloadStl(createClockStandPrint(parameters), 'alarm-clock-stand.stl')}>STL</button>
          <button className="primary" disabled={!valid} onClick={() => downloadClockStand3mf(parameters)}>3MF</button>
        </div><p>出力は天板を下にした印刷向き。</p></div>
      </div>
    </section>
  </div>
}
