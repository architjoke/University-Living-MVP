/** Compares .env with .env.example: reports missing and unknown keys. Run: npm run check */
import { readFileSync, existsSync } from 'node:fs';

const keys = (file) => new Set(readFileSync(file, 'utf8').split('\n')
  .map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split('=')[0]));

if (!existsSync('.env')) {
  console.error('No .env found. Run: cp .env.example .env');
  process.exit(1);
}
const expected = keys('.env.example');
const actual = keys('.env');
const missing = [...expected].filter((k) => !actual.has(k));
const unknown = [...actual].filter((k) => !expected.has(k));
if (missing.length) console.error(`Missing in .env: ${missing.join(', ')}`);
if (unknown.length) console.warn(`Not in .env.example: ${unknown.join(', ')}`);
if (!missing.length) console.log('.env matches .env.example');
process.exit(missing.length ? 1 : 0);
