import { geometries, transforms } from '@jscad/modeling'
import { extrude3 } from './csg'
import type { JscadGeometry } from './types'

// Extrudes a CCW (y, z) profile along x over [-width/2, width/2], then shifts it to x = centerX.
export function extrudeYZ(profile: [number, number][], width: number, centerX = 0): JscadGeometry {
  const solid = extrude3(geometries.geom2.fromPoints(profile), width)
  // (u, v, w) -> rotateX(π/2) -> (u, -w, v) -> rotateZ(π/2) -> (w, u, v)
  return transforms.translate([centerX - width / 2, 0, 0], transforms.rotateZ(Math.PI / 2, transforms.rotateX(Math.PI / 2, solid)))
}
