// Run from the repository root: node scripts/range-materials/generate.mjs
// Offline only. Uses the lockfile's sharp, seedrandom and
// simplex-noise. Vector coverage, material layers and relief are authored together.
// No mask, including a normal, is reconstructed from the color image.
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';
import seedrandom from 'seedrandom';
import { createNoise2D } from 'simplex-noise';
import { dust } from './dust.mjs';
import { graffiti, hook, kin, sawblade, tally } from './illustrations.mjs';

const output = 'assets/authored/range/';
await mkdir(output, { recursive: true });
const cell = 768, pad = 32, size = cell - 2 * pad, width = cell * 4;
const slots = [
  'steel', 'yellow', 'timber', 'sheet',
  'girder', 'plain', 'saw', 'kin',
  'polished', 'rust', 'leather', 'cloth',
  'tally', 'skin', 'graffiti', 'graffitiAlt', 'red', 'hook',
];
const clamp = x => Math.min(Math.max(0, x), 1);
const step = (a, b, t) => clamp((t - a) / (b - a));
const mix = (a, b, t) => a + (b - a) * t;
const byte = n => Math.max(0, Math.min(255, Math.round(n)));
const rgb = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

async function raster(svg, w = size, h = size) {
  const source = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 1000 ${1000 * h / w}">${svg}</svg>`;
  return sharp(Buffer.from(source)).ensureAlpha().raw().toBuffer();
}

// Tapered scuff groups. Keep broken edges and several different stroke widths
// within a single inked area so the scratches survive loss of the finest mip.
function cuts(random, count) {
  let strokes = '';
  for (let i = 0; i < count; i++) {
    const x = random() * 1000, y = random() * 1000;
    const length = 12 + random() ** 2 * 205, tilt = random() * 42 - 33;
    const depth = random() ** 2 * 5 + 1;
    strokes += `<g transform="translate(${x},${y}) rotate(${tilt})" fill="#fff">
      <path d="M0 0L${length * 0.72} ${depth} ${length} 0 ${length * 0.41} ${-depth * 0.4}Z"/>
      <path opacity=".7" d="M13 9l${length * 0.5} 1 -17 -3Z"/></g>`;
  }
  return strokes;
}

function bolts(x, y) {
  const dx = Math.min(...[0.065, 0.38, 0.69, 0.935].map(v => Math.abs(v - x)));
  const dy = y > 0.8 ? y - 0.938 : y - 0.061;
  const d = Math.hypot(dx, dy);
  const run = step(0.03, 0.006, dx) * step(0.36, 0, dy) * step(-0.055, 0, dy);
  return { run, d };
}

// A shaped wood knot pushes the grain around it. Grain bands and radial
// cracks have real depth, independent of the two-toned stain.
function timber(x, y, noise) {
  let grain = y + 0.017 * noise(x * 2, y * 4) + 0.003 * noise(x * 8, y * 29), knot = 0;
  for (const [cx, cy, radius] of [[0.238, 0.206, 0.16], [0.751, 0.69, 0.234]]) {
    const dx = (x - cx) / radius, dy = (y - cy) / radius * 2.95;
    const d = Math.hypot(dx, dy) + noise(x * 20, y * 33) * 0.04;
    grain += 0.037 * dy * Math.exp(-d * d);
    knot += step(0.86, 0.04, d) * (0.68 + Math.cos(d * 38) * 0.31);
  }
  const line = Math.sin(grain * 106 + 2.4 * noise(x * 1.4, grain * 8));
  const fiber = noise(x * 4.6, grain * 132) + 0.45 * noise(18 * x, grain * 330);
  const split = step(0.64, 0.94, noise(x * 3, grain * 82)) * step(0.3, 0.9, fiber);
  const dark = clamp(0.42 + line * 0.13 + fiber * 0.17 + knot + split * 0.6);
  return {
    color: rgb([182, 119, 70], [61, 31, 24], dark),
    height: 0.26 * line - 0.21 * fiber - 1.7 * split - 0.8 * knot,
    rough: 0.71 + 0.17 * dark, ao: 1 - 0.25 * split - 0.27 * knot, metal: 0,
  };
}

function hand(kind, x, y, noise) {
  const fold = y + 0.05 * noise(x * 2, y * 2) + 0.007 * noise(10 * x, 8 * y);
  const wrinkle = noise(x * 3, fold * 10) + 0.18 * noise(x * 9, fold * 46);
  const groove = step(0.54, 1.04, wrinkle);
  const skin = kind === 'skin', fabric = kind === 'cloth';
  const warp = Math.sin(680 * x + 0.72 * noise(31 * x, 29 * y));
  const weft = Math.sin(590 * y + 0.81 * noise(53 * x, 12 * y));
  const weave = (warp + weft) * 0.47 + warp * weft * 0.53;
  const pore = Math.abs(noise(63 * x, 86 * y) + noise(170 * x, 151 * y) * 0.27);
  const nap = skin ? 0.12 * pore : fabric ? weave : 1.4 * pore - 0.54;
  const shade = clamp(0.14 + 0.22 * wrinkle + 0.14 * nap + groove * 0.56);
  return {
    color: rgb(skin ? [255, 251, 248] : [252, 246, 239], skin ? [188, 142, 125] : [95, 92, 89], shade),
    height: (fabric ? 0.39 : 0.24) * nap - 1.6 * groove - 0.85 * wrinkle,
    rough: skin ? 0.66 + 0.06 * shade : 0.72 + 0.17 * shade,
    ao: 1 - groove * (skin ? 0.12 : 0.28), metal: 0,
  };
}

function oxide(layer, flakes, grit) {
  const pit = step(0.51, 0.88, flakes + 0.43 * grit - 0.27 * layer);
  const ridge = step(0.32, 0.44, layer + 0.16 * grit) * step(-0.41, 0.24, grit);
  const bloom = clamp(0.23 + layer * 0.37 + 0.17 * grit + 0.49 * ridge);
  const brown = rgb([86, 53, 40], [211, 112, 56], bloom);
  return {
    color: rgb(brown, [29, 25, 26], pit), height: 0.22 * grit + 0.79 * ridge - 1.46 * pit,
    rough: 0.82 + 0.11 * ridge - 0.018 * pit, metal: 0.035 + 0.11 * pit, ao: 1 - pit * 0.54,
  };
}

async function tile(kind) {
  const random = seedrandom('switchyard-' + kind), noise = createNoise2D(random);
  const label = kind === 'saw' || kind === 'kin', red = kind === 'red';
  const height = label ? size/4 : red || kind === 'hook' ? size*0.75 - 2*pad : size;
  const mural = kind === 'graffiti' || kind === 'graffitiAlt';
  const sheet = mural || kind === 'sheet', girder = kind === 'girder' || kind === 'hook';
  const polished = kind === 'polished', brushed = kind === 'steel' || polished;
  const painted = kind === 'yellow' || kind === 'tally' || red;
  const glove = kind === 'leather' || kind === 'cloth' || kind === 'skin';
  const wood = kind === 'timber', plain = kind === 'plain';
  const art = kind === 'hook' ? hook(random) : mural ? graffiti(kind === 'graffitiAlt', random)
    : kind === 'saw' ? sawblade() : kind === 'kin' ? kin()
    : kind === 'tally' ? `<path d="${tally()}" fill="white"/>` : '';
  const drawing = art && await raster(art, size, height);
  const yardMetal = sheet || girder;
  const hatchScale = yardMetal ? 0.5 : 1;
  const slashes = await raster(cuts(random, yardMetal ? 40 : polished ? 41 : 80), size, height);
  const fields = { color: Buffer.alloc(size * height * 3), orm: Buffer.alloc(size * height * 3),
    normal: Buffer.alloc(size * height * 3) };
  const elevation = new Float32Array(size * height);
  const index = (i, j) => Math.max(0, Math.min(height - 1, j)) * size + Math.max(0, Math.min(size - 1, i));

  for (let j = 0; j < height; j++) for (let i = 0; i < size; i++) {
    const x = i / size, y = j / height, p = index(i, j);
    const broad = noise(3.7 * x, 4.6 * y), flakes = noise(31 * x, 24 * y);
    const grit = noise(116 * x, 117 * y), tooth = noise(298 * x, 334 * y);
    const layer = broad * 0.62 + 0.37 * noise(10 * x, 9 * y) + flakes * 0.23 + 0.09 * grit;
    const edge = Math.min(x, y, 1 - x, 1 - y);
    const corner = Math.min(x, 1 - x) + Math.min(y, 1 - y);
    const rub = step(0.093, 0, edge) + step(0.23, 0, corner) * 0.58;
    const hatch = step(0.29, 0.85, Math.sin((337 * x + 215 * y) * hatchScale + flakes * 0.87 + broad * 4));
    const cross = step(0.54, 0.9, Math.sin((183 * x - 307 * y) * hatchScale + layer * 8));
    const scratch = slashes[4 * p + 3] / 255;
    const cut = slashes[4 * index(i, j - 2) + 3] / 255;
    const brush = noise(5.1 * x, 107 * y) + noise(9.2 * x, 317 * y) * 0.5;
    const impact = noise(17 * x, 17 * y) + flakes * 0.29 + grit * 0.25 + tooth * 0.08;
    const soot = step(0.17, 0.92, -layer + rub * 0.41);
    const damage = 0.59 * impact + rub * 0.8 + scratch * 0.71;
    const rust = oxide(layer, flakes, grit);
    let color, h, rough, metal, ao = 1;
    if (wood || glove) {
      const base = wood ? timber(x, y, noise) : hand(kind, x, y, noise);
      ({ color, height: h, rough, metal, ao } = base);
      if (kind === 'leather') {
        const crease = y - 0.86 + 0.015 * broad;
        const seam = step(0.021, 0.002, Math.abs(crease));
        const stitch = step(0.008, 0.003, Math.abs(crease - 0.023))
          * step(-0.37, 0.12, Math.sin(x * 142 + crease * 104));
        color = rgb(rgb(color, [58, 47, 43], seam), [255, 221, 167], stitch);
        ao -= seam * 0.33;
        h += 1.44 * stitch - 2.57 * seam;
      }
    } else if (kind === 'rust') {
      ({ color, height: h, rough, metal, ao } = rust);
    } else if (brushed) {
      const streak = Math.round(noise(2 * x, 17 * y) * 3) * 0.028;
      const heat = step(0.05, 0.89, layer + streak + brush * 0.11);
      color = rgb([210, 224, 236], [156, 146, 138], heat);
      if (polished) color = rgb(color, [255, 254, 244], 0.42);
      rough = polished ? 0.31 + 0.058 * heat : 0.387 + 0.156 * heat;
      metal = polished ? 0.987 - 0.072 * heat : 0.953 - 0.146 * heat;
      h = (0.107 * brush + flakes * 0.13 + tooth * 0.041) * (polished ? 0.62 : 1);
      const polish = step(0.62, 0.93, damage);
      color = rgb(color, [253, 249, 232], polish);
      metal = mix(metal, 0.98, polish);
      rough = mix(rough, polished ? 0.30 : 0.38, polish);
    } else if (plain) {
      color = [250, 250, 248];
      rough = 0.78 + layer * 0.08;
      metal = h = 0;
    } else if (painted) {
      const chip = step(0.885, 0.914, damage + (red ? 0.068*step(0.09,0,edge) : 0));
      const lip = step(0.721, 0.765, damage);
      const stain = clamp(0.33 + 0.37 * layer + brush * 0.06 + rub * 0.16);
      color = red ? rgb([237,82,56],[139,33,25],stain) : rgb([255,196,54],[202,116,18],stain);
      color = rgb(color, [87, 50, 33], lip);
      color = rgb(color, rgb([159, 163, 163], [255, 246, 210], clamp(impact)), chip);
      h = -0.64 * lip - 1.68 * chip + 0.048 * tooth + 0.07 * brush;
      metal = mix(0.025 + 0.04 * stain, 0.95, chip);
      rough = mix(0.663 + 0.129 * stain, 0.309, chip);
      ao = 1 - (lip - chip) * 0.43;
    } else if (label) {
      color = kind === 'saw' ? [40, 39, 33] : [47, 36, 32];
      rough = 0.74;
      metal = 0;
      h = brush * 0.064;
    } else {
      const { d, run } = bolts(x, y);
      const ridge = sheet ? Math.cos(2 * Math.PI * 9 * (x - 0.062)) : 0;
      const wave = clamp(0.48 + ridge * 1.47);
      const streak = noise(53 * x, 3.1 * y);
      const peel = layer * 0.7 + 0.18 * impact + rub * 0.46 + run * 0.76 + streak * 0.15;
      const corroded = step(0.45, 0.51, peel);
      const stain = step(0.09, 0.47, peel);
      color = rgb(girder ? [188, 191, 193] : [238, 229, 211], [174, 107, 68], stain * 0.79);
      color = rgb(color, rust.color, corroded);
      rough = mix(girder ? 0.55 : 0.72, rust.rough, corroded);
      metal = mix(girder ? 0.63 : 0.05, rust.metal, corroded);
      h = wave * 2.56 + 0.13 * streak + (rust.height - 0.94) * corroded;
      ao = 1 - 0.17 * (1 - wave) - (1 - rust.ao) * corroded;
      const ring = step(0.025, 0.019, d), bolt = step(0.017, 0.014, d);
      color = rgb(rgb(color, [45, 34, 31], ring), [151, 144, 132], bolt);
      h += 4.24 * bolt - 1.28 * ring;
      metal = mix(metal, 0.9, bolt);
      rough = mix(rough, 0.49, bolt);
      ao -= 0.24 * (ring - bolt);
      if (sheet) color = color.map(v => v * (0.82 + wave * 0.18));
    }
    // Ink follows the folds and contact edges, with slashed highlights cut
    // across it. Worn paint and unpainted metal retain separate responses.
    const crease = clamp(soot + (1 - ao) * 2.6 + step(0.045, 0.003, edge) * 0.34);
    const strength = plain ? 0.12 : label || kind === 'skin' ? 0.32 : polished ? 0.56 : 1;
    const ink = (0.51 * hatch + 0.35 * cross * soot) * crease * (yardMetal ? 0.5 : 1);
    const block = Math.round(noise(x * 6, y * 14) * 2.5);
    const shade = 1 + strength * (block * 0.022 + layer * 0.082 + tooth * 0.038
      - 0.21 * soot - ink - scratch * 0.59 + cut * 0.49);
    color = color.map(v => v * shade);
    h -= strength * scratch * 0.68;
    if (drawing) {
      const k = index(i + Math.round(tooth * 0.73 + flakes * 1.35), j + Math.round(grit * 0.9));
      const coverage = drawing[k * 4 + 3] / 255;
      if (kind === 'tally') {
        const edge = drawing[index(i + 6, j - 5) * 4 + 3] / 255;
        color = rgb(rgb(color, [255, 244, 192], edge), [41, 36, 35], coverage);
        h -= 3.63 * coverage;
        ao *= 1 - coverage * 0.6;
        rough = mix(rough, 0.36, coverage);
        metal = mix(metal, 0.95, coverage);
      } else {
        const alpha = coverage * (1 - step(0.87, 1.17, impact) * 0.68 - scratch * 0.18);
        // The salvaged signs have faded to burnt ochre. Preserve the chalk,
        // ink and petrol-blue strokes, and leave the weapon stencils alone.
        let pigment = [0, 1, 2].map(c => drawing[k * 4 + c]);
        if (yardMetal && pigment[0] > 1.65 * pigment[1]) pigment = [141, 86, 51];
        pigment = pigment.map(v => v * (1 + layer * 0.085 + tooth * 0.038));
        color = rgb(color, pigment, alpha);
        h += 0.35 * alpha;
        rough = mix(rough, 0.72, alpha);
        metal = mix(metal, 0.018, alpha);
      }
    }
    elevation[p] = h;
    fields.color.set(color.map(byte), p * 3);
    fields.orm.set([byte(ao * 255), byte(rough * 255), byte(metal * 255)], p * 3);
  }
  // The image's positive Y points down. GL tangent-space positive V points up.
  for (let j = 0; j < height; j++) for (let i = 0; i < size; i++) {
    const dx = (elevation[index(i - 1, j)] - elevation[index(i + 1, j)]) * 0.5;
    const dy = (elevation[index(i, j + 1)] - elevation[index(i, j - 1)]) * 0.5;
    const scale = 127.5 / Math.hypot(dx, dy, 1);
    fields.normal.set([byte(127.5 + dx * scale), byte(127.5 + dy * scale), byte(127.5 + scale)], index(i, j) * 3);
  }
  return { fields, height };
}

async function atlas() {
  const maps = { color: [], normal: [], orm: [] };
  for (const [slot, name] of slots.entries()) {
    console.log('Baking', name);
    const { fields, height } = await tile(name);
    // Pack the two short stencils above the enamel and painted hook. Each
    // subcell has its own 32-pixel dilated gutter for trilinear filtering.
    const index = name === 'red' ? slots.indexOf('saw') : name === 'hook' ? slots.indexOf('kin') : slot;
    const offset = name === 'red' || name === 'hook' ? size/4 + 2*pad : 0;
    const rows = height + 2*pad;
    for (const key of Object.keys(maps)) {
      const input = await sharp(fields[key], { raw: { width: size, height, channels: 3 } })
        .extend({ top: pad, bottom: rows - height - pad, left: pad, right: pad, extendWith: 'copy' })
        .raw().toBuffer();
      maps[key].push({ input, left: index % 4 * cell, top: Math.floor(index / 4) * cell + offset,
        raw: { width: cell, height: rows, channels: 3 } });
    }
  }
  for (const [key, layers] of Object.entries(maps)) {
    const source = sharp({ create: { width, height: width, channels: 3, background: '#000' } })
      .composite(layers);
    const encoded = key === 'color' ? source.webp({ quality: 94, smartSubsample: true })
      : source.webp({ lossless: true, effort: 4 });
    console.log(key, await encoded.toFile(output + 'range-' + key + '.webp'));
  }
}

await atlas();
await dust(output + 'yard-dust.webp');
