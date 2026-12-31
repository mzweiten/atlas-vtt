/* eslint-disable no-console */
import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(dir, 'dist');
fs.mkdirSync(outDir, { recursive: true });

await esbuild.build({
  entryPoints: [path.join(dir, 'main.ts')],
  bundle: true,
  platform: 'node',
  target: 'es2022',
  format: 'cjs',
  outfile: path.join(outDir, 'main.js'),
  external: [
    'obsidian',
    'electron',
    '@codemirror/autocomplete',
    '@codemirror/collab',
    '@codemirror/commands',
    '@codemirror/language',
    '@codemirror/lint',
    '@codemirror/search',
    '@codemirror/state',
    '@codemirror/view',
    '@lezer/common',
    '@lezer/highlight',
    '@lezer/lr',
  ],
  sourcemap: false,
  minify: true,
  logLevel: 'info',
});

fs.copyFileSync(path.join(dir, 'manifest.json'), path.join(outDir, 'manifest.json'));
fs.copyFileSync(path.join(dir, 'styles.css'), path.join(outDir, 'styles.css'));

console.log('Built atlas-5e-pc-sheet assets into dist/{main.js,manifest.json,styles.css}');
