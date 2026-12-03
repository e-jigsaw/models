import { geometries } from '@jscad/modeling'
import Module, { type Manifold, type ManifoldToplevel } from 'manifold-3d'
import wasmUrl from 'manifold-3d/manifold.wasm?url'
import type { JscadGeometry } from './types'

const { geom2, geom3, poly3 } = geometries

const POSITION_PROPS = 3
const X = 0
const Y = 1
const Z = 2
// Surfaces move by less than this (mm) per simplify call. float32 rounding of inputs plus
// simplify drift add up with every chained boolean call, but the total stays far below print resolution.
const SIMPLIFY_TOLERANCE_MM = 0.0001
const NOT_INITIALIZED_MESSAGE = 'initCsg() must be awaited before CSG operations'

type Vec2 = [number, number]
type Vec3 = [number, number, number]
type Geom2 = geometries.geom2.Geom2
type BooleanOp = 'union' | 'difference' | 'intersection'

let wasm: ManifoldToplevel | undefined
let pending: Promise<void> | undefined

function isNode() {
  return typeof globalThis.process?.versions?.node === 'string'
}

async function loadWasm() {
  try {
    const module = await (isNode() ? Module() : Module({ locateFile: () => wasmUrl }))
    module.setup()
    wasm = module
  } catch (error: unknown) {
    pending = undefined
    throw error
  }
}

/** Loads the manifold-3d wasm module. Idempotent; must resolve before any *3 helper is called. */
export function initCsg(): Promise<void> {
  if (wasm) return Promise.resolve()
  pending ??= loadWasm()
  return pending
}

function requireWasm(): ManifoldToplevel {
  if (!wasm) throw new Error(NOT_INITIALIZED_MESSAGE)
  return wasm
}

/** Throws on a manifold error status. Never deletes: the caller owns the manifold and frees it. */
function assertValid(manifold: Manifold, context: string) {
  const status = manifold.status()
  if (status !== 'NoError') throw new Error(`Manifold ${context} failed: ${status}`)
}

/** Fan-triangulates a convex polygon given as vertex indices, dropping collapsed triangles. */
function fanTriangles(indices: number[]): number[] {
  const [apex, ...rim] = indices
  return rim
    .slice(0, -1)
    .map((b, corner) => [apex, b, rim[corner + 1]])
    .filter(([a, b, c]) => a !== b && b !== c && a !== c)
    .flat()
}

function toManifold(module: ManifoldToplevel, geometry: JscadGeometry): Manifold {
  const positions: number[] = []
  const indexByKey = new Map<string, number>()

  const vertexIndex = (vertex: readonly number[]) => {
    const point = [Math.fround(vertex[X]), Math.fround(vertex[Y]), Math.fround(vertex[Z])]
    const key = point.join(',')
    const known = indexByKey.get(key)
    if (known !== undefined) return known
    const index = positions.length / POSITION_PROPS
    indexByKey.set(key, index)
    positions.push(...point)
    return index
  }

  const triangles = geom3
    .toPolygons(geometry)
    .flatMap((polygon) => fanTriangles(polygon.vertices.map(vertexIndex)))

  const mesh = new module.Mesh({
    numProp: POSITION_PROPS,
    vertProperties: new Float32Array(positions),
    triVerts: new Uint32Array(triangles),
  })
  mesh.merge()
  const manifold = new module.Manifold(mesh)
  try {
    assertValid(manifold, 'input conversion')
  } catch (error: unknown) {
    manifold.delete()
    throw error
  }
  return manifold
}

function toGeometry(manifold: Manifold, template?: JscadGeometry): JscadGeometry {
  const { numProp, vertProperties, triVerts } = manifold.getMesh()
  const vertex = (index: number): Vec3 => {
    const offset = index * numProp
    return [vertProperties[offset + X], vertProperties[offset + Y], vertProperties[offset + Z]]
  }
  const triangleCount = triVerts.length / POSITION_PROPS
  const polygons = Array.from({ length: triangleCount }, (_, triangle) => {
    const offset = triangle * POSITION_PROPS
    return poly3.create([vertex(triVerts[offset + X]), vertex(triVerts[offset + Y]), vertex(triVerts[offset + Z])])
  })
  const result = geom3.create(polygons)
  return template?.color ? { ...result, color: template.color } : result
}

function runBoolean(op: BooleanOp, inputs: JscadGeometry[]): JscadGeometry {
  const module = requireWasm()
  if (inputs.length === 0) throw new Error(`${op} requires at least one geometry`)
  const manifolds: Manifold[] = []
  try {
    inputs.forEach((geometry) => manifolds.push(toManifold(module, geometry)))
    const raw = module.Manifold[op](manifolds)
    try {
      assertValid(raw, op)
      // Collapses zero-area sliver triangles that boolean ops can leave on near-coincident surfaces.
      const result = raw.simplify(SIMPLIFY_TOLERANCE_MM)
      try {
        return toGeometry(result, inputs[0])
      } finally {
        result.delete()
      }
    } finally {
      raw.delete()
    }
  } finally {
    manifolds.forEach((manifold) => manifold.delete())
  }
}

/** 3D union through manifold-3d. Produces a watertight mesh. */
export function union3(...geometries: JscadGeometry[]): JscadGeometry {
  return runBoolean('union', geometries)
}

/** Subtracts every cutter from base through manifold-3d. */
export function subtract3(base: JscadGeometry, ...cutters: JscadGeometry[]): JscadGeometry {
  return runBoolean('difference', [base, ...cutters])
}

/** 3D intersection through manifold-3d. */
export function intersect3(...geometries: JscadGeometry[]): JscadGeometry {
  return runBoolean('intersection', geometries)
}

/**
 * Linear extrusion of a geom2 along +Z through manifold-3d. Unlike JSCAD's extrudeLinear,
 * the cap triangulation shares vertices with the side walls, so the mesh is closed.
 */
export function extrude3(profile: Geom2, height: number): JscadGeometry {
  const module = requireWasm()
  const outlines = geom2.toOutlines(profile)
  const section = new module.CrossSection(outlines as Vec2[][], 'Positive')
  try {
    const solid = section.extrude(height)
    try {
      assertValid(solid, 'extrusion')
      return toGeometry(solid)
    } finally {
      solid.delete()
    }
  } finally {
    section.delete()
  }
}
