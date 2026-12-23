/**
 * Salin runtime WebAssembly onnxruntime-web ke public/ort/ supaya ikut di-hosting
 * bersama web (Cloudflare), tanpa bergantung CDN. Dipanggil otomatis oleh predev/prebuild.
 */
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const distDir = dirname(require.resolve('onnxruntime-web/ort-wasm-simd-threaded.wasm'));
const outDir = join(process.cwd(), 'public', 'ort');

mkdirSync(outDir, { recursive: true });
for (const file of ['ort-wasm-simd-threaded.wasm', 'ort-wasm-simd-threaded.mjs']) {
  copyFileSync(join(distDir, file), join(outDir, file));
}
console.log(`onnxruntime-web wasm → ${outDir}`);
