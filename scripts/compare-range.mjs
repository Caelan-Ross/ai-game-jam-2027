// npm run build && npm run compare:range [-- --screens-only] [-- 3x 10x]
// Capture the production bundle through real pointer lock, field fitting and
// bench controls. The original 1x-* archive is deliberately never overwritten.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const height = Number(process.env.RANGE_CAPTURE_HEIGHT ?? 720);
assert.ok([720,1080,1440].includes(height), 'RANGE_CAPTURE_HEIGHT must be 720, 1080 or 1440');
const width = height*16/9;
const args = process.argv.slice(2);
const native = args.includes('--native');
const output = 'test-results/poly-compare' + (height === 720 ? '' : '/' + height + 'p') + (native ? '/native' : '');
const benchmark = !args.includes('--screens-only');
const shots = !args.includes('--metrics-only');
const selection = args.filter(arg => !arg.startsWith('--'));
const tiers = selection.length ? selection : ['2x', '3x', '10x'];
const variants = {
  rifle: [
    ['pile_driver','split_chute','drum_feed','spade_stock','sawblade_sight','scrap_brake','flame_lance'],
    ['ratchet','survey_barrel','magnet_mag','spring_sling','wire_cage','choke_cone','tow_hook'],
    ['bolt','welded_pipe','box_mag','tubular_stock','widows_mirror','whistle_cap','barrier_clamp'],
  ],
  revolver: [
    ['slag_three','scrap_bell','ripcord_grip'],
    ['fan_wheel','ticket_punch','knuckle_bow'],
    ['flash_drum','counterweight','palm_brake'],
  ],
  spear: [
    ['slide_pole','stove_fork'], ['piston_haft','crook_barb'], ['dock_haft','breaker_wedge'],
  ],
};
for (const tier of tiers) assert.ok(['1x','2x','3x','10x'].includes(tier), 'Unknown tier ' + tier);
assert.ok(existsSync('dist/index.html'), 'Run npm run build before the comparison');
assert.ok(benchmark || shots, 'Select captures, metrics, or both');
mkdirSync(output + '/fittings', { recursive: true });
mkdirSync(output + '/solo', { recursive: true });

async function sampleFrames(page) {
  // Identical path and timing to the pristine c969025 recording. Warm for two
  // seconds, then measure three three-second windows of continuous camera pan.
  const runs = await page.evaluate(async () => {
    const api = window.__RANGE_DEBUG__;
    const pitch = api.getSnapshot().player.pitch;
    const runs = [[],[],[]];
    let t = await new Promise(requestAnimationFrame);
    const start = t;
    while (t - start < 11000) {
      const before = t, phase = (t - start)*Math.PI*2/3000;
      api.setLook(0.19*Math.sin(phase), pitch + 0.032*Math.cos(phase));
      t = await new Promise(requestAnimationFrame);
      if (t - start >= 2000) runs[Math.min(2, Math.floor((t-start-2000)/3000))].push(t-before);
    }
    return runs;
  });
  const sorted = runs.flat().sort((a,b) => a-b);
  const fps = sorted.length*1000/sorted.reduce((a,b) => a+b);
  const p95Ms = sorted[Math.ceil(sorted.length*0.95)-1];
  return { fps, p95Ms, runs };
}

async function capture(browser, url, tier) {
  const prefix = tier === '1x' ? 'runtime-1x' : tier;
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
  const errors = [];
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const resource = new URL(route.request().url());
    if (resource.origin === new URL(url).origin) return route.continue();
    errors.push('External request ' + resource);
    return route.abort();
  });
  const key = code => page.keyboard.press(code);
  const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const metrics = () => page.evaluate(() => window.__RANGE_DEBUG__.getRenderMetrics());
  const inspect = async enabled => {
    await page.evaluate(flag => window.__RANGE_DEBUG__.setInspection(flag), enabled);
    await settle();
  };
  const ready = async () => {
    await page.goto(url + '?detail=' + tier + (native ? '&resolution=native' : ''));
    await page.waitForSelector('#game-canvas[data-ready=true]');
    await page.mouse.click(width/2, height/2);
    await page.waitForFunction(() => document.pointerLockElement !== null);
    await page.evaluate(() => document.fonts.ready);
    await settle();
  };
  const evidence = {};
  const shot = async (name, fitting = false) => {
    await settle();
    const solo = name.startsWith('solo-');
    const folder = solo ? 'solo/' : fitting ? 'fittings/' : '';
    const path = output + '/' + folder + prefix + '-' + (solo ? name.slice(5) : name) + '.png';
    await page.screenshot({ path });
    evidence[name] = await page.evaluate(() => {
      const api = window.__RANGE_DEBUG__, { weapon } = api.getSnapshot();
      return { weapon: weapon.active, parts: weapon.plan.partIds, ads: weapon.ads,
        triangles: api.getRenderMetrics().activeWeaponTriangles };
    });
  };
  const oneHanded = async (name, reference) => {
    await page.evaluate(() => window.__RANGE_DEBUG__.setDualWield(true));
    await shot('solo-' + name);
    await page.evaluate(() => window.__RANGE_DEBUG__.setDualWield(false));
    const solo = evidence['solo-' + name], normal = evidence[reference];
    assert.deepEqual(solo.parts, normal.parts);
    if (solo.weapon === 'revolver') assert.equal(solo.triangles, normal.triangles);
    else assert.ok(solo.triangles < normal.triangles, 'Support hand should be hidden for ' + name);
  };
  const equip = async weapon => {
    await key('Digit' + (1 + Object.keys(variants).indexOf(weapon)));
    await page.waitForFunction(id => {
      const { weapon } = window.__RANGE_DEBUG__.getSnapshot();
      return weapon.active === id && !weapon.drawTicks;
    }, weapon);
    await settle();
  };
  const fit = async id => {
    const button = page.locator('[data-part="' + id + '"]');
    if (await button.getAttribute('aria-pressed') !== 'true') await button.click();
    await page.waitForFunction(part => {
      const { weapon } = window.__RANGE_DEBUG__.getSnapshot();
      return !weapon.fit && weapon.plan.partIds.includes(part);
    }, id);
  };
  const poseAtVise = async (weapon, parts) => {
    await page.evaluate(() => window.__RANGE_DEBUG__.jumpToState('at-vise'));
    await page.getByTestId('vise-prompt').waitFor();
    await key('KeyE');
    await page.locator('[data-action="kit:' + weapon + '"]').click();
    for (const id of parts) await fit(id);
    await key('KeyE');
    await page.waitForFunction(() => document.pointerLockElement !== null);
    await page.evaluate(() => window.__RANGE_DEBUG__.jumpToState('firing-line'));
    await page.waitForFunction(() => window.__RANGE_DEBUG__.getSnapshot().player.pitch < -0.06);
    await page.locator('.hud-feedback.visible').waitFor({ state: 'detached' });
    await settle();
  };
  try {
    await ready();
    const gpu = await page.evaluate(() => {
      const gl = document.querySelector('#game-canvas').getContext('webgl2');
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
    });
    assert.ok(gpu && !/swiftshader|llvmpipe|software|warp/i.test(gpu), 'Expected hardware WebGL2, got ' + gpu);
    // The first frame also builds the static yard shadow. Compare settled
    // submissions from the same firing-line camera in each tier.
    await settle();
    await settle();
    // Force a full re-render of the unchanged pose. The idle compositor
    // only needs to present the saved frame and move the dust.
    const scene = await page.evaluate(async () => {
      const api = window.__RANGE_DEBUG__;
      api.setInspection(false);
      await new Promise(requestAnimationFrame);
      return api.getRenderMetrics();
    });
    assert.ok(scene.drawCalls > 2, 'Expected a full scene submission');
    assert.equal(scene.detailTier, tier);
    console.log(tier, gpu, scene.activeWeaponTriangles, 'weapon triangles');
    if (shots) {
      await shot('yard');
      await oneHanded('rifle', 'yard');
      await inspect(true);
      await shot('closeup-rifle');
      await inspect(false);
      for (const weapon of ['revolver','spear']) {
        await equip(weapon);
        await shot(weapon);
        await oneHanded(weapon, weapon);
        await inspect(true);
        await shot('closeup-' + weapon, true);
        if (weapon === 'spear') await oneHanded('closeup-track_haft', 'closeup-spear');
        await inspect(false);
      }
      await equip('rifle');
      for (const sight of ['tube','sawblade']) {
        if (sight === 'sawblade') {
          await key('KeyQ');
          await fit('sawblade_sight');
          await key('KeyQ');
          await page.waitForFunction(() => document.pointerLockElement !== null);
        }
        await page.mouse.down({ button: 'right' });
        await page.waitForFunction(() => window.__RANGE_DEBUG__.getSnapshot().weapon.ads);
        // Allow both independently damped projections to reach their endpoints.
        await page.waitForTimeout(850);
        await shot('ads-' + sight);
        const rays = await page.evaluate(() => window.__RANGE_DEBUG__.getSightClearance());
        evidence['ads-' + sight].rays = rays;
        assert.equal(rays.length, 5);
        assert.ok(rays.every(ray => ray.clear), sight + ' obstruction ' + JSON.stringify(rays));
        await page.mouse.up({ button: 'right' });
        await page.waitForFunction(() => !window.__RANGE_DEBUG__.getSnapshot().weapon.ads);
      }
      for (const [weapon, sets] of Object.entries(variants)) {
        await equip(weapon);
        for (const parts of sets) {
          await poseAtVise(weapon, parts);
          await shot(parts[0], true);
          await inspect(true);
          await shot('closeup-' + parts[0], true);
          if (weapon === 'spear') await oneHanded('closeup-' + parts[0], 'closeup-' + parts[0]);
          await inspect(false);
        }
      }
      const covered = new Set(Object.values(evidence).flatMap(s => s.parts));
      assert.equal(covered.size, 43);
      writeFileSync(output + '/' + prefix + '-poses.json', JSON.stringify(evidence, null, 2) + '\n');
    }
    if (benchmark) {
      if (shots) await ready();
      const { fps, p95Ms, runs } = await sampleFrames(page);
      const data = { ...scene, gpu, version: browser.version(), width, height, fps, p95Ms,
        moving: await metrics(), sampleCount: runs.flat().length, runs };
      writeFileSync(output + '/' + prefix + '-metrics.json', JSON.stringify(data, null, 2) + '\n');
      console.log(tier, fps.toFixed(2), 'fps, p95', p95Ms.toFixed(1), 'ms at',
        data.moving.renderWidth + '×' + data.moving.renderHeight, 'internal');
    }
    assert.deepEqual(errors, []);
  } finally {
    if (errors.length) console.error(errors);
    await page.close();
  }
}

const server = await preview({ configFile: false, preview: { host: '127.0.0.1', port: 0 } });
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHANNEL ?? 'chrome', chromiumSandbox: true,
    args: process.platform === 'linux' ? ['--enable-gpu', '--use-angle=vulkan'] : ['--enable-gpu'],
  });
  for (const tier of tiers) await capture(browser, server.resolvedUrls.local[0], tier);
} finally {
  await browser?.close();
  await server.close();
}
