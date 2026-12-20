// A read-only gallery of everything saved, served only to this computer (127.0.0.1).
// The chat is where things get saved; this page is for browsing, and for the demo video.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { Store } from './store.mjs';

const PHOTO_NAME = /^[a-f0-9]{16}\.(jpg|png|webp|heic|gif)$/;
const TYPES = { '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.heic': 'image/heic' };
const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
  'content-security-policy':
    "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'cache-control': 'no-store',
};

export function createServer(store = new Store()) {
  return http.createServer((req, res) => {
    try {
      // Only answer requests addressed to this computer, so other web pages can't read it (DNS rebinding).
      const host = String(req.headers.host || '').replace(/:\d+$/, '');
      if (!['127.0.0.1', 'localhost', '[::1]'].includes(host)) return send(res, 403, 'text/plain', 'Local only');
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'text/plain', 'Read-only');
      const url = new URL(req.url, 'http://localhost');
      const p = url.pathname;
      if (p === '/') return send(res, 200, 'text/html; charset=utf-8', PAGE);
      if (p === '/api/stats') return json(res, store.stats());
      if (p === '/api/items') {
        const q = (url.searchParams.get('q') || '').trim();
        const items = q ? mergeHits(store.find(q, { limit: 50 }), store.inPlace(q)) : store.all();
        return json(res, items.map(publicItem));
      }
      const m = p.match(/^\/api\/items\/(\d+)$/);
      if (m) {
        const item = store.all().find((i) => i.id === Number(m[1]));
        if (!item) return send(res, 404, 'text/plain', 'Not found');
        return json(res, { ...publicItem(item), history: store.history(item.id).map((h) => ({ ...h, photo: photoUrl(h.photo) })) });
      }
      if (p.startsWith('/photos/')) {
        const name = p.slice('/photos/'.length);
        if (!PHOTO_NAME.test(name)) return send(res, 404, 'text/plain', 'Not found');
        const file = path.join(store.photoDir, name);
        if (!fs.existsSync(file)) return send(res, 404, 'text/plain', 'Not found');
        res.writeHead(200, { ...SECURITY_HEADERS, 'content-type': TYPES[path.extname(name)] || 'application/octet-stream' });
        return fs.createReadStream(file).pipe(res);
      }
      send(res, 404, 'text/plain', 'Not found');
    } catch (e) {
      send(res, 500, 'text/plain', 'Something went wrong');
    }
  });
}

function mergeHits(byName, byPlace) {
  const seen = new Set();
  return [...byName, ...byPlace].map((h) => h.item).filter((i) => !seen.has(i.id) && seen.add(i.id));
}

const photoUrl = (p) => (p ? `/photos/${path.basename(p)}` : null);
const publicItem = (i) => ({
  id: i.id,
  name: i.name,
  place: i.place,
  room: i.room,
  notes: i.notes,
  aliases: i.aliases,
  savedBy: i.savedBy,
  createdAt: i.createdAt,
  updatedAt: i.updatedAt,
  lentTo: i.lentTo,
  photo: photoUrl(i.photo),
});

function send(res, status, type, body) {
  res.writeHead(status, { ...SECURITY_HEADERS, 'content-type': type });
  res.end(body);
}
const json = (res, body) => send(res, 200, 'application/json; charset=utf-8', JSON.stringify(body));

export function serve({ port = 4747 } = {}) {
  const server = createServer();
  server.on('error', (e) => {
    const msg = e.code === 'EADDRINUSE' ? `Port ${port} is busy. Try: wdip serve --port ${port + 1}` : e.message;
    process.stdout.write(JSON.stringify({ ok: false, message: msg }) + '\n');
    process.exitCode = 1;
  });
  server.listen(port, '127.0.0.1', () => {
    process.stdout.write(JSON.stringify({ ok: true, url: `http://127.0.0.1:${port}/`, note: 'Only this computer can open it. Press Ctrl+C to stop.' }) + '\n');
  });
  return server;
}

const PAGE = String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Where Did I Put It?</title>
<style>
  :root { --bg:#faf7f2; --card:#ffffff; --ink:#1c1f24; --muted:#6b7078; --line:#e9e4db; --accent:#d9480f; --accent-soft:#fff1e6; --lent:#1c5ed6; --lent-soft:#e8f0ff; --late:#c92a2a; --late-soft:#ffe9e9; --shadow:0 1px 2px rgba(0,0,0,.05),0 4px 14px rgba(0,0,0,.06); }
  @media (prefers-color-scheme: dark) { :root { --bg:#121417; --card:#1b1e23; --ink:#eceae6; --muted:#9aa0a8; --line:#2a2e35; --accent:#ff8a4c; --accent-soft:#3a2418; --lent:#8ab4ff; --lent-soft:#1c2740; --late:#ff8787; --late-soft:#3a1d1d; --shadow:0 1px 2px rgba(0,0,0,.4); } }
  * { box-sizing:border-box; }
  body { margin:0; font:16px/1.5 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background:var(--bg); color:var(--ink); }
  .wrap { max-width:1080px; margin:0 auto; padding:0 20px; }
  header { padding:36px 0 12px; }
  .brand { display:flex; align-items:center; gap:12px; }
  .logo { width:44px; height:44px; border-radius:12px; background:var(--accent); color:#fff; display:grid; place-items:center; font-size:24px; }
  h1 { margin:0; font-size:30px; letter-spacing:-.02em; }
  .sub { margin:4px 0 0; color:var(--muted); }
  .stats { display:flex; flex-wrap:wrap; gap:10px; margin:20px 0 4px; }
  .stat { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:10px 14px; min-width:120px; }
  .stat b { display:block; font-size:22px; }
  .stat span { color:var(--muted); font-size:13px; }
  .bar { position:sticky; top:0; z-index:2; background:var(--bg); padding:14px 0 10px; }
  .search { position:relative; }
  .search input { width:100%; padding:15px 18px 15px 46px; font-size:17px; border-radius:14px; border:1px solid var(--line); background:var(--card); color:var(--ink); box-shadow:var(--shadow); outline:none; }
  .search input:focus { border-color:var(--accent); }
  .search svg { position:absolute; left:16px; top:50%; transform:translateY(-50%); color:var(--muted); }
  .chips { display:flex; gap:8px; overflow-x:auto; padding:12px 0 2px; scrollbar-width:none; }
  .chip { flex:none; border:1px solid var(--line); background:var(--card); color:var(--ink); border-radius:999px; padding:6px 14px; font-size:14px; cursor:pointer; text-transform:capitalize; }
  .chip[aria-pressed="true"] { background:var(--ink); color:var(--bg); border-color:var(--ink); }
  main { display:grid; gap:18px; grid-template-columns:repeat(auto-fill, minmax(240px, 1fr)); padding:12px 0 48px; }
  .card { background:var(--card); border:1px solid var(--line); border-radius:16px; overflow:hidden; box-shadow:var(--shadow); cursor:pointer; text-align:left; padding:0; color:inherit; font:inherit; transition:transform .12s ease, box-shadow .12s ease; }
  .card:hover, .card:focus-visible { transform:translateY(-2px); outline:none; box-shadow:0 8px 24px rgba(0,0,0,.1); }
  .ph { aspect-ratio:4/3; width:100%; object-fit:cover; display:block; background:var(--line); }
  .noph { aspect-ratio:4/3; display:grid; place-items:center; font-size:46px; background:linear-gradient(135deg,var(--accent-soft),var(--lent-soft)); }
  .body { padding:12px 14px 14px; }
  .name { font-weight:650; font-size:17px; }
  .name::first-letter { text-transform:uppercase; }
  .place { margin-top:2px; color:var(--accent); font-weight:550; }
  .tags { display:flex; flex-wrap:wrap; gap:6px; margin-top:10px; }
  .tag { font-size:12px; padding:2px 8px; border-radius:999px; background:var(--accent-soft); color:var(--accent); text-transform:capitalize; }
  .tag.lent { background:var(--lent-soft); color:var(--lent); text-transform:none; }
  .tag.late { background:var(--late-soft); color:var(--late); text-transform:none; }
  .meta { margin-top:8px; font-size:13px; color:var(--muted); }
  .empty { grid-column:1/-1; text-align:center; color:var(--muted); padding:56px 0; }
  .empty b { display:block; font-size:20px; color:var(--ink); margin-bottom:6px; }
  dialog { border:none; border-radius:18px; padding:0; width:min(720px, 94vw); background:var(--card); color:var(--ink); box-shadow:0 20px 60px rgba(0,0,0,.35); }
  dialog::backdrop { background:rgba(10,10,12,.55); }
  .dlg-img { width:100%; max-height:60vh; object-fit:contain; background:#000; display:block; }
  .dlg-body { padding:18px 22px 22px; }
  .dlg-body h2 { margin:0; font-size:24px; }
  .dlg-body h2::first-letter { text-transform:uppercase; }
  .close { position:absolute; top:10px; right:10px; border:none; background:rgba(0,0,0,.55); color:#fff; border-radius:999px; width:36px; height:36px; font-size:20px; cursor:pointer; }
  .timeline { list-style:none; margin:16px 0 0; padding:0; border-left:2px solid var(--line); }
  .timeline li { position:relative; padding:0 0 12px 16px; }
  .timeline li::before { content:""; position:absolute; left:-6px; top:7px; width:10px; height:10px; border-radius:50%; background:var(--line); }
  .timeline li:first-child::before { background:var(--accent); }
  .timeline small { color:var(--muted); display:block; }
  footer { color:var(--muted); font-size:13px; padding:0 0 40px; display:flex; gap:8px; align-items:center; }
</style></head>
<body>
<div class="wrap">
  <header>
    <div class="brand"><div class="logo" aria-hidden="true">🔑</div><div><h1>Where Did I Put It?</h1><p class="sub">Everything you've told your assistant about, in one place.</p></div></div>
    <div class="stats" id="stats" aria-live="polite"></div>
  </header>
  <div class="bar">
    <label class="search"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input id="q" type="search" placeholder="Search a thing or a place: passport, spare key, loft…" autocomplete="off" aria-label="Search"></label>
    <div class="chips" id="chips" role="toolbar" aria-label="Filters"></div>
  </div>
  <main id="grid" aria-live="polite"></main>
  <footer>🔒 Stored only on this computer. Nothing here is uploaded anywhere.</footer>
</div>
<dialog id="dlg" aria-labelledby="dlg-title"><div style="position:relative"><button class="close" id="close" aria-label="Close">×</button><div id="dlg-content"></div></div></dialog>
<script>
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const ago = (iso) => { const d = Math.floor((Date.now() - Date.parse(iso)) / 864e5); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 14 ? d + ' days ago' : d < 60 ? Math.round(d / 7) + ' weeks ago' : Math.round(d / 30) + ' months ago'; };
const day = (iso) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
let filter = 'all', items = [];

async function loadStats() {
  const s = await (await fetch('/api/stats')).json();
  $('#stats').innerHTML = [
    [s.items, s.items === 1 ? 'thing remembered' : 'things remembered'],
    [s.withPhotos, 'with photos'],
    [s.lentOut, 'lent out'],
    [s.people.length || 1, s.people.length > 1 ? 'people sharing' : 'person'],
  ].map(([n, l]) => '<div class="stat"><b>' + n + '</b><span>' + l + '</span></div>').join('');
  const rooms = s.rooms.filter((r) => r !== 'lent out');
  $('#chips').innerHTML = [['all', 'All'], ['lent', 'Lent out'], ['photo', 'With photo'], ...rooms.map((r) => ['room:' + r, r])]
    .map(([k, l]) => '<button class="chip" data-f="' + esc(k) + '" aria-pressed="' + (k === filter) + '">' + esc(l) + '</button>').join('');
}

function card(i) {
  const late = i.lentTo && i.lentTo.dueAt && Date.parse(i.lentTo.dueAt) <= Date.now();
  return '<button class="card" data-id="' + i.id + '" aria-label="' + esc(i.name + ': ' + i.place) + '">' +
    (i.photo ? '<img class="ph" loading="lazy" src="' + esc(i.photo) + '" alt="">' : '<div class="noph" aria-hidden="true">📦</div>') +
    '<div class="body"><div class="name">' + esc(i.name) + '</div><div class="place">' + esc(i.place) + '</div>' +
    '<div class="tags">' + (i.room && i.room !== 'lent out' ? '<span class="tag">' + esc(i.room) + '</span>' : '') +
    (i.lentTo ? '<span class="tag ' + (late ? 'late' : 'lent') + '">' + (late ? 'Overdue · ' : 'With ') + esc(i.lentTo.person) + '</span>' : '') + '</div>' +
    '<div class="meta">' + (i.savedBy ? esc(i.savedBy) + ' · ' : '') + 'updated ' + ago(i.updatedAt) + '</div></div></button>';
}

function render() {
  const shown = items.filter((i) => filter === 'all' || (filter === 'lent' && i.lentTo) || (filter === 'photo' && i.photo) || (filter.startsWith('room:') && i.room === filter.slice(5)));
  $('#grid').innerHTML = shown.length ? shown.map(card).join('') : $('#q').value
    ? '<div class="empty"><b>Nothing matches “' + esc($('#q').value) + '”</b>Tell your assistant where it is once you find it.</div>'
    : '<div class="empty"><b>Nothing here yet</b>Message your assistant: “my passport is in the blue file in the bedroom cupboard”.</div>';
}

async function load() {
  items = await (await fetch('/api/items?q=' + encodeURIComponent($('#q').value))).json();
  render();
}

async function open(id) {
  const i = await (await fetch('/api/items/' + id)).json();
  const lent = i.lentTo ? '<p class="tag lent" style="display:inline-block;margin-top:10px">Lent to ' + esc(i.lentTo.person) + ' on ' + day(i.lentTo.lentAt) + (i.lentTo.dueAt ? ', due back ' + day(i.lentTo.dueAt) : '') + '</p>' : '';
  $('#dlg-content').innerHTML = (i.photo ? '<img class="dlg-img" src="' + esc(i.photo) + '" alt="Where the ' + esc(i.name) + ' is kept">' : '') +
    '<div class="dlg-body"><h2 id="dlg-title">' + esc(i.name) + '</h2><div class="place" style="font-size:18px">' + esc(i.place) + '</div>' + lent +
    (i.notes ? '<p>' + esc(i.notes) + '</p>' : '') + (i.aliases.length ? '<p class="meta">Also called: ' + i.aliases.map(esc).join(', ') + '</p>' : '') +
    '<ul class="timeline">' + i.history.map((h, n) => '<li>' + (n === 0 ? 'Now: ' : 'Was: ') + esc(h.place) + '<small>' + day(h.at) + (h.movedBy ? ' · ' + esc(h.movedBy) : '') + '</small></li>').join('') + '</ul></div>';
  $('#dlg').showModal();
}

$('#grid').addEventListener('click', (e) => { const c = e.target.closest('.card'); if (c) open(c.dataset.id); });
$('#chips').addEventListener('click', (e) => { const c = e.target.closest('.chip'); if (!c) return; filter = c.dataset.f; document.querySelectorAll('.chip').forEach((b) => b.setAttribute('aria-pressed', b === c)); render(); });
$('#close').addEventListener('click', () => $('#dlg').close());
$('#dlg').addEventListener('click', (e) => { if (e.target.id === 'dlg') $('#dlg').close(); });
let t; $('#q').addEventListener('input', () => { clearTimeout(t); t = setTimeout(load, 140); });
document.addEventListener('keydown', (e) => { if (e.key === '/' && document.activeElement !== $('#q')) { e.preventDefault(); $('#q').focus(); } });
loadStats().then(load);
</script>
</body></html>`;
