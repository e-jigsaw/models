import { booleans, geometries, measurements, primitives, transforms } from '@jscad/modeling'
import stlSerializer from '@jscad/stl-serializer'
import { describe, expect, it, vi } from 'vitest'
import { extrude3, intersect3, subtract3, union3 } from './csg'
import { stlMeshDefects } from './meshCheck'
import type { JscadGeometry } from './types'

const { cuboid, cylinder } = primitives

const VOLUME_DIGITS = 3

const BOX_SIZE = 10
const BOX_OFFSET = 5
const UNION_VOLUME = 1500
const OVERLAP_VOLUME = 500

const HEAD_RADIUS = 3
const HEAD_HEIGHT = 1.5
const HEAD_SEGMENTS = 48
const FLAT_OFFSET = 2.2
const FLAT_CUTTER_WIDTH = 4
const FLAT_CUTTER_DEPTH = 8
const FLAT_CUTTER_HEIGHT = 4
const SHAFT_RADIUS = 1.45
const SHAFT_LENGTH = 10
const SHAFT_CENTER_Z = 3
const SHAFT_SEGMENTS = 32

const ROTATED_CYLINDER_RADIUS = 4
const ROTATED_CYLINDER_HEIGHT = 6
const ROTATED_CYLINDER_SEGMENTS = 40
const ROTATED_CUBOID_SIDE = 3
const ROTATED_CUBOID_LENGTH = 10
const ROTATION_Z_DIVISOR = 7
const ROTATION_X_DIVISOR = 5
const HALF = 0.5

const SMALL_BOX_SIZE = 2
const FAR_OFFSET = 50

function toStl(geometry: JscadGeometry) {
  return stlSerializer.serialize({ binary: true }, geometry) as ArrayBuffer[]
}

function pinParts() {
  const headCenterZ = HEAD_HEIGHT * HALF
  const head = cylinder({ radius: HEAD_RADIUS, height: HEAD_HEIGHT, center: [0, 0, headCenterZ], segments: HEAD_SEGMENTS })
  const flatCutter = cuboid({
    size: [FLAT_CUTTER_WIDTH, FLAT_CUTTER_DEPTH, FLAT_CUTTER_HEIGHT],
    center: [FLAT_CUTTER_WIDTH * HALF + FLAT_OFFSET, 0, headCenterZ],
  })
  const shaft = cylinder({ radius: SHAFT_RADIUS, height: SHAFT_LENGTH, center: [0, 0, SHAFT_CENTER_Z], segments: SHAFT_SEGMENTS })
  return { head, flatCutter, shaft }
}

describe('csg helpers', () => {
  const a = cuboid({ size: [BOX_SIZE, BOX_SIZE, BOX_SIZE] })
  const b = cuboid({ size: [BOX_SIZE, BOX_SIZE, BOX_SIZE], center: [BOX_OFFSET, 0, 0] })

  it('computes union, difference and intersection volumes', () => {
    expect(measurements.measureVolume(union3(a, b))).toBeCloseTo(UNION_VOLUME, VOLUME_DIGITS)
    expect(measurements.measureVolume(subtract3(a, b))).toBeCloseTo(OVERLAP_VOLUME, VOLUME_DIGITS)
    expect(measurements.measureVolume(intersect3(a, b))).toBeCloseTo(OVERLAP_VOLUME, VOLUME_DIGITS)
  })

  it('produces a closed manifold mesh for a D-headed pin', () => {
    const { head, flatCutter, shaft } = pinParts()
    const pin = union3(subtract3(head, flatCutter), shaft)
    const defects = stlMeshDefects(toStl(pin))
    expect(defects.triangles).toBeGreaterThan(0)
    expect(defects.openEdges).toBe(0)
    expect(defects.overSharedEdges).toBe(0)
    expect(defects.degenerateTriangles).toBe(0)
  })

  it('detects the open edges that JSCAD booleans leave on the same pin', () => {
    const { head, flatCutter, shaft } = pinParts()
    const pin = booleans.union(booleans.subtract(head, flatCutter), shaft)
    expect(stlMeshDefects(toStl(pin)).openEdges).toBeGreaterThan(0)
  })

  it('handles rotated inputs without defects', () => {
    const rotatedCylinder = transforms.rotateZ(
      Math.PI / ROTATION_Z_DIVISOR,
      cylinder({ radius: ROTATED_CYLINDER_RADIUS, height: ROTATED_CYLINDER_HEIGHT, segments: ROTATED_CYLINDER_SEGMENTS }),
    )
    const rotatedCuboid = transforms.rotateX(
      Math.PI / ROTATION_X_DIVISOR,
      cuboid({ size: [ROTATED_CUBOID_SIDE, ROTATED_CUBOID_SIDE, ROTATED_CUBOID_LENGTH] }),
    )
    const result = subtract3(rotatedCylinder, rotatedCuboid)
    const defects = stlMeshDefects(toStl(result))
    expect(defects.openEdges).toBe(0)
    expect(defects.overSharedEdges).toBe(0)
    expect(defects.degenerateTriangles).toBe(0)
    expect(measurements.measureVolume(result)).toBeGreaterThan(0)
  })

  it('returns an empty geom3 for a disjoint intersection', () => {
    const near = cuboid({ size: [SMALL_BOX_SIZE, SMALL_BOX_SIZE, SMALL_BOX_SIZE] })
    const far = cuboid({ size: [SMALL_BOX_SIZE, SMALL_BOX_SIZE, SMALL_BOX_SIZE], center: [FAR_OFFSET, 0, 0] })
    expect(measurements.measureVolume(intersect3(near, far))).toBe(0)
  })
})

describe('initCsg guard', () => {
  it('throws before initCsg() has resolved', async () => {
    vi.resetModules()
    const fresh = await import('./csg')
    const box = cuboid({ size: [SMALL_BOX_SIZE, SMALL_BOX_SIZE, SMALL_BOX_SIZE] })
    expect(() => fresh.union3(box, box)).toThrow('initCsg() must be awaited before CSG operations')
    await fresh.initCsg()
    await fresh.initCsg()
    expect(measurements.measureVolume(fresh.union3(box))).toBeGreaterThan(0)
  })
})

describe('extrude3', () => {
  const PLATE_SIZE = 10
  const HOLE_SIZE = 4
  const PLATE_HEIGHT = 3
  const COLLINEAR_SPLIT = 3.7

  it('extrudes a profile with a hole into a closed mesh of the expected volume', () => {
    const plate = booleans.subtract(
      primitives.rectangle({ size: [PLATE_SIZE, PLATE_SIZE] }),
      primitives.rectangle({ size: [HOLE_SIZE, HOLE_SIZE] }),
    )
    const solid = extrude3(plate, PLATE_HEIGHT)
    expect(measurements.measureVolume(solid)).toBeCloseTo((PLATE_SIZE ** 2 - HOLE_SIZE ** 2) * PLATE_HEIGHT, 2)
    const [minimum, maximum] = measurements.measureBoundingBox(solid)
    expect(minimum[2]).toBeCloseTo(0)
    expect(maximum[2]).toBeCloseTo(PLATE_HEIGHT)
    const defects = stlMeshDefects(stlSerializer.serialize({ binary: true }, solid) as ArrayBuffer[])
    expect([defects.openEdges, defects.overSharedEdges, defects.degenerateTriangles]).toEqual([0, 0, 0])
  })

  it('closes a profile whose union leaves collinear splits along an edge', () => {
    const half = (x: number) => primitives.rectangle({ center: [x, 0], size: [COLLINEAR_SPLIT, 2] })
    const profile = booleans.union(half(0), half(COLLINEAR_SPLIT), primitives.rectangle({ center: [1, 1.5], size: [1, 1] }))
    const solid = extrude3(profile, 1)
    const defects = stlMeshDefects(stlSerializer.serialize({ binary: true }, solid) as ArrayBuffer[])
    expect([defects.openEdges, defects.overSharedEdges, defects.degenerateTriangles]).toEqual([0, 0, 0])
    expect(() => union3(solid)).not.toThrow()
  })
})

describe('manifold error reporting', () => {
  it('surfaces the real manifold status from extrude3 instead of a double-delete BindingError', () => {
    const square = primitives.rectangle({ size: [1, 1] })
    expect(() => extrude3(square, Number.NaN)).toThrow('Manifold extrusion failed: InvalidConstruction')
    expect(() => extrude3(square, -1)).toThrow('Manifold extrusion failed: InvalidConstruction')
  })

  it('rejects an open mesh with a manifold error rather than a BindingError', () => {
    const openMesh = geometries.geom3.create([geometries.poly3.create([[0, 0, 0], [1, 0, 0], [0, 1, 0]])])
    expect(() => union3(openMesh)).toThrow(/not manifold|Manifold input conversion failed/i)
  })
})
