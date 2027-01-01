// Geometric normals only. Texture scratches should glint, never sprout outlines.
uniform highp sampler2D surfaces;
uniform highp sampler2D zBuffer;
uniform vec4 planes;
uniform mat3 cameraAxes;
uniform vec2 frustum;
uniform vec3 eye;
uniform vec3 sunlight;

// The two perspective projections occupy disjoint halves of a 24-bit depth
// buffer. Sign the linear eye distance so a weapon edge against a near wall
// remains a silhouette even where both distances would otherwise be equal.
float eyeDepth(vec2 at) {
  float z = texture2D(zBuffer, at).r;
  bool hand = z < 0.5;
  vec2 nf = hand ? planes.zw : planes.xy;
  float linearZ = (nf.x * nf.y) / (nf.x + (nf.y - nf.x) * ((hand ? 1.0 : 2.0) - z * 2.0));
  return hand ? -linearZ : linearZ;
}

vec4 surfaceSample(vec2 at, float center) {
  float dz = clamp((eyeDepth(at) - center) / abs(center), -0.5, 0.5);
  return vec4(texture2D(surfaces, at).xyz, dz);
}

// Integrate the segment of a camera ray inside a finite, softly feathered
// column of dust. The first opaque surface terminates it, even while walking
// through a shaft. The openings are in front of the gantry's upper flange.
float shaft(vec3 ray, float limit, vec3 mouth, float radius) {
  vec3 axis = -sunlight;
  vec3 origin = eye - mouth;
  float tilt = dot(ray, axis);
  vec3 radial = ray - axis * tilt;
  vec3 delta = origin - axis * dot(origin, axis);
  float inv = 1.0 / max(dot(radial, radial), 0.001);
  float nearest = -dot(delta, radial) * inv;
  vec3 offset = delta + nearest * radial;
  float chordSq = radius * radius - dot(offset, offset);
  if (chordSq <= 0.0) return 0.0;
  float span = sqrt(chordSq * inv);
  float start = max(nearest - span, 0.0);
  float end = min(nearest + span, limit);
  float along = dot(origin, axis) + tilt * (start + end) * 0.5;
  float falloff = smoothstep(0.0, 0.65, along) * (1.0 - smoothstep(2.3, 6.1, along));
  float density = chordSq / (radius * radius);
  return falloff * density * density * clamp((end - start) / radius, 0.0, 2.6);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  float center = eyeDepth(uv);
  float z = abs(center);
  bool hand = center < 0.0;
  vec3 color = inputColor.rgb;
  float proximity = hand ? 1.0 : 1.0 - smoothstep(4.0, 17.0, z);
  if (proximity > 0.0) {
    vec2 d = texelSize;
    vec4 tl = surfaceSample(uv + vec2(-d.x, d.y), center);
    vec4 t  = surfaceSample(uv + vec2(0.0, d.y), center);
    vec4 tr = surfaceSample(uv + d, center);
    vec4 l  = surfaceSample(uv - vec2(d.x, 0.0), center);
    vec4 r  = surfaceSample(uv + vec2(d.x, 0.0), center);
    vec4 bl = surfaceSample(uv - d, center);
    vec4 b  = surfaceSample(uv - vec2(0.0, d.y), center);
    vec4 br = surfaceSample(uv + vec2(d.x, -d.y), center);
    // Sobel X/Y over all four channels simultaneously. Suppress the shallow
    // gradients on receding planes and softly separate large mechanical folds.
    vec4 gx = tr - tl + 2.0 * (r - l) + br - bl;
    vec4 gy = tl - bl + 2.0 * (t - b) + tr - br;
    float jump = gx.w * gx.w + gy.w * gy.w;
    float bend = dot(gx.xyz, gx.xyz) + dot(gy.xyz, gy.xyz);
    float silhouette = smoothstep(0.013, 0.31, jump);
    float seam = smoothstep(0.60, 6.0, bend);
    // Let fine corrugations recede before their silhouettes. Keep weapon
    // folds and the common far-distance cutoff unchanged.
    float worldSeam = mix(0.30, 0.14, smoothstep(3.0, 10.0, z));
    float strength = hand ? max(0.84 * silhouette, 0.50 * seam) : max(0.53 * silhouette, worldSeam * seam);
    color = mix(color, vec3(0.009, 0.006, 0.008), strength * proximity);
  }
  if (!hand) {
    vec3 rayZ = cameraAxes * vec3((uv * 2.0 - 1.0) * frustum, -1.0);
    float lengthZ = length(rayZ);
    vec3 ray = rayZ / lengthZ;
    float limit = min(z * lengthZ, 24.0);
    float haze = shaft(ray, limit, vec3(6.27, 4.48, -5.48), 0.68);
    haze += shaft(ray, limit, vec3(5.28, 4.48, -5.44), 0.23) * 0.74;
    haze += shaft(ray, limit, vec3(-2.77, 4.48, -5.5), 0.56) * 0.9;
    color += vec3(1.0, 0.74, 0.43) * (0.018 * haze);
  }
  outputColor = vec4(color, 1.0);
}
