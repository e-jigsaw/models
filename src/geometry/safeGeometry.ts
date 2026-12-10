import type { AssemblyPart } from './types'

export type GeneratedParts = { parts: AssemblyPart[]; error: string | null }

/** Runs a geometry factory and reports a thrown error as a message instead of unmounting React. */
export function generateParts(factory: () => AssemblyPart[]): GeneratedParts {
  try {
    return { parts: factory(), error: null }
  } catch (error: unknown) {
    const reason = error instanceof Error ? error.message : String(error)
    return { parts: [], error: `形状を生成できなかった: ${reason}` }
  }
}
