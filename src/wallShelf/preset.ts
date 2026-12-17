import { ofudaWallShelfParameters, type WallShelfParameters } from './model'

export const WALL_SHELF_SETTINGS_SCHEMA_VERSION = 1

export type WallShelfSettingsFile = {
  schemaVersion: typeof WALL_SHELF_SETTINGS_SCHEMA_VERSION
  parameters: WallShelfParameters
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const JSON_INDENT = 2

function parseWallShelfParameters(value: unknown): WallShelfParameters {
  if (!isRecord(value)) throw new Error('parameters がオブジェクトではない')
  const keys = Object.keys(ofudaWallShelfParameters) as Array<keyof WallShelfParameters>
  return Object.fromEntries(keys.map((key) => {
    const actual = value[key]
    if (typeof actual !== 'number' || !Number.isFinite(actual)) throw new Error(`${key} は有限の数値で指定する`)
    return [key, actual]
  })) as WallShelfParameters
}

export function serializeWallShelfSettings(parameters: WallShelfParameters): string {
  const settings: WallShelfSettingsFile = { schemaVersion: WALL_SHELF_SETTINGS_SCHEMA_VERSION, parameters }
  return `${JSON.stringify(settings, null, JSON_INDENT)}\n`
}

export function parseWallShelfSettings(json: string): WallShelfParameters {
  let value: unknown
  try {
    value = JSON.parse(json)
  } catch {
    throw new Error('JSONを解析できない')
  }
  if (!isRecord(value)) throw new Error('設定ファイルがオブジェクトではない')
  if (value.schemaVersion !== WALL_SHELF_SETTINGS_SCHEMA_VERSION) {
    throw new Error(`未対応のschemaVersion: ${String(value.schemaVersion)}`)
  }
  return parseWallShelfParameters(value.parameters)
}
