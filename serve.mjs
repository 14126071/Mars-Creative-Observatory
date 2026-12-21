import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createReadStream } from 'node:fs';
import { realpath, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

const root = import.meta.dirname;
const sites = new Map([
  ['/AI炒股/dist/', join(root, 'AI炒股/dist')],
  ['/AI读书/website/dist/', join(root, 'AI读书/website/dist')],
  ['/AI影像/', join(root, 'AI影像/site')],
  ['/AI模拟/', join(root, 'AI模拟')],
]);
const types = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.pdf', 'application/pdf'],
  ['.ttf', 'font/ttf'],
]);

async function pagePath(url) {
  const path = decodeURIComponent(new URL(url, 'http://localhost').pathname);
  if (path === '/' || path === '/index.html') return join(root, 'index.html');

  for (const [prefix, site] of sites) {
    if (!path.startsWith(prefix)) continue;
    const relative = path.slice(prefix.length) || 'index.html';
    const file = resolve(site, relative);
    if (!file.startsWith(site + sep)) break;
    const realFile = await realpath(file);
    if (realFile.startsWith(site + sep)) return realFile;
  }
}

const annotationFile = join(root, 'AI读书', 'website', 'annotations.json');
const annotationDistFile = join(root, 'AI读书', 'website', 'dist', 'annotations.json');

// 纸间阅读批注：仅允许本机回环页面写入，保存到 AI读书/website/annotations.json，
// 并同步更新 preview 用的 dist 副本，发布时随构建一起带走。
async function saveAnnotations(req, res) {
  const port = server.address().port;
  if (!['127.0.0.1:' + port, 'localhost:' + port].includes(req.headers.host)
      || req.headers['sec-fetch-site'] === 'cross-site') {
    res.writeHead(403).end();
    return;
  }
  let raw = '';
  let size = 0;
  try {
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 2 * 1024 * 1024) throw Error('too large');
      raw += chunk;
    }
  } catch {
    res.writeHead(413).end('Payload too large');
    return;
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    res.writeHead(400).end('Bad JSON');
    return;
  }
  const annotations = parsed && typeof parsed === 'object' && parsed.annotations && typeof parsed.annotations === 'object' && !Array.isArray(parsed.annotations)
    ? parsed.annotations : null;
  if (!annotations) {
    res.writeHead(400).end('Bad payload');
    return;
  }
  const text = JSON.stringify({ annotations }, null, 2) + '\n';
  try {
    await writeFile(annotationFile, text, 'utf8');
    await writeFile(annotationDistFile, text, 'utf8').catch(() => {});
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }).end('{"ok":true}');
  } catch {
    res.writeHead(500).end('Save failed');
  }
}

const run = promisify(execFile);
const market = join(root, 'AI炒股');

async function sendMarketSnapshot(req, res) {
  // Restrict private data to this loopback origin, including the Host header.
  const port = server.address().port;
  if (!['127.0.0.1:' + port, 'localhost:' + port].includes(req.headers.host)
      || req.headers['sec-fetch-site'] === 'cross-site') {
    res.writeHead(403).end();
    return;
  }
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Cross-Origin-Resource-Policy': 'same-origin',
  };
  try {
    const { stdout } = await run(process.execPath, ['scripts/ledger.mjs', 'snapshot'], {
      cwd: market,
      maxBuffer: 20 * 1024 * 1024,
      timeout: 10_000,
    });
    res.writeHead(200, headers).end(req.method === 'HEAD' ? undefined : stdout);
  } catch {
    res.writeHead(500, headers).end('{"error":"本地账本读取失败"}');
  }
}

const server = createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (req.method === 'POST' && pathname === '/api/paper-annotations') {
    await saveAnnotations(req, res);
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  if (req.url === '/api/market-snapshot') {
    await sendMarketSnapshot(req, res);
    return;
  }
  try {
    const file = await pagePath(req.url);
    if (!file || !(await stat(file)).isFile()) {
      res.writeHead(404).end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': types.get(extname(file).toLowerCase()) || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    if (req.method === 'HEAD') res.end();
    else createReadStream(file).on('error', () => res.destroy()).pipe(res);
  } catch {
    if (res.headersSent) res.destroy();
    else res.writeHead(404).end('Not found');
  }
});

const port = Number(process.env.PORT || 4178);
server.listen(port, '127.0.0.1', () => {
  console.log('本地首页 http://127.0.0.1:' + server.address().port + '/');
});
