// A small read-only gallery of everything saved, served only to this computer (127.0.0.1).
// The chat is where things get saved; this page is for browsing and for the demo video.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { Store } from './store.mjs';

const PHOTO_NAME = /^[a-f0-9]{16}\.(jpg|jpeg|png|webp|heic|gif)$/;
const TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.heic': 'image/heic' };

export function createServer(store = new Store()) {
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (req.method !== 'GET') return send(res, 405, 'text/plain', 'Read-only');
    if (url.pathname === '/') return send(res, 200, 'text/html; charset=utf-8', PAGE);
    if (url.pathname === '/api/items') {
      const q = url.searchParams.get('q') || '';
      const items = q ? store.find(q, { limit: 50 }).map((h) => h.item) : store.all();
      const body = items.map((i) => ({
        name: i.name,
        place: i.place,
        notes: i.notes,
        savedBy: i.savedBy,
        updatedAt: i.updatedAt,
        lentTo: i.lentTo,
        photo: i.photo ? `/photos/${path.basename(i.photo)}` : null,
      }));
      return send(res, 200, 'application/json', JSON.stringify(body));
    }
    if (url.pathname.startsWith('/photos/')) {
      const name = url.pathname.slice('/photos/'.length);
      if (!PHOTO_NAME.test(name)) return send(res, 404, 'text/plain', 'Not found');
      const file = path.join(store.photoDir, name);
      if (!fs.existsSync(file)) return send(res, 404, 'text/plain', 'Not found');
      res.writeHead(200, { 'content-type': TYPES[path.extname(name)] || 'application/octet-stream', 'cache-control': 'no-store' });
      return fs.createReadStream(file).pipe(res);
    }
    send(res, 404, 'text/plain', 'Not found');
  });
}

function send(res, status, type, body) {
  res.writeHead(status, { 'content-type': type, 'x-content-type-options': 'nosniff' });
  res.end(body);
}

export function serve({ port = 4747 } = {}) {
  const server = createServer();
  server.listen(port, '127.0.0.1', () => {
    process.stdout.write(JSON.stringify({ ok: true, url: `http://127.0.0.1:${port}/`, note: 'Only this computer can open it.' }) + '\n');
  });
  return server;
}

const PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Where Did I Put It?</title>
<style>
  :root { --bg:#fbf8f3; --card:#fff; --ink:#1f2328; --muted:#6b7280; --accent:#c2410c; --lent:#1d4ed8; }
  @media (prefers-color-scheme: dark) { :root { --bg:#14161a; --card:#1d2026; --ink:#e8e6e3; --muted:#9aa0a6; --accent:#fb923c; --lent:#93c5fd; } }
  * { box-sizing: border-box; }
  body { margin:0; font:16px/1.45 system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background:var(--bg); color:var(--ink); }
  header { padding:28px 20px 8px; max-width:960px; margin:0 auto; }
  h1 { margin:0 0 4px; font-size:28px; }
  header p { margin:0; color:var(--muted); }
  .search { max-width:960px; margin:16px auto; padding:0 20px; }
  input { width:100%; padding:14px 16px; font-size:17px; border-radius:12px; border:1px solid #d6d3cd; background:var(--card); color:var(--ink); }
  main { max-width:960px; margin:0 auto; padding:0 20px 40px; display:grid; gap:16px; grid-template-columns:repeat(auto-fill, minmax(260px, 1fr)); }
  .card { background:var(--card); border-radius:14px; overflow:hidden; box-shadow:0 1px 3px rgba(0,0,0,.08); }
  .card img { width:100%; height:180px; object-fit:cover; display:block; background:#eee; }
  .noimg { height:180px; display:flex; align-items:center; justify-content:center; font-size:48px; background:linear-gradient(135deg,#fde68a,#fdba74); }
  .body { padding:12px 14px 14px; }
  .name { font-weight:650; font-size:18px; text-transform:capitalize; }
  .place { margin-top:4px; }
  .place b { color:var(--accent); font-weight:600; }
  .meta { margin-top:8px; font-size:13px; color:var(--muted); }
  .lent { display:inline-block; margin-top:8px; font-size:13px; color:var(--lent); font-weight:600; }
  .empty { grid-column:1/-1; text-align:center; color:var(--muted); padding:40px 0; }
</style></head>
<body>
<header><h1>Where Did I Put It?</h1><p>Everything you told your assistant about. Stored only on this computer.</p></header>
<div class="search"><input id="q" placeholder="Search: passport, spare key, drill..." autofocus></div>
<main id="grid"></main>
<script>
const grid = document.getElementById('grid'), q = document.getElementById('q');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ago = iso => { const d = Math.round((Date.now() - Date.parse(iso)) / 86400000); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago'; };
async function load() {
  const items = await (await fetch('/api/items?q=' + encodeURIComponent(q.value))).json();
  grid.innerHTML = items.length ? items.map(i => \`
    <article class="card">
      \${i.photo ? \`<img src="\${esc(i.photo)}" alt="Photo of where the \${esc(i.name)} is">\` : '<div class="noimg">📦</div>'}
      <div class="body">
        <div class="name">\${esc(i.name)}</div>
        <div class="place"><b>\${esc(i.place)}</b></div>
        \${i.lentTo ? \`<div class="lent">With \${esc(i.lentTo.person)}\${i.lentTo.dueAt ? ', due back ' + new Date(i.lentTo.dueAt).toLocaleDateString() : ''}</div>\` : ''}
        <div class="meta">\${i.savedBy ? 'Saved by ' + esc(i.savedBy) + ' · ' : ''}updated \${ago(i.updatedAt)}</div>
      </div>
    </article>\`).join('') : '<div class="empty">Nothing here yet. Tell your assistant where you put something.</div>';
}
let t; q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(load, 150); });
load();
</script>
</body></html>`;
