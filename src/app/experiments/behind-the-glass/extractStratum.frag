#ifdef GL_ES
precision highp float;
#endif

// Extracts a single depth stratum from the rendered 3D hand + hardware depth buffer.
// Five overlapping smoothstep-tent strata form an exact partition of unity across
// distance behind the frosted glass pane, so each depth band can be blurred at its
// own physical scattering radius without hard seams or halos.

uniform sampler2D uScene;
uniform sampler2D uDepth;
uniform vec2 uTexel;
uniform float uBoxFilter;

uniform float uNear;
uniform float uFar;
uniform float uCameraZ;
uniform float uGlassZ;

uniform float uBlurScale;
uniform float uHaze;
uniform float uMinDensity;
uniform float uContactShade;

uniform float uBandPrev;
uniform float uBandCenter;
uniform float uBandNext;
uniform float uIsFirst;
uniform float uIsLast;

varying vec2 vUv;

float fragDepthToViewZ(float fragCoordZ) {
  return (uNear * uFar) / ((uFar - uNear) * fragCoordZ - uFar);
}

vec4 sampleTap(vec2 uv) {
  vec4 hand = texture2D(uScene, uv);
  if (hand.a < 0.002) return vec4(0.0);

  float rawD = texture2D(uDepth, uv).x;
  float viewZ = fragDepthToViewZ(rawD);
  float worldZ = uCameraZ + viewZ;
  float depth = max(0.0, uGlassZ - worldZ);

  float scaled = depth * uBlurScale;
  float wLeft = uIsFirst > 0.5 ? 1.0 : smoothstep(uBandPrev, max(uBandCenter, uBandPrev + 0.0001), scaled);
  float wRight = uIsLast > 0.5 ? 1.0 : 1.0 - smoothstep(uBandCenter, max(uBandNext, uBandCenter + 0.0001), scaled);
  float w = wLeft * wRight;
  if (w < 0.0005) return vec4(0.0);

  // Convert lit monochrome hand to a sculpted grayscale ink tone.
  float l = dot(hand.rgb, vec3(0.2126, 0.7152, 0.0722));
  l = l / (1.0 + l * 0.6);
  l = pow(clamp(l, 0.0, 1.0), 0.74);

  // Skin pressed flush against etched glass removes the air gap and reads crisper; on the
  // dark pane the screen's own glow lifts the flattened pad slightly.
  float contact = 1.0 - smoothstep(0.0, 0.085, depth);
  float shade = clamp(mix(l, l * uContactShade, contact * 0.8), 0.0, 1.0);

  // Distance behind the pane washes opacity out toward the milky glass haze.
  float density = mix(1.0, uMinDensity, clamp(depth * uHaze, 0.0, 1.0));

  float cov = hand.a * w;
  return vec4(shade * cov, cov, density * cov, contact * cov);
}

void main() {
  if (uBoxFilter < 0.5) {
    gl_FragColor = sampleTap(vUv);
    return;
  }

  // 2x2 box tap prevents thin finger silhouettes from aliasing when downsampling
  // into the coarser frost blur strata.
  vec2 h = uTexel * 0.5;
  vec4 acc = sampleTap(clamp(vUv + vec2(-h.x, -h.y), 0.0, 1.0));
  acc += sampleTap(clamp(vUv + vec2( h.x, -h.y), 0.0, 1.0));
  acc += sampleTap(clamp(vUv + vec2(-h.x,  h.y), 0.0, 1.0));
  acc += sampleTap(clamp(vUv + vec2( h.x,  h.y), 0.0, 1.0));
  gl_FragColor = acc * 0.25;
}
