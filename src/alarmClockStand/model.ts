import { hulls, primitives, transforms } from '@jscad/modeling'
import { union3 } from '../geometry/csg'
import type { ValidationMessage } from '../domain/validate'
import type { AssemblyPart, JscadGeometry } from '../geometry/types'

export type ClockStandParameters = {
  clockWidth: number
  clockDepth: number
  margin: number
  height: number
  legSize: number
  splay: number
  braceSize: number
  topThickness: number
}
export type Vec3 = [number, number, number]

export const defaultClockStandParameters: ClockStandParameters = {
  clockWidth: 150, clockDepth: 100, margin: 10, height: 300, legSize: 20, splay: 25, braceSize: 10, topThickness: 5,
}
export const CLOCK_STAND = { bedX: 330, bedY: 320, bedZ: 325 }

const RANGES = [
  ['clockWidth', 60, 260, '時計の幅'], ['clockDepth', 40, 220, '時計の奥行き'], ['margin', 0, 30, '余白'],
  ['height', 100, 320, '全高'], ['legSize', 12, 40, '脚の太さ'], ['splay', 0, 60, '脚の開き'], ['braceSize', 6, 20, '筋交いの太さ'], ['topThickness', 3, 15, '天板の厚さ'],
] as const

export function clockStandFootprint(p: ClockStandParameters) {
  const topWidth = p.clockWidth + 2 * p.margin
  const topDepth = p.clockDepth + 2 * p.margin
  return { topWidth, topDepth, floorWidth: topWidth + 2 * p.splay, floorDepth: topDepth + 2 * p.splay }
}

// Corner order seen from above, clockwise: (-,-) -> (-,+) -> (+,+) -> (+,-).
const CORNER_SIGNS: Array<[number, number]> = [[-1, -1], [-1, 1], [1, 1], [1, -1]]

// Leg centerline point at height z (linear between the floor end and the top end).
function legAxisAt(p: ClockStandParameters, corner: number, z: number): Vec3 {
  const { topWidth, topDepth } = clockStandFootprint(p)
  const [sx, sy] = CORNER_SIGNS[corner]
  const t = z / p.height
  const outX = (topWidth / 2 - p.legSize / 2) + p.splay * (1 - t)
  const outY = (topDepth / 2 - p.legSize / 2) + p.splay * (1 - t)
  return [sx * outX, sy * outY, z]
}

export function clockStandBraces(p: ClockStandParameters) {
  return CORNER_SIGNS.map((_, i) => {
    const toCorner = (i + 1) % 4
    return {
      fromCorner: i,
      toCorner,
      from: legAxisAt(p, i, p.braceSize),
      to: legAxisAt(p, toCorner, p.height - p.topThickness - p.braceSize / 2),
    }
  })
}

export function validateClockStand(p: ClockStandParameters): ValidationMessage[] {
  const messages: ValidationMessage[] = []
  for (const [key, min, max, label] of RANGES) {
    if (!Number.isFinite(p[key]) || p[key] < min || p[key] > max) messages.push({ level: 'error', message: `${label}は${min}〜${max}mmに設定` })
  }
  if (messages.length) return messages
  if (p.braceSize > p.legSize) messages.push({ level: 'error', message: '筋交いの太さは脚の太さ以下に設定' })
  const { floorWidth, floorDepth } = clockStandFootprint(p)
  if (Math.max(floorWidth, floorDepth) > CLOCK_STAND.bedX || Math.min(floorWidth, floorDepth) > CLOCK_STAND.bedY) {
    messages.push({ level: 'error', message: `床の外形${floorWidth}×${floorDepth}mmがベッド${CLOCK_STAND.bedX}×${CLOCK_STAND.bedY}mmに収まらない` })
  }
  const { topWidth, topDepth } = clockStandFootprint(p)
  if (Math.min(topWidth, topDepth) - 2 * p.legSize < 10) {
    messages.push({ level: 'error', message: '脚同士の間隔が狭すぎる。脚を細くするか幅・奥行きを大きく設定' })
  }
  for (const b of clockStandBraces(p)) {
    const horizontal = Math.hypot(b.to[0] - b.from[0], b.to[1] - b.from[1])
    if (horizontal > b.to[2] - b.from[2]) {
      messages.push({ level: 'error', message: '筋交いが45°より寝ている。全高を上げるか幅・奥行きを小さく設定' })
      break
    }
  }
  return messages
}

export function createClockStand(p: ClockStandParameters): JscadGeometry {
  if (validateClockStand(p).some((m) => m.level === 'error')) throw new Error('Invalid alarm clock stand dimensions')
  const { cuboid } = primitives
  const { topWidth, topDepth } = clockStandFootprint(p)
  const t = p.topThickness
  const top = cuboid({ size: [topWidth, topDepth, t], center: [0, 0, p.height - t / 2] })
  const legs = CORNER_SIGNS.map((_, i) => {
    const [fx, fy] = legAxisAt(p, i, 0)
    const [tx, ty] = legAxisAt(p, i, p.height)
    return hulls.hull(
      cuboid({ size: [p.legSize, p.legSize, 0.01], center: [fx, fy, 0.005] }),
      cuboid({ size: [p.legSize, p.legSize, t], center: [tx, ty, p.height - t / 2] }),
    )
  })
  const end = (c: Vec3) => cuboid({ size: [p.braceSize, p.braceSize, p.braceSize], center: c })
  const braces = clockStandBraces(p).map((b) => hulls.hull(end(b.from), end(b.to)))
  return union3(top, ...legs, ...braces)
}

export function createClockStandPrint(p: ClockStandParameters): JscadGeometry {
  return transforms.translate([0, 0, p.height], transforms.rotateX(Math.PI, createClockStand(p)))
}

export function createClockStandAssembly(p: ClockStandParameters, print = false): AssemblyPart[] {
  return [{ id: 'alarm-clock-stand', color: '#c9b79c', geometry: print ? createClockStandPrint(p) : createClockStand(p) }]
}
