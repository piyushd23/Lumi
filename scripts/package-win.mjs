// Builds dist/NotchPulse-win32-x64/NotchPulse.exe and optionally zips it for distribution.
// Usage: node scripts/package-win.mjs [--zip]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

// Fetch Kokoro-82M voice model once if missing, so offline TTS works out of the box.
const kokoroModel = path.join(root, 'node_modules/@huggingface/transformers/.cache/onnx-community/Kokoro-82M-v1.0-ONNX/onnx/model_quantized.onnx');
if (!fs.existsSync(kokoroModel)) {
  try {
    execFileSync(process.execPath, ['-e', "import('./server/kokoro.ts').then(async (k) => { k.startKokoro(); while (!k.kokoroReady()) await new Promise((r) => setTimeout(r, 500)); process.exit(0) })"], { stdio: 'inherit' });
  } catch { /* onnxruntime may exit non-zero after download */ }
}

const args = [
  '--yes', '@electron/packager', '.', 'Lumi',
  '--platform=win32', '--arch=x64', '--out=dist', '--overwrite',
  '--icon=assets/icon/lumi.ico',
  '--app-bundle-id=com.lumi.assistant',
  '--no-prune', '--no-asar',
  '--ignore=^/(dist|test|docs|site|videos|\\.git|\\.claude|rig-work|native)($|/)',
  '--ignore=\\.(log|map)$',
  '--ignore=^/(README\\.md|tsconfig\\.json|package-lock\\.json|\\.gitignore|assets/concept|scripts/(readme-shots|site-video|package\\.sh|icons\\.swift|Info\\.extra\\.plist))($|/)',
  '--ignore=^/node_modules/(\\.vitest-cache|electron|@electron-internal|typescript|@typescript|vitest|@vitest|@types|onnxruntime-web)($|/)',
  '--ignore=^/node_modules/onnxruntime-node/bin/napi-v[0-9]+/(linux|darwin|win32/arm64)($|/)',
  '--ignore=^/node_modules/@huggingface/transformers/dist/(ort-wasm.*|transformers(\\.min)?\\.js|transformers\\.web.*)$',
];

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
execFileSync(npx, args, { stdio: 'inherit', shell: process.platform === 'win32' });

if (process.argv.includes('--zip')) {
  const outDir = path.join(root, 'dist', 'Lumi-win32-x64');
  const zipPath = path.join(root, 'dist', `Lumi-${pkg.version}-win-x64.zip`);
  fs.rmSync(zipPath, { force: true });
  if (process.platform === 'win32') {
    execFileSync('powershell', ['-NoProfile', '-Command', `Compress-Archive -Path '${outDir}\\*' -DestinationPath '${zipPath}' -Force`], { stdio: 'inherit' });
  } else {
    execFileSync('zip', ['-rq', zipPath, 'Lumi-win32-x64'], { cwd: path.join(root, 'dist'), stdio: 'inherit' });
  }
  console.log(`ZIP: ${zipPath}`);
}
