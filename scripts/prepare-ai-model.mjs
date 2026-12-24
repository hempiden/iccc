// Puts the files the in-browser concern model needs into public/ before a build:
//  - public/ort/: the ONNX runtime's WebAssembly files, from node_modules;
//  - public/models/all-MiniLM-L6-v2/: the sentence model, downloaded once from Hugging Face.
// The site then serves them itself, so the browser never calls a third-party host.
// A failed download only warns: the dashboard falls back to rule-based grouping.
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const ortSrc = join(root, 'node_modules/onnxruntime-web/dist');
const ortDst = join(root, 'public/ort');
mkdirSync(ortDst, { recursive: true });
for (const f of readdirSync(ortSrc)) {
  if (/^ort-wasm-simd-threaded(\.jsep)?\.(wasm|mjs)$/.test(f)) copyFileSync(join(ortSrc, f), join(ortDst, f));
}

const MODEL = 'Xenova/all-MiniLM-L6-v2';
const FILES = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'special_tokens_map.json', 'onnx/model_quantized.onnx'];
const modelDst = join(root, 'public/models/all-MiniLM-L6-v2');

let ok = true;
for (const f of FILES) {
  const dst = join(modelDst, f);
  if (existsSync(dst)) continue;
  try {
    const res = await fetch(`https://huggingface.co/${MODEL}/resolve/main/${f}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    mkdirSync(dirname(dst), { recursive: true });
    writeFileSync(dst, Buffer.from(await res.arrayBuffer()));
  } catch (err) {
    ok = false;
    console.warn(`[ai-model] could not download ${f}: ${err.message}`);
  }
}
console.log(ok ? '[ai-model] ready' : '[ai-model] incomplete — rule-based grouping only');
