import { hulls, primitives, text, transforms } from '@jscad/modeling'
import type { ValidationMessage } from '../domain/validate'
import { extrude3, subtract3, union3 } from '../geometry/csg'
import { extrudeYZ } from '../geometry/extrudeYZ'
import type { AssemblyPart, JscadGeometry } from '../geometry/types'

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
  // Where the brace, tangent to the outer circle 30° from straight down toward the front (+y), meets the wall.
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

const { circle, cuboid, cylinder } = primitives
const { rotateX, rotateY, rotateZ, translate } = transforms

type Vec2 = [number, number]

const BLOCK_COLOR = '#c9b79c'
const DRYER_COLOR = '#6b7280'
const PIN_COLOR = '#d4af37'

function assertValid(p: DryerMountParameters) {
  if (validateDryerMount(p).some((m) => m.level === 'error')) throw new Error('Invalid dryer mount dimensions')
}

// Points on the circle around (centerY, 0), angles measured from +y toward +z, in steps of at most 2°.
function arc(centerY: number, radius: number, fromDeg: number, toDeg: number): Vec2[] {
  const steps = Math.ceil(Math.abs(toDeg - fromDeg) / 2)
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = ((fromDeg + ((toDeg - fromDeg) * i) / steps) * Math.PI) / 180
    return [centerY + radius * Math.cos(angle), radius * Math.sin(angle)]
  })
}

// A round-ended slot in the (x, z) face from z0 to z1 (a circle when they are equal), spanning y ∈ [y0, y1].
function stadium(width: number, z0: number, z1: number, y0: number, y1: number): JscadGeometry {
  const end = (z: number) => circle({ radius: width / 2, center: [0, z], segments: 32 })
  const profile = z0 === z1 ? end(z0) : hulls.hull(end(z0), end(z1))
  // extrude3 goes along +z; rotateX(π/2) turns (x, z, w) into (x, -w, z).
  return translate([0, y1, 0], rotateX(Math.PI / 2, extrude3(profile, y1 - y0)))
}

// Cutters for one keyhole at x = 0 in use orientation, running 1 mm past both faces of the back.
function keyholeCutters(p: DryerMountParameters, slotWidth: number, entryZ: number): JscadGeometry[] {
  const d = dryerMountDimensions(p)
  const pinZ = entryZ + d.drop
  const [back, front] = [-1, p.backThickness + 1]
  const cutters = [
    stadium(d.entryDiameter, entryZ, entryZ, back, front),
    stadium(slotWidth, entryZ, pinZ, back, front),
    stadium(d.entryDiameter, entryZ, pinZ, back, p.recessDepth),
  ]
  if (d.frontRecess > 0) cutters.push(stadium(d.entryDiameter, entryZ, pinZ, p.recessDepth + p.webThickness, front))
  return cutters
}

// Use orientation: one block centred on x = 0.
export function createDryerMountBlock(p: DryerMountParameters): JscadGeometry {
  assertValid(p)
  const d = dryerMountDimensions(p)
  const R = d.outerRadius

  const back = extrudeYZ([[0, d.bottom], [p.backThickness, d.bottom], [p.backThickness, p.backRise], [0, p.backRise]], p.blockWidth)
  // Brace from the wall to the outer circle at 300°, out to the 45° tip, back along the cradle to the wall.
  const hook = extrudeYZ([
    [0, d.bottom],
    ...arc(R, R, 300, 315),
    ...arc(R, d.innerRadius, 315, 180),
    [0, 0],
  ], p.blockWidth)

  return subtract3(union3(back, hook), ...d.entryZ.flatMap((z) => keyholeCutters(p, p.slotWidth, z)))
}

// Print orientation: the back lies on the bed.
export function createDryerMountBlockPrint(p: DryerMountParameters): JscadGeometry {
  return rotateX(Math.PI / 2, createDryerMountBlock(p))
}

// The dryer as it hangs, in use orientation: a tubular head along x with the handle below it.
export function createDryerReference(p: DryerMountParameters): JscadGeometry {
  const d = dryerMountDimensions(p)
  const center: [number, number, number] = [-p.handleOffset, d.outerRadius, -p.clearance]
  const alongX = (radius: number, length: number) =>
    translate(center, rotateY(Math.PI / 2, cylinder({ radius, height: length, segments: 96 })))
  const handleLength = 167
  const handle = cylinder({
    radius: p.handleDiameter / 2,
    height: handleLength,
    center: [0, center[1], center[2] - handleLength / 2],
    segments: 48,
  })
  // The bore is longer than the head so that it also clears the handle out of the inside.
  return subtract3(
    union3(alongX(p.headDiameter / 2, p.headLength), handle),
    alongX((p.headDiameter - 30) / 2, p.headLength * 2),
  )
}

// A push pin driven into the wall: collar, neck and knob along +y.
function createPin(p: DryerMountParameters, x: number, z: number): JscadGeometry {
  const section = (diameter: number, y0: number, y1: number) =>
    translate([x, (y0 + y1) / 2, z], rotateX(Math.PI / 2, cylinder({ radius: diameter / 2, height: y1 - y0, segments: 32 })))
  return union3(section(10, 0, 2), section(6, 2, 7), section(p.pinHeadDiameter, 7, 13))
}

export function createDryerMountAssembly(p: DryerMountParameters, print = false): AssemblyPart[] {
  const d = dryerMountDimensions(p)
  const sides = [['left', -1], ['right', 1]] as const
  const block = print ? createDryerMountBlockPrint(p) : createDryerMountBlock(p)
  const offset = (p.blockWidth + (print ? 10 : p.blockGap)) / 2
  const blocks: AssemblyPart[] = sides.map(([side, s]) => ({
    id: `dryer-mount-${side}`,
    color: BLOCK_COLOR,
    geometry: translate([s * offset, 0, print ? 0 : -d.bottom], block),
  }))
  if (print) return blocks

  const reference = (id: string, color: string, geometry: JscadGeometry): AssemblyPart =>
    ({ id, color, geometry: translate([0, 0, -d.bottom], geometry), printable: false })
  const pins = sides.flatMap(([, s]) => d.pinZ.map((z) => createPin(p, s * offset, z)))
  return [
    ...blocks,
    reference('dryer', DRYER_COLOR, createDryerReference(p)),
    ...pins.map((pin, i) => reference(`pin-${i + 1}`, PIN_COLOR, pin)),
  ]
}

export const COUPON_SLOT_WIDTHS = [5, 6, 7, 8]

const COUPON_CELL = 22

// The label as one cutter per stroke segment, centred on x = centerX with its baseline at y = baseline.
function engraving(label: string, centerX: number, baseline: number, top: number): JscadGeometry[] {
  const strokes = text.vectorText({ height: 5 }, label)
  const xs = strokes.flat().map(([x]) => x)
  const shift = centerX - (Math.min(...xs) + Math.max(...xs)) / 2
  const dot = ([x, y]: number[]) => circle({ radius: 0.4, center: [x + shift, y + baseline], segments: 16 })
  const depth = 0.6
  return strokes.flatMap((stroke) => stroke.slice(1).map((point, i) =>
    translate([0, 0, top - depth], extrude3(hulls.hull(dot(stroke[i]), dot(point)), depth + 1)),
  ))
}

// Print orientation: a flat plate with one keyhole per slot width, to find the width that fits the pin.
export function createPinCoupon(p: DryerMountParameters): JscadGeometry {
  assertValid(p)
  const d = dryerMountDimensions(p)
  const widths = COUPON_SLOT_WIDTHS.filter((w) => w <= p.pinHeadDiameter - 3)
  if (!widths.length) throw new Error('Invalid dryer mount dimensions')

  const width = widths.length * COUPON_CELL
  const height = d.entryDiameter + d.drop + 14
  const entryZ = height - 5 - d.entryDiameter / 2 - d.drop
  const plate = cuboid({ size: [width, height, p.backThickness], center: [0, height / 2, p.backThickness / 2] })

  const cutters = widths.flatMap((slotWidth, i) => {
    const x = (i - (widths.length - 1) / 2) * COUPON_CELL
    // (x, y, z) in use orientation -> (-x, z, y): the wall face goes on the bed and the text reads upright.
    const keyhole = keyholeCutters(p, slotWidth, entryZ)
      .map((cutter) => translate([x, 0, 0], rotateZ(Math.PI, rotateX(Math.PI / 2, cutter))))
    return [...keyhole, ...engraving(String(slotWidth), x, 2, p.backThickness)]
  })
  return subtract3(plate, ...cutters)
}
