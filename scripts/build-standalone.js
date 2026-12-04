/**
 * Builds dist/stage-signal-demo.html: the whole console (UI + engine + sample data) in one file
 * that opens with a double-click, no server needed. Requires the esbuild dev dependency.
 * Usage: npm install && npm run build
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');

let build;
try {
  ({ build } = await import('esbuild'));
} catch (error) {
  console.error('esbuild is missing. Run: npm install');
  console.error(error.message);
  process.exit(1);
}

console.log('Bundling advisor console…');
const sharedAlias = {
  name: 'shared-alias',
  setup(b) {
    b.onResolve({ filter: /^\/shared\// }, (args) => ({ path: path.join(root, 'src', args.path) }));
  },
};

const result = await build({
  entryPoints: [path.join(root, 'public/assets/js/app.js')],
  bundle: true, format: 'iife', minify: true, write: false, target: 'es2022', plugins: [sharedAlias],
});
const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = await readFile(path.join(root, 'public/assets/css/app.css'), 'utf8');
const icon = await readFile(path.join(root, 'public/favicon.svg'), 'utf8');
let html = await readFile(path.join(root, 'public/index.html'), 'utf8');

html = html
  .replace('<link rel="stylesheet" href="/assets/css/app.css">', `<style>\n${css}\n</style>`)
  .replace('<link rel="icon" href="/favicon.svg" type="image/svg+xml">', `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(icon)}">`)
  .replace('<script type="module" src="/assets/js/app.js"></script>', () => `<script>\n${js}\n</script>`);

await mkdir(path.join(root, 'dist'), { recursive: true });
await writeFile(path.join(root, 'dist/stage-signal-demo.html'), html);
// Vercel / static hosts expect index.html at the output root.
await writeFile(path.join(root, 'dist/index.html'), html);
console.log(`dist/index.html + stage-signal-demo.html written (${(html.length / 1024).toFixed(0)} KB)`);
