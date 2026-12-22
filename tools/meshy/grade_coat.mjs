// Grades the female navigator's coat to the male's navy, in place, inside the shipped GLB.
//   node tools/meshy/grade_coat.mjs [target.glb] [reference.glb]
// Both pirates wear one crew uniform, but Meshy painted hers at about half the brightness, so at
// gameplay distance she read as black beside him. Only untinted navy texels move (blue clearly
// above red, crew mask empty): each is scaled per channel in linear light by the ratio of the two
// atlases' median navy, which keeps the painted folds. Skin, hair, leather, piping, the charcoal
// hat and the crew mask are untouched. Re-running is a no-op once the medians agree. Follow with
// manifest.mjs, because the GLB's size and hash change.
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateSync, deflateSync, crc32 } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/assets/player-character');
const targetPath = process.argv[2] || path.join(DIR, 'navigator-female.glb');
const referencePath = process.argv[3] || path.join(DIR, 'navigator-meshy.glb');

function readGlb(file) {
  const bytes = readFileSync(file), jsonLength = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength)), bin = bytes.subarray(28 + jsonLength);
  const view = json.bufferViews[json.images[0].bufferView], start = view.byteOffset || 0;
  return { json, bin, view, start, png: bin.subarray(start, start + view.byteLength) };
}
const paeth = (a, b, c) => { const p = a + b - c, x = Math.abs(p - a), y = Math.abs(p - b), z = Math.abs(p - c); return x <= y && x <= z ? a : y <= z ? b : c; };
function decode(png) {
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20), idat = [], other = [];
  if (png[24] !== 8 || png[25] !== 6 || png[28] !== 0) throw new Error('expected a non-interlaced 8-bit RGBA PNG');
  for (let at = 8; at < png.length;) {
    const length = png.readUInt32BE(at), type = png.toString('ascii', at + 4, at + 8);
    if (type === 'IDAT') idat.push(png.subarray(at + 8, at + 8 + length));
    else if (type !== 'IEND') other.push(png.subarray(at, at + length + 12));
    at += length + 12;
  }
  const rows = inflateSync(Buffer.concat(idat)), stride = width * 4, pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = rows[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const i = y * stride + x, left = x >= 4 ? pixels[i - 4] : 0, up = y ? pixels[i - stride] : 0, corner = y && x >= 4 ? pixels[i - stride - 4] : 0;
      const guess = filter === 1 ? left : filter === 2 ? up : filter === 3 ? (left + up) >> 1 : filter === 4 ? paeth(left, up, corner) : 0;
      pixels[i] = rows[y * (stride + 1) + 1 + x] + guess;
    }
  }
  return { width, height, pixels, other };
}
function encode({ width, height, pixels, other }) {
  const stride = width * 4, rows = Buffer.alloc((stride + 1) * height), trial = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    let best = Infinity;
    for (let filter = 0; filter < 5; filter++) {
      let cost = 0;
      for (let x = 0; x < stride; x++) {
        const i = y * stride + x, left = x >= 4 ? pixels[i - 4] : 0, up = y ? pixels[i - stride] : 0, corner = y && x >= 4 ? pixels[i - stride - 4] : 0;
        trial[x] = pixels[i] - (filter === 1 ? left : filter === 2 ? up : filter === 3 ? (left + up) >> 1 : filter === 4 ? paeth(left, up, corner) : 0);
        cost += trial[x] < 128 ? trial[x] : 256 - trial[x];
      }
      if (cost < best) { best = cost; rows[y * (stride + 1)] = filter; trial.copy(rows, y * (stride + 1) + 1); }
    }
  }
  const chunk = (type, data) => {
    const out = Buffer.alloc(data.length + 12); out.writeUInt32BE(data.length, 0); out.write(type, 4, 'ascii'); data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length); return out;
  };
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), ...other, chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const linear = Float64Array.from({ length: 256 }, (_, v) => { const c = v / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
const srgb = c => Math.round(255 * Math.min(1, c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055));
const smooth = (lo, hi, v) => { const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo))); return t * t * (3 - 2 * t); };
// How navy a texel is: 1 for coat cloth, 0 for charcoal, leather, skin or anything crew-tinted.
function navyWeight(r, g, b, a) {
  if (b < 12 || b > 170 || g > b) return 0;
  return smooth(.16, .32, (b - r) / b) * (1 - smooth(0, 40, a));
}
function medianNavy(pixels) {
  const histogram = [0, 1, 2].map(() => new Uint32Array(256)); let total = 0;
  for (let i = 0; i < pixels.length; i += 4) if (navyWeight(pixels[i], pixels[i + 1], pixels[i + 2], pixels[i + 3]) > .9) {
    total++; for (let c = 0; c < 3; c++) histogram[c][pixels[i + c]]++;
  }
  return histogram.map(counts => { let seen = 0, v = 0; while ((seen += counts[v]) < total / 2) v++; return v; });
}

const glb = readGlb(targetPath), image = decode(glb.png);
const want = medianNavy(decode(readGlb(referencePath).png).pixels), have = medianNavy(image.pixels);
console.log('median navy: reference', want, 'target', have);
if (want.every((v, c) => Math.abs(v - have[c]) <= 2)) { console.log('already matched, nothing written'); process.exit(0); }
const gain = want.map((v, c) => linear[v] / linear[have[c]]);
for (let i = 0; i < image.pixels.length; i += 4) {
  const weight = navyWeight(image.pixels[i], image.pixels[i + 1], image.pixels[i + 2], image.pixels[i + 3]);
  if (weight) for (let c = 0; c < 3; c++) image.pixels[i + c] = srgb(linear[image.pixels[i + c]] * (1 + (gain[c] - 1) * weight));
}
const png = encode(image), pad = n => (4 - n % 4) % 4;
const delta = png.length + pad(png.length) - (glb.view.byteLength + pad(glb.view.byteLength)), oldEnd = glb.start + glb.view.byteLength;
for (const view of glb.json.bufferViews) if (view !== glb.view && (view.byteOffset || 0) > glb.start) view.byteOffset += delta;
const bin = Buffer.concat([glb.bin.subarray(0, glb.start), png, Buffer.alloc(pad(png.length)), glb.bin.subarray(oldEnd + pad(glb.view.byteLength))]);
glb.view.byteLength = png.length; glb.json.buffers[0].byteLength = bin.length;
const text = Buffer.from(JSON.stringify(glb.json)), json = Buffer.concat([text, Buffer.alloc(pad(text.length), 0x20)]);
const header = Buffer.alloc(20), binHeader = Buffer.alloc(8);
header.write('glTF', 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(28 + json.length + bin.length, 8); header.writeUInt32LE(json.length, 12); header.writeUInt32LE(0x4e4f534a, 16);
binHeader.writeUInt32LE(bin.length, 0); binHeader.writeUInt32LE(0x004e4942, 4);
writeFileSync(targetPath, Buffer.concat([header, json, binHeader, bin]));
console.log('graded', targetPath, 'navy', have, '->', medianNavy(image.pixels), `png ${png.length} bytes`);
