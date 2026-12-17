import type { ValidationMessage } from '../domain/validate'

export type WallShelfParameters = {
  shelfWidth: number
  shelfDepth: number
  shelfThickness: number
  lipHeight: number
  lipThickness: number
  lipAngle: number
  legSize: number
  legSpacing: number
  legReach: number
  legDrop: number
  tabWidth: number
  tabHeight: number
  tabThickness: number
  tabSpacing: number
  holeDiameter: number
}

export const ofudaWallShelfParameters: WallShelfParameters = {
  shelfWidth: 150, shelfDepth: 100, shelfThickness: 5,
  lipHeight: 0, lipThickness: 3, lipAngle: 45,
  legSize: 8, legSpacing: 140, legReach: 67, legDrop: 67,
  tabWidth: 20, tabHeight: 12, tabThickness: 4, tabSpacing: 120, holeDiameter: 4,
}

export const lpWallShelfParameters: WallShelfParameters = {
  shelfWidth: 250, shelfDepth: 22, shelfThickness: 5,
  lipHeight: 10, lipThickness: 3, lipAngle: 45,
  legSize: 8, legSpacing: 220, legReach: 19, legDrop: 19,
  tabWidth: 20, tabHeight: 12, tabThickness: 4, tabSpacing: 160, holeDiameter: 4,
}

export const WALL_SHELF_PRESETS: Array<{ id: 'ofuda' | 'lp'; label: string; parameters: WallShelfParameters }> = [
  { id: 'ofuda', label: 'お札', parameters: ofudaWallShelfParameters },
  { id: 'lp', label: 'LP', parameters: lpWallShelfParameters },
]

export const WALL_SHELF_BED = { bedX: 330, bedY: 320, bedZ: 325 }

export const WALL_SHELF_RANGES: ReadonlyArray<{
  key: keyof WallShelfParameters
  min: number
  max: number
  label: string
  step: number
  unit: 'mm' | '°'
}> = [
  { key: 'shelfWidth', min: 60, max: 320, label: '天板の幅', step: 1, unit: 'mm' },
  { key: 'shelfDepth', min: 15, max: 200, label: '天板の奥行き', step: 1, unit: 'mm' },
  { key: 'shelfThickness', min: 3, max: 15, label: '天板の厚さ', step: 0.5, unit: 'mm' },
  { key: 'lipHeight', min: 0, max: 40, label: '前の縁の高さ', step: 1, unit: 'mm' },
  { key: 'lipThickness', min: 2, max: 10, label: '前の縁の厚さ', step: 0.5, unit: 'mm' },
  { key: 'lipAngle', min: 0, max: 70, label: '前の縁の開き角', step: 1, unit: '°' },
  { key: 'legSize', min: 5, max: 20, label: '脚の太さ', step: 0.5, unit: 'mm' },
  { key: 'legSpacing', min: 20, max: 300, label: '脚の中心間隔', step: 1, unit: 'mm' },
  { key: 'legReach', min: 10, max: 200, label: '脚の付け根 (壁から)', step: 1, unit: 'mm' },
  { key: 'legDrop', min: 10, max: 200, label: '脚の壁接点 (天板下から)', step: 1, unit: 'mm' },
  { key: 'tabWidth', min: 10, max: 40, label: 'タブの幅', step: 1, unit: 'mm' },
  { key: 'tabHeight', min: 8, max: 30, label: 'タブの高さ', step: 1, unit: 'mm' },
  { key: 'tabThickness', min: 3, max: 10, label: 'タブの厚さ', step: 0.5, unit: 'mm' },
  { key: 'tabSpacing', min: 20, max: 300, label: 'タブの中心間隔', step: 1, unit: 'mm' },
  { key: 'holeDiameter', min: 2, max: 8, label: '穴径', step: 0.5, unit: 'mm' },
]

export function wallShelfDimensions(p: WallShelfParameters) {
  const legLength = Math.hypot(p.legReach, p.legDrop)
  const legWidthAtShelf = (p.legSize * legLength) / p.legDrop
  const legHeightAtWall = (p.legSize * legLength) / p.legReach
  const lipOverhang = p.lipHeight > 0 ? p.lipHeight * Math.tan((p.lipAngle * Math.PI) / 180) : 0
  const belowShelf = p.shelfThickness + Math.max(p.legDrop, p.tabHeight)
  return {
    legLength,
    legWidthAtShelf,
    legHeightAtWall,
    lipOverhang,
    totalHeight: p.lipHeight + belowShelf,
    belowShelf,
    innerDepth: p.shelfDepth - p.lipThickness,
    legAngleDeg: (Math.atan2(p.legDrop, p.legReach) * 180) / Math.PI,
  }
}

// Print orientation: the wall face (y = 0) lies on the bed.
export function wallShelfPrintSize(p: WallShelfParameters): [number, number, number] {
  const d = wallShelfDimensions(p)
  return [p.shelfWidth, d.totalHeight, p.shelfDepth + d.lipOverhang]
}

// size is [x, y, z] in the print orientation: (x, y) is the footprint on the bed, z the build height.
export function fitsWallShelfBed([sx, sy, sz]: [number, number, number]): boolean {
  const { bedX, bedY, bedZ } = WALL_SHELF_BED
  return Math.max(sx, sy) <= bedX && Math.min(sx, sy) <= bedY && sz <= bedZ
}

export function validateWallShelf(p: WallShelfParameters): ValidationMessage[] {
  const messages: ValidationMessage[] = []
  for (const { key, min, max, label, unit } of WALL_SHELF_RANGES) {
    if (!Number.isFinite(p[key]) || p[key] < min || p[key] > max) messages.push({ level: 'error', message: `${label}は${min}〜${max}${unit}に設定` })
  }
  if (messages.length) return messages

  const d = wallShelfDimensions(p)
  if (p.legReach > d.innerDepth) {
    messages.push({ level: 'error', message: '脚の付け根が天板 (縁の内側) からはみ出す。脚の付け根を短くするか奥行きを大きく設定' })
  }
  if (p.legReach - d.legWidthAtShelf < 2 || p.legDrop - d.legHeightAtWall < 2) {
    messages.push({ level: 'error', message: '脚が太すぎるか角度が極端。脚を細くするか付け根・壁接点を大きく設定' })
  }
  if (p.legSpacing + p.legSize > p.shelfWidth) messages.push({ level: 'error', message: '脚が天板の幅からはみ出す。脚の中心間隔を小さく設定' })
  if (p.tabSpacing + p.tabWidth > p.shelfWidth) messages.push({ level: 'error', message: 'タブが天板の幅からはみ出す。タブの中心間隔を小さく設定' })

  const legX: [number, number] = [p.legSpacing / 2 - p.legSize / 2, p.legSpacing / 2 + p.legSize / 2]
  const tabX: [number, number] = [p.tabSpacing / 2 - p.tabWidth / 2, p.tabSpacing / 2 + p.tabWidth / 2]
  if (legX[0] < tabX[1] && tabX[0] < legX[1] && p.tabHeight >= p.legDrop - d.legHeightAtWall) {
    messages.push({ level: 'error', message: 'タブが脚と重なる。タブを低くするか間隔をずらして設定' })
  }
  if (p.holeDiameter > p.tabWidth - 4) messages.push({ level: 'error', message: '穴径がタブの幅に対して大きすぎる。穴径を小さくするかタブを広く設定' })
  if (p.holeDiameter > p.tabHeight - 4) messages.push({ level: 'error', message: '穴径がタブの高さに対して大きすぎる。穴径を小さくするかタブを高く設定' })
  if (p.lipHeight > 0 && d.innerDepth < 8) messages.push({ level: 'error', message: '縁の内側の奥行きが狭すぎる。奥行きを大きくするか縁を薄く設定' })

  const [sx, sy, sz] = wallShelfPrintSize(p)
  const { bedX, bedY, bedZ } = WALL_SHELF_BED
  if (!fitsWallShelfBed([sx, sy, sz])) {
    messages.push({ level: 'error', message: `印刷向きの外形${sx}×${sy}×${sz}mmがベッド${bedX}×${bedY}×${bedZ}mmに収まらない` })
  }

  if (p.legDrop > p.legReach) messages.push({ level: 'warning', message: '脚が45°より寝ていて、印刷向きで張り出しになる' })
  if (p.lipHeight > 0 && p.lipAngle < 45) messages.push({ level: 'warning', message: '縁の開き角が45°未満で、印刷向きで張り出しになる' })
  return messages
}
