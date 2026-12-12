import { abs, normalGeometry, positionWorld, select } from 'three/tsl'

/**
 * Per-face world-unit UVs for axis-aligned boxes, as a TSL node.
 * Square cross-section + varying height: top/bottom use xz, sides use world y.
 */
export function boxWorldUv(tileScale: number) {
  const faceNormal = abs(normalGeometry)
  const isTopOrBottom = faceNormal.y
    .greaterThanEqual(faceNormal.x)
    .and(faceNormal.y.greaterThanEqual(faceNormal.z))
  const facesX = faceNormal.x.greaterThanEqual(faceNormal.z)

  return select(
    isTopOrBottom,
    positionWorld.xz,
    select(facesX, positionWorld.zy, positionWorld.xy),
  ).mul(tileScale)
}
