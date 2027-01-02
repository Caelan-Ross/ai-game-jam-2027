// Tileable earth pigment in its own layer, combined with the original 1K
// concrete albedo in the renderer. The concrete normal and roughness stay intact.
import sharp from 'sharp';
import seedrandom from 'seedrandom';

export async function dust(filename) {
  const random = seedrandom('switchyard-yard-dust');
  const paths = ['<rect width="1000" height="1000" fill="#cdb191"/>'];
  function mark(x, y, w, h, slope, fill, opacity) {
    const points = [];
    for (let i = 0; i < 10; i++) {
      const theta = Math.PI * i / 5;
      const dx = w * Math.cos(theta) * (0.46 + random() * 0.54);
      const dy = h * Math.sin(theta) * (0.52 + random() * 0.48);
      points.push(dx.toFixed(2) + ',' + (dy + slope * dx).toFixed(2));
    }
    const sx = x < w ? [0, 1000] : x + w > 1000 ? [0, -1000] : [0];
    const reach = h + w * Math.abs(slope);
    const sy = y < reach ? [0, 1000] : y + reach > 1000 ? [0, -1000] : [0];
    for (const u of sx) for (const v of sy) {
      paths.push(`<polygon transform="translate(${(x + u).toFixed(2)} ${(y + v).toFixed(2)})" fill="${fill}" opacity="${opacity}" points="${points.join(' ')}"/>`);
    }
  }
  // Clay patches and long, dry brush pulls cut through the aggregate.
  for (let i = 0; i < 540; i++) {
    const x = 1000 * random(), y = 1000 * random(), slope = random() * 0.7 - 0.24;
    const w = 30 + 198 * random(), h = 4 + 63 * random() ** 2;
    const ink = i % 3 ? '#fff1cc' : '#6a4736';
    mark(x, y, w, h, slope, ink, 0.1);
    for (let j = 0; j < 4; j++) {
      mark(x, y + h * random(), w * random(), 1 + h * 0.15, slope, ink, 0.07);
    }
  }
  for (let i = 0; i < 14500; i++) {
    const x = 1000 * random(), y = 1000 * random(), r = 0.5 + 5.2 * random() ** 8;
    mark(x, y, 1.4 * r, r, random() - 0.43, i % 4 ? '#493227' : '#fff6d5', 0.27);
    if (r > 2.7) mark(x, y - r * 0.34, 1.29 * r, 0.78 * r, 0.15, '#ffe5b7', 0.48);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="2048" viewBox="0 0 1000 1000">${paths.join('')}</svg>`;
  await sharp(Buffer.from(svg)).webp({ quality: 94 }).toFile(filename);
}
