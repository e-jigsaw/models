import { strFromU8, unzipSync } from 'fflate'

export type MeshDefects = {
  triangles: number
  openEdges: number
  overSharedEdges: number
  degenerateTriangles: number
}

type Triangle = [string, string, string]

const STL_HEADER_BYTES = 80
const STL_COUNT_BYTES = 4
const STL_TRIANGLE_BYTES = 50
const STL_NORMAL_BYTES = 12
const FLOAT_BYTES = 4
const VERTEX_BYTES = 12
const CORNERS = [0, 1, 2] as const
const SHARED_EDGE_FACES = CORNERS.length - 1

// A whole <object> element: matches '<object id="1"><mesh>…</mesh></object>', rejects '<objects/>'.
const OBJECT_ELEMENT = /<object\b[\s\S]*?<\/object>/g
// An object that carries a mesh: matches '<mesh>', rejects '<meshes>' and '<components>'.
const MESH_ELEMENT = /<mesh\b/
// A <vertex> start tag: matches '<vertex x="1" y="2" z="3"/>', rejects '<vertices>'.
const VERTEX_TAG = /<vertex\b[^>]*>/g
// A <triangle> start tag: matches '<triangle v1="0" v2="1" v3="2"/>', rejects '<triangles>'.
const TRIANGLE_TAG = /<triangle\b[^>]*>/g

const vertexKey = (x: number, y: number, z: number) => `${Math.fround(x)},${Math.fround(y)},${Math.fround(z)}`

const parseKey = (key: string) => key.split(',').map(Number)

function isDegenerate([a, b, c]: Triangle): boolean {
  if (a === b || b === c || a === c) return true
  const [ax, ay, az] = parseKey(a)
  const [bx, by, bz] = parseKey(b)
  const [cx, cy, cz] = parseKey(c)
  const [ux, uy, uz] = [bx - ax, by - ay, bz - az]
  const [vx, vy, vz] = [cx - ax, cy - ay, cz - az]
  const cross = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
  return cross.every((component) => component === 0)
}

/**
 * Counts boundary / over-shared undirected edges and degenerate triangles. A triangle holds vertex ids:
 * float32 xyz keys for STL (which has no indices), vertex indices for 3MF. `position` maps an id to its key.
 */
function analyze(triangles: Triangle[], position: (id: string) => string = (id) => id): MeshDefects {
  const edgeUse = new Map<string, number>()
  triangles.forEach((triangle) =>
    CORNERS.forEach((corner) => {
      const from = triangle[corner]
      const to = triangle[(corner + 1) % CORNERS.length]
      if (from === to) return
      const key = from < to ? `${from}|${to}` : `${to}|${from}`
      edgeUse.set(key, (edgeUse.get(key) ?? 0) + 1)
    }),
  )
  const uses = [...edgeUse.values()]
  return {
    triangles: triangles.length,
    openEdges: uses.filter((count) => count < SHARED_EDGE_FACES).length,
    overSharedEdges: uses.filter((count) => count > SHARED_EDGE_FACES).length,
    degenerateTriangles: triangles.filter(([a, b, c]) => isDegenerate([position(a), position(b), position(c)])).length,
  }
}

function concat(chunks: Uint8Array[]): Uint8Array {
  const bytes = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.byteLength, 0))
  chunks.reduce((offset, chunk) => {
    bytes.set(chunk, offset)
    return offset + chunk.byteLength
  }, 0)
  return bytes
}

/** Checks a binary STL (as produced by @jscad/stl-serializer) for mesh defects. */
export function stlMeshDefects(stl: ArrayBuffer[]): MeshDefects {
  const bytes = concat(stl.map((chunk) => new Uint8Array(chunk)))
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const triangleCount = view.getUint32(STL_HEADER_BYTES, true)
  const firstTriangle = STL_HEADER_BYTES + STL_COUNT_BYTES
  const triangles = Array.from({ length: triangleCount }, (_, triangle): Triangle => {
    const base = firstTriangle + triangle * STL_TRIANGLE_BYTES + STL_NORMAL_BYTES
    const [a, b, c] = CORNERS.map((corner) => {
      const offset = base + corner * VERTEX_BYTES
      return vertexKey(
        view.getFloat32(offset, true),
        view.getFloat32(offset + FLOAT_BYTES, true),
        view.getFloat32(offset + FLOAT_BYTES + FLOAT_BYTES, true),
      )
    })
    return [a, b, c]
  })
  return analyze(triangles)
}

const attribute = (tag: string, name: string) => {
  // The quoted value of one attribute: for name 'x' matches ' x="1.5"', rejects ' xx="1.5"'.
  const pattern = new RegExp(`\\s${name}="([^"]*)"`)
  const match = pattern.exec(tag)
  if (!match) throw new Error(`3MF element is missing ${name}: ${tag}`)
  return match[1]
}

function modelObjectDefects(xml: string): MeshDefects[] {
  const objects = xml.match(OBJECT_ELEMENT) ?? []
  return objects
    .filter((object) => MESH_ELEMENT.test(object))
    .map((object) => {
      const vertices = (object.match(VERTEX_TAG) ?? []).map((tag) =>
        vertexKey(Number(attribute(tag, 'x')), Number(attribute(tag, 'y')), Number(attribute(tag, 'z'))),
      )
      // Slicers such as Bambu Studio join triangles by vertex index, so edges are keyed by index here.
      const triangles = (object.match(TRIANGLE_TAG) ?? []).map((tag): Triangle => {
        const [a, b, c] = ['v1', 'v2', 'v3'].map((name) => {
          const index = attribute(tag, name)
          if (vertices[Number(index)] === undefined) throw new Error(`3MF triangle references a missing vertex: ${tag}`)
          return index
        })
        return [a, b, c]
      })
      return analyze(triangles, (index) => vertices[Number(index)])
    })
}

function toBytes(part: unknown): Uint8Array {
  if (part instanceof ArrayBuffer) return new Uint8Array(part)
  if (ArrayBuffer.isView(part)) return new Uint8Array(part.buffer, part.byteOffset, part.byteLength)
  throw new Error('threeMfMeshDefects only accepts binary parts or a single model XML string')
}

/**
 * Checks every mesh object of a 3MF for defects, in document order. Accepts the zip as binary parts
 * (both @jscad/3mf-serializer and serializeBambuAssembly3mf) or uncompressed model XML as a string.
 * Objects without a mesh (component-only assemblies) are skipped.
 */
export function threeMfMeshDefects(data: ArrayBuffer[] | BlobPart[]): MeshDefects[] {
  if (data.length === 1 && typeof data[0] === 'string') return modelObjectDefects(data[0])
  const archive = unzipSync(concat(data.map(toBytes)))
  return Object.entries(archive)
    .filter(([name]) => name.endsWith('.model'))
    .flatMap(([, content]) => modelObjectDefects(strFromU8(content)))
}
