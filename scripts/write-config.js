/** Writes public/config.js from .env for local `npm start` browser persistence. */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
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
} catch { /* optional */ }

const supabaseUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || '').trim();
const body = `window.__SS_CONFIG__ = ${JSON.stringify({
  supabaseUrl: supabaseUrl.startsWith('https://') ? supabaseUrl : '',
  supabaseAnonKey,
})};\n`;
await writeFile(path.join(root, 'public/config.js'), body);
console.log(
  supabaseUrl && supabaseAnonKey
    ? 'public/config.js written (Supabase anon enabled)'
    : 'public/config.js written (empty — set SUPABASE_ANON_KEY for browser persistence)',
);
