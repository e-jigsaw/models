import { describe, expect, it } from 'vitest'
import { defaultDryerMountParameters } from './model'
import { parseDryerMountSettings, serializeDryerMountSettings } from './preset'

const EDITED_HEAD_DIAMETER = 77.5
const EDITED_HANDLE_OFFSET = -1.5
const EDITED_SLOT_WIDTH = 6
const UNSUPPORTED_SCHEMA_VERSION = 2

describe('dryer mount settings preset', () => {
  it('round-trips every dryer mount parameter', () => {
    const parameters = {
      ...defaultDryerMountParameters,
      headDiameter: EDITED_HEAD_DIAMETER,
      handleOffset: EDITED_HANDLE_OFFSET,
      slotWidth: EDITED_SLOT_WIDTH,
    }
    expect(parseDryerMountSettings(serializeDryerMountSettings(parameters))).toEqual(parameters)
  })

  it('writes the schema version and parameters', () => {
    expect(JSON.parse(serializeDryerMountSettings(defaultDryerMountParameters))).toEqual({
      schemaVersion: 1,
      parameters: defaultDryerMountParameters,
    })
  })

  it('rejects malformed JSON', () => {
    expect(() => parseDryerMountSettings('{broken')).toThrow('JSONを解析できない')
  })

  it('rejects unsupported schema versions', () => {
    expect(() => parseDryerMountSettings(JSON.stringify({ schemaVersion: UNSUPPORTED_SCHEMA_VERSION, parameters: defaultDryerMountParameters })))
      .toThrow('未対応のschemaVersion')
  })

  it('rejects missing or non-numeric parameters', () => {
    const { slotWidth: _slotWidth, ...missing } = defaultDryerMountParameters
    expect(() => parseDryerMountSettings(JSON.stringify({ schemaVersion: 1, parameters: missing })))
      .toThrow('slotWidth は有限の数値で指定する')
    expect(() => parseDryerMountSettings(JSON.stringify({ schemaVersion: 1, parameters: { ...defaultDryerMountParameters, headDiameter: '78' } })))
      .toThrow('headDiameter は有限の数値で指定する')
  })

  it('ignores unknown keys', () => {
    const json = JSON.stringify({ schemaVersion: 1, parameters: { ...defaultDryerMountParameters, extra: 1 } })
    expect(parseDryerMountSettings(json)).toEqual(defaultDryerMountParameters)
  })
})
