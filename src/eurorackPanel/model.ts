import { booleans, hulls, primitives, transforms } from '@jscad/modeling'
import type { ValidationMessage } from '../domain/validate'
import { extrude3 } from '../geometry/csg'
import type { AssemblyPart, JscadGeometry } from '../geometry/types'

export type BlankPanelParameters = { hp: number; thickness: number }
// x and y are the hole center. It is a round hole when width === height.
export type BlankPanelHole = { x: number; y: number; width: number; height: number }

export const defaultBlankPanelParameters: BlankPanelParameters = { hp: 4, thickness: 2 }
export const BLANK_PANEL = { height: 128.5, minHp: 1, maxHp: 42, minThickness: 1.5, maxThickness: 4, thicknessStep: 0.1 }

// Dimensions: https://doepfer.de/a100_man/a100m_e.htm (A-100 Construction Details).
// Widths for HP not in the table are this model's own rule, not a Doepfer standard.
const WIDTH_TABLE: Record<number, number> = {
  1: 5, 2: 9.8, 4: 20, 6: 30, 8: 40.3, 10: 50.5, 12: 60.6, 14: 70.8,
  16: 80.9, 18: 91.3, 20: 101.3, 21: 106.3, 22: 111.4, 28: 141.9, 42: 213,
}
const HP_PITCH = 5.08
const HOLE_DIAMETER = 3.2
const HOLE_SLOT_WIDTH = 5.2
const HOLE_FIRST_X = 7.5
const HOLE_YS = [3, 125.5]
const EPSILON = 1e-6

// Accepts only validated HP.
export function blankPanelWidth(hp: number): number {
  return WIDTH_TABLE[hp] ?? Math.floor((hp * 508 - 30) / 10) / 10
}

// Accepts only validated HP.
export function blankPanelHoles(hp: number): BlankPanelHole[] {
  let shapes: Array<[number, number]> // [x, width]
  if (hp === 1) shapes = [[2.5, HOLE_DIAMETER]]
  else if (hp === 2) shapes = [[HOLE_FIRST_X, HOLE_DIAMETER]]
  else if (hp <= 10) shapes = [[HOLE_FIRST_X, HOLE_SLOT_WIDTH]]
  else shapes = [[HOLE_FIRST_X, HOLE_SLOT_WIDTH], [HOLE_FIRST_X + (hp - 3) * HP_PITCH, HOLE_SLOT_WIDTH]]
  return shapes.flatMap(([x, width]) => HOLE_YS.map((y) => ({ x, y, width, height: HOLE_DIAMETER })))
}

export function validateBlankPanel(p: BlankPanelParameters): ValidationMessage[] {
  const messages: ValidationMessage[] = []
  if (!Number.isInteger(p.hp) || p.hp < BLANK_PANEL.minHp || p.hp > BLANK_PANEL.maxHp) {
    messages.push({ level: 'error', message: `HPは${BLANK_PANEL.minHp}〜${BLANK_PANEL.maxHp}の整数に設定` })
  }
  const tenths = p.thickness * 10
  if (
    !Number.isFinite(p.thickness)
    || p.thickness < BLANK_PANEL.minThickness - EPSILON || p.thickness > BLANK_PANEL.maxThickness + EPSILON
    || Math.abs(tenths - Math.round(tenths)) > EPSILON
  ) {
    messages.push({ level: 'error', message: `厚みは${BLANK_PANEL.minThickness.toFixed(1)}〜${BLANK_PANEL.maxThickness.toFixed(1)}mm、${BLANK_PANEL.thicknessStep}mm刻みに設定` })
  }
  return messages
}

function holeShape(hole: BlankPanelHole) {
  const { circle } = primitives
  const { translate } = transforms
  const radius = hole.height / 2
  const offset = (hole.width - hole.height) / 2
  const make = (dx: number) => translate([hole.x + dx, hole.y, 0], circle({ radius, segments: 64 }))
  // JSCAD's roundedRectangle cannot round corners to half the short side, so hull two circles.
  return offset > 0 ? hulls.hull(make(-offset), make(offset)) : make(0)
}

export function createBlankPanel(p: BlankPanelParameters): JscadGeometry {
  if (validateBlankPanel(p).some((m) => m.level === 'error')) throw new Error('Invalid eurorack blank panel parameters')
  const width = blankPanelWidth(p.hp)
  const outline = transforms.translate([width / 2, BLANK_PANEL.height / 2, 0], primitives.rectangle({ size: [width, BLANK_PANEL.height] }))
  const face = booleans.subtract(outline, ...blankPanelHoles(p.hp).map(holeShape))
  return extrude3(face, p.thickness)
}

export function createBlankPanelAssembly(p: BlankPanelParameters): AssemblyPart[] {
  const geometry = transforms.translate([-blankPanelWidth(p.hp) / 2, -BLANK_PANEL.height / 2, 0], createBlankPanel(p))
  return [{ id: 'eurorack-blank-panel', color: '#c9ccd1', geometry }]
}

export function blankPanelFilename(p: BlankPanelParameters): string {
  return `eurorack-blank-${p.hp}hp-${p.thickness.toFixed(1)}mm.stl`
}
