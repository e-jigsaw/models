import { describe, expect, it } from 'vitest'
import {
  defaultDryerMountParameters,
  dryerMountDimensions,
  dryerMountPrintSize,
  validateDryerMount,
  type DryerMountParameters,
} from './model'

const d0 = defaultDryerMountParameters
const errors = (p: DryerMountParameters) => validateDryerMount(p).filter((m) => m.level === 'error')

describe('dryer mount', () => {
  it('derives the default dimensions', () => {
    const d = dryerMountDimensions(d0)
    expect([d.innerRadius, d.outerRadius]).toEqual([40, 46])
    expect(d.bottom).toBeCloseTo(-79.674, 2)
    expect(d.totalHeight).toBeCloseTo(197.674, 2)
    expect(d.hookReach).toBeCloseTo(78.527, 2)
    expect(d.entryDiameter).toBe(14)
    expect(d.entryZ).toEqual([65, 94])
    expect(d.pinZ).toEqual([77, 106])
    expect(d.lift).toBeCloseTo(14.716, 2)
    expect(d.frontRecess).toBe(1)
    expect(d.dryerReach).toBe(85)
  })
  it('prints two blocks side by side, 10 mm apart', () => {
    expect(dryerMountPrintSize(d0)).toEqual([54, expect.closeTo(197.674, 2), expect.closeTo(78.527, 2)])
  })
  it('accepts the defaults', () => expect(validateDryerMount(d0)).toEqual([]))
  it('scales the keyhole with the pin head', () => {
    const d = dryerMountDimensions({ ...d0, pinHeadDiameter: 10 })
    expect([d.entryDiameter, d.drop]).toEqual([12, 10])
  })
  it.each([
    ['NaN', { headDiameter: NaN }, 'ヘッドの直径'],
    ['out of range', { backThickness: 4 }, '背の厚さ'],
    ['handle hits the blocks', { handleDiameter: 49 }, 'ハンドル'],
    ['block past the head end', { blockGap: 54 }, 'ヘッドの端'],
    ['off-centre handle', { handleOffset: 5 }, 'ヘッドの端'],
    ['negative offset too', { handleOffset: -5 }, 'ヘッドの端'],
    ['pin in the path of the head', { backRise: 100 }, '通り道'],
    ['keyholes overlap', { pinSpacing: 27 }, '画鋲の縦の間隔'],
    ['thin walls beside the entry hole', { blockWidth: 19 }, 'ブロックの幅'],
    ['slot lets the head through', { slotWidth: 10 }, '溝の幅'],
    ['web does not fit in the back', { recessDepth: 5 }, '背の厚さ'],
  ])('rejects %s', (_name, patch, text) => {
    expect(errors({ ...d0, ...patch }).some((m) => m.message.includes(text))).toBe(true)
  })
})
