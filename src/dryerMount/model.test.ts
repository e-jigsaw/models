import { booleans, measurements, primitives } from '@jscad/modeling'
import { beforeAll, describe, expect, it } from 'vitest'
import { initCsg, intersect3 } from '../geometry/csg'
import type { JscadGeometry } from '../geometry/types'
import {
  createDryerMountAssembly,
  createDryerMountBlock,
  createPinCoupon,
  defaultDryerMountParameters,
  dryerMountDimensions,
  dryerMountPrintSize,
  validateDryerMount,
  type DryerMountParameters,
} from './model'

const d0 = defaultDryerMountParameters
const errors = (p: DryerMountParameters) => validateDryerMount(p).filter((m) => m.level === 'error')
const { measureBoundingBox, measureVolume } = measurements

// A 0.1 mm probe cube: solid ~ 0.001 mm³, empty 0.
const solid = (g: JscadGeometry, x: number, y: number, z: number) =>
  measureVolume(booleans.intersect(g, primitives.cuboid({ size: [0.1, 0.1, 0.1], center: [x, y, z] }))) > 0.0005

describe('dryer mount', () => {
  it('derives the default dimensions', () => {
    const d = dryerMountDimensions(d0)
    expect([d.innerRadius, d.outerRadius]).toEqual([40, 46])
    expect(d.centerY).toBe(43)
    expect(d.bottom).toBeCloseTo(-77.942, 2)
    expect(d.totalHeight).toBeCloseTo(195.942, 2)
    expect(d.hookReach).toBeCloseTo(75.527, 2)
    expect(d.entryDiameter).toBe(14)
    expect(d.entryZ).toEqual([65, 94])
    expect(d.pinZ).toEqual([77, 106])
    expect(d.lift).toBeCloseTo(14.716, 2)
    expect(d.dryerReach).toBe(82)
  })
  it('prints two blocks side by side, 10 mm apart', () => {
    expect(dryerMountPrintSize(d0)).toEqual([54, expect.closeTo(195.942, 2), expect.closeTo(75.527, 2)])
  })
  it('accepts the defaults', () => expect(validateDryerMount(d0)).toEqual([]))
  it('scales the keyhole with the pin head', () => {
    const d = dryerMountDimensions({ ...d0, pinHeadDiameter: 10 })
    expect([d.entryDiameter, d.drop]).toEqual([12, 10])
  })
  it.each([
    ['NaN', { headDiameter: NaN }, 'ヘッドの直径'],
    ['out of range', { backThickness: 1 }, '背の厚さ'],
    ['handle hits the blocks', { handleDiameter: 49 }, 'ハンドル'],
    ['block past the head end', { blockGap: 54 }, 'ヘッドの端'],
    ['off-centre handle', { handleOffset: 5 }, 'ヘッドの端'],
    ['negative offset too', { handleOffset: -5 }, 'ヘッドの端'],
    ['pin in the path of the head', { backRise: 100 }, '通り道'],
    ['keyholes overlap', { pinSpacing: 27 }, '画鋲の縦の間隔'],
    ['thin walls beside the entry hole', { blockWidth: 19 }, 'ブロックの幅'],
    ['slot lets the head through', { slotWidth: 10 }, '溝の幅'],
  ])('rejects %s', (_name, patch, text) => {
    expect(errors({ ...d0, ...patch }).some((m) => m.message.includes(text))).toBe(true)
  })
})

describe('dryer mount geometry', () => {
  let b: JscadGeometry
  beforeAll(async () => {
    await initCsg()
    b = createDryerMountBlock(d0)
  })

  it('has the block envelope', () => {
    const [min, max] = measureBoundingBox(b)
    expect(min).toEqual([expect.closeTo(-11), expect.closeTo(0), expect.closeTo(-77.942, 1)])
    expect(max).toEqual([expect.closeTo(11), expect.closeTo(75.527, 1), expect.closeTo(118)])
  })
  it('cradles the head and stops at 45°', () => {
    expect(solid(b, 0, 43, -43)).toBe(true)
    expect(solid(b, 0, 43, -39)).toBe(false)
    expect(solid(b, 0, 72.7, -31.2)).toBe(true)
    expect(solid(b, 0, 75.9, -27.6)).toBe(false)
  })
  it('cuts each keyhole as a plain hole and slot, the same through the whole back', () => {
    for (const seat of [77, 106]) {
      for (const y of [0.2, 1.5, 2.8]) {
        expect(solid(b, 6, y, seat - 12)).toBe(false) // entry hole
        expect(solid(b, 0, y, seat)).toBe(false) // slot
        expect(solid(b, 5, y, seat)).toBe(true) // back that holds the knob
      }
    }
  })
  it('seats the pins without touching the blocks', () => {
    const parts = createDryerMountAssembly(d0)
    const blocks = parts.filter((x) => x.printable !== false)
    for (const pin of parts.filter((x) => x.id.startsWith('pin-'))) {
      for (const block of blocks) expect(measureVolume(intersect3(pin.geometry, block.geometry))).toBeCloseTo(0)
    }
  })
  it.each([78, 74, 84])('holds a %s mm head without interference', (headDiameter) => {
    const p = { ...d0, headDiameter, backRise: 125 }
    const parts = createDryerMountAssembly(p)
    const dryer = parts.find((x) => x.id === 'dryer')!.geometry
    for (const block of parts.filter((x) => x.printable !== false)) {
      expect(measureVolume(intersect3(dryer, block.geometry))).toBeLessThan(5)
    }
  })
  it('exports only two blocks, back on the bed', () => {
    const parts = createDryerMountAssembly(d0, true)
    expect(parts.map((x) => x.id)).toEqual(['dryer-mount-left', 'dryer-mount-right'])
    const boxes = parts.map((x) => measureBoundingBox(x.geometry))
    for (const [min] of boxes) expect(min[2]).toBeCloseTo(0)
    expect(boxes[1][0][0] - boxes[0][1][0]).toBeCloseTo(10)
  })
  it('marks the dryer and pins as reference only', () => {
    const reference = createDryerMountAssembly(d0).filter((x) => x.printable === false)
    expect(reference.map((x) => x.id)).toEqual(['dryer', 'pin-1', 'pin-2', 'pin-3', 'pin-4'])
  })
  it('builds the coupon flat, skipping slots the head would slip through', () => {
    const size = (p: DryerMountParameters) => {
      const [min, max] = measureBoundingBox(createPinCoupon(p))
      expect(min[2]).toBeCloseTo(0)
      return [max[0] - min[0], max[1] - min[1], max[2]]
    }
    expect(size(d0)).toEqual([expect.closeTo(88), expect.closeTo(40), expect.closeTo(3)])
    expect(size({ ...d0, pinHeadDiameter: 10 })[0]).toBeCloseTo(66)
  })
  it('cuts one keyhole per slot width, entry hole down, with the width engraved below', () => {
    const coupon = createPinCoupon(d0)
    ;[5, 6, 7, 8].forEach((width, i) => {
      const x = -33 + i * 22
      expect(solid(coupon, x + 6, 16, 1.5)).toBe(false) // entry hole, 16 mm from the lower edge
      expect(solid(coupon, x + width / 2 - 0.2, 24, 1.5)).toBe(false) // inside the slot
      expect(solid(coupon, x + width / 2 + 0.2, 24, 1.5)).toBe(true) // plate beside the slot
      const below = (z: number) => measureVolume(intersect3(coupon, primitives.cuboid({ size: [20, 8, 0.2], center: [x, 4.5, z] })))
      expect(below(2.7)).toBeLessThan(31) // engraved: less than the full 20 × 8 × 0.2
      expect(below(2.2)).toBeCloseTo(32) // 0.6 mm deep, no deeper
    })
    // The diagonal of the "7" (cell centred on x = 11) leans right going up; mirrored or reordered digits do not.
    expect(solid(coupon, 11.714, 5.75, 2.7)).toBe(false) // on the stroke
    expect(solid(coupon, 10.286, 5.75, 2.7)).toBe(true) // its mirror position in the same cell
  })
  it('throws on invalid parameters', () => {
    expect(() => createDryerMountBlock({ ...d0, headDiameter: NaN })).toThrow('Invalid dryer mount dimensions')
    expect(() => createPinCoupon({ ...d0, headDiameter: NaN })).toThrow('Invalid dryer mount dimensions')
  })
})
