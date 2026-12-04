/**
 * Builds dist/index.html + dist/stage-signal-demo.html.
 * Injects Supabase browser config from env (GitHub Actions secrets or local .env).
 * Usage: npm run build
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');

// Load .env when present (local builds). CI already provides process.env.
try {
  const envText = await readFile(path.join(root, '.env'), 'utf8');
  for (const line of envText.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const i = trimmed.indexOf('=');
    if (i < 1) continue;
    const key = trimmed.slice(0, i).trim();
    let val = trimmed.slice(i + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] == null || process.env[key] === '') process.env[key] = val;
  }
} catch {
  // no local .env — fine in CI
}

let build;
try {
  ({ build } = await import('esbuild'));
} catch (error) {
  console.error('esbuild is missing. Run: npm install');
  console.error(error.message);
  process.exit(1);
}

const supabaseUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || '').trim();
const configScript = `<script>window.__SS_CONFIG__=${JSON.stringify({
  supabaseUrl: supabaseUrl.startsWith('https://') ? supabaseUrl : '',
  supabaseAnonKey,
})};</script>`;

console.log('Bundling advisor console…');
if (supabaseUrl && supabaseAnonKey) console.log('Supabase browser persistence: enabled');
else console.log('Supabase browser persistence: skipped (set SUPABASE_URL + SUPABASE_ANON_KEY)');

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
  .replace('<script type="module" src="/assets/js/app.js"></script>', () => `${configScript}\n<script>\n${js}\n</script>`);

await mkdir(path.join(root, 'dist'), { recursive: true });
await writeFile(path.join(root, 'dist/stage-signal-demo.html'), html);
await writeFile(path.join(root, 'dist/index.html'), html);
console.log(`dist/index.html + stage-signal-demo.html written (${(html.length / 1024).toFixed(0)} KB)`);
