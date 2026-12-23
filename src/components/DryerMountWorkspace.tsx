import { useMemo, useState } from 'react'
import { downloadDryerMount3mf, downloadStl } from '../export/download'
import {
  COUPON_SLOT_WIDTHS, createDryerMountAssembly, createDryerMountBlockPrint, createPinCoupon, defaultDryerMountParameters,
  dryerMountDimensions, validateDryerMount, DRYER_MOUNT_RANGES, type DryerMountParameters,
} from '../dryerMount/model'
import { parseDryerMountSettings, serializeDryerMountSettings } from '../dryerMount/preset'
import { generateParts } from '../geometry/safeGeometry'
import { NumberControl } from './Controls'
import { Preview } from './Preview'
import { SettingsPanel } from './SettingsPanel'

const GROUPS: Array<{ title: string; keys: Array<keyof DryerMountParameters> }> = [
  { title: 'ドライヤー', keys: ['headDiameter', 'headLength', 'handleDiameter', 'handleOffset', 'clearance'] },
  { title: 'ブロック', keys: ['blockWidth', 'blockGap', 'backRise', 'backThickness'] },
  { title: '画鋲', keys: ['pinHeadDiameter', 'slotWidth', 'recessDepth', 'webThickness', 'pinSpacing'] },
]

export function DryerMountWorkspace() {
  const [parameters, setParameters] = useState<DryerMountParameters>(defaultDryerMountParameters)
  const [print, setPrint] = useState(false)
  const errors = validateDryerMount(parameters)
  const valid = errors.length === 0
  const generated = useMemo(() => valid ? generateParts(() => createDryerMountAssembly(parameters, print)) : { parts: [], error: null }, [parameters, print, valid])
  const { parts } = generated
  const exportable = valid && generated.error === null
  // createPinCoupon has no slot to cut when even the narrowest width would let the pin head through.
  const couponAvailable = COUPON_SLOT_WIDTHS.some((width) => width <= parameters.pinHeadDiameter - 3)
  const dims = valid ? dryerMountDimensions(parameters) : undefined
  const shown = (value: number | undefined) => value === undefined ? '—' : Number(value.toFixed(1))
  // NaN (an empty field) is stored too, so validation reports it and blocks export.
  const setNumber = (name: keyof DryerMountParameters, value: number) => setParameters({ ...parameters, [name]: value })
  return <div className="workspace">
    <aside className="sidebar"><div className="controls"><section>
      <h2>ドライヤー壁掛け</h2>
      {GROUPS.map((group) => <div key={group.title}>
        <h3>{group.title}</h3>
        {group.keys.map((key) => {
          const range = DRYER_MOUNT_RANGES.find((r) => r.key === key)!
          return <NumberControl key={key} label={range.label} name={key} value={parameters[key]} min={range.min} max={range.max} step={range.step} unit={range.unit} keepTyped onChange={setNumber} />
        })}
      </div>)}
      <p>同じ形のブロック 2 個。それぞれ画鋲 2 本に引っ掛ける。</p>
    </section></div>
      <SettingsPanel
        parameters={parameters}
        filename="dryer-mount-settings.json"
        note="ドライヤー・ブロック・画鋲の寸法をまとめて保存"
        serialize={serializeDryerMountSettings}
        parse={parseDryerMountSettings}
        onImport={setParameters}
      />
    </aside>
    <section className="stage">
      <div className="preview-card">
        <Preview parts={parts} framing="dryer" />
        <div className="keycap-view-toggle"><button className={!print ? 'active' : ''} onClick={() => setPrint(false)}>使用時</button><button className={print ? 'active' : ''} onClick={() => setPrint(true)}>印刷向き</button></div>
        <div className="view-hint">{print ? '背を下にして印刷' : '灰色と黄色は表示だけ'}</div>
      </div>
      <div className="readout-grid">
        <div className="readout"><span>ブロック</span><strong>{dims ? `${shown(parameters.blockWidth)} × ${shown(dims.totalHeight)}` : '—'}<small> mm</small></strong></div>
        <div className="readout"><span>壁からの出っ張り</span><strong>{shown(dims?.dryerReach)}<small> mm</small></strong></div>
        <div className="readout"><span>取り付け間隔 (中心)</span><strong>{shown(dims && parameters.blockGap + parameters.blockWidth)}<small> mm</small></strong></div>
        <div className="readout"><span>ヘッドを外す持ち上げ量</span><strong>{shown(dims?.lift)}<small> mm</small></strong></div>
      </div>
      <div className="bottom-row">
        <div className="validation-card"><h2>製造チェック</h2>{!valid ? errors.map((e) => <p key={e.message}>{e.message}</p>) : generated.error !== null ? <p>{generated.error}</p> : <p>形状パラメータに問題なし。画鋲との嵌合・耐荷重・スライサーは未確認。</p>}</div>
        <div className="export-card"><h2>モデル出力</h2><div className="export-actions wrap">
          <button disabled={!exportable} onClick={() => downloadStl(createDryerMountBlockPrint(parameters), 'dryer-mount-block.stl')}>ブロック STL</button>
          <button className="primary" disabled={!exportable} onClick={() => downloadDryerMount3mf(parameters)}>2個 3MF</button>
          <button disabled={!exportable || !couponAvailable} onClick={() => downloadStl(createPinCoupon(parameters), 'dryer-mount-pin-coupon.stl')}>試し刷り STL</button>
        </div><p>先に試し刷りで溝の幅を選ぶ。STLは1個なので2個印刷する。</p>{valid && !couponAvailable && <p>画鋲の頭が8mm未満だと、試し刷りに使える溝の幅がない。</p>}</div>
      </div>
    </section>
  </div>
}
