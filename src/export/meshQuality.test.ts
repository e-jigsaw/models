import stlSerializer from '@jscad/stl-serializer'
import { measurements, transforms } from '@jscad/modeling'
import { describe, expect, it } from 'vitest'
import { createClockStandAssembly, createClockStandPrint, defaultClockStandParameters } from '../alarmClockStand/model'
import { createBlankPanel, defaultBlankPanelParameters } from '../eurorackPanel/model'
import { defaultClipParameters } from '../clip/parameters'
import { createMonitorClip } from '../clip/model'
import { deriveDimensions } from '../domain/derive'
import { defaultParameters } from '../domain/parameters'
import { createDryerMountAssembly, createDryerMountBlockPrint, createPinCoupon, defaultDryerMountParameters } from '../dryerMount/model'
import { createBeam, createLeg } from '../geometry/model'
import { stlMeshDefects, threeMfMeshDefects, type MeshDefects } from '../geometry/meshCheck'
import type { JscadGeometry } from '../geometry/types'
import { createKeycap3mfAssembly, createKeycapAssembly } from '../keycap/model'
import { defaultKeycapParameters, type CherryRow } from '../keycap/parameters'
import { validateKeycap } from '../keycap/validate'
import { deriveMicrophoneStand } from '../microphone/derive'
import { createMicrophoneAssembly, createMicrophoneBase, createMicrophoneHolder, createMicrophoneMast } from '../microphone/model'
import { defaultMicrophoneStandParameters } from '../microphone/parameters'
import { createTesterAssembly, createTesterPrint, defaultTesterParameters } from '../switchTester/model'
import { createWallShelfAssembly, createWallShelfPrint, lpWallShelfParameters, ofudaWallShelfParameters } from '../wallShelf/model'
import { createRetentionPinPrint, serializeBambuAssembly3mf, serializeMicrophoneAssembly3mf, serializeSeparateParts3mf, serializeStandAssembly3mf } from './download'

// Mirrors download.ts moveToOrigin, which downloadKeycapPart applies before export.
function atOrigin(geometry: JscadGeometry): JscadGeometry {
  const [minimum] = measurements.measureBoundingBox(geometry)
  return transforms.translate([-minimum[0], -minimum[1], -minimum[2]], geometry) as JscadGeometry
}

const KEYCAP_ROWS: CherryRow[] = [1, 2, 3, 4]
const WALL_SHELF_PARAMETERS = [ofudaWallShelfParameters, lpWallShelfParameters, { ...lpWallShelfParameters, lipAngle: 0 }]

const CLEAN: Omit<MeshDefects, 'triangles'> = { openEdges: 0, overSharedEdges: 0, degenerateTriangles: 0 }

function expectClean(defects: MeshDefects) {
  expect(defects.triangles).toBeGreaterThan(0)
  const { triangles: _triangles, ...rest } = defects
  expect(rest).toEqual(CLEAN)
}

function expectStlClean(geometry: JscadGeometry) {
  expectClean(stlMeshDefects(stlSerializer.serialize({ binary: true }, geometry) as ArrayBuffer[]))
}

const standSettings = {
  default: defaultParameters,
  lcxl3: { ...defaultParameters, angle: 30, slopeLength: 210, standWidth: 220 },
  octatrackMk2: { ...defaultParameters, angle: 30, slopeLength: 180, standWidth: 280, frontBeamChamber: '1:0', rearBeamChamber: '2:0' },
  hapax: { ...defaultParameters, angle: 30, slopeLength: 200, standWidth: 290, frontBeamChamber: '2:0', rearBeamChamber: '3:0' },
}

describe('printable meshes are closed manifolds (STL)', () => {
  for (const [name, parameters] of Object.entries(standSettings)) {
    const d = deriveDimensions(parameters)
    it(`instrument stand ${name}`, () => {
      expectStlClean(createLeg(d))
      expectStlClean(createBeam(d, d.frontBeamChamber))
      expectStlClean(createBeam(d, d.rearBeamChamber))
      expectStlClean(createRetentionPinPrint(d, d.frontBeamChamber))
      expectStlClean(createRetentionPinPrint(d, d.rearBeamChamber))
    })
  }

  it('videomic stand', () => {
    const d = deriveMicrophoneStand(defaultMicrophoneStandParameters)
    expectStlClean(createMicrophoneBase(d))
    expectStlClean(createMicrophoneMast(d))
    expectStlClean(createMicrophoneHolder(d))
    for (const part of createMicrophoneAssembly(d).filter((p) => p.printable !== false)) expectStlClean(part.geometry)
  })

  it('monitor clip', () => expectStlClean(createMonitorClip(defaultClipParameters)))
  it('switch tester', () => expectStlClean(createTesterPrint(defaultTesterParameters)))
  it('eurorack blank panel', () => expectStlClean(createBlankPanel(defaultBlankPanelParameters)))
  it('alarm clock stand', () => expectStlClean(createClockStandPrint(defaultClockStandParameters)))
  it('wall shelf', () => {
    for (const p of WALL_SHELF_PARAMETERS) expectStlClean(createWallShelfPrint(p))
  })
  it('dryer mount blocks and pin coupon', () => {
    // backThickness 5 leaves no front recess.
    for (const backThickness of [6, 8, 5]) expectStlClean(createDryerMountBlockPrint({ ...defaultDryerMountParameters, backThickness }))
    expectStlClean(createPinCoupon(defaultDryerMountParameters))
  })
  for (const row of KEYCAP_ROWS) {
    it(`keycap parts row ${row}`, () => {
      const parameters = { ...defaultKeycapParameters, row }
      for (const part of createKeycap3mfAssembly(parameters)) expectStlClean(part.geometry)
      // The STL buttons export these (keycap-body, top-accent) after moveToOrigin.
      for (const part of createKeycapAssembly(parameters)) expectStlClean(atOrigin(part.geometry))
    })
  }
})

describe('keycap meshes across valid parameters', () => {
  // The UI range is 0.4..1.2; validateKeycap decides which values are exportable.
  const inlayDepths = [0.4, 0.5, 0.7, 0.9, 1, 1.1, 1.2]
  for (const row of KEYCAP_ROWS) {
    for (const inlayDepth of inlayDepths) {
      const parameters = { ...defaultKeycapParameters, row, inlayDepth }
      if (validateKeycap(parameters).some((message) => message.level === 'error')) continue
      it(`row ${row} inlayDepth ${inlayDepth}`, () => {
        for (const part of createKeycapAssembly(parameters)) expectStlClean(atOrigin(part.geometry))
        const objects = threeMfMeshDefects(serializeBambuAssembly3mf(createKeycap3mfAssembly(parameters), 'keycap'))
        expect(objects.length).toBeGreaterThan(0)
        for (const defects of objects) expectClean(defects)
      })
    }
  }
})

describe('3MF objects are closed manifolds', () => {
  for (const [name, parameters] of Object.entries(standSettings)) {
    it(`instrument stand ${name}`, () => {
      const objects = threeMfMeshDefects(serializeStandAssembly3mf(deriveDimensions(parameters)))
      expect(objects).toHaveLength(12)
      for (const defects of objects) expectClean(defects)
    })
  }

  for (const row of KEYCAP_ROWS) {
    it(`keycap row ${row}`, () => {
      const objects = threeMfMeshDefects(serializeBambuAssembly3mf(createKeycap3mfAssembly({ ...defaultKeycapParameters, row }), 'keycap'))
      expect(objects.length).toBeGreaterThan(0)
      for (const defects of objects) expectClean(defects)
    })
  }

  it('videomic stand', () => {
    const d = deriveMicrophoneStand(defaultMicrophoneStandParameters)
    const printable = createMicrophoneAssembly(d).filter((part) => part.printable !== false)
    const objects = threeMfMeshDefects(serializeMicrophoneAssembly3mf(d))
    expect(objects).toHaveLength(printable.length)
    for (const defects of objects) expectClean(defects)
  })

  it('switch tester', () => {
    const objects = threeMfMeshDefects(serializeBambuAssembly3mf(createTesterAssembly(defaultTesterParameters, true), 'tester'))
    expect(objects.length).toBeGreaterThan(0)
    for (const defects of objects) expectClean(defects)
  })

  it('alarm clock stand', () => {
    const objects = threeMfMeshDefects(serializeBambuAssembly3mf(createClockStandAssembly(defaultClockStandParameters, true), 'alarm-clock-stand'))
    expect(objects.length).toBeGreaterThan(0)
    for (const defects of objects) expectClean(defects)
  })

  it('dryer mount', () => {
    const objects = threeMfMeshDefects(serializeSeparateParts3mf(createDryerMountAssembly(defaultDryerMountParameters, true)))
    expect(objects).toHaveLength(2)
    for (const defects of objects) expectClean(defects)
  })

  it('wall shelf', () => {
    for (const p of WALL_SHELF_PARAMETERS) {
      const objects = threeMfMeshDefects(serializeBambuAssembly3mf(createWallShelfAssembly(p, true), 'wall-shelf'))
      expect(objects.length).toBeGreaterThan(0)
      for (const defects of objects) expectClean(defects)
    }
  })
})
