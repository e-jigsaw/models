import { measurements, primitives } from '@jscad/modeling'
import stlSerializer from '@jscad/stl-serializer'
import { strFromU8, unzipSync } from 'fflate'
import { intersect3 } from '../geometry/csg'
import { describe, expect, it } from 'vitest'
import { deriveDimensions } from '../domain/derive'
import { defaultParameters } from '../domain/parameters'
import { createAssembly, createBeam, createLeg, retentionHoleYPositions, retentionPinDimensions } from '../geometry/model'
import { createClockStandAssembly, defaultClockStandParameters } from '../alarmClockStand/model'
import { createWallShelfAssembly, lpWallShelfParameters } from '../wallShelf/model'
import { defaultDryerMountParameters } from '../dryerMount/model'
import { createKeycap3mfAssembly } from '../keycap/model'
import { defaultKeycapParameters } from '../keycap/parameters'
import { createRetentionPinPrint, serializeBambuAssembly3mf, serializeDryerMount3mf, serializeStandAssembly3mf } from './download'

describe('model serialization', () => {
  const dimensions = deriveDimensions(defaultParameters)

  it('serializes a leg as binary STL', () => {
    const parts = stlSerializer.serialize({ binary: true }, createLeg(dimensions))
    const size = parts.reduce((total: number, part: ArrayBuffer) => total + part.byteLength, 0)
    expect(size).toBeGreaterThan(1_000)
  })

  it('serializes the twelve-part assembly as 3MF', () => {
    const assembly = createAssembly(dimensions)
    expect(assembly).toHaveLength(12)
    const [data] = serializeStandAssembly3mf(dimensions)
    const model = strFromU8(unzipSync(new Uint8Array(data as ArrayBuffer))['3D/3dmodel.model'])
    expect((model.match(/<item objectid=/g) ?? [])).toHaveLength(12)
    expect(model).not.toContain('<components>')
    expect(model).toContain('name="left-leg"')
    expect(model).toContain('name="rear-pin-4"')
  })

  it('serializes the keycap as one Bambu object with two colored parts', () => {
    const keycapParts = createKeycap3mfAssembly(defaultKeycapParameters)
    const [data] = serializeBambuAssembly3mf(keycapParts, 'cherry-r1-keycap')
    const archive = unzipSync(new Uint8Array(data as ArrayBuffer))
    const model = strFromU8(archive['3D/3dmodel.model'])

    expect(model).toContain('xmlns:m="http://schemas.microsoft.com/3dmanufacturing/material/2015/02"')
    expect(model).toContain('<m:colorgroup id="1">')
    expect(model).toContain('<m:color color="#F1EADCFF"/>')
    expect(model).toContain('<m:color color="#4F7CFFFF"/>')
    expect((model.match(/<component objectid=/g) ?? [])).toHaveLength(3)
    expect(model).toContain('<item objectid="4"/>')
    expect(model).toContain('<object id="1" type="model" pid="1" pindex="0" name="keycap-body">')
    expect(model).toContain('<object id="2" type="model" pid="1" pindex="0" name="mx-stem">')
    expect(model).toContain('<object id="3" type="model" pid="1" pindex="1" name="top-accent">')
    expect(archive['Metadata/project_settings.config']).toBeUndefined()
    expect(archive['Metadata/model_settings.config']).toBeUndefined()
  })

  it('serializes the alarm clock stand as one Bambu object', () => {
    const [data] = serializeBambuAssembly3mf(createClockStandAssembly(defaultClockStandParameters, true), 'alarm-clock-stand')
    const model = strFromU8(unzipSync(new Uint8Array(data as ArrayBuffer))['3D/3dmodel.model'])
    expect(model).toContain('alarm-clock-stand')
    expect(model.match(/<item /g) ?? []).toHaveLength(1)
    expect(model).toContain('<m:color color="#C9B79CFF"/>')
  })

  it('serializes the wall shelf as one Bambu object', () => {
    const [data] = serializeBambuAssembly3mf(createWallShelfAssembly(lpWallShelfParameters, true), 'wall-shelf')
    const model = strFromU8(unzipSync(new Uint8Array(data as ArrayBuffer))['3D/3dmodel.model'])
    expect(model).toContain('wall-shelf')
    expect(model.match(/<item /g) ?? []).toHaveLength(1)
  })

  it('creates different beam profiles from the selected grid chambers', () => {
    const frontBeam = createBeam(dimensions, dimensions.frontBeamChamber)
    const rearBeam = createBeam(dimensions, dimensions.rearBeamChamber)
    const front = stlSerializer.serialize({ binary: true }, frontBeam)
    const rear = stlSerializer.serialize({ binary: true }, rearBeam)
    const frontSize = front.reduce((total: number, part: ArrayBuffer) => total + part.byteLength, 0)
    const rearSize = rear.reduce((total: number, part: ArrayBuffer) => total + part.byteLength, 0)
    expect(frontSize).toBeGreaterThan(1_000)
    expect(rearSize).toBeGreaterThan(1_000)
    expect(measurements.measureVolume(frontBeam)).not.toBe(measurements.measureVolume(rearBeam))
  })

  it('serializes the dryer mount as two separate blocks without references', () => {
    const [data] = serializeDryerMount3mf(defaultDryerMountParameters)
    const model = strFromU8(unzipSync(new Uint8Array(data as ArrayBuffer))['3D/3dmodel.model'])
    expect(model.match(/<item /g) ?? []).toHaveLength(2)
    expect(model).toContain('name="dryer-mount-left"')
    expect(model).toContain('name="dryer-mount-right"')
    expect(model).not.toContain('name="dryer"')
    expect(model).not.toContain('name="pin-1"')
  })

  it('places retention holes on both sides of each leg', () => {
    const positions = retentionHoleYPositions(dimensions)
    const halfStandWidth = dimensions.standWidth / 2
    const holeOffset = dimensions.retentionHoleDiameter / 2 + dimensions.fitClearance

    expect(positions).toEqual([
      -halfStandWidth - holeOffset,
      -halfStandWidth + dimensions.legThickness + holeOffset,
      halfStandWidth - dimensions.legThickness - holeOffset,
      halfStandWidth + holeOffset,
    ])
  })

  it('prints a retention pin head-down from the origin', () => {
    for (const chamber of [dimensions.frontBeamChamber, dimensions.rearBeamChamber]) {
      const pin = retentionPinDimensions(dimensions, chamber)
      const geometry = createRetentionPinPrint(dimensions, chamber)
      const [min, max] = measurements.measureBoundingBox(geometry)
      expect(min[0]).toBeCloseTo(0)
      expect(min[1]).toBeCloseTo(0)
      expect(min[2]).toBeCloseTo(0)
      expect(max[2]).toBeCloseTo(pin.headBottomZ + pin.headThickness - pin.shaftBottomZ)

      const slab = intersect3(
        geometry,
        cuboidSlab(min[0] - 1, max[0] + 1, min[1] - 1, max[1] + 1),
      )
      const [smin, smax] = measurements.measureBoundingBox(slab)
      expect(smax[0] - smin[0]).toBeGreaterThan(5.5)
      expect(smax[0] - smin[0]).toBeLessThan(6.5)
    }
  })
})

function cuboidSlab(x0: number, x1: number, y0: number, y1: number) {
  return primitives.cuboid({
    size: [x1 - x0, y1 - y0, 0.2],
    center: [(x0 + x1) / 2, (y0 + y1) / 2, 0.75],
  })
}
