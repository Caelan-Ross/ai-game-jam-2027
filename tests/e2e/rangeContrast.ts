import { expect, type Page } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { PerspectiveCamera, Vector3 } from 'three';
import { CAN_RADIUS } from '../../src/sim';

// Fixed points on the two scrap piles and the three painted wall panels.
// Project them again after walking back so the test samples the same scenery.
const landmarks = {
  westScrap: [-8.3, 1, -6.8],
  eastScrap: [7, 1, -10.85],
  frontMural: [6.58, 2.52, -13.8],
  westMural: [-9.86, 1.89, 0.18],
  eastMural: [9.86, 1.89, -7.07],
};
const views = [
  // Move the reticle between targets for an unobstructed stripe sample.
  ['line', 0.03, ['westScrap', 'eastScrap', 'frontMural']],
  ['west', 1.14, ['westScrap', 'westMural']],
  ['east', -0.88, ['eastScrap', 'frontMural', 'eastMural']],
] as const;

function linear(channel: number) {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

async function readFrame(page: Page, file: string) {
  const png = await page.screenshot({ path: file });
  const { data, info: { width, height } } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { player, fov, range } = await page.evaluate(() => window.__RANGE_DEBUG__.getSnapshot());
  const camera = new PerspectiveCamera(fov, width / height, 0.025, 80);
  camera.position.copy(player.eye);
  camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
  camera.updateMatrixWorld();
  const distance = player.eye.z - range.cans[2].position.z;
  const px = height / (2 * Math.tan(fov * Math.PI / 360) * distance);
  const radius = (CAN_RADIUS - 0.005) * px;
  const screen = ({ x, y }: { x: number, y: number }) =>
    [Math.floor((x + 1) * width / 2), Math.floor((1 - y) * height / 2)] as const;

  // Median linear-light luminance inside a patch resists single-pixel
  // glints and ink edges. Record the coordinates and colour for inspection.
  const sample = (x: number, y: number, dx: number, dy: number, offset = 0) => {
    const pixels = [];
    for (const side of offset ? [-offset, offset] : [0]) {
      for (let v = y - Math.floor(dy); v <= y + dy; v++) {
        for (let u = x + side - Math.floor(dx); u <= x + side + dx; u++) {
          if (u < 0 || u >= width || v < 0 || v >= height) throw new Error('Sample outside ' + file);
          const rgb = data.subarray(3 * (v * width + u), 3 * (v * width + u) + 3);
          const luminance = 0.2126 * linear(rgb[0]) + 0.7152 * linear(rgb[1]) + 0.0722 * linear(rgb[2]);
          pixels.push({ luminance, hex: '#' + rgb.toString('hex') });
        }
      }
    }
    pixels.sort((a, b) => a.luminance - b.luminance);
    return { x, y, ...pixels[pixels.length >> 1] };
  };
  return { distance, radius, px, screen, sample, camera };
}

export async function checkContrast(page: Page, position: 'near' | 'far') {
  const prefix = 'test-results/range-audit/contrast-' + position;
  const cans = [], scenery = [];
  for (const [view, yaw, points] of views) {
    const tick = await page.evaluate(yaw => {
      const api = window.__RANGE_DEBUG__;
      api.setLook(yaw, -0.01);
      return api.getSnapshot().tick;
    }, yaw);
    await page.waitForFunction(t => window.__RANGE_DEBUG__.getSnapshot().tick > t + 34, tick);
    const { distance, radius: r, screen, sample, camera, px } = await readFrame(page, prefix + '-' + view + '.png');
    if (view === 'line') {
      if (position === 'near') expect(distance).toBeCloseTo(8);
      else expect(distance).toBeGreaterThanOrEqual(12);
      const rays = await page.evaluate(() => window.__RANGE_DEBUG__.getSightClearance());
      expect(rays).toHaveLength(5);
      for (const ray of rays) {
        expect(ray.clear).toBe(true);
        const [x, y] = screen(ray);
        const stripe = sample(x, y, 0.56 * r, 0.4 * r);
        const backdrop = sample(x, y, 0.4 * r, 0.54 * r, Math.ceil(1.85 * r));
        const ratio = (stripe.luminance + 0.05) / (backdrop.luminance + 0.05);
        cans.push({ id: ray.id, distance, stripe, backdrop, ratio });
      }
    }
    for (const point of points) {
      const [x, y] = screen(new Vector3(...landmarks[point]).project(camera));
      const patch = sample(x, y, r, 0.07 * px);
      const ratio = Math.min(...cans.map(c => c.stripe.luminance + 0.05)) / (patch.luminance + 0.05);
      scenery.push({ view, point, patch, ratio });
    }
  }
  await writeFile(prefix + '.json', JSON.stringify({ cans, scenery }, null, 2) + '\n');
  for (const entry of [...cans, ...scenery]) {
    expect(entry.ratio, position + ' ' + JSON.stringify(entry)).toBeGreaterThanOrEqual(3.5);
  }
}
