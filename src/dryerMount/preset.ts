import { defaultDryerMountParameters, type DryerMountParameters } from './model'

export const DRYER_MOUNT_SETTINGS_SCHEMA_VERSION = 1

export type DryerMountSettingsFile = {
  schemaVersion: typeof DRYER_MOUNT_SETTINGS_SCHEMA_VERSION
  parameters: DryerMountParameters
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const JSON_INDENT = 2

function parseDryerMountParameters(value: unknown): DryerMountParameters {
  if (!isRecord(value)) throw new Error('parameters がオブジェクトではない')
  const keys = Object.keys(defaultDryerMountParameters) as Array<keyof DryerMountParameters>
  return Object.fromEntries(keys.map((key) => {
    const actual = value[key]
    if (typeof actual !== 'number' || !Number.isFinite(actual)) throw new Error(`${key} は有限の数値で指定する`)
    return [key, actual]
  })) as DryerMountParameters
}

export function serializeDryerMountSettings(parameters: DryerMountParameters): string {
  const settings: DryerMountSettingsFile = { schemaVersion: DRYER_MOUNT_SETTINGS_SCHEMA_VERSION, parameters }
  return `${JSON.stringify(settings, null, JSON_INDENT)}\n`
}

export function parseDryerMountSettings(json: string): DryerMountParameters {
  let value: unknown
  try {
    value = JSON.parse(json)
  } catch {
    throw new Error('JSONを解析できない')
  }
  if (!isRecord(value)) throw new Error('設定ファイルがオブジェクトではない')
  if (value.schemaVersion !== DRYER_MOUNT_SETTINGS_SCHEMA_VERSION) {
    throw new Error(`未対応のschemaVersion: ${String(value.schemaVersion)}`)
  }
  return parseDryerMountParameters(value.parameters)
}
