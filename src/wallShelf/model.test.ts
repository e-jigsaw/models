import { booleans, measurements, primitives } from '@jscad/modeling'
import { describe, expect, it } from 'vitest'
import {
  createWallShelf,
  createWallShelfDisplay,
  createWallShelfPrint,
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
const { measureBoundingBox, measureVolume } = measurements

// Volume of the intersection with a 0.1 mm probe cube: solid ~ 0.001, empty 0.
const hit = (geometry: ReturnType<typeof createWallShelf>, x: number, y: number, z: number) =>
  measureVolume(booleans.intersect(geometry, primitives.cuboid({ size: [0.1, 0.1, 0.1], center: [x, y, z] })))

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
  it('rejects legs that block access to the mounting holes', () => {
    const blocked = { ...ofuda, shelfWidth: 160, tabSpacing: 140 }
    expect(errors(blocked).some((m) => m.message.includes('取り付け穴の前'))).toBe(true)
    expect(validateWallShelf(ofuda)).toEqual([])
    expect(validateWallShelf(lp)).toEqual([])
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

describe('wall shelf geometry', () => {
  const o = createWallShelf(ofuda), l = createWallShelf(lp)
  it('has the ofuda envelope with the wall face at y = 0', () => {
    const [min, max] = measureBoundingBox(o)
    expect([min[0], max[0]]).toEqual([expect.closeTo(-75), expect.closeTo(75)])
    expect(min[1]).toBeCloseTo(0); expect(max[1]).toBeCloseTo(100)
    expect(min[2]).toBeCloseTo(-72); expect(max[2]).toBeCloseTo(0)
  })
  it('places the legs by their outer edges', () => {
    expect(hit(o, 70, 66.7, -5.2)).toBeCloseTo(0.001)   // just behind the front edge at the shelf
    expect(hit(o, 70, 67.3, -5.2)).toBeCloseTo(0)
    expect(hit(o, 70, 0.05, -71.5)).toBeCloseTo(0.001)  // cut face on the wall plane
    expect(hit(o, 70, 30.67, -35.67)).toBeCloseTo(0.001) // leg axis midpoint
    expect(hit(o, 0, 30.67, -35.67)).toBeCloseTo(0)
  })
  it('keeps the leg edges for a non-45° leg', () => {
    const p = { ...ofuda, legReach: 80, legDrop: 50 }
    const m = createWallShelf(p)
    expect(measureBoundingBox(m)[0][2]).toBeCloseTo(-55)
    expect(hit(m, 70, 79.4, -5.2)).toBeCloseTo(0.001)  // front edge at z = -5.2 is y = 79.68
    expect(hit(m, 70, 80.0, -5.2)).toBeCloseTo(0)
  })
  it('keeps a shallow leg near the front inside the shelf depth', () => {
    const p = { ...ofuda, legReach: 97, legDrop: 15, tabSpacing: 60 }
    expect(validateWallShelf(p)).toEqual([])
    const [min, max] = measureBoundingBox(createWallShelf(p))
    expect(max[1]).toBeCloseTo(100)
    expect(min[2]).toBeCloseTo(-20)
  })
  it('drills a through hole in each tab', () => {
    expect(hit(o, 60, 2, -11)).toBeCloseTo(0)
    expect(hit(o, 60 + 3.5, 2, -11)).toBeCloseTo(0.001)
    expect(hit(o, 60, 2, -16.5)).toBeCloseTo(0.001)
  })
  it('adds a 45° flared lip on the LP preset', () => {
    const [min, max] = measureBoundingBox(l)
    expect(max[1]).toBeCloseTo(32); expect(max[2]).toBeCloseTo(10); expect(min[2]).toBeCloseTo(-24); expect(min[1]).toBeCloseTo(0)
    expect(hit(l, 0, 30, 9.5)).toBeCloseTo(0.001)
    expect(hit(l, 0, 20.5, 9.5)).toBeCloseTo(0)
    expect(hit(l, 0, 20.5, 0.3)).toBeCloseTo(0.001)
  })
  it('keeps a vertical lip inside the shelf depth at 0°', () => {
    const m = createWallShelf({ ...lp, lipAngle: 0 })
    expect(measureBoundingBox(m)[1][1]).toBeCloseTo(22)
    expect(hit(m, 0, 20.5, 9.5)).toBeCloseTo(0.001)
  })
  it('prints wall-face down and displays floor-up', () => {
    for (const p of [ofuda, lp]) {
      const [min, max] = measureBoundingBox(createWallShelfPrint(p))
      expect(min[2]).toBeCloseTo(0)
      expect(max[2]).toBeCloseTo(wallShelfPrintSize(p)[2])
      expect(measureBoundingBox(createWallShelfDisplay(p))[0][2]).toBeCloseTo(0)
    }
  })
  it('throws on invalid parameters', () => {
    expect(() => createWallShelf({ ...ofuda, shelfWidth: NaN })).toThrow()
  })
})
