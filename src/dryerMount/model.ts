import type { ValidationMessage } from '../domain/validate'

export type DryerMountParameters = {
  headDiameter: number
  headLength: number
  handleDiameter: number
  handleOffset: number
  clearance: number
  blockWidth: number
  blockGap: number
  backRise: number
  backThickness: number
  pinHeadDiameter: number
  slotWidth: number
  recessDepth: number
  webThickness: number
  pinSpacing: number
}

export const defaultDryerMountParameters: DryerMountParameters = {
  headDiameter: 78, headLength: 97, handleDiameter: 40, handleOffset: 0,
  clearance: 1, blockWidth: 22, blockGap: 50, backRise: 118, backThickness: 6,
  pinHeadDiameter: 12, slotWidth: 7, recessDepth: 3, webThickness: 2, pinSpacing: 29,
}

export const DRYER_MOUNT_BED = { bedX: 330, bedY: 320, bedZ: 325 }

export const DRYER_MOUNT_RANGES: ReadonlyArray<{
  key: keyof DryerMountParameters
  min: number
  max: number
  label: string
  step: number
  unit: 'mm'
}> = [
  { key: 'headDiameter', min: 60, max: 110, label: 'ヘッドの直径', step: 0.5, unit: 'mm' },
  { key: 'headLength', min: 60, max: 140, label: 'ヘッドの長さ', step: 0.5, unit: 'mm' },
  { key: 'handleDiameter', min: 20, max: 60, label: 'ハンドルの太さ', step: 0.5, unit: 'mm' },
  { key: 'handleOffset', min: -30, max: 30, label: 'ハンドルのずれ', step: 0.5, unit: 'mm' },
  { key: 'clearance', min: 0.5, max: 3, label: '受けのすき間', step: 0.1, unit: 'mm' },
  { key: 'blockWidth', min: 16, max: 40, label: 'ブロックの幅', step: 1, unit: 'mm' },
  { key: 'blockGap', min: 24, max: 100, label: 'ブロックの間隔', step: 1, unit: 'mm' },
  { key: 'backRise', min: 80, max: 200, label: '背の高さ (ヘッド中心から上)', step: 1, unit: 'mm' },
  { key: 'backThickness', min: 5, max: 12, label: '背の厚さ', step: 0.5, unit: 'mm' },
  { key: 'pinHeadDiameter', min: 6, max: 16, label: '画鋲の頭の直径', step: 0.5, unit: 'mm' },
  { key: 'slotWidth', min: 3, max: 12, label: '溝の幅', step: 0.5, unit: 'mm' },
  { key: 'recessDepth', min: 1, max: 6, label: '裏の掘り込み', step: 0.5, unit: 'mm' },
  { key: 'webThickness', min: 1.5, max: 5, label: '溝の板の厚さ', step: 0.5, unit: 'mm' },
  { key: 'pinSpacing', min: 20, max: 60, label: '画鋲の縦の間隔', step: 1, unit: 'mm' },
]

// Use orientation: wall face at y = 0, hook toward +y, head cradle centre at z = 0.
export function dryerMountDimensions(p: DryerMountParameters) {
  const innerRadius = p.headDiameter / 2 + p.clearance
  const outerRadius = innerRadius + p.backThickness
  // Where the brace, tangent to the outer circle 30° short of straight down, meets the wall.
  const bottom = -Math.sqrt(3) * outerRadius
  const entryDiameter = p.pinHeadDiameter + 2
  const drop = p.pinHeadDiameter
  const upperEntryZ = p.backRise - 5 - entryDiameter / 2 - drop
  const entryZ: [number, number] = [upperEntryZ - p.pinSpacing, upperEntryZ]
  const pinZ: [number, number] = [entryZ[0] + drop, entryZ[1] + drop]
  return {
    innerRadius,
    outerRadius,
    bottom,
    totalHeight: p.backRise - bottom,
    hookReach: outerRadius * (1 + Math.cos(Math.PI / 4)),
    entryDiameter,
    drop,
    entryZ,
    pinZ,
    lift: innerRadius * (1 - Math.cos(Math.PI / 4)) + 3,
    frontRecess: p.backThickness - p.recessDepth - p.webThickness,
    dryerReach: outerRadius + p.headDiameter / 2,
  }
}

// Print orientation: the back (y = 0) lies on the bed, the two blocks side by side 10 mm apart.
export function dryerMountPrintSize(p: DryerMountParameters): [number, number, number] {
  const d = dryerMountDimensions(p)
  return [p.blockWidth * 2 + 10, d.totalHeight, d.hookReach]
}

export function validateDryerMount(p: DryerMountParameters): ValidationMessage[] {
  const messages: ValidationMessage[] = []
  const error = (message: string) => messages.push({ level: 'error', message })
  for (const { key, min, max, label, unit } of DRYER_MOUNT_RANGES) {
    if (!Number.isFinite(p[key]) || p[key] < min || p[key] > max) error(`${label}は${min}〜${max}${unit}に設定`)
  }
  if (messages.length) return messages

  const d = dryerMountDimensions(p)
  if (p.handleDiameter + 2 > p.blockGap) error('ハンドルがブロックに当たる。ブロックの間隔を広げて設定')
  // The blocks are centred on the handle, so the shorter side of the head limits them.
  if (p.blockGap / 2 + p.blockWidth > p.headLength / 2 - Math.abs(p.handleOffset)) {
    error('ブロックがヘッドの端からはみ出す。ブロックの間隔か幅を小さく設定')
  }
  if (d.pinZ[0] - p.pinHeadDiameter / 2 < p.headDiameter / 2 - p.clearance + d.lift + 2) {
    error('画鋲がヘッドの通り道に入る。背を高く設定')
  }
  if (p.pinSpacing < d.entryDiameter + d.drop + 2) error('フック穴同士が重なる。画鋲の縦の間隔を大きく設定')
  if (d.entryDiameter > p.blockWidth - 6) error('フック穴の両脇が薄すぎる。ブロックの幅を大きく設定')
  if (p.slotWidth > p.pinHeadDiameter - 3) error('画鋲の頭が溝から抜ける。溝の幅を小さく設定')
  if (d.frontRecess < 0) error('裏の掘り込みと溝の板が収まらない。背の厚さを大きく設定')

  const [sx, sy, sz] = dryerMountPrintSize(p)
  const { bedX, bedY, bedZ } = DRYER_MOUNT_BED
  if (Math.max(sx, sy) > bedX || Math.min(sx, sy) > bedY || sz > bedZ) {
    error(`印刷向きの外形がベッド${bedX}×${bedY}×${bedZ}mmに収まらない`)
  }
  return messages
}
