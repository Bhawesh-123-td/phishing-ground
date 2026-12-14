import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const srcDir = path.join(root, 'node_modules', 'onnxruntime-web', 'dist');
const dstDir = path.join(root, 'public', 'ort');

const files = [
  'ort-wasm-simd-threaded.mjs',
  'ort-wasm-simd-threaded.wasm',
];

fs.mkdirSync(dstDir, { recursive: true });
for (const file of files) {
  const src = path.join(srcDir, file);
  const dst = path.join(dstDir, file);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing ONNX Runtime Web asset: ${src}`);
  }
  fs.copyFileSync(src, dst);
}

console.log(`Staged ${files.length} ORT-Web WASM assets into public/ort/`);
