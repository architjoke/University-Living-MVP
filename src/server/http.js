/** Small HTTP helpers: body parsing with a size limit, JSON responses, security headers. */
import { config } from '../config/env.js';

const MAX_BODY = 1024 * 1024; // 1 MB

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) { reject(new HttpError(413, 'Payload too large')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export function parseJson(buffer) {
  if (!buffer.length) return {};
  try { return JSON.parse(buffer.toString('utf8')); } catch { throw new HttpError(400, 'Invalid JSON body'); }
}

export function securityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:");
  if (config.corsOrigin) {
    res.setHeader('Access-Control-Allow-Origin', config.corsOrigin);
    res.setHeader('Access-Control-Allow-Headers', 'content-type, x-api-key');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  }
}

export function sendJson(res, status, data) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

export function requireApiKey(req) {
  if (!config.apiKey) return;
  if (req.headers['x-api-key'] !== config.apiKey) throw new HttpError(401, 'Missing or invalid x-api-key');
}
