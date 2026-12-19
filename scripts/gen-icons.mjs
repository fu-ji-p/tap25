// アイコン（単色背景 + 5×5 ドット）を生成する。依存パッケージなしで SVG と PNG を書き出す。
// 使い方: node scripts/gen-icons.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
mkdirSync(OUT, { recursive: true });

const BG = [0x1f, 0x3a, 0x68];
const DOT = [0xe9, 0xee, 0xfb];
const LIT = [0xff, 0xd2, 0x3f];
// 0〜1 の座標。マスカブル用の安全領域（中心から半径 0.4）に収まる配置
const START = 0.26;
const PITCH = 0.12;
const R = 0.044;
const LIT_SET = new Set([0, 6, 12, 18, 24]); // 対角線を黄色に

const dots = [];
for (let r = 0; r < 5; r++) {
  for (let c = 0; c < 5; c++) {
    const i = r * 5 + c;
    dots.push({ x: START + c * PITCH, y: START + r * PITCH, color: LIT_SET.has(i) ? LIT : DOT });
  }
}

const hex = (rgb) => '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('');

// ---- SVG ----
const svg = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">',
  `<rect width="512" height="512" fill="${hex(BG)}"/>`,
  ...dots.map(
    (d) => `<circle cx="${(d.x * 512).toFixed(2)}" cy="${(d.y * 512).toFixed(2)}" r="${(R * 512).toFixed(2)}" fill="${hex(d.color)}"/>`,
  ),
  '</svg>',
  '',
].join('\n');
writeFileSync(join(OUT, 'icon.svg'), svg);

// ---- PNG ----
const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function renderPng(size) {
  const SS = 4; // 4×4 のスーパーサンプリングでなめらかにする
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0; // フィルターなし
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const u = (x + (sx + 0.5) / SS) / size;
          const v = (y + (sy + 0.5) / SS) / size;
          let col = BG;
          for (const d of dots) {
            const dx = u - d.x, dy = v - d.y;
            if (dx * dx + dy * dy <= R * R) { col = d.color; break; }
          }
          r += col[0]; g += col[1]; b += col[2];
        }
      }
      const n = SS * SS;
      const o = y * (size * 3 + 1) + 1 + x * 3;
      raw[o] = Math.round(r / n);
      raw[o + 1] = Math.round(g / n);
      raw[o + 2] = Math.round(b / n);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // ビット深度
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const targets = [
  ['pwa-192.png', 192],
  ['pwa-512.png', 512],
  ['maskable-512.png', 512],
  ['apple-touch-icon.png', 180],
];
for (const [name, size] of targets) writeFileSync(join(OUT, name), renderPng(size));
console.log('icons written to', OUT);
