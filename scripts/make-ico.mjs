// Generates a multi-size Windows .ico (16, 32, 48, 64, 128, 256) from assets/icon/notchpulse.png
// using PNG-in-ICO format (supported on Windows Vista+ with zero external dependencies).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const srcPng = path.join(root, 'assets/icon/lumi.png');
const outIco = path.join(root, 'assets/icon/lumi.ico');

const sizes = [16, 32, 48, 64, 128, 256];
const images = [];

for (const size of sizes) {
  const tmp = path.join(root, `assets/icon/.tmp-${size}.png`);
  if (process.platform === 'darwin') {
    execFileSync('sips', ['-z', String(size), String(size), srcPng, '--out', tmp], { stdio: 'ignore' });
    images.push({ size, data: fs.readFileSync(tmp) });
    fs.rmSync(tmp, { force: true });
  } else {
    images.push({ size, data: fs.readFileSync(srcPng) });
    break;
  }
}

// ICO header: 6 bytes (reserved=0, type=1, count)
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(images.length, 4);

const entries = Buffer.alloc(16 * images.length);
let offset = 6 + entries.length;

images.forEach((img, i) => {
  const pos = i * 16;
  entries.writeUInt8(img.size >= 256 ? 0 : img.size, pos);     // width (0 = 256)
  entries.writeUInt8(img.size >= 256 ? 0 : img.size, pos + 1); // height (0 = 256)
  entries.writeUInt8(0, pos + 2);                              // palette
  entries.writeUInt8(0, pos + 3);                              // reserved
  entries.writeUInt16LE(1, pos + 4);                           // color planes
  entries.writeUInt16LE(32, pos + 6);                          // bits per pixel
  entries.writeUInt32LE(img.data.length, pos + 8);             // size
  entries.writeUInt32LE(offset, pos + 12);                     // offset
  offset += img.data.length;
});

fs.writeFileSync(outIco, Buffer.concat([header, entries, ...images.map((img) => img.data)]));
console.log(`Generated ${outIco} (${images.length} sizes)`);
