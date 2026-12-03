import { useMemo, useState } from 'react'
import { downloadStl } from '../export/download'
import {
  BLANK_PANEL,
  blankPanelFilename,
  blankPanelHoles,
  blankPanelWidth,
  createBlankPanel,
  createBlankPanelAssembly,
  defaultBlankPanelParameters,
  validateBlankPanel,
  type BlankPanelParameters,
} from '../eurorackPanel/model'
import { generateParts } from '../geometry/safeGeometry'
import { NumberControl } from './Controls'
import { Preview } from './Preview'

export function EurorackPanelWorkspace() {
  const [parameters, setParameters] = useState<BlankPanelParameters>(defaultBlankPanelParameters)
  const errors = validateBlankPanel(parameters)
  const valid = errors.length === 0
  const generated = useMemo(() => valid ? generateParts(() => createBlankPanelAssembly(parameters)) : { parts: [], error: null }, [parameters, valid])
  const { parts } = generated
  // NaN (an empty field) is stored too, so validation reports it and blocks export.
  const setNumber = (name: keyof BlankPanelParameters, value: number) => setParameters({ ...parameters, [name]: value })
  // blankPanelWidth / blankPanelHoles accept only a validated HP.
  const width = valid ? blankPanelWidth(parameters.hp) : null
  const holes = valid ? blankPanelHoles(parameters.hp) : null
  const hole = holes?.[0]
  const holeShape = hole ? (hole.width === hole.height ? `丸穴 φ${hole.width}` : `長穴 ${hole.width} × ${hole.height}`) : '—'
  return <div className="workspace">
    <aside className="sidebar"><div className="controls"><section>
      <h2>ユーロラック ブランクパネル</h2>
      <NumberControl label="HP" name="hp" value={parameters.hp} min={BLANK_PANEL.minHp} max={BLANK_PANEL.maxHp} step={1} unit="HP" keepTyped onChange={setNumber} />
      <NumberControl label="厚み" name="thickness" value={parameters.thickness} min={BLANK_PANEL.minThickness} max={BLANK_PANEL.maxThickness} step={BLANK_PANEL.thicknessStep} keepTyped onChange={setNumber} />
      <p>厚くするとM3×6ネジのかかりが浅くなる。</p>
    </section></div></aside>
    <section className="stage">
      <div className="preview-card">
        <Preview parts={parts} framing="panel" />
        <div className="view-hint">ドラッグで回転 · スクロールで拡大</div>
      </div>
      <div className="readout-grid">
        <div className="readout"><span>外形</span><strong>{width === null ? '—' : `${width.toFixed(1)} × ${BLANK_PANEL.height} × ${parameters.thickness.toFixed(1)}`}<small> mm</small></strong></div>
        <div className="readout"><span>実幅</span><strong>{width === null ? '—' : width.toFixed(1)}<small> mm</small></strong></div>
        <div className="readout"><span>穴の形</span><strong>{holeShape}<small> mm</small></strong></div>
        <div className="readout"><span>穴の数</span><strong>{holes?.length ?? '—'}</strong></div>
      </div>
      <div className="bottom-row">
        <div className="validation-card"><h2>製造チェック</h2>{!valid ? errors.map((e) => <p key={e.message}>{e.message}</p>) : generated.error !== null ? <p>{generated.error}</p> : <p>形状パラメータに問題なし。印刷・強度・レールへの取り付けは未確認。</p>}</div>
        <div className="export-card"><h2>モデル出力</h2><div className="export-actions">
          <button className="primary" disabled={!valid || generated.error !== null} onClick={() => downloadStl(createBlankPanel(parameters), blankPanelFilename(parameters))}>パネル STL</button>
        </div><p>裏面を下にした平置き。サポート材なし。</p></div>
      </div>
    </section>
  </div>
}
