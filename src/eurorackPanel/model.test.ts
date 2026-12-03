import { measurements, primitives } from '@jscad/modeling'
import stlSerializer from '@jscad/stl-serializer'
import { intersect3 } from '../geometry/csg'
import { describe, expect, it } from 'vitest'
import {
  blankPanelFilename, blankPanelHoles, blankPanelWidth, createBlankPanel,
  createBlankPanelAssembly, defaultBlankPanelParameters as defaults, validateBlankPanel,
} from './model'

const { measureBoundingBox, measureVolume } = measurements
const allHp = Array.from({ length: 42 }, (_, i) => i + 1)
const solidAt = (hp: number, x: number, y: number) => measureVolume(intersect3(
  createBlankPanel({ hp, thickness: 2 }),
  primitives.cuboid({ size: [0.02, 0.02, 4], center: [x, y, 1] }),
)) > 0

describe('eurorack blank panel', () => {
  it.each([
    [1, 5], [2, 9.8], [4, 20], [6, 30], [8, 40.3], [10, 50.5], [12, 60.6], [14, 70.8],
    [16, 80.9], [18, 91.3], [20, 101.3], [21, 106.3], [22, 111.4], [28, 141.9], [42, 213],
    [3, 14.9], [5, 25.1],
  ])('uses the specified width for %i HP', (hp, width) => {
    expect(blankPanelWidth(hp)).toBe(width)
  })

  it.each([
    [1, [2.5], 3.2], [2, [7.5], 3.2], [3, [7.5], 5.2], [10, [7.5], 5.2],
    [11, [7.5, 48.14], 5.2], [42, [7.5, 205.62], 5.2],
  ])('places the holes for %i HP', (hp, xs, width) => {
    const holes = blankPanelHoles(hp)
    expect(holes).toHaveLength(xs.length * 2)
    for (const x of xs) for (const y of [3, 125.5]) {
      const hole = holes.find((h) => Math.abs(h.x - x) < 1e-6 && h.y === y)
      expect(hole).toMatchObject({ width, height: 3.2 })
      // Center and both ends are open; just outside each end is solid.
      expect(solidAt(hp, x, y)).toBe(false)
      for (const side of [-1, 1]) {
        expect(solidAt(hp, x + side * (width / 2 - 0.1), y)).toBe(false)
        expect(solidAt(hp, x + side * (width / 2 + 0.1), y)).toBe(true)
        expect(solidAt(hp, x, y + side * 1.5)).toBe(false)
        expect(solidAt(hp, x, y + side * 1.7)).toBe(true)
      }
      // Corners of the hole's bounding box stay solid, so the ends are round.
      expect(solidAt(hp, x + width / 2 - 0.1, y + 1.5)).toBe(true)
    }
  })

  it('keeps every hole enclosed and separate for all HP values', () => {
    for (const hp of allHp) {
      const holes = blankPanelHoles(hp)
      for (const hole of holes) {
        expect(hole.x - hole.width / 2).toBeGreaterThanOrEqual(0.7 - 1e-6)
        expect(blankPanelWidth(hp) - hole.x - hole.width / 2).toBeGreaterThanOrEqual(0.7 - 1e-6)
      }
      const xs = [...new Set(holes.map((h) => h.x))]
      if (xs.length === 2) expect(xs[1] - xs[0]).toBeGreaterThan(5.2)
      expect(validateBlankPanel({ hp, thickness: 2 })).toEqual([])
    }
  })

  it.each([1, 4, 42])('exports %i HP from the origin with its thickness', (hp) => {
    const [min, max] = measureBoundingBox(createBlankPanel({ hp, thickness: 3.2 }))
    min.forEach((value) => expect(value).toBeCloseTo(0))
    expect(max[0]).toBeCloseTo(blankPanelWidth(hp))
    expect(max[1]).toBeCloseTo(128.5)
    expect(max[2]).toBeCloseTo(3.2)
  })

  it('centers only the preview geometry', () => {
    const [min, max] = measureBoundingBox(createBlankPanelAssembly(defaults)[0].geometry)
    expect(min[0]).toBeCloseTo(-10)
    expect(max[0]).toBeCloseTo(10)
    expect(min[1]).toBeCloseTo(-64.25)
    expect(min[2]).toBeCloseTo(0)
    expect(measureBoundingBox(createBlankPanel(defaults))[0][0]).toBeCloseTo(0)
  })

  it('accepts the limits and every 0.1 mm step between them', () => {
    for (let tenths = 15; tenths <= 40; tenths += 1) {
      expect(validateBlankPanel({ hp: 4, thickness: tenths / 10 })).toEqual([])
      expect(validateBlankPanel({ hp: 4, thickness: tenths * 0.1 })).toEqual([])
    }
  })

  it.each([
    { hp: 0 }, { hp: 43 }, { hp: 4.5 }, { hp: NaN }, { hp: Infinity },
    { thickness: 1.4 }, { thickness: 4.1 }, { thickness: 2.25 }, { thickness: NaN },
  ])('rejects %o', (override) => {
    const parameters = { ...defaults, ...override }
    expect(validateBlankPanel(parameters).some((m) => m.level === 'error')).toBe(true)
    expect(() => createBlankPanel(parameters)).toThrow()
  })

  it('names and serializes the STL', () => {
    expect(defaults).toEqual({ hp: 4, thickness: 2 })
    expect(blankPanelFilename(defaults)).toBe('eurorack-blank-4hp-2.0mm.stl')
    const chunks = stlSerializer.serialize({ binary: true }, createBlankPanel(defaults)) as ArrayBuffer[]
    expect(chunks.reduce((total, chunk) => total + chunk.byteLength, 0)).toBeGreaterThan(1_000)
  })
})
