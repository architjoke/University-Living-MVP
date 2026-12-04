/**
 * Minimal structured JSON logger. Phone numbers are masked before anything is written.
 */
import { config } from './env.js';

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const threshold = LEVELS[config.logLevel] ?? LEVELS.info;
const PHONE = /\+\d[\d\s-]{7,}\d|\b\d{10,13}\b/g;

export function maskPhone(value) {
  return String(value).replace(PHONE, (m) => `${m.slice(0, 3)}••••${m.slice(-3)}`);
}

function write(level, msg, meta = {}) {
  if (LEVELS[level] < threshold) return;
  const line = JSON.stringify({ ts: new Date().toISOString(), level, msg, ...meta });
  const safe = maskPhone(line);
  (level === 'error' ? process.stderr : process.stdout).write(`${safe}\n`);
}

export const logger = {
  debug: (msg, meta) => write('debug', msg, meta),
  info: (msg, meta) => write('info', msg, meta),
  warn: (msg, meta) => write('warn', msg, meta),
  error: (msg, meta) => write('error', msg, meta),
};
