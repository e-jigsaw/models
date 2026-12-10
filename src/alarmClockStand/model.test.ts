import { booleans, measurements, primitives } from '@jscad/modeling'
import { describe, expect, it } from 'vitest'
import {
  clockStandBraces,
  clockStandFootprint,
  createClockStand,
  createClockStandPrint,
  defaultClockStandParameters as defaults,
  validateClockStand,
  type Vec3,
} from './model'

const { measureBoundingBox, measureVolume } = measurements
const model = createClockStand(defaults)

// Volume of the intersection with a 0.1 mm probe cube: solid ~ 0.001, empty 0.
const hit = (geometry: ReturnType<typeof createClockStand>, x: number, y: number, z: number) =>
  measureVolume(booleans.intersect(geometry, primitives.cuboid({ size: [0.1, 0.1, 0.1], center: [x, y, z] })))
const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

describe('alarm clock stand', () => {
  it('derives a 170x120 top and a 220x170 floor footprint', () => {
    expect(clockStandFootprint(defaults)).toEqual({ topWidth: 170, topDepth: 120, floorWidth: 220, floorDepth: 170 })
  })
  it('has the intended envelope in use orientation', () => {
    const [min, max] = measureBoundingBox(model)
    expect(max[0] - min[0]).toBeCloseTo(220)
    expect(max[1] - min[1]).toBeCloseTo(170)
    expect(min[2]).toBeCloseTo(0)
    expect(max[2]).toBeCloseTo(300)
  })
  it('keeps a solid 5 mm top and an open space under it', () => {
    expect(hit(model, 0, 0, 297.5)).toBeCloseTo(0.001)
    expect(hit(model, 0, 0, 294)).toBeCloseTo(0)
    expect(hit(model, 0, 0, 150)).toBeCloseTo(0)
  })
  it('follows the top thickness parameter for the plate and the brace top ends', () => {
    const thick = { ...defaults, topThickness: 8 }
    const m = createClockStand(thick)
    expect(hit(m, 0, 0, 292.5)).toBeCloseTo(0.001)
    expect(hit(m, 0, 0, 291.5)).toBeCloseTo(0)
    for (const b of clockStandBraces(thick)) expect(b.to[2]).toBeCloseTo(287)
    expect(hit(createClockStandPrint(thick), 0, 0, 7.5)).toBeCloseTo(0.001)
  })
  it('has splayed legs touching the floor at the outer corners', () => {
    for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) expect(hit(model, sx * 100, sy * 75, 0.5)).toBeCloseTo(0.001)
    expect(hit(model, 75, 50, 0.5)).toBeCloseTo(0)
  })
  it('puts one diagonal brace on each face in a clockwise pinwheel', () => {
    const braces = clockStandBraces(defaults)
    expect(braces).toHaveLength(4)
    braces.forEach((b, i) => {
      expect(b.fromCorner).toBe(i)
      expect(b.toCorner).toBe((i + 1) % 4)
      expect(b.from[2]).toBeCloseTo(10)
      expect(b.to[2]).toBeCloseTo(290)
    })
    // Clockwise seen from above: brace 0 runs along the -x face toward +y, brace 1 along the +y face toward +x.
    expect(braces[0].from[0]).toBeLessThan(0)
    expect(braces[0].from[1]).toBeLessThan(0)
    expect(braces[0].to[0]).toBeLessThan(0)
    expect(braces[0].to[1]).toBeGreaterThan(0)
    expect(braces[1].from[0]).toBeLessThan(0)
    expect(braces[1].from[1]).toBeGreaterThan(0)
    expect(braces[1].to[0]).toBeGreaterThan(0)
    expect(braces[1].to[1]).toBeGreaterThan(0)
    for (const b of braces) {
      const p = lerp3(b.from, b.to, 0.25)
      expect(hit(model, ...p)).toBeCloseTo(0.001)
      const alongX = Math.abs(b.to[0] - b.from[0]) > Math.abs(b.to[1] - b.from[1])
      const m: Vec3 = alongX ? [-p[0], p[1], p[2]] : [p[0], -p[1], p[2]]
      expect(hit(model, ...m)).toBeCloseTo(0)
    }
  })
  it('prints top-down on the bed within the A2L volume', () => {
    const print = createClockStandPrint(defaults)
    const [min, max] = measureBoundingBox(print)
    expect(min[2]).toBeCloseTo(0)
    expect(max[2]).toBeCloseTo(300)
    expect(hit(print, 0, 0, 2.5)).toBeCloseTo(0.001)
  })
  it('guards invalid inputs', () => {
    expect(validateClockStand(defaults)).toEqual([])
    for (const p of [
      { ...defaults, clockWidth: NaN },
      { ...defaults, height: 330 },
      { ...defaults, clockWidth: 260, splay: 60 },
      { ...defaults, braceSize: 24 },
      { ...defaults, topThickness: 2 },
      { ...defaults, topThickness: 16 },
      { ...defaults, height: 120, clockWidth: 250 },
      { ...defaults, clockWidth: 60, clockDepth: 40, margin: 0, legSize: 40, splay: 0, height: 100, braceSize: 20 },
    ]) {
      expect(validateClockStand(p).some((m) => m.level === 'error')).toBe(true)
      expect(() => createClockStand(p)).toThrow()
    }
  })
})
