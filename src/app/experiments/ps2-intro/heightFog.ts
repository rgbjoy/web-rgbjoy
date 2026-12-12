import {
  abs,
  cameraPosition,
  exp,
  mix,
  normalize,
  output,
  positionView,
  positionWorld,
  smoothstep,
  vec3,
  vec4,
} from 'three/tsl'
import type { Node } from 'three/webgpu'

export const FOG_NEAR = 12
export const FOG_FAR = 66

export function horizon() {
  const direction = normalize(positionWorld.sub(cameraPosition))
  const haze = exp(abs(direction.y.add(0.12)).mul(-5.8))
  const band = exp(abs(direction.y.add(0.16)).mul(-18))
  return vec3(0.00015, 0.00018, 0.0009)
    .add(vec3(0.001, 0.006, 0.036).mul(haze))
    .add(vec3(0.002, 0.006, 0.037).mul(band))
}

// Keep the columns opaque for instancing. Fade them into the same sky and
// cloud colors visible in the gaps between them.
export function heightFogOutput(mist: Node<'vec3'>) {
  const distance = smoothstep(FOG_NEAR, FOG_FAR, positionView.z.negate())
  const lit = mix(output.rgb, vec3(0.002, 0.008, 0.042), distance.mul(0.72))
  const height = smoothstep(0.0, 2.7, positionWorld.y)
  return vec4(mix(horizon().add(mist), lit, height), output.a)
}
