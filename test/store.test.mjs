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
