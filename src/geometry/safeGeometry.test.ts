import { describe, expect, it } from 'vitest'
import { generateParts } from './safeGeometry'

describe('generateParts', () => {
  it('returns the parts when the factory succeeds', () => {
    const part = { id: 'a', color: '#fff', geometry: {} } as never
    expect(generateParts(() => [part])).toEqual({ parts: [part], error: null })
  })

  it('turns a thrown Error into a Japanese message with no parts', () => {
    expect(generateParts(() => { throw new Error('Manifold union failed: NotManifold') })).toEqual({
      parts: [],
      error: '形状を生成できなかった: Manifold union failed: NotManifold',
    })
  })

  it('stringifies a non-Error throw', () => {
    expect(generateParts(() => { throw 'boom' }).error).toBe('形状を生成できなかった: boom')
  })
})
