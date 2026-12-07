import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

function createCRC32Table() {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
}

const crcTable = createCRC32Table();

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = data.length;
  const chunk = Buffer.alloc(8 + len + 4);
  chunk.writeUInt32BE(len, 0);
  chunk.write(type, 4, 4, 'ascii');
  data.copy(chunk, 8);
  const typeAndData = chunk.subarray(4, 8 + len);
  const crc = crc32(typeAndData);
  chunk.writeUInt32BE(crc, 8 + len);
  return chunk;
}

function createPng(width, height, drawFn) {
  // Signature
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8; // 8 bits per channel
  ihdrData[9] = 6; // RGBA
  ihdrData[10] = 0; // compression
  ihdrData[11] = 0; // filter
  ihdrData[12] = 0; // interlace
  const ihdrChunk = makeChunk('IHDR', ihdrData);

  // Scanlines with filter byte 0 at start of each row
  const rowSize = 1 + width * 4;
  const rawData = Buffer.alloc(rowSize * height);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * rowSize;
    rawData[rowOffset] = 0; // None filter
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = drawFn(x, y, width, height);
      const pxOffset = rowOffset + 1 + x * 4;
      rawData[pxOffset] = r;
      rawData[pxOffset + 1] = g;
      rawData[pxOffset + 2] = b;
      rawData[pxOffset + 3] = a;
    }
  }

  const deflated = zlib.deflateSync(rawData);
  const idatChunk = makeChunk('IDAT', deflated);
  const iendChunk = makeChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

// Icon drawer: Stylish orange-to-amber gradient with soundwave and studio mic symbol
function drawAppIcon(isMaskable) {
  return (x, y, w, h) => {
    const nx = x / w;
    const ny = y / h;
    const cx = 0.5;
    const cy = 0.5;
    const dx = nx - cx;
    const dy = ny - cy;
    const dist = Math.sqrt(dx * dx + dy * dy);

    // Background gradient: Deep Warm Charcoal to Radiant Egypt Sunset Orange (#1a1a1a to #ff4e00)
    let r = Math.round(26 + (255 - 26) * (nx * 0.4 + ny * 0.6));
    let g = Math.round(26 + (78 - 26) * (nx * 0.3 + ny * 0.7));
    let b = Math.round(26 + (0 - 26) * (nx * 0.2 + ny * 0.8));
    let a = 255;

    // Rounded corner squircle for non-maskable icons
    if (!isMaskable) {
      // Smooth rounded rect (corner radius 22% of size)
      const radius = 0.22;
      const qx = Math.max(Math.abs(dx) - (0.5 - radius), 0);
      const qy = Math.max(Math.abs(dy) - (0.5 - radius), 0);
      const cornerDist = Math.sqrt(qx * qx + qy * qy);
      if (cornerDist > radius) {
        return [0, 0, 0, 0]; // Transparent outside icon bounds
      }
    }

    // Inner glowing badge circle
    const scale = isMaskable ? 0.72 : 0.84;
    const innerDist = dist / scale;

    if (innerDist < 0.44) {
      // Studio Mic & Soundwave visualization
      const inScaleX = (nx - cx) / scale;
      const inScaleY = (ny - cy) / scale;

      // 5 soundwave vertical bars
      const barPositions = [-0.22, -0.11, 0, 0.11, 0.22];
      const barHeights = [0.12, 0.24, 0.32, 0.24, 0.12];
      const barWidth = 0.038;

      let inBar = false;
      for (let i = 0; i < barPositions.length; i++) {
        const bx = barPositions[i];
        const bh = barHeights[i];
        if (Math.abs(inScaleX - bx) <= barWidth && Math.abs(inScaleY) <= bh) {
          inBar = true;
          break;
        }
      }

      if (inBar) {
        // Bright white/gold soundwave
        return [255, 255, 255, 255];
      }

      // Mic base ring / sound arc below bars
      const arcDist = Math.sqrt(inScaleX * inScaleX + (inScaleY - 0.05) * (inScaleY - 0.05));
      if (arcDist >= 0.26 && arcDist <= 0.30 && inScaleY > 0.02) {
        return [255, 215, 0, 240];
      }

      // Center glow
      const glow = 1 - Math.min(innerDist / 0.44, 1);
      r = Math.min(255, Math.round(r + 60 * glow));
      g = Math.min(255, Math.round(g + 30 * glow));
    }

    return [r, g, b, a];
  };
}

const publicDir = path.resolve(process.cwd(), 'public');
if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

// Generate PWA icons
fs.writeFileSync(path.join(publicDir, 'pwa-192x192.png'), createPng(192, 192, drawAppIcon(false)));
fs.writeFileSync(path.join(publicDir, 'pwa-512x512.png'), createPng(512, 512, drawAppIcon(false)));
fs.writeFileSync(path.join(publicDir, 'pwa-maskable-512x512.png'), createPng(512, 512, drawAppIcon(true)));
fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), createPng(180, 180, drawAppIcon(false)));
fs.writeFileSync(path.join(publicDir, 'favicon.ico'), createPng(32, 32, drawAppIcon(false)));

console.log('Successfully generated all PWA icons in /public!');
