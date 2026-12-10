#ifdef GL_ES
precision highp float;
#endif

// Separable 9-tap Gaussian blur using 5 hardware bilinear taps.

uniform sampler2D uSource;
uniform vec2 uStep;

varying vec2 vUv;

void main() {
  vec4 sum = texture2D(uSource, vUv) * 0.2270270270;
  vec2 o1 = uStep * 1.3846153846;
  vec2 o2 = uStep * 3.2307692308;
  sum += texture2D(uSource, clamp(vUv + o1, 0.0, 1.0)) * 0.3162162162;
  sum += texture2D(uSource, clamp(vUv - o1, 0.0, 1.0)) * 0.3162162162;
  sum += texture2D(uSource, clamp(vUv + o2, 0.0, 1.0)) * 0.0702702703;
  sum += texture2D(uSource, clamp(vUv - o2, 0.0, 1.0)) * 0.0702702703;
  gl_FragColor = sum;
}
