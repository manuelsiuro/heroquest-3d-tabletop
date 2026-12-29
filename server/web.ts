// The built game, served as it is; nothing outside its folder, and nothing but files.

import { createReadStream, readFileSync, realpathSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, sep } from 'node:path';
import { pipeline } from 'node:stream';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ogg': 'audio/ogg', '.mp4': 'video/mp4', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
};

/** The file a request asks for, inside `root`; null: none. */
function fileOf(root: string, url: string): string | null {
  try {
    const path = decodeURIComponent(url.split(/[?#]/)[0]);
    if (path.includes('\0')) return null;
    const file = realpathSync(join(root, path.endsWith('/') ? `${path}index.html` : path));
    return file.startsWith(realpathSync(root) + sep) && statSync(file).isFile() ? file : null;
  } catch {
    return null;
  }
}

export function serveFile(root: string, req: IncomingMessage, res: ServerResponse): void {
  if (req.method !== 'GET' && req.method !== 'HEAD') return void res.writeHead(405).end();
  const url = req.url ?? '/';
  // (the host is always there: nothing to keep for offline, and an old copy would outlive an update)
  const file = url.startsWith('/sw.js') ? null : fileOf(root, url);
  if (!file) return void res.writeHead(404).end();
  if (file.endsWith('index.html')) {
    // (the page asks whom it was served by: src/ui/lan/served.ts)
    const page = readFileSync(file, 'utf8').replace('<head>', '<head><meta name="ashen-host" content="table" />');
    return void res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store', 'content-length': Buffer.byteLength(page) }).end(req.method === 'HEAD' ? undefined : page);
  }
  const { size, mtimeMs } = statSync(file);
  const tag = `"${size.toString(36)}-${Math.floor(mtimeMs).toString(36)}"`;
  const head = {
    'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    'accept-ranges': 'bytes',
    etag: tag,
    // (the build names these by what they hold)
    'cache-control': url.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  };
  if (req.headers['if-none-match'] === tag) return void res.writeHead(304, head).end();
  const send = (status: number, more: object, from = 0, to = size - 1) => {
    res.writeHead(status, { ...head, ...more, 'content-length': to - from + 1 });
    if (req.method === 'HEAD' || !size) return void res.end();
    // (a page that is closed half-way leaves no file open)
    pipeline(createReadStream(file, { start: from, end: to }), res, () => {});
  };
  // Safari only plays a film it can ask for in parts
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (!range || (!range[1] && !range[2])) return send(200, {});
  const from = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const to = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
  if (from > to) return void res.writeHead(416, { 'content-range': `bytes */${size}` }).end();
  send(206, { 'content-range': `bytes ${from}-${to}/${size}` }, from, to);
}
