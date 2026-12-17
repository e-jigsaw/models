import { useMemo, useState } from 'react'
import { downloadStl, downloadWallShelf3mf } from '../export/download'
import {
  createWallShelfAssembly, createWallShelfPrint, validateWallShelf, wallShelfDimensions, WALL_SHELF_PRESETS, WALL_SHELF_RANGES,
  ofudaWallShelfParameters, type WallShelfParameters,
} from '../wallShelf/model'
import { parseWallShelfSettings, serializeWallShelfSettings } from '../wallShelf/preset'
import { NumberControl } from './Controls'
import { Preview } from './Preview'
import { SettingsPanel } from './SettingsPanel'

const GROUPS: Array<{ title: string; keys: Array<keyof WallShelfParameters> }> = [
  { title: '天板', keys: ['shelfWidth', 'shelfDepth', 'shelfThickness'] },
  { title: '前の縁', keys: ['lipHeight', 'lipThickness', 'lipAngle'] },
  { title: '脚', keys: ['legSize', 'legSpacing', 'legReach', 'legDrop'] },
  { title: 'タブ', keys: ['tabWidth', 'tabHeight', 'tabThickness', 'tabSpacing', 'holeDiameter'] },
]

const matches = (a: WallShelfParameters, b: WallShelfParameters) => (Object.keys(a) as Array<keyof WallShelfParameters>).every((k) => a[k] === b[k])

export function WallShelfWorkspace() {
  const [parameters, setParameters] = useState<WallShelfParameters>(ofudaWallShelfParameters)
  const [print, setPrint] = useState(false)
  const messages = validateWallShelf(parameters)
  const errors = messages.filter((m) => m.level === 'error')
  const warnings = messages.filter((m) => m.level === 'warning')
  const checkMessages = errors.length > 0 ? errors : warnings
  const valid = errors.length === 0
  const parts = useMemo(() => valid ? createWallShelfAssembly(parameters, print) : [], [parameters, print, valid])
  const dims = valid ? wallShelfDimensions(parameters) : undefined
  const setNumber = (name: keyof WallShelfParameters, value: number) => {
    if (Number.isFinite(value)) setParameters({ ...parameters, [name]: value })
  }
  return <div className="workspace">
    <aside className="sidebar"><div className="controls"><section>
      <h2>壁掛け棚</h2>
      <div className="export-actions">
        {WALL_SHELF_PRESETS.map((preset) => <button key={preset.id} className={matches(parameters, preset.parameters) ? 'active' : ''} onClick={() => setParameters({ ...preset.parameters })}>{preset.label}</button>)}
      </div>
      {GROUPS.map((group) => <div key={group.title}>
        <h3>{group.title}</h3>
        {group.keys.map((key) => {
          const range = WALL_SHELF_RANGES.find((r) => r.key === key)!
          return <NumberControl key={key} label={range.label} name={key} value={parameters[key]} min={range.min} max={range.max} step={range.step} unit={range.unit} onChange={setNumber} />
        })}
      </div>)}
      <p>天板 + 斜め脚 × 2 + 壁掛けタブ × 2。前の縁の高さ 0 で縁なし。</p>
    </section></div>
      <SettingsPanel
        parameters={parameters}
        filename="wall-shelf-settings.json"
        note="天板・前の縁・脚・タブの寸法をまとめて保存"
        serialize={serializeWallShelfSettings}
        parse={parseWallShelfSettings}
        onImport={setParameters}
      />
    </aside>
    <section className="stage">
      <div className="preview-card">
        <Preview parts={parts} framing="shelf" />
        <div className="keycap-view-toggle"><button className={!print ? 'active' : ''} onClick={() => setPrint(false)}>使用時</button><button className={print ? 'active' : ''} onClick={() => setPrint(true)}>印刷向き</button></div>
        <div className="view-hint">{print ? '壁側を下にして印刷' : '壁は表示対象外'}</div>
      </div>
      <div className="readout-grid">
        <div className="readout"><span>天板</span><strong>{parameters.shelfWidth} × {parameters.shelfDepth}<small> mm</small></strong></div>
        <div className="readout"><span>全高</span><strong>{dims ? Number(dims.totalHeight.toFixed(1)) : '—'}<small> mm</small></strong></div>
        <div className="readout"><span>縁の内側の奥行き</span><strong>{dims && parameters.lipHeight > 0 ? Number(dims.innerDepth.toFixed(1)) : '—'}<small> mm</small></strong></div>
        <div className="readout"><span>脚の角度</span><strong>{dims ? Number(dims.legAngleDeg.toFixed(1)) : '—'}<small> °</small></strong></div>
      </div>
      <div className="bottom-row">
        <div className="validation-card"><h2>製造チェック</h2>{checkMessages.length > 0
          ? checkMessages.map((m) => <p key={m.message}>{m.message}</p>)
          : <p>形状パラメータに問題なし。スライサー確認と実物の LP での確認は未実施。</p>}</div>
        <div className="export-card"><h2>モデル出力</h2><div className="export-actions">
          <button disabled={!valid} onClick={() => downloadStl(createWallShelfPrint(parameters), 'wall-shelf.stl')}>STL</button>
          <button className="primary" disabled={!valid} onClick={() => downloadWallShelf3mf(parameters)}>3MF</button>
        </div><p>出力は壁側を下にした印刷向き。</p></div>
      </div>
    </section>
  </div>
}
