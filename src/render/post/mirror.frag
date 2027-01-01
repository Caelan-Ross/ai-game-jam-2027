uniform sampler2D rear;
uniform sampler2D paint;
uniform vec4 lettering;
varying vec2 coord;

float noiseAt(vec2 p) {
  vec3 v = fract(vec3(p.xyx) * vec3(0.1031,0.1030,0.0973));
  v += dot(v,v.yzx + 33.33);
  return fract((v.x + v.y) * v.z);
}

float etch(vec2 p) {
  if (min(p.x,p.y)<0. || max(p.x,p.y)>1.) return 0.;
  return smoothstep(0.09,0.55,texture2D(paint,lettering.xy+p*lettering.zw).r);
}

float lineTo(vec2 p, vec2 a, vec2 b) {
  vec2 d = b-a;
  return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));
}

float crack(vec2 p) {
  vec2 chip = vec2(0.245,0.696);
  float d = min(lineTo(p,chip,vec2(0.188,0.895)),lineTo(p,chip,vec2(0.394,0.63)));
  d = min(d,lineTo(p,vec2(0.394,0.63),vec2(0.491,0.644)));
  d = min(d,lineTo(p,chip,vec2(0.308,0.512)));
  d = min(d,lineTo(p,vec2(0.308,0.512),vec2(0.283,0.438)));
  d = min(d,lineTo(p,chip,vec2(0.04,0.656)));
  d = min(d,lineTo(p,vec2(0.72,0.017),vec2(0.662,0.165)));
  d = min(d,lineTo(p,vec2(0.662,0.165),vec2(0.734,0.239)));
  return d;
}

void main() {
  // Horizontal reversal restores the viewer's left/right on a rear camera.
  // The old stamped plate supplies only its cut letters as a translucent mask.
  vec2 uv = vec2(1.-coord.x,coord.y);
  vec3 reflected = texture2D(rear,uv).rgb;
  vec3 color = reflected * vec3(1.08,1.18,1.24) + vec3(0.009,0.015,0.016);
  float r = 2.*length(coord-0.5);
  float grain = noiseAt(floor(coord*151.));
  float edge = smoothstep(0.69,1.06,r + 0.17*(grain-0.5));
  float wipe = sin(37.*length(coord*vec2(1.,0.6)+vec2(-0.65,0.25)));
  color = mix(color,vec3(0.135,0.092,0.051),edge*(0.24+grain*0.6));
  color += (0.02+edge*0.04)*grain + 0.009*wipe;
  float px = max(0.002,fwidth(coord.x));
  float chip = crack(coord);
  color *= mix(0.19,1.,smoothstep(0.,px*0.85,chip));
  color += vec3(0.54,0.64,0.72)*(1.-smoothstep(0.,px,crack(coord+vec2(0.005,0.006))));
  vec2 ink = (coord-vec2(0.464,0.31))/vec2(0.756,0.182)+0.5;
  float stamp = etch(ink);
  color *= 1.-0.72*max(0.,etch(ink+vec2(-0.01,0.037))-stamp);
  color = mix(color,vec3(0.74,0.667,0.512),stamp*(0.46 + grain*0.08));
  gl_FragColor = vec4(color,1.);
}
