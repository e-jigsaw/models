import { measurements, primitives } from '@jscad/modeling'
import { intersect3 } from '../geometry/csg'
import { describe, expect, it } from 'vitest'
import { deriveDimensions } from '../domain/derive'
import { defaultParameters } from '../domain/parameters'
import {
  createAssembly,
  createRetentionPin,
  retentionHoleYPositions,
  retentionPinDimensions,
} from './model'

const lcxl3 = deriveDimensions({ ...defaultParameters, angle: 30, slopeLength: 210, standWidth: 220 })
const defaults = deriveDimensions(defaultParameters)

function beamTop(d: typeof defaults, chamberId: string) {
  const profile = d.beamChamberProfiles.find((p) => p.id === chamberId)!
  return profile.bottom + (profile.minHeight + profile.maxHeight) / 2
}

describe('retentionPinDimensions', () => {
  it('derives defaults from the front beam profile', () => {
    const pin = retentionPinDimensions(defaults, defaults.frontBeamChamber)
    const profile = defaults.frontBeamProfile
    expect(pin.shaftDiameter).toBeCloseTo(2.9)
    expect(pin.headRadius).toBe(3)
    expect(pin.headThickness).toBe(1.5)
    expect(pin.flatOffset).toBeCloseTo(1.7)
    expect(pin.x).toBe(profile.centerX)
    expect(pin.shaftBottomZ).toBe(profile.bottom - 2)
  })

  it('places the head on the sloped beam top at the hole position', () => {
    for (const d of [defaults, lcxl3]) {
      for (const id of [d.frontBeamChamber, d.rearBeamChamber]) {
        const profile = d.beamChamberProfiles.find((p) => p.id === id)!
        const pin = retentionPinDimensions(d, id)
        const expected = profile.bottom
          + (profile.minHeight + profile.maxHeight) / 2
          + 3 * (profile.topRight - profile.topLeft) / profile.width
        expect(pin.headBottomZ).toBeCloseTo(expected)
      }
    }
  })

  it('matches the beam top exactly when the chamber top is flat', () => {
    const candidates = [defaults, lcxl3].flatMap((d) => d.availableBeamChambers.map((id) => ({ d, id })))
    const flat = candidates.find(({ d, id }) => {
      const p = d.beamChamberProfiles.find((c) => c.id === id)!
      return p.topLeft === p.topRight
    })
    expect(flat).toBeDefined()
    const { d, id } = flat!
    expect(retentionPinDimensions(d, id).headBottomZ).toBeCloseTo(beamTop(d, id))
  })
})

describe('retention pins in the assembly', () => {
  const pinIds = [1, 2, 3, 4].flatMap((n) => [`front-pin-${n}`, `rear-pin-${n}`])

  it('adds eight printable pins to the four base parts', () => {
    const parts = createAssembly(defaults)
    expect(parts).toHaveLength(12)
    for (const id of pinIds) {
      const part = parts.find((p) => p.id === id)
      expect(part, id).toBeDefined()
      expect(part!.printable).not.toBe(false)
    }
  })

  for (const [name, d] of [['default', defaults], ['LCXL3', lcxl3]] as const) {
    it(`does not interfere with legs or beams (${name})`, () => {
      const parts = createAssembly(d)
      const solids = parts.filter((p) => !p.id.includes('pin'))
      for (const id of pinIds) {
        const pin = parts.find((p) => p.id === id)!
        for (const solid of solids) {
          const overlap = intersect3(pin.geometry, solid.geometry)
          const volume = overlap.polygons.length === 0 ? 0 : measurements.measureVolume(overlap)
          expect(volume, `${id} x ${solid.id}`).toBeLessThan(0.01)
        }
      }
    })

    it(`centers every pin on its beam chamber x (${name})`, () => {
      const parts = createAssembly(d)
      for (const id of pinIds) {
        const chamber = id.startsWith('front') ? d.frontBeamChamber : d.rearBeamChamber
        const pin = parts.find((p) => p.id === id)!
        const [min, max] = measurements.measureBoundingBox(pin.geometry)
        expect((min[0] + max[0]) / 2, id).toBeCloseTo(retentionPinDimensions(d, chamber).x, 1)
      }
    })

    it(`seats every pin shaft in its hole (${name})`, () => {
      const parts = createAssembly(d)
      const holes = retentionHoleYPositions(d)
      for (const id of pinIds) {
        const chamber = id.startsWith('front') ? d.frontBeamChamber : d.rearBeamChamber
        const pinDims = retentionPinDimensions(d, chamber)
        const pin = parts.find((p) => p.id === id)!
        const beam = parts.find((p) => p.id === (id.startsWith('front') ? 'front-beam' : 'rear-beam'))!
        const y = holes[Number(id.slice(-1)) - 1]
        const [beamMin, beamMax] = measurements.measureBoundingBox(beam.geometry)
        const hole = primitives.cylinder({
          radius: d.retentionHoleDiameter / 2,
          height: beamMax[2] - beamMin[2],
          center: [pinDims.x, y, (beamMin[2] + beamMax[2]) / 2],
          segments: 32,
        })
        const inHole = intersect3(pin.geometry, hole)
        const holeVolume = inHole.polygons.length === 0 ? 0 : measurements.measureVolume(inHole)
        expect(holeVolume, id).toBeGreaterThan(0)
        const inBeam = intersect3(pin.geometry, beam.geometry)
        const beamVolume = inBeam.polygons.length === 0 ? 0 : measurements.measureVolume(inBeam)
        expect(beamVolume, id).toBeLessThan(0.01)
      }
    })

    it(`keeps heads inside the beam length and shafts through the beam (${name})`, () => {
      const parts = createAssembly(d)
      for (const id of pinIds) {
        const pin = parts.find((p) => p.id === id)!
        const beam = parts.find((p) => p.id === (id.startsWith('front') ? 'front-beam' : 'rear-beam'))!
        const [pinMin, pinMax] = measurements.measureBoundingBox(pin.geometry)
        const [beamMin] = measurements.measureBoundingBox(beam.geometry)
        expect(pinMin[1]).toBeGreaterThanOrEqual(-d.beamLength / 2)
        expect(pinMax[1]).toBeLessThanOrEqual(d.beamLength / 2)
        expect(pinMin[2]).toBeLessThan(beamMin[2])
      }
    })
  }

  it('places pins at hole positions with the flat toward the nearest leg', () => {
    const d = defaults
    const holes = retentionHoleYPositions(d)
    const pin = retentionPinDimensions(d, d.frontBeamChamber)
    const parts = createAssembly(d)
    holes.forEach((y, i) => {
      const geometry = parts.find((p) => p.id === `front-pin-${i + 1}`)!.geometry
      const [min, max] = measurements.measureBoundingBox(geometry)
      const legY = y < 0 ? -(d.standWidth - d.legThickness) / 2 : (d.standWidth - d.legThickness) / 2
      const nearestLegY = Math.abs(y - legY) < Math.abs(y + legY) ? legY : -legY
      const toward = Math.sign(nearestLegY - y)
      const flatY = toward > 0 ? max[1] : min[1]
      const otherY = toward > 0 ? min[1] : max[1]
      expect(flatY - y).toBeCloseTo(toward * pin.flatOffset, 1)
      expect(Math.abs(otherY - y)).toBeCloseTo(pin.headRadius, 1)
    })
  })

  it('createRetentionPin spans shaft bottom to head top', () => {
    const pin = retentionPinDimensions(defaults, defaults.frontBeamChamber)
    const [min, max] = measurements.measureBoundingBox(createRetentionPin(defaults, defaults.frontBeamChamber))
    expect(min[2]).toBeCloseTo(pin.shaftBottomZ)
    expect(max[2]).toBeCloseTo(pin.headBottomZ + pin.headThickness)
  })
})
