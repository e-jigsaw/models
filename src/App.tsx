import { useMemo, useState } from 'react'
import { EurorackPanelWorkspace } from './components/EurorackPanelWorkspace'
import { AlarmClockStandWorkspace } from './components/AlarmClockStandWorkspace'
import { WallShelfWorkspace } from './components/WallShelfWorkspace'
import { DryerMountWorkspace } from './components/DryerMountWorkspace'
import { SwitchTesterWorkspace } from './components/SwitchTesterWorkspace'
import { clipWallBaseThickness, createMonitorClipPreview } from './clip/model'
import { clipOpening, defaultClipParameters, type ClipParameters } from './clip/parameters'
import { parseClipSettings, serializeClipSettings } from './clip/preset'
import { validateClip } from './clip/validate'
import { ClipControls } from './components/ClipControls'
import { Controls } from './components/Controls'
import { KeycapControls } from './components/KeycapControls'
import { MicrophoneControls } from './components/MicrophoneControls'
import { MicrophoneSettingsPanel } from './components/MicrophoneSettingsPanel'
import { generateParts, type GeneratedParts } from './geometry/safeGeometry'
import { Preview } from './components/Preview'
import { SettingsPanel } from './components/SettingsPanel'
import { deriveDimensions } from './domain/derive'
import { defaultParameters, type StandParameters } from './domain/parameters'
import { validateDimensions } from './domain/validate'
import {
  downloadAssembly3mf,
  downloadFrontBeam,
  downloadLeg,
  downloadMicrophoneAssembly3mf,
  downloadMicrophoneBase,
  downloadMicrophoneHolder,
  downloadMicrophoneMast,
  downloadMonitorClip,
  downloadRearBeam,
  downloadFrontPin,
  downloadRearPin,
  downloadKeycap3mf,
  downloadKeycapPart,
} from './export/download'
import { createAssembly } from './geometry/model'
import { deriveMicrophoneStand } from './microphone/derive'
import { createMicrophoneAssembly } from './microphone/model'
import {
  defaultMicrophoneStandParameters,
  type MicrophoneStandParameters,
} from './microphone/parameters'
import { validateMicrophoneStand } from './microphone/validate'
import { parseSettings, serializeSettings } from './settings/preset'
import { createKeycapAssembly, createKeycapUndersidePreview, keycapBounds } from './keycap/model'
import { defaultKeycapParameters, type KeycapParameters } from './keycap/parameters'
import { parseKeycapSettings, serializeKeycapSettings } from './keycap/preset'
import { validateKeycap } from './keycap/validate'

type ProductMode = 'instrument' | 'videomic-me-c' | 'monitor-clip' | 'cherry-keycap' | 'switch-tester' | 'eurorack-panel' | 'alarm-clock-stand' | 'wall-shelf' | 'dryer-mount'

function InstrumentStandWorkspace() {
  const [parameters, setParameters] = useState<StandParameters>(defaultParameters)
  const dimensions = useMemo(() => deriveDimensions(parameters), [parameters])
  const validation = useMemo(() => validateDimensions(dimensions), [dimensions])
  const hasErrors = validation.some((item) => item.level === 'error')
  const generated = useMemo(() => hasErrors ? NO_PARTS : generateParts(() => createAssembly(dimensions)), [dimensions, hasErrors])
  const { parts } = generated
  const failed = generated.error !== null
  const shownValidation = withGenerationError(validation, generated.error)
  const settingsParameters = useMemo(() => ({
    ...parameters,
    frontBeamChamber: dimensions.frontBeamChamber,
    rearBeamChamber: dimensions.rearBeamChamber,
  }), [parameters, dimensions.frontBeamChamber, dimensions.rearBeamChamber])

  return (
    <div className="workspace">
      <aside className="sidebar">
        <Controls
          parameters={parameters}
          chambers={dimensions.beamChamberProfiles}
          availableBeamChambers={dimensions.availableBeamChambers}
          frontBeamChamber={dimensions.frontBeamChamber}
          rearBeamChamber={dimensions.rearBeamChamber}
          onChange={setParameters}
        />
        <SettingsPanel
          parameters={settingsParameters}
          filename="instrument-stand-settings.json"
          note="形状・格子・梁・プリンタ設定をまとめて保存"
          serialize={serializeSettings}
          parse={parseSettings}
          onImport={setParameters}
        />
      </aside>

      <section className="stage">
        <div className="preview-card">
          <Preview parts={parts} />
          <div className="view-hint">ドラッグで回転 · スクロールで拡大</div>
        </div>

        <div className="readout-grid">
          <div className="readout"><span>設置奥行</span><strong>{dimensions.floorLength.toFixed(1)}<small> mm</small></strong></div>
          <div className="readout"><span>高さ</span><strong>{dimensions.height.toFixed(1)}<small> mm</small></strong></div>
          <div className="readout"><span>斜辺長</span><strong>{dimensions.slopeLength.toFixed(1)}<small> mm</small></strong></div>
          <div className="readout"><span>梁長</span><strong>{dimensions.beamLength.toFixed(1)}<small> mm</small></strong></div>
        </div>

        <div className="bottom-row">
          <ValidationCard validation={shownValidation} />
          <div className="export-card">
            <h2>モデル出力</h2>
            <div className="export-actions">
              <button disabled={hasErrors || failed} onClick={() => downloadLeg(dimensions)}>脚 STL</button>
              <button disabled={hasErrors || failed} onClick={() => downloadFrontBeam(dimensions)}>前梁 STL</button>
              <button disabled={hasErrors || failed} onClick={() => downloadRearBeam(dimensions)}>後梁 STL</button>
              <button disabled={hasErrors || failed} onClick={() => downloadFrontPin(dimensions)}>前梁ピン STL</button>
              <button disabled={hasErrors || failed} onClick={() => downloadRearPin(dimensions)}>後梁ピン STL</button>
              <button className="primary" disabled={hasErrors || failed} onClick={() => downloadAssembly3mf(dimensions)}>一式 3MF</button>
            </div>
            <p>脚は同じSTLを2個、前梁・後梁は各1個、ピンは前梁用・後梁用を各4本印刷</p>
          </div>
        </div>
      </section>
    </div>
  )
}

function MonitorClipWorkspace() {
  const [parameters, setParameters] = useState<ClipParameters>(defaultClipParameters)
  const validation = useMemo(() => validateClip(parameters), [parameters])
  const hasErrors = validation.some((item) => item.level === 'error')
  const generated = useMemo(() => hasErrors ? NO_PARTS : generateParts(() => createMonitorClipPreview(parameters)), [hasErrors, parameters])
  const { parts } = generated
  const failed = generated.error !== null
  const shownValidation = withGenerationError(validation, generated.error)

  return (
    <div className="workspace">
      <aside className="sidebar">
        <ClipControls parameters={parameters} onChange={setParameters} />
        <SettingsPanel
          parameters={parameters}
          filename="monitor-clip-settings.json"
          note="保持部・土台・プリンタ設定をまとめて保存"
          serialize={serializeClipSettings}
          parse={parseClipSettings}
          onImport={setParameters}
        />
      </aside>

      <section className="stage">
        <div className="preview-card">
          <Preview parts={parts} framing="clip" />
          <div className="view-hint">ドラッグで回転 · スクロールで拡大</div>
        </div>

        <div className="readout-grid">
          <div className="readout"><span>クリップ内寸</span><strong>{clipOpening(parameters).toFixed(1)}<small> mm</small></strong></div>
          <div className="readout"><span>中央盛り上げ</span><strong>{parameters.clipBridgeHeight.toFixed(1)}<small> mm</small></strong></div>
          <div className="readout"><span>土台奥行</span><strong>{parameters.baseDepth.toFixed(0)}<small> mm</small></strong></div>
          <div className="readout"><span>壁厚 上端 / 根元</span><strong>{parameters.wallThickness.toFixed(1)} / {clipWallBaseThickness(parameters).toFixed(1)}<small> mm</small></strong></div>
        </div>

        <div className="bottom-row">
          <ValidationCard validation={shownValidation} />
          <div className="export-card">
            <h2>モデル出力</h2>
            <div className="export-actions">
              <button className="primary" disabled={hasErrors || failed} onClick={() => downloadMonitorClip(parameters)}>クリップ STL</button>
            </div>
            <p>同じSTLを2個印刷。内側に約1mmのTPUかフェルト、底面にゴムを貼る</p>
          </div>
        </div>
      </section>
    </div>
  )
}

function MicrophoneStandWorkspace() {
  const [parameters, setParameters] = useState<MicrophoneStandParameters>(defaultMicrophoneStandParameters)
  const dimensions = useMemo(() => deriveMicrophoneStand(parameters), [parameters])
  const validation = useMemo(() => validateMicrophoneStand(dimensions), [dimensions])
  const hasErrors = validation.some((item) => item.level === 'error')
  const generated = useMemo(() => hasErrors ? NO_PARTS : generateParts(() => createMicrophoneAssembly(dimensions)), [dimensions, hasErrors])
  const { parts } = generated
  const failed = generated.error !== null
  const shownValidation = withGenerationError(validation, generated.error)

  return (
    <div className="workspace">
      <aside className="sidebar">
        <MicrophoneControls parameters={parameters} onChange={setParameters} />
        <MicrophoneSettingsPanel parameters={parameters} onImport={setParameters} />
      </aside>

      <section className="stage">
        <div className="preview-card">
          <Preview parts={parts} framing="microphone" />
          <div className="view-hint">黒・銀は参照形状 · 出力対象外</div>
        </div>

        <div className="readout-grid">
          <div className="readout"><span>3点の設置径</span><strong>{dimensions.footprintDiameter.toFixed(0)}<small> mm</small></strong></div>
          <div className="readout"><span>マイク中心高</span><strong>{dimensions.standHeight.toFixed(0)}<small> mm</small></strong></div>
          <div className="readout"><span>一体支柱長</span><strong>{dimensions.mastLength.toFixed(1)}<small> mm</small></strong></div>
          <div className="readout"><span>ホルダー内径</span><strong>{(dimensions.holderInnerRadius * 2).toFixed(1)}<small> mm</small></strong></div>
        </div>

        <div className="bottom-row">
          <ValidationCard validation={shownValidation} />
          <div className="export-card">
            <h2>モデル出力</h2>
            <div className="export-actions wrap">
              <button disabled={hasErrors || failed} onClick={() => downloadMicrophoneBase(dimensions)}>三脚ベース STL</button>
              <button disabled={hasErrors || failed} onClick={() => downloadMicrophoneMast(dimensions)}>支柱 STL</button>
              <button disabled={hasErrors || failed} onClick={() => downloadMicrophoneHolder(dimensions)}>ホルダー STL</button>
              <button className="primary" disabled={hasErrors || failed} onClick={() => downloadMicrophoneAssembly3mf(dimensions)}>一式 3MF</button>
            </div>
            <p>三脚ベース・325mm支柱・ホルダーを各1個印刷</p>
          </div>
        </div>
      </section>
    </div>
  )
}

function KeycapWorkspace() {
  const [parameters, setParameters] = useState<KeycapParameters>(defaultKeycapParameters)
  const [underside, setUnderside] = useState(false)
  const validation = useMemo(() => validateKeycap(parameters), [parameters])
  const hasErrors = validation.some((item) => item.level === 'error')
  const generated = useMemo(
    () => hasErrors ? NO_PARTS : generateParts(() => underside ? createKeycapUndersidePreview(parameters) : createKeycapAssembly(parameters)),
    [hasErrors, parameters, underside],
  )
  const { parts } = generated
  const failed = generated.error !== null
  const shownValidation = withGenerationError(validation, generated.error)
  const bounds = useMemo(() => hasErrors ? null : keycapBounds(parameters), [hasErrors, parameters])

  return (
    <div className="workspace">
      <aside className="sidebar">
        <KeycapControls parameters={parameters} onChange={setParameters} />
        <SettingsPanel
          parameters={parameters}
          filename="cherry-keycap-settings.json"
          note="row・壁厚・MX嵌合・インレイ設定を保存"
          serialize={serializeKeycapSettings}
          parse={parseKeycapSettings}
          onImport={setParameters}
        />
      </aside>

      <section className="stage">
        <div className="preview-card">
          <Preview parts={parts} framing="keycap" underside={underside} />
          <div className="keycap-view-toggle" aria-label="キーキャップ表示面">
            <button className={!underside ? 'active' : ''} onClick={() => setUnderside(false)}>天面</button>
            <button className={underside ? 'active' : ''} onClick={() => setUnderside(true)}>底面・MXステム</button>
          </div>
          <div className="view-hint">{underside ? `黄緑: ${parameters.stemShape === 'box' ? '角形' : '丸形'}MXステム · 根元のT字3点リブ` : '本体 · 青い角丸菱形'}</div>
        </div>

        <div className="readout-grid">
          <div className="readout"><span>Profile</span><strong>R{parameters.row}</strong></div>
          <div className="readout"><span>外形</span><strong>{bounds?.width.toFixed(2) ?? '—'} × {bounds?.depth.toFixed(2) ?? '—'}<small> mm</small></strong></div>
          <div className="readout"><span>全高</span><strong>{bounds?.height.toFixed(2) ?? '—'}<small> mm</small></strong></div>
          <div className="readout"><span>色数</span><strong>2</strong></div>
        </div>

        <div className="bottom-row">
          <ValidationCard validation={shownValidation} />
          <div className="export-card">
            <h2>モデル出力</h2>
            <div className="export-actions wrap">
              <button disabled={hasErrors || failed} onClick={() => downloadKeycapPart(parameters, 'keycap-body')}>本体 STL</button>
              <button disabled={hasErrors || failed} onClick={() => downloadKeycapPart(parameters, 'top-accent')}>菱形 STL</button>
              <button className="primary" disabled={hasErrors || failed} onClick={() => downloadKeycap3mf(parameters)}>2色 3MF</button>
            </div>
            <p>3MFを1オブジェクトとして読み込み、2パーツへフィラメントを割り当てる</p>
          </div>
        </div>
      </section>
    </div>
  )
}

const NO_PARTS: GeneratedParts = { parts: [], error: null }

type ValidationItem = { level: 'error' | 'warning'; message: string }

function withGenerationError(validation: ValidationItem[], error: string | null): ValidationItem[] {
  return error === null ? validation : [...validation, { level: 'error', message: error }]
}

function ValidationCard({ validation }: { validation: Array<{ level: 'error' | 'warning'; message: string }> }) {
  return (
    <div className="validation-card">
      <h2>製造チェック</h2>
      {validation.length === 0 ? (
        <p className="valid">形状パラメータに問題なし</p>
      ) : (
        <ul>
          {validation.map((item) => <li className={item.level} key={item.message}>{item.message}</li>)}
        </ul>
      )}
    </div>
  )
}

export function App() {
  const [product, setProduct] = useState<ProductMode>('videomic-me-c')
  const microphone = product === 'videomic-me-c'
  const monitorClip = product === 'monitor-clip'
  const keycap = product === 'cherry-keycap'
  const tester = product === 'switch-tester'
  const panel = product === 'eurorack-panel'
  const clock = product === 'alarm-clock-stand'
  const shelf = product === 'wall-shelf'
  const dryer = product === 'dryer-mount'

  return (
    <main>
      <header className="app-header">
        <div>
          <p className="eyebrow">PARAMETRIC 3D MODELS</p>
          <h1>Models</h1>
        </div>
        <p className="header-note">{dryer ? '同じブロック × 2 · ダルマ画鋲に引っ掛け' : shelf ? '天板 + 斜め脚 × 2 · 壁掛けタブ · 前の縁' : clock ? '天板 + 4本脚 · 斜め筋交い · 一体成形' : panel ? '3U · 1〜42HP · 平置き' : tester ? '3キー横一列 · 底なしの枠' : microphone ? '三脚ベース · 325mm一体支柱 · Me-Cホルダー' : monitorClip ? '同じクリップを2個印刷' : keycap ? 'Cherry 1U · MX stem · 2色 inlay' : '脚 × 2 · 梁 × 2'}</p>
      </header>

      <nav className="product-tabs" aria-label="製品モード">
        <button className={microphone ? 'active' : ''} onClick={() => setProduct('videomic-me-c')}>VideoMic Me-C</button>
        <button className={product === 'instrument' ? 'active' : ''} onClick={() => setProduct('instrument')}>楽器スタンド</button>
        <button className={monitorClip ? 'active' : ''} onClick={() => setProduct('monitor-clip')}>モニタークリップ</button>
        <button className={keycap ? 'active' : ''} onClick={() => setProduct('cherry-keycap')}>Cherryキーキャップ</button>
        <button className={tester ? 'active' : ''} onClick={() => setProduct('switch-tester')}>3キーテスター</button>
        <button className={clock ? 'active' : ''} onClick={() => setProduct('alarm-clock-stand')}>時計スタンド</button>
        <button className={shelf ? 'active' : ''} onClick={() => setProduct('wall-shelf')}>壁掛け棚</button>
        <button className={dryer ? 'active' : ''} onClick={() => setProduct('dryer-mount')}>ドライヤー壁掛け</button>
        <button className={panel ? 'active' : ''} onClick={() => setProduct('eurorack-panel')}>ブランクパネル</button>
      </nav>

      {dryer ? <DryerMountWorkspace /> : shelf ? <WallShelfWorkspace /> : clock ? <AlarmClockStandWorkspace /> : panel ? <EurorackPanelWorkspace /> : tester ? <SwitchTesterWorkspace /> : microphone ? <MicrophoneStandWorkspace /> : monitorClip ? <MonitorClipWorkspace /> : keycap ? <KeycapWorkspace /> : <InstrumentStandWorkspace />}
    </main>
  )
}
