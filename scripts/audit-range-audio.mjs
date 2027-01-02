// Run from the repo root with node scripts/audit-range-audio.mjs.
// No game scene, GPU benchmark, external audio, or post-render gain.
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const rate = 48000;
const output = 'test-results/range-audit/bl2-tuned-foley';
const heavy = ['boltShot', 'pileShot', 'slag_three'];
const rapid = ['ratchetShot', 'fan_wheel', 'flash_drum'];
const scenes = {};
for (const id of [...heavy, ...rapid, 'gate_six']) scenes[id] = { ms: 500, events: [[0, id]] };
// Retain equal half-second gun comparisons above and measure the entire
// long action separately. Step spacing follows the range stride at 4.1/6.1 m/s.
scenes.boltCycle = { ms: 900, events: [[0, 'boltShot']] };
scenes.walk = { ms: 1472, events: Array.from({ length: 4 }, (_, i) => [368 * i, 'footstep']) };
scenes.sprint = { ms: 1240, events: Array.from({ length: 5 }, (_, i) => [248 * i, 'sprintStep']) };
scenes.landing = { ms: 300, events: [[0, 'land']] };
scenes.handling = { ms: 1420, events: [
  [0, 'weaponSwitch'], [230, 'adsIn'], [495, 'dryClick'], [708, 'adsOut'],
  [910, 'altHarpoon'], [1290, 'harpoonSeat'],
] };
scenes.runningFire = { ms: 1240, events: [
  ...scenes.sprint.events, ...Array.from({ length: 6 }, (_, i) => [150 * i, 'fan_wheel']),
] };
scenes.reload = { ms: 1650, events: [[0, 'reloadStart'], [1200, 'reloadSeat']] };
scenes.cylinder = { ms: 1250, events: [[0, 'reloadStart'], [400, 'roundSeat'], [800, 'reloadSeat']] };
scenes.jam = { ms: 500, events: [[0, 'ratchetJam']] };
scenes.press = { ms: 1140, events: [[0,'pileShot'],[0,'metalHit'],[488,'brassClink'],[667,'pileShot']] };
scenes.seizure = { ms: 1160, events: [
  ...Array.from({ length: 12 }, (_, i) => [[50 * i, 'ratchetShot'], [50 * i, 'metalHit']]).flat(),
  [550, 'ratchetJam'], [512, 'brassClink'], [639, 'brassClink'], [770, 'brassClink'],
] };
scenes.spread = { ms: 1300, events: [
  [0, 'pileShot'], [0, 'canHit'], [0, 'canHit'], [0, 'canHit'], [0, 'metalHit'],
  [668, 'pileShot'], [668, 'metalHit'], [668, 'canHit'], [668, 'canHit'],
] };
scenes.busy = { ms: 1600, events: [
  [0, 'footstep'], [80, 'jump'], [420, 'land'], [600, 'ratchetJam'], [865, 'ammoPickup'],
  ...Array.from({ length: 12 }, (_, i) => [
    [50 + i * 50, 'ratchetShot'], [50 + i * 50, i % 3 ? 'metalHit' : 'canHit'],
  ]).flat(),
  [980, 'weaponSwitch'], [1170, 'slag_three'], [1170, 'canHit'], [1170, 'footstep'],
] };
scenes.flame = { ms: 2400, events: [
  ...Array.from({ length: 20 }, (_, i) => [100 * i, 'flamePulse']), [2000, 'flameOff'],
] };
scenes.interrupt = { ms: 1000, events: [
  [0, 'flamePulse'], [100, 'flamePulse'], [134, 'flameOff'], [134, 'weaponSwitch'],
  [310, 'flamePulse'], [400, 'canHit'], [410, 'flamePulse'], [510, 'flameOff'], [510, 'boltShot'],
] };
scenes.hook = { ms: 3400, events: [
  [0, 'altTowHook'], [400, 'canHit'], [1000, 'hookTug'], [1300, 'hookRip'],
] };
scenes.pistol = { ms: 500, events: [[0, 'pistolPickup']] };
const segments = { flame: 9800, hook: 12200, pistol: 15600, walk: 16100, sprint: 17572,
  landing: 19250, handling: 19600, runningFire: 21020, seizure: 22500, press: 23660 };
scenes.audition = { ms: 24800, events: [
  [0, 'uiDetent'], [95, 'weaponSwitch'], [240, 'boltShot'], [240, 'metalHit'],
  [1140, 'reloadStart'], [2340, 'reloadSeat'], [2800, 'pileShot'], [2800, 'canHit'],
  [3210, 'slag_three'], [3210, 'metalHit'], [3750, 'gate_six'], [3750, 'canHit'],
  [4130, 'reloadStart'], [4297, 'brassSpill'], [4530, 'roundSeat'], [4930, 'reloadSeat'],
  ...Array.from({ length: 6 }, (_, i) => [5400 + 150 * i, 'fan_wheel']),
  [6320, 'flash_drum'], [6620, 'flash_drum'], [6920, 'flash_drum'],
  [7150, 'footstep'], [7460, 'footstep'], [7570, 'spearSwing'], [7640, 'spearHit'], [7890, 'spearGuard'],
  [18812, 'jump'], [22300, 'ratchetShot'], [23400, 'dryClick'],
  ...scenes.busy.events.map(([ms, id]) => [8100 + ms, id]),
  ...Object.entries(segments).flatMap(([name, start]) => scenes[name].events.map(([ms, id]) => [start + ms, id])),
] };

// Transfer the float output untouched so clipping and intersample peaks survive.
async function capture() {
  const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } });
  await server.listen();
  let browser;
  try {
    browser = await chromium.launch({ channel: 'chrome', chromiumSandbox: true });
    const page = await browser.newPage();
    await page.route('**/audit.html', route => route.fulfill({ contentType: 'text/html', body: '<title>Foley</title>' }));
    await page.goto(server.resolvedUrls.local[0] + 'audit.html');
    return await page.evaluate(async ({ rate, scenes }) => {
      const { RangeMix } = await import('/src/audio/rangeAudio.ts');
      const results = {};
      for (const [name, { ms, events }] of Object.entries(scenes)) {
        const context = new OfflineAudioContext(2, rate * ms / 1000, rate);
        const mix = new RangeMix(context);
        events.sort(([a], [b]) => a - b);
        for (const [start, id] of events) mix.start(id, start / 1000);
        const buffer = await context.startRendering();
        const channels = [0, 1].map(index => {
          const bytes = new Uint8Array(buffer.getChannelData(index).buffer);
          let binary = '';
          for (let i = 0; i < bytes.length; i += 16384) binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
          return btoa(binary);
        });
        results[name] = { channels, events };
        mix.dispose();
      }
      return results;
    }, { rate, scenes });
  } finally {
    await browser?.close();
    await server.close();
  }
}

function wav(channels) {
  const bytes = channels[0].length * 4;
  const header = Buffer.alloc(44);
  header.write('RIFF');
  header.writeUInt32LE(bytes + 36, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(2, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 4, 28);
  header.writeUInt16LE(4, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(bytes, 40);
  const data = Buffer.alloc(bytes);
  for (const [c, samples] of channels.entries()) {
    for (let i = 0; i < samples.length; i++) data.writeInt16LE(Math.round(samples[i] * 32767), 4 * i + 2 * c);
  }
  return Buffer.concat([header, data]);
}

// Four-times true-peak estimate using 32-tap windowed sinc interpolation.
const phases = [0.25, 0.5, 0.75].map(fraction => {
  const taps = Float64Array.from({ length: 32 }, (_, i) => {
    const x = Math.PI * (i - 15 - fraction);
    return Math.sin(x) / x * (0.5 + 0.5 * Math.cos(x / 16));
  });
  const sum = taps.reduce((a, b) => a + b);
  return taps.map(x => x / sum);
});

function truePeak(samples) {
  let peak = 0;
  const padded = new Float32Array(samples.length + 32);
  padded.set(samples, 15);
  for (const taps of phases) {
    for (let i = 0; i < samples.length; i++) {
      let y = 0;
      for (let t = 0; t < taps.length; t++) y += taps[t] * padded[i + t];
      peak = Math.max(peak, Math.abs(y));
    }
  }
  return peak;
}

// Non-overlapping one-second FFTs. Zero-pad the last block, then use Parseval
// to sum one-sided band powers relative to total signal power across both ears.
const bands = { sub: [59, 82], body: [250, 600], scoop: [1000, 1400], breech: [2200, 2400], presence: [2500, 4500],
  hiss: [4500, 8500], heel: [65, 135], grit: [300, 1400] };
function powers(channels) {
  const totals = Object.fromEntries(Object.keys(bands).map(key => [key, 0]));
  const size = 65536;
  for (const samples of channels) {
    for (let offset = 0; offset < samples.length; offset += rate) {
      const re = new Float64Array(size);
      const im = new Float64Array(size);
      re.set(samples.subarray(offset, offset + rate));
      for (let i = 1, j = 0; i < size; i++) {
        let bit = size >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) [re[i], re[j]] = [re[j], re[i]];
      }
      for (let width = 2; width <= size; width *= 2) {
        for (let k = 0; k < width / 2; k++) {
          const a = Math.cos(-2 * Math.PI * k / width), b = Math.sin(-2 * Math.PI * k / width);
          for (let i = k; i < size; i += width) {
            const j = i + width / 2;
            const x = a * re[j] - b * im[j], y = a * im[j] + b * re[j];
            re[j] = re[i] - x;
            im[j] = im[i] - y;
            re[i] += x;
            im[i] += y;
          }
        }
      }
      for (const [key, [lo, hi]] of Object.entries(bands)) {
        for (let k = Math.ceil(lo * size / rate); k <= hi * size / rate; k++) {
          totals[key] += 2 * (re[k] ** 2 + im[k] ** 2) / size;
        }
      }
    }
  }
  return totals;
}

const round = x => Math.round(x * 100) / 100;
const db = x => 10 * Math.log10(x);
function measure(channels) {
  let peak = 0, sum = 0, clips = 0;
  for (const samples of channels) {
    for (const s of samples) {
      if (!Number.isFinite(s)) throw new Error('Invalid sample');
      peak = Math.max(peak, Math.abs(s));
      if (Math.abs(s) >= 1) clips++;
      sum += s * s;
    }
  }
  if (!sum) throw new Error('Silent audit window');
  const rms = sum / (channels[0].length * 2);
  const bandDb = {};
  for (const [key, power] of Object.entries(powers(channels))) bandDb[key] = round(db(power / sum));
  return { peakDbfs: round(db(peak ** 2)), rmsDbfs: round(db(rms)), crestDb: round(db(peak ** 2 / rms)),
    truePeakDbtp: round(db(Math.max(peak, ...channels.map(truePeak)) ** 2)), clips, bandDb };
}

const data = await capture();
const results = {};
await mkdir('test-results/range-audit', { recursive: true });
for (const [name, { channels, events }] of Object.entries(data)) {
  const pcm = channels.map(encoded => {
    const bytes = Buffer.from(encoded, 'base64');
    return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
  });
  results[name] = { ...measure(pcm), events };
  if (name === 'flame') {
    for (const [part, from, to] of [['valve', 1, 25], ['ignition', 28, 116], ['held', 300, 1980], ['off', 2020, 2180]]) {
      results[part] = measure(pcm.map(channel => channel.subarray(from * rate / 1000, to * rate / 1000)));
    }
    if (pcm.some(channel => channel.subarray(2.3 * rate).some(x => Math.abs(x) > 1e-5))) {
      throw new Error('Flame still audible 300 ms after release');
    }
  }
  if (name === 'audition') await writeFile(output + '.wav', wav(pcm));
}
const meanSub = ids => db(ids.reduce((sum, id) => sum + 10 ** (results[id].bandDb.sub / 10), 0) / ids.length);
const subDeltaDb = round(meanSub(rapid) - meanSub(heavy));
console.table(Object.entries(results).map(([name, { events, bandDb, ...stats }]) => ({ name, ...stats, ...bandDb })));
console.log('Rapid minus heavy 59–82 Hz energy share (dB)', subDeltaDb);
await writeFile(output + '.json', JSON.stringify({ rate, bandsHz: bands, subDeltaDb, segmentsMs: segments, results }, null, 2) + '\n');
if (Object.values(results).some(r => r.clips || r.truePeakDbtp > -1) ||
    [...heavy, ...rapid, 'gate_six'].some(id => results[id].crestDb < 19.5) ||
    [results.walk, results.sprint, results.landing].some(r =>
      r.bandDb.heel < -6 || r.bandDb.grit < -12 || r.bandDb.hiss > -30) ||
    results.sprint.rmsDbfs < results.walk.rmsDbfs + 2 ||
    results.ignition.rmsDbfs < results.held.rmsDbfs + 2 || results.held.rmsDbfs < -24 ||
    results.held.bandDb.body < -9 || results.held.bandDb.hiss < -16 ||
    [results.valve, results.off].some(r => r.bandDb.hiss < results.held.bandDb.hiss + 5) ||
    [results.audition, results.busy, results.spread].some(r => r.crestDb < 18 || r.crestDb > 22) ||
    results.reload.crestDb < 20 ||
    results.cylinder.crestDb < 20 || Math.abs(subDeltaDb + 7) > 1) process.exitCode = 1;
