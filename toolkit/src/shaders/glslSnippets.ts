/**
 * Reusable, game-agnostic GLSL shader snippets for WebGL / Three.js / PixiJS custom shaders.
 */
export const GLSL_HASH_AND_NOISE = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm2D(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    value += amp * valueNoise2D(p);
    p *= 2.02;
    amp *= 0.5;
  }
  return value;
}
`;

export const GLSL_FRESNEL = /* glsl */ `
float fresnelRim(vec3 normalDir, vec3 viewDir, float power) {
  float ndotv = clamp(dot(normalize(normalDir), normalize(viewDir)), 0.0, 1.0);
  return pow(1.0 - ndotv, power);
}
`;

export const GLSL_DISSOLVE = /* glsl */ `
/**
 * Evaluates a noise-based dissolve mask and glowing edge band.
 * Discard fragment when returned x < 0.5; blend edge glow using returned y in [0, 1].
 */
vec2 dissolveMask(float noiseVal, float threshold, float edgeWidth) {
  float alive = step(threshold, noiseVal);
  float edge = alive * (1.0 - smoothstep(threshold, threshold + edgeWidth, noiseVal));
  return vec2(alive, edge);
}
`;

export const GLSL_SCREEN_FX = /* glsl */ `
float vignetteMask(vec2 uv, float intensity, float smoothness) {
  vec2 centered = uv - 0.5;
  float dist = length(centered);
  return 1.0 - smoothstep(0.5 - smoothness, 0.85, dist) * intensity;
}

vec2 pixelateUV(vec2 uv, vec2 resolution) {
  return (floor(uv * resolution) + 0.5) / resolution;
}

vec3 sampleChromaticAberration(sampler2D tex, vec2 uv, vec2 offset) {
  float r = texture2D(tex, uv + offset).r;
  float g = texture2D(tex, uv).g;
  float b = texture2D(tex, uv - offset).b;
  return vec3(r, g, b);
}
`;

export const GLSL_TOON_SHADING = /* glsl */ `
float toonSteps(float ndotl, float bands) {
  float clamped = clamp(ndotl, 0.0, 1.0);
  return floor(clamped * bands + 0.5) / bands;
}
`;
