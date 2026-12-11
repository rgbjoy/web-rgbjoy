#ifdef GL_ES
precision highp float;
#endif

// Composites the 5 depth-blurred frosted strata front-to-back over the frosted glass pane.
// Capacity-clamped compositing keeps continuous sloped surfaces (like a finger receding
// from the glass) at full opacity while preventing blurred palm halos behind from bleeding
// over a crisp fingertip touching the glass in front.

uniform sampler2D uStratum0;
uniform sampler2D uStratum1;
uniform sampler2D uStratum2;
uniform sampler2D uStratum3;
uniform sampler2D uStratum4;

uniform vec2 uResolution;
uniform float uFrame;
uniform float uGrainSize;
uniform float uPress;

uniform vec3 uGlassTop;
uniform vec3 uGlassBottom;
uniform vec3 uInkDark;
uniform vec3 uInkLight;
uniform vec3 uContactTone;

uniform float uFrost;
uniform float uRefraction;
uniform float uContactBoost;
uniform float uGrain;

varying vec2 vUv;

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);

  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

// Two summed uniforms: roughly bell-shaped film grain with zero mean.
float filmGrain(vec2 cell, float seed) {
  return (hash21(cell + seed) + hash21(cell + seed + 71.3) - 1.0) * 1.4;
}

vec3 glassPane(vec2 p, float aspect, out float dapple) {
  vec3 base = mix(uGlassBottom, uGlassTop, clamp(vUv.y, 0.0, 1.0));

  // Broad, soft ambient light off the upper right — a room beyond the glass.
  vec2 toLight = (p - vec2(aspect * 0.52, 0.72)) / 2.4;
  base += exp(-dot(toLight, toLight)) * 0.032;

  // Fine two-octave etched frost dapple.
  dapple = valueNoise(p * 3.4) * 0.6 + valueNoise(p * 9.2) * 0.4;
  base *= 1.0 - (dapple - 0.5) * uFrost;

  // Soft edge falloff so the centre of the pane reads brighter.
  vec2 corner = p / vec2(aspect, 1.0);
  base *= 1.0 - 0.065 * smoothstep(0.55, 1.45, length(corner));

  return base;
}

void accumulate(
  vec4 stratum,
  inout float accShade,
  inout float accCov,
  inout float accDensity,
  inout float accContact
) {
  float cov = stratum.g;
  float take = min(cov, max(0.0, 1.0 - accCov));
  float ratio = cov > 1e-5 ? take / cov : 0.0;
  accShade += stratum.r * ratio;
  accDensity += stratum.b * ratio;
  accContact += stratum.a * ratio;
  accCov += take;
}

void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (vUv - 0.5) * 2.0 * vec2(aspect, 1.0);

  float dapple = 0.5;
  vec3 pane = glassPane(p, aspect, dapple);

  // Subtle etched-glass micro-refraction that gently scatters the silhouette behind the pane.
  vec2 etchCoord = gl_FragCoord.xy / max(uGrainSize * 2.2, 1.0);
  vec2 microJitter = (vec2(valueNoise(etchCoord), valueNoise(etchCoord + 37.1)) - 0.5) * 2.0;
  vec2 jitterUv = microJitter * (uRefraction * uGrainSize) / max(uResolution, vec2(1.0));

  float accShade = 0.0;
  float accCov = 0.0;
  float accDensity = 0.0;
  float accContact = 0.0;

  // Front-to-back strata: 0 is flush contact, 4 is deep milky diffusion.
  accumulate(
    texture2D(uStratum0, clamp(vUv + jitterUv * 0.25, 0.0, 1.0)),
    accShade,
    accCov,
    accDensity,
    accContact
  );
  accumulate(
    texture2D(uStratum1, clamp(vUv + jitterUv * 0.65, 0.0, 1.0)),
    accShade,
    accCov,
    accDensity,
    accContact
  );
  accumulate(
    texture2D(uStratum2, clamp(vUv + jitterUv * 0.95, 0.0, 1.0)),
    accShade,
    accCov,
    accDensity,
    accContact
  );
  accumulate(
    texture2D(uStratum3, clamp(vUv + jitterUv * 0.75, 0.0, 1.0)),
    accShade,
    accCov,
    accDensity,
    accContact
  );
  accumulate(
    texture2D(uStratum4, vUv),
    accShade,
    accCov,
    accDensity,
    accContact
  );

  vec3 color = pane;

  if (accCov > 0.0005) {
    float shade = clamp(accShade / max(accCov, 0.0005), 0.0, 1.0);
    // Subtle contrast curve so the 3D form of the palm and finger pad reads cleanly in B&W.
    shade = shade * shade * (3.0 - 2.0 * shade);
    vec3 ink = mix(uInkDark, uInkLight, shade);

    // Where the fingertip pad physically touches the frosted pane, optical coupling
    // locally clears the frost scatter and the pressed pad takes the contact tone.
    float contact = clamp(accContact * (0.65 + 0.55 * uPress), 0.0, 1.0);
    ink = mix(ink, uContactTone, contact * uContactBoost);

    float alpha = clamp(accDensity + contact * 0.18 * uContactBoost, 0.0, 1.0);
    color = mix(pane, ink, alpha);
  }

  // 24fps monochrome film grain & 8-bit gradient dither (CSS-pixel cells across DPRs).
  vec2 cell = floor(gl_FragCoord.xy / max(uGrainSize, 1.0));
  float seed = uFrame * 17.31;
  float g = 0.68 * filmGrain(cell, seed) + 0.32 * filmGrain(floor(cell * 0.5), seed + 5.7);
  color += g * uGrain;

  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
