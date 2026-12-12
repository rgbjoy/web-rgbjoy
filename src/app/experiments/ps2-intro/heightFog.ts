import {
  abs,
  cameraPosition,
  max,
  output,
  positionView,
  positionWorld,
  smoothstep,
  vec4,
} from 'three/tsl'

export type HeightFogOptions = {
  fogHeight: number
  /** Outer X half-extent; fog fades to zero at this edge. */
  fogHalfWidth: number
  /** Outer Z half-extent; fog fades to zero at this edge. */
  fogHalfDepth: number
  /** Inner grid half-extent on X; full fog inside this edge. */
  fogInnerHalfWidth?: number
  /** Inner grid half-extent on Z; full fog inside this edge. */
  fogInnerHalfDepth?: number
  /** Distance where the linear distance fog starts. */
  fogNear: number
  /** Distance where the linear distance fog is full. */
  fogFar: number
  /** How much linear distance fog contributes (0 = height only). */
  distanceFogStrength?: number
}

/**
 * Height- and grid-bounded fog for a lit node material, as its `outputNode`.
 * Fades the lit color toward black by height, grid bounds and, lightly, by
 * distance. It's opaque, so instancing stays stable at any camera angle. Set
 * the material's `fog` to false so the scene fog isn't applied on top.
 * @see https://woodenraft.games/blog/height-fog-implementation-three-js
 */
export function heightFogOutput({
  fogHeight,
  fogHalfWidth,
  fogHalfDepth,
  fogInnerHalfWidth = fogHalfWidth * 0.94,
  fogInnerHalfDepth = fogHalfDepth * 0.94,
  fogNear,
  fogFar,
  distanceFogStrength = 0.18,
}: HeightFogOptions) {
  const distanceFog = smoothstep(fogNear, fogFar, positionView.z.negate())

  const heightFactor = smoothstep(0, fogHeight, positionWorld.y).oneMinus()
  const cameraHeightFactor = smoothstep(0, fogHeight, cameraPosition.y).oneMinus()
  const gridFactorX = smoothstep(fogInnerHalfWidth, fogHalfWidth, abs(positionWorld.x)).oneMinus()
  const gridFactorZ = smoothstep(fogInnerHalfDepth, fogHalfDepth, abs(positionWorld.z)).oneMinus()
  const heightFog = max(heightFactor, cameraHeightFactor).mul(gridFactorX).mul(gridFactorZ)

  const fogFactor = max(heightFog, distanceFog.mul(distanceFogStrength)).saturate()

  return vec4(output.rgb.mul(fogFactor.oneMinus()), output.a)
}
