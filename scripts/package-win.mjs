// Builds a single standalone Windows NSIS installer: dist/Lumi-<version>-win-x64.exe
// Uses @electron/packager to stage the exact runtime (with vite & Kokoro voice), then
// electron-builder --prepackaged to create a single .exe installer and removes unpacked folders.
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

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const unpacked = path.join(root, 'dist', 'Lumi-win32-x64');

execFileSync(npx, [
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
], { stdio: 'inherit', shell: process.platform === 'win32' });

// Wrap into a single standalone Windows installer (.exe)
const exeName = `Lumi-${pkg.version}-win-x64.exe`;
execFileSync(npx, [
  '--yes', 'electron-builder',
  '--win', 'nsis', '--x64',
  `--prepackaged=${unpacked}`,
  '--config.appId=com.lumi.assistant',
  '--config.productName=Lumi',
  '--config.directories.output=dist',
  '--config.win.icon=assets/icon/lumi.ico',
  `--config.nsis.artifactName=${exeName}`,
  '--config.nsis.oneClick=false',
  '--config.nsis.allowToChangeInstallationDirectory=true',
  '--config.nsis.createDesktopShortcut=true',
  '--config.nsis.createStartMenuShortcut=true',
], { stdio: 'inherit', shell: process.platform === 'win32' });

// Clean up unpacked/intermediate files so dist/ contains only the final .dmg and .exe installers
fs.rmSync(unpacked, { recursive: true, force: true });
fs.rmSync(path.join(root, 'dist', 'builder-debug.yml'), { force: true });
fs.rmSync(path.join(root, 'dist', 'builder-effective-config.yaml'), { force: true });
fs.rmSync(path.join(root, 'dist', `${exeName}.blockmap`), { force: true });
fs.rmSync(path.join(root, 'dist', `Lumi-${pkg.version}-win-x64.zip`), { force: true });
console.log(`EXE: dist/${exeName}`);
