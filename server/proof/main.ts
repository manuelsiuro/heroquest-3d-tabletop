/**
 * Step 0 of LAN play: a throwaway host to try on real phones and TVs what the design rests on
 * (docs: the LAN plan). `npx tsx server/proof/main.ts [port] [log file]`, after `npm run build`.
 * Serves the built game, a page of trials at /proof/, and a WebSocket; writes what devices report.
 */
import { appendFileSync, createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import qrcode from 'qrcode-generator';
import { WebSocketServer, type WebSocket } from 'ws';

const PORT = Number(process.argv[2] ?? 5320);
const LOG = process.argv[3] ?? 'lan-proof.ndjson';
const here = fileURLToPath(new URL('.', import.meta.url));
const dist = fileURLToPath(new URL('../../dist/', import.meta.url));

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.ogg': 'audio/ogg', '.mp4': 'video/mp4', '.glb': 'model/gltf-binary',
};

const addresses = Object.values(networkInterfaces()).flatMap((l) => (l ?? []).filter((a) => a.family === 'IPv4' && !a.internal).map((a) => a.address));
const url = `http://${addresses[0] ?? 'localhost'}:${PORT}/proof/`;
const qr = qrcode(0, 'M');
qr.addData(url);
qr.make();

/** What the game's own page reports: its frame rate, its errors, whether sound runs. */
const PROBE = `<script>(()=>{let n=0,t=performance.now(),errs=[];addEventListener('error',e=>errs.push(String(e.message)));addEventListener('unhandledrejection',e=>errs.push(String(e.reason)));
const f=()=>{n++;requestAnimationFrame(f)};requestAnimationFrame(f);
setInterval(()=>{const d=performance.now()-t;const fps=Math.round(n*1000/d);n=0;t=performance.now();if(document.hidden)return;
const c=[...document.querySelectorAll('canvas')].sort((a,b)=>b.width-a.width)[0];
fetch('/proof/report',{method:'POST',body:JSON.stringify({kind:'game',id:localStorage.getItem('proof.id'),fps,errs:errs.splice(0),canvas:c?[c.width,c.height]:null,text:document.body.innerText.slice(0,60)})}).catch(()=>{})},3000)})()</script>`;

const log = (o: object) => appendFileSync(LOG, JSON.stringify({ at: new Date().toISOString(), ...o }) + '\n');

const http = createServer((req, res) => {
  const path = decodeURIComponent((req.url ?? '/').split('?')[0]);
  if (req.method === 'POST' && path === '/proof/report') {
    let body = '';
    req.on('data', (d: Buffer) => {
      body += d.toString();
      if (body.length > 20_000) req.destroy();
    });
    req.on('end', () => {
      try {
        log({ from: req.socket.remoteAddress, ...(JSON.parse(body) as object) });
      } catch {
        /* not ours */
      }
      res.writeHead(204).end();
    });
    return;
  }
  if (path === '/' || path === '/index.html') {
    res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store' });
    return res.end(readFileSync(join(dist, 'index.html'), 'utf8').replace('<head>', `<head>${PROBE}`));
  }
  if (path === '/proof/qr.svg') return res.writeHead(200, { 'content-type': TYPES['.svg'] }).end(qr.createSvgTag({ cellSize: 8, margin: 16 }));
  const [root, rel] = path.startsWith('/proof/') ? [here, path.slice(7) || 'index.html'] : [dist, path.slice(1)];
  const file = normalize(join(root, rel));
  // (of the proof's own folder only the page and its film)
  const ours = root !== here || ['index.html', 'awake.mp4'].includes(rel);
  if (!ours || !file.startsWith(root.endsWith(sep) ? root : root + sep) || !existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end();
  const { size } = statSync(file);
  const type = TYPES[extname(file)] ?? 'application/octet-stream';
  // Safari only plays a film it can ask for in parts
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (range) {
    const from = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const to = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
    if (from > to) return res.writeHead(416, { 'content-range': `bytes */${size}` }).end();
    res.writeHead(206, { 'content-type': type, 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${to}/${size}`, 'content-length': to - from + 1 });
    return createReadStream(file, { start: from, end: to }).pipe(res);
  }
  res.writeHead(200, { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': size, 'cache-control': 'no-cache' });
  createReadStream(file).pipe(res);
});

interface Device {
  ws: WebSocket;
  id: string;
  name: string;
  role: string;
  seen: number;
}
const devices = new Set<Device>();
const start = Date.now();
/** Grows every second: a device that comes back must show the current one at once. */
const state = () => ({ t: 'state', n: Math.floor((Date.now() - start) / 1000), devices: [...devices].map((d) => ({ id: d.id, name: d.name, role: d.role })) });
const all = (o: object, to: (d: Device) => boolean = () => true) => {
  for (const d of devices) if (to(d) && d.ws.readyState === 1) d.ws.send(JSON.stringify(o));
};

new WebSocketServer({ server: http, path: '/proof/ws', maxPayload: 20_000 }).on('connection', (ws, req) => {
  const d: Device = { ws, id: '', name: '?', role: '?', seen: Date.now() };
  ws.on('message', (raw) => {
    d.seen = Date.now();
    let m: { t?: string; [k: string]: unknown };
    try {
      m = JSON.parse(String(raw)) as typeof m;
    } catch {
      return;
    }
    if (m.t === 'hello') {
      d.id = String(m.id);
      d.name = String(m.name);
      d.role = String(m.role);
      // the same device again: its old line may not know yet that it is dead
      for (const o of devices) if (o.id === d.id) o.ws.terminate(), devices.delete(o);
      devices.add(d);
      ws.send(JSON.stringify(state()));
      all(state());
      log({ kind: 'hello', from: req.socket.remoteAddress, id: d.id, name: d.name, role: d.role });
    } else if (m.t === 'ping') ws.send(JSON.stringify({ t: 'pong', at: m.at }));
    else if (m.t === 'tap') all({ t: 'tap', by: d.id, name: d.name, at: m.at }, (o) => o.role === 'tv');
    // the TV has shown it: back to who tapped
    else if (m.t === 'shown') all({ t: 'shown', at: m.at }, (o) => o.id === m.by);
    else if (m.t === 'report') log({ kind: 'report', id: d.id, name: d.name, role: d.role, ...(m.data as object) });
  });
  ws.on('close', () => {
    if (devices.delete(d)) all(state());
    log({ kind: 'gone', id: d.id, name: d.name, silent: Date.now() - d.seen });
  });
});
setInterval(() => all(state()), 1000);

http.listen(PORT, '0.0.0.0', () => {
  console.log(qr.createASCII(1, 2));
  console.log(`Open on phones and TV: ${url}\nAll addresses: ${addresses.join(', ')}\nReports: ${LOG}`);
});
