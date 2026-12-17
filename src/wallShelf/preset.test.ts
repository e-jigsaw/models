import { describe, expect, it } from 'vitest'
import { lpWallShelfParameters, ofudaWallShelfParameters } from './model'
import { parseWallShelfSettings, serializeWallShelfSettings } from './preset'

const EDITED_SHELF_DEPTH = 33
const EDITED_LEG_DROP = 40
const EDITED_LIP_ANGLE = 50
const UNSUPPORTED_SCHEMA_VERSION = 2

describe('wall shelf settings preset', () => {
  it('round-trips every wall shelf parameter', () => {
    const parameters = { ...lpWallShelfParameters, shelfDepth: EDITED_SHELF_DEPTH, legDrop: EDITED_LEG_DROP, lipAngle: EDITED_LIP_ANGLE }
    expect(parseWallShelfSettings(serializeWallShelfSettings(parameters))).toEqual(parameters)
  })

  it('writes the schema version and parameters', () => {
    expect(JSON.parse(serializeWallShelfSettings(ofudaWallShelfParameters))).toEqual({
      schemaVersion: 1,
      parameters: ofudaWallShelfParameters,
    })
  })

  it('rejects malformed JSON', () => {
    expect(() => parseWallShelfSettings('{broken')).toThrow('JSONを解析できない')
  })

  it('rejects unsupported schema versions', () => {
    expect(() => parseWallShelfSettings(JSON.stringify({ schemaVersion: UNSUPPORTED_SCHEMA_VERSION, parameters: ofudaWallShelfParameters })))
      .toThrow('未対応のschemaVersion')
  })

  it('rejects missing or non-numeric parameters', () => {
    const { lipAngle: _lipAngle, ...missing } = ofudaWallShelfParameters
    expect(() => parseWallShelfSettings(JSON.stringify({ schemaVersion: 1, parameters: missing })))
      .toThrow('lipAngle は有限の数値で指定する')
    expect(() => parseWallShelfSettings(JSON.stringify({ schemaVersion: 1, parameters: { ...ofudaWallShelfParameters, legSize: '8' } })))
      .toThrow('legSize は有限の数値で指定する')
  })

  it('ignores unknown keys', () => {
    const json = JSON.stringify({ schemaVersion: 1, parameters: { ...ofudaWallShelfParameters, extra: 1 } })
    expect(parseWallShelfSettings(json)).toEqual(ofudaWallShelfParameters)
  })
})
