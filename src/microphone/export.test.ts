import stlSerializer from '@jscad/stl-serializer'
import { describe, expect, it } from 'vitest'
import { serializeMicrophoneAssembly3mf } from '../export/download'
import { threeMfMeshDefects } from '../geometry/meshCheck'
import { deriveMicrophoneStand } from './derive'
import { createMicrophoneAssembly } from './model'
import { defaultMicrophoneStandParameters } from './parameters'

describe('VideoMic Me-C model serialization', () => {
  const dimensions = deriveMicrophoneStand(defaultMicrophoneStandParameters)
  const printable = createMicrophoneAssembly(dimensions).filter((part) => part.printable !== false)

  it('serializes each of the three printed parts as binary STL', () => {
    expect(printable).toHaveLength(3)
    for (const part of printable) {
      const chunks = stlSerializer.serialize({ binary: true }, part.geometry)
      const size = chunks.reduce((total: number, chunk: ArrayBuffer) => total + chunk.byteLength, 0)
      expect(size, part.id).toBeGreaterThan(1_000)
    }
  })

  it('serializes a three-part 3MF without the reference microphone', () => {
    const objects = threeMfMeshDefects(serializeMicrophoneAssembly3mf(dimensions))
    expect(objects).toHaveLength(3)
    for (const defects of objects) expect(defects.triangles).toBeGreaterThan(0)
  })
})
