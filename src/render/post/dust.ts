import * as T from 'three';

// One immutable point buffer, with continuous looping motion on the GPU. Keep
// the brightest specks in the light by the shed and out of the sight picture.
export function makeDust(depth: T.DepthTexture) {
  const count = 158;
  const vertices = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  let seed = 811;
  const random = () => (seed = Math.imul(48271, seed) >>> 0) / 4294967296;
  for (let i = 0; i < count; i++) {
    const side = i % 5 < 3 ? -1 : 1;
    vertices[i*3] = side * (2.05 + 5.3 * random());
    vertices[i*3+1] = 0.18 + 3.55 * random();
    vertices[i*3+2] = -10.5 + 11.2 * random();
    phases[i] = random() * 6.283;
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(vertices, 3));
  geometry.setAttribute('phase', new T.BufferAttribute(phases, 1));
  const clock = new T.Uniform(0);
  const material = new T.ShaderMaterial({
    uniforms: { airTime: clock, sceneDepth: new T.Uniform(depth) },
    transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending,
    vertexShader: `
      attribute float phase;
      uniform float airTime;
      uniform highp sampler2D sceneDepth;
      varying float fade;
      void main() {
        float drift = airTime * (0.19 + 0.04 * phase) + phase;
        vec3 p = position + vec3(0.55 * sin(drift), 0.21 * sin(1.38 * drift), 0.4 * cos(drift));
        vec4 v = modelViewMatrix * vec4(p, 1.);
        fade = smoothstep(0.9, 3.2, -v.z) * (1.0 - smoothstep(8., 14., -v.z))
             * (0.42 + 0.36 * sin(1.7 * drift + phase));
        gl_Position = projectionMatrix * v;
        // The normal pass reserves the upper half of the depth buffer for
        // world geometry. A weapon or a closer wall always hides the mote.
        vec3 ndc = gl_Position.xyz / gl_Position.w;
        float front = texture2D(sceneDepth, ndc.xy * 0.5 + 0.5).r;
        fade *= step(ndc.z * 0.25 + 0.75, front);
        gl_PointSize = clamp((5.0 + phase * 1.8) / -v.z, 1.35, 4.0);
      }
    `,
    fragmentShader: `
      varying float fade;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        gl_FragColor = vec4(0.92, 0.67, 0.32, fade * 0.46 * (1.0 - smoothstep(0.02, 1.0, dot(p,p))));
      }
    `,
  });
  const points = new T.Points(geometry, material);
  points.name = 'suspended-dust';
  const scene = new T.Scene();
  scene.add(points);
  return {
    scene,
    update(dt: number) { clock.value += dt; },
    dispose() { geometry.dispose(); material.dispose(); },
  };
}
