// Build-only transformation. Never overwrite the repository source in place.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { Script } from 'node:vm';
import { minify } from 'terser';

const [input, output] = process.argv.slice(2).map(file => resolve(file));
if (!input || !output || input === output) {
  throw new Error('Usage: obfuscate-brief.mjs <source.js> <output.js>');
}
const source = await readFile(input, 'utf8');
const result = await minify(source, {
  ecma: 2020,
  compress: { passes: 1 },
  mangle: { toplevel: true },
  format: { comments: false, ascii_only: false },
  sourceMap: false
});
if (!result.code || result.code === source) throw new Error('No transformed script produced');
new Script(result.code, { filename: 'daily-brief.js' });
await mkdir(dirname(output), { recursive: true });
await writeFile(output, result.code + '\n', 'utf8');
console.log('Daily Brief: build-only JS mangling and minification complete');
