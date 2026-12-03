import { booleans, primitives } from '@jscad/modeling'
import threeMfSerializer from '@jscad/3mf-serializer'
import { describe, expect, it } from 'vitest'
import { serializeBambuAssembly3mf } from '../export/download'
import { union3 } from './csg'
import { threeMfMeshDefects } from './meshCheck'

const { cuboid } = primitives

const BOX_SIZE = 10
const BOX_OFFSET = 5
const CLEAN = { openEdges: 0, overSharedEdges: 0, degenerateTriangles: 0 }

const a = cuboid({ size: [BOX_SIZE, BOX_SIZE, BOX_SIZE] })
const b = cuboid({ size: [BOX_SIZE, BOX_SIZE, BOX_SIZE], center: [BOX_OFFSET, BOX_OFFSET, BOX_OFFSET] })

describe('threeMfMeshDefects', () => {
  it('reads every mesh object of a JSCAD 3MF', () => {
    const data = threeMfSerializer.serialize({ unit: 'millimeter', compress: true }, union3(a, b), a) as BlobPart[]
    const defects = threeMfMeshDefects(data)
    expect(defects).toHaveLength(2)
    defects.forEach((entry) => expect(entry).toMatchObject(CLEAN))
  })

  it('skips the component-only assembly object of a Bambu 3MF', () => {
    const data = serializeBambuAssembly3mf(
      [
        { id: 'clean', color: '#ffffff', geometry: union3(a, b) },
        { id: 'jscad', color: '#000000', geometry: booleans.union(a, b) },
      ],
      'test',
    )
    const defects = threeMfMeshDefects(data)
    expect(defects).toHaveLength(2)
    expect(defects[0]).toMatchObject(CLEAN)
    expect(defects[0].triangles).toBeGreaterThan(0)
  })
})
