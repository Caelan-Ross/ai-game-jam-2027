import * as T from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import skyUrl from '../../../assets/third-party/polyhaven/hdri/kloofendal_48d_partly_cloudy_puresky_1k.hdr?url';

// The hottest pixel of the 1024 x 512 equirectangular map is (609, 119).
// Use that elevation for the shadow caster, then turn the sky to the same bearing.
const azimuth = Math.atan2(7.5, 12);
const elevation = (0.5 - 119.5 / 512) * Math.PI;
export const SUN = new T.Vector3().setFromSphericalCoords(1, Math.PI / 2 - elevation, Math.PI / 2 - azimuth);
export const SKY_ROTATION = new T.Quaternion().setFromAxisAngle(
  new T.Vector3(0, 1, 0), (609.5 / 1024 - 0.5) * 2 * Math.PI - azimuth,
);

export async function loadSky() {
  const sky = await new HDRLoader().setDataType(T.FloatType).loadAsync(skyUrl);
  const { data, width, height } = sky.image;
  if (!data) throw new Error('Range sky has no radiance data.');
  // The sun disk peaks above 60,000. Leave the hard highlight and shadows to
  // the directional light. Keep the clouds as a broad, cool specular source
  // above a much darker, earth-coloured lower hemisphere inside the yard.
  for (let y = 0; y < height; y++) {
    const ground = T.MathUtils.smoothstep(y / height, 0.41, 0.55);
    for (let i = y * width * 4; i < (y + 1) * width * 4; i += 4) {
      const peak = Math.max(data[i], data[i+1], data[i+2]);
      const gain = peak > 12 ? 12 / peak : 1;
      // Sandstone bounce warms the shade without turning steel burgundy.
      data[i] *= gain * (1 - ground * 0.22);
      data[i+1] *= gain * (1 - ground * 0.40);
      data[i+2] *= gain * (1 - ground * 0.57);
    }
  }
  sky.mapping = T.EquirectangularReflectionMapping;
  return sky;
}

export function bakeSky(renderer: T.WebGLRenderer, sky: T.DataTexture) {
  const pmrem = new T.PMREMGenerator(renderer);
  try {
    return pmrem.fromEquirectangular(sky);
  } finally {
    pmrem.dispose();
    sky.dispose();
  }
}
