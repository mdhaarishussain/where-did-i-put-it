import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Store, UserError } from '../skills/where-did-i-put-it/scripts/store.mjs';
import { stripJpegMetadata, hasExif } from '../skills/where-did-i-put-it/scripts/exif.mjs';
import { createServer } from '../skills/where-did-i-put-it/scripts/serve.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'wdip-'));
let clock = Date.parse('2026-12-20T10:00:00Z');
const now = () => new Date(clock);

// A tiny valid JPEG with an EXIF block that contains a GPS tag name.
function jpegWithExif() {
  const soi = Buffer.from([0xff, 0xd8]);
  const exifPayload = Buffer.concat([Buffer.from('Exif\0\0'), Buffer.from('GPSLatitude 22.57 GPSLongitude 88.36')]);
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1]), u16(exifPayload.length + 2), exifPayload]);
  const app0Payload = Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'binary');
  const app0 = Buffer.concat([Buffer.from([0xff, 0xe0]), u16(app0Payload.length + 2), app0Payload]);
  const sos = Buffer.from([0xff, 0xda, 0x00, 0x02, 0x11, 0x22, 0x33, 0xff, 0xd9]);
  return Buffer.concat([soi, app0, app1, sos]);
}
function u16(n) { const b = Buffer.alloc(2); b.writeUInt16BE(n); return b; }

test('save then find with everyday wording', () => {
  const s = new Store(tmp(), { now });
  s.save({ name: 'passport', place: 'blue file, top shelf of the bedroom cupboard', by: 'Haaris' });
  s.save({ name: 'spare house key', place: 'under the Ganesh idol in the hall' });
  s.save({ name: 'phone charger', place: 'second drawer of the study desk' });

  assert.equal(s.find("where's my passport?")[0].item.name, 'passport');
  assert.equal(s.find('where did I keep the spare keys')[0].item.name, 'spare house key');
  assert.equal(s.find('cable')[0].item.name, 'phone charger');
  assert.equal(s.find('pasport')[0].item.name, 'passport', 'small typos still match');
  assert.deepEqual(s.find('umbrella'), []);
  s.close();
});

test('saving the same item again records a move and keeps history', () => {
  const s = new Store(tmp(), { now });
  s.save({ name: 'passport', place: 'blue file' });
  clock += 86400000;
  const r = s.save({ name: 'Passport', place: 'office drawer' });
  assert.equal(r.updated, true);
  assert.equal(r.previousPlace, 'blue file');
  assert.equal(s.find('passport')[0].item.place, 'office drawer');
  assert.deepEqual(s.history(r.item.id).map((h) => h.place), ['office drawer', 'blue file']);
  s.close();
});

test('lending, overdue reminders once a day, and returns', () => {
  const s = new Store(tmp(), { now });
  s.save({ name: 'drill', place: 'tool box in the balcony' });
  s.lend({ name: 'drill', to: 'Ravi', days: 14 });
  assert.equal(s.find('who has my drill')[0].item.lentTo.person, 'Ravi');
  assert.throws(() => s.lend({ name: 'drill', to: 'Asha' }), UserError);

  clock += 10 * 86400000;
  assert.equal(s.due().length, 0, 'not due yet');
  clock += 6 * 86400000;
  const due = s.due({ markReminded: true });
  assert.equal(due.length, 1);
  assert.equal(due[0].person, 'Ravi');
  assert.equal(due[0].daysOverdue, 2);
  assert.equal(s.due().length, 0, 'no second reminder the same day');
  clock += 86400000;
  assert.equal(s.due().length, 1, 'reminds again the next day');

  const r = s.returned({ name: 'drill', place: 'tool box in the balcony' });
  assert.equal(r.from, 'Ravi');
  assert.equal(s.find('drill')[0].item.lentTo, null);
  s.close();
});

test('lending something never saved still tracks it', () => {
  const s = new Store(tmp(), { now });
  const r = s.lend({ name: 'Harry Potter book', to: 'Asha', days: 7 });
  assert.equal(r.item.lentTo.person, 'Asha');
  assert.equal(r.item.place, 'lent to Asha');
  s.close();
});

test('refuses to guess between two close matches when changing something', () => {
  const s = new Store(tmp(), { now });
  s.save({ name: 'car key', place: 'hook by the door' });
  s.save({ name: 'bike key', place: 'kitchen drawer' });
  assert.throws(() => s.move({ name: 'key', place: 'bag' }), /car key or bike key|bike key or car key/);
  s.close();
});

test('photos are copied privately with GPS metadata removed', () => {
  const dir = tmp();
  const src = path.join(tmp(), 'photo.jpg');
  fs.writeFileSync(src, jpegWithExif());
  assert.equal(hasExif(fs.readFileSync(src)), true);

  const s = new Store(dir, { now });
  const { item } = s.save({ name: 'gold bangles', place: 'locker, middle shelf', photo: src });
  const kept = fs.readFileSync(item.photo);
  assert.equal(hasExif(kept), false);
  assert.equal(kept.includes(Buffer.from('GPSLatitude')), false);
  assert.equal(kept.includes(Buffer.from('JFIF')), true, 'keeps the parts a viewer needs');
  assert.equal(path.dirname(item.photo), path.join(dir, 'photos'));
  s.close();
});

test('stripJpegMetadata leaves non-JPEG data alone', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
  assert.equal(stripJpegMetadata(png), png);
});

test('gallery serves items and refuses paths outside the photo folder', async () => {
  const s = new Store(tmp(), { now });
  s.save({ name: 'passport', place: 'blue file' });
  const server = createServer(s);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const items = await (await fetch(`${base}/api/items?q=passport`)).json();
  assert.equal(items[0].place, 'blue file');
  assert.equal((await fetch(`${base}/photos/..%2Fitems.db`)).status, 404);
  assert.equal((await fetch(`${base}/photos/../items.db`)).status, 404);
  assert.equal((await fetch(`${base}/api/items`, { method: 'POST' })).status, 405);
  server.close();
  s.close();
});

test('the CLI prints JSON the agent can read', () => {
  const home = tmp();
  const cli = path.resolve('skills/where-did-i-put-it/scripts/wdip.mjs');
  const run = (...args) =>
    JSON.parse(execFileSync(process.execPath, ['--no-warnings', cli, ...args], { env: { ...process.env, WDIP_HOME: home } }).toString());
  assert.equal(run('save', '--item', 'passport', '--place', 'blue file').action, 'saved');
  const found = run('find', "where's", 'my', 'passport');
  assert.equal(found.found, true);
  assert.equal(found.best.place, 'blue file');
  assert.equal(run('find', 'umbrella').found, false);
  let failed;
  try {
    execFileSync(process.execPath, ['--no-warnings', cli, 'forget', '--item', 'passport'], { env: { ...process.env, WDIP_HOME: home } });
  } catch (e) {
    failed = JSON.parse(e.stdout.toString());
  }
  assert.equal(failed.ok, false);
  assert.match(failed.message, /--confirm/);
});

// ---- Added for the finished version ----
import { stripPngMetadata } from '../skills/where-did-i-put-it/scripts/exif.mjs';
import { roomOf } from '../skills/where-did-i-put-it/scripts/search.mjs';
import zlib from 'node:zlib';

function pngWithText() {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(Buffer.concat([Buffer.from(type), data])) >>> 0);
    return Buffer.concat([len, Buffer.from(type), data, crc]);
  };
  const ihdr = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 0, 0, 0, 0]);
  const idat = zlib.deflateSync(Buffer.from([0, 0]));
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('tEXt', Buffer.from('GPS\0 22.57,88.36')), chunk('eXIf', Buffer.from('MM\0*')), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

test('PNG text and EXIF chunks are removed', () => {
  const out = stripPngMetadata(pngWithText());
  assert.equal(out.includes(Buffer.from('tEXt')), false);
  assert.equal(out.includes(Buffer.from('eXIf')), false);
  assert.equal(out.includes(Buffer.from('IDAT')), true);
  assert.equal(out.includes(Buffer.from('IEND')), true);
});

test('what is kept in a place', () => {
  const s = new Store(tmp(), { now });
  s.save({ name: 'winter blankets', place: 'loft, left side' });
  s.save({ name: "kids' presents", place: 'behind the winter blankets in the loft' });
  s.save({ name: 'passport', place: 'blue file, top shelf of the bedroom cupboard' });
  s.save({ name: 'birth certificates', place: 'red folder in the bedroom almirah' });
  assert.deepEqual(s.inPlace('the loft').map((h) => h.item.name).sort(), ["kids' presents", 'winter blankets']);
  assert.deepEqual(s.inPlace('bedroom wardrobe').map((h) => h.item.name).sort(), ['birth certificates', 'passport']);
  assert.deepEqual(s.inPlace('garage'), []);
  s.close();
});

test('rooms are recognised for the gallery', () => {
  assert.equal(roomOf('blue file, top shelf of the bedroom cupboard'), 'bedroom');
  assert.equal(roomOf('under the Ganesh idol in the hall'), 'living room');
  assert.equal(roomOf('glove box of the car'), 'car');
  assert.equal(roomOf('lent to Ravi'), 'lent out');
  assert.equal(roomOf('somewhere'), null);
});

test('undo reverses saves, moves, lends, returns and renames', () => {
  const s = new Store(tmp(), { now });
  s.save({ name: 'passport', place: 'blue file' });
  s.move({ name: 'passport', place: 'office drawer' });
  assert.match(s.undo().summary, /back to blue file/);
  assert.equal(s.exact('passport').place, 'blue file');
  assert.deepEqual(s.history(s.exact('passport').id).map((h) => h.place), ['blue file']);

  s.lend({ name: 'passport', to: 'Asha', days: 3 });
  s.undo();
  assert.equal(s.exact('passport').lentTo, null);

  s.lend({ name: 'passport', to: 'Asha', days: 3 });
  s.returned({ name: 'passport' });
  s.undo();
  assert.equal(s.exact('passport').lentTo.person, 'Asha');

  s.rename({ name: 'passport', to: 'my passport' });
  assert.equal(s.exact('passport').name, 'my passport', 'old name still finds it');
  s.undo();
  assert.equal(s.exact('passport').name, 'passport');

  s.undo(); // the lend
  s.undo(); // the first lend was already undone; this undoes the save
  assert.equal(s.exact('passport'), null);
  assert.throws(() => s.undo(), /nothing to undo/);
  s.close();
});

test('other names (aliases) find the item and saving through an alias records a move', () => {
  const s = new Store(tmp(), { now });
  s.save({ name: 'spare house key', place: 'under the plant pot', aliases: ['duplicate key'] });
  assert.equal(s.find('duplicate key')[0].item.name, 'spare house key');
  const r = s.save({ name: 'Duplicate Key', place: 'key hook by the door' });
  assert.equal(r.updated, true);
  assert.equal(s.all().length, 1);
  s.close();
});

test('clear messages for bad input', () => {
  const s = new Store(tmp(), { now });
  assert.throws(() => s.save({ name: '', place: 'x' }), /What is the item called/);
  assert.throws(() => s.save({ name: 'passport', place: '   ' }), /Where did you put the passport/);
  assert.throws(() => s.save({ name: 'x'.repeat(200), place: 'y' }), /too long/);
  const txt = path.join(tmp(), 'notes.txt');
  fs.writeFileSync(txt, 'hello');
  assert.throws(() => s.save({ name: 'thing', place: 'shelf', photo: txt }), /not \.txt files/);
  assert.throws(() => s.save({ name: 'thing', place: 'shelf', photo: '/nope/missing.jpg' }), /couldn't open the photo/);
  assert.throws(() => s.lend({ name: 'thing', to: '' }), /Who did you lend it to/);
  assert.throws(() => s.lend({ name: 'thing', to: 'Ravi', days: 'soon' }), /How many days/);
  assert.equal(s.all().length, 0, 'nothing half-saved after errors');
  s.close();
});

test('forgetting removes photos nobody uses any more', () => {
  const dir = tmp();
  const src = path.join(tmp(), 'p.jpg');
  fs.writeFileSync(src, jpegWithExif());
  const s = new Store(dir, { now });
  s.save({ name: 'old phone', place: 'drawer', photo: src });
  assert.equal(fs.readdirSync(path.join(dir, 'photos')).length, 1);
  s.forget('old phone');
  assert.equal(fs.readdirSync(path.join(dir, 'photos')).length, 0);
  s.close();
});

test('stats and export', () => {
  const s = new Store(tmp(), { now });
  s.save({ name: 'passport', place: 'bedroom cupboard', by: 'Haaris' });
  s.save({ name: 'drill', place: 'garage shelf', by: 'Asha' });
  s.lend({ name: 'drill', to: 'Ravi', days: 0 });
  const st = s.stats();
  assert.equal(st.items, 2);
  assert.equal(st.lentOut, 1);
  assert.deepEqual(st.people.sort(), ['Asha', 'Haaris']);
  assert.ok(st.rooms.includes('bedroom'));
  const ex = s.export();
  assert.equal(ex.items.length, 2);
  assert.ok(Array.isArray(ex.items[0].history));
  s.close();
});

test('gallery refuses requests not addressed to this computer', async () => {
  const s = new Store(tmp(), { now });
  s.save({ name: 'passport', place: 'blue file' });
  const server = createServer(s);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const status = await new Promise((resolve) => {
    import('node:http').then(({ request }) => {
      const req = request({ host: '127.0.0.1', port, path: '/api/items', headers: { host: 'evil.example' } }, (res) => resolve(res.statusCode));
      req.end();
    });
  });
  assert.equal(status, 403);
  const one = await (await fetch(`http://127.0.0.1:${port}/api/items/1`)).json();
  assert.equal(one.history.length, 1);
  const page = await fetch(`http://127.0.0.1:${port}/`);
  assert.match(page.headers.get('content-security-policy'), /default-src 'none'/);
  server.close();
  s.close();
});

test('CLI: help, unknown commands, --key=value and the in command', () => {
  const home = tmp();
  const cli = path.resolve('skills/where-did-i-put-it/scripts/wdip.mjs');
  const run = (...args) => {
    try {
      return JSON.parse(execFileSync(process.execPath, ['--no-warnings', cli, ...args], { env: { ...process.env, WDIP_HOME: home } }).toString());
    } catch (e) {
      return JSON.parse(e.stdout.toString());
    }
  };
  assert.ok(run('help').commands.save);
  assert.equal(run('dance').ok, false);
  assert.equal(run('save', '--item=passport', '--place=loft trunk').action, 'saved');
  assert.equal(run('in', 'loft').count, 1);
  assert.equal(run('where', 'passport').best.place, 'loft trunk');
  assert.equal(run('undo').undone, 'save');
  assert.equal(run('find', 'passport').found, false);
});

test('changes never land on an item that only matched through its notes or place', () => {
  const s = new Store(tmp(), { now });
  s.save({ name: "kids' presents", place: 'loft', notes: 'Lego set and two books' });
  const r = s.lend({ name: 'Harry Potter book', to: 'Asha', days: 21 });
  assert.equal(r.item.name, 'Harry Potter book', 'creates a new item instead of lending the presents');
  assert.equal(s.exact("kids' presents").lentTo, null);
  assert.equal(s.find('book')[0].item.name, 'Harry Potter book');
  assert.throws(() => s.move({ name: 'lego', place: 'garage' }), /don't have anything saved/);
  s.close();
});
