import { describe, expect, it } from 'vitest'
import {
  lpWallShelfParameters,
  ofudaWallShelfParameters,
  fitsWallShelfBed,
  validateWallShelf,
  WALL_SHELF_PRESETS,
  wallShelfDimensions,
  wallShelfPrintSize,
  type WallShelfParameters,
} from './model'

const ofuda = ofudaWallShelfParameters
const lp = lpWallShelfParameters
const errors = (p: WallShelfParameters) => validateWallShelf(p).filter((m) => m.level === 'error')
const warnings = (p: WallShelfParameters) => validateWallShelf(p).filter((m) => m.level === 'warning')

describe('wall shelf', () => {
  it('derives the ofuda dimensions', () => {
    const d = wallShelfDimensions(ofuda)
    expect(d.legWidthAtShelf).toBeCloseTo(8 * Math.SQRT2)
    expect(d.legHeightAtWall).toBeCloseTo(8 * Math.SQRT2)
    expect(d.totalHeight).toBeCloseTo(72)
    expect(d.lipOverhang).toBe(0)
    expect(d.legAngleDeg).toBeCloseTo(45)
  })
  it('derives the LP dimensions', () => {
    const d = wallShelfDimensions(lp)
    expect(d.lipOverhang).toBeCloseTo(10)
    expect(d.totalHeight).toBeCloseTo(34) // 10 + 5 + 19
    expect(d.innerDepth).toBe(19)
    expect(wallShelfPrintSize(lp)).toEqual([250, expect.closeTo(34), expect.closeTo(32)])
  })
  it('accepts both presets without messages', () => {
    expect(validateWallShelf(ofuda)).toEqual([])
    expect(validateWallShelf(lp)).toEqual([])
    expect(WALL_SHELF_PRESETS.map((x) => x.id)).toEqual(['ofuda', 'lp'])
    expect(WALL_SHELF_PRESETS.map((x) => x.label)).toEqual(['お札', 'LP'])
  })
  it('rejects invalid inputs', () => {
    const cases: WallShelfParameters[] = [
      { ...ofuda, shelfWidth: NaN },
      { ...ofuda, shelfThickness: 2 },
      { ...lp, legReach: 20 }, // > shelfDepth - lipThickness (19)
      { ...lp, legSize: 20, legReach: 19, legDrop: 19 }, // legReach - w_y < 2
      { ...ofuda, legSpacing: 150 }, // 150 + 8 > 150
      { ...ofuda, tabSpacing: 140 }, // 140 + 20 > 150
      { ...ofuda, legReach: 20, legDrop: 20 }, // tabs overlap legs in x and 12 >= 20 - 11.3
      { ...ofuda, holeDiameter: 8, tabWidth: 10 },
      { ...ofuda, holeDiameter: 8, tabHeight: 10 },
      { ...lp, shelfDepth: 10, legReach: 10 }, // innerDepth 7 < 8 with a lip
    ]
    for (const p of cases) expect(errors(p).length).toBeGreaterThan(0)
  })
  it('allows short tabs between legs when they do not overlap in x', () => {
    expect(errors(lp)).toEqual([]) // tabs 70..90, legs 106..114, tabHeight 12 > legDrop - w_z
  })
  it('warns about overhangs in the print orientation', () => {
    expect(warnings({ ...ofuda, legReach: 40 }).length).toBe(1) // legDrop 67 > legReach 40
    expect(warnings({ ...lp, lipAngle: 30 }).length).toBe(1)
    expect(warnings({ ...ofuda, lipAngle: 0 })).toEqual([]) // no lip, angle irrelevant
  })
  it('checks the print size against the bed with the footprint on the bed and z as height', () => {
    expect(fitsWallShelfBed([320, 100, 300])).toBe(true)
    expect(fitsWallShelfBed([320, 100, 330])).toBe(false)
    expect(fitsWallShelfBed([331, 10, 10])).toBe(false)
  })
})
