// A scripted run of the skill without a model or a chat app, for checking it works end to end.
// It plays the messages a person would send, runs the same commands the OpenClaw agent runs,
// and prints the reply the agent should give. Data goes to demo/.chat-data (deleted each run).

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const home = path.join(here, '.chat-data');
fs.rmSync(home, { recursive: true, force: true });
const cli = path.join(here, '..', 'skills', 'where-did-i-put-it', 'scripts', 'wdip.mjs');

const wdip = (...args) => {
  try {
    return JSON.parse(execFileSync(process.execPath, ['--no-warnings', cli, ...args], { env: { ...process.env, WDIP_HOME: home } }).toString());
  } catch (e) {
    return JSON.parse(e.stdout.toString());
  }
};

const say = (who, text) => console.log(`\n${who === 'you' ? '🧑 You' : '🔑 Elf'}: ${text}`);

say('you', '(voice note) Passport is in the blue file, top shelf of the bedroom cupboard');
let r = wdip('save', '--item', 'passport', '--place', 'blue file, top shelf of the bedroom cupboard', '--by', 'Haaris');
say('elf', `Got it: ${r.item.name}, ${r.item.place}.`);

say('you', "Hid the kids' presents behind the winter blankets in the loft");
r = wdip('save', '--item', "kids' presents", '--alias', 'gifts', '--place', 'behind the winter blankets in the loft', '--by', 'Haaris');
say('elf', `Got it: ${r.item.name}, ${r.item.place}. Your secret is safe.`);

say('you', 'Lent my drill to Ravi');
r = wdip('lend', '--item', 'drill', '--to', 'Ravi', '--days', '14');
say('elf', `Noted: Ravi has your drill. I'll remind you if it isn't back by ${new Date(r.item.lentTo.dueAt).toDateString()}.`);

say('you', "It's Christmas Eve. Where did I hide the gifts??");
r = wdip('find', 'where', 'did', 'I', 'hide', 'the', 'gifts');
say('elf', r.found ? `${r.best.place[0].toUpperCase()}${r.best.place.slice(1)}.` : r.message);

say('you', "Where's my passport?");
r = wdip('find', "where's", 'my', 'passport');
say('elf', r.found ? `In the ${r.best.place}.${r.best.photo ? ' Here is the photo.' : ''}` : r.message);

say('you', 'Who has my drill?');
r = wdip('find', 'who', 'has', 'my', 'drill');
say('elf', r.best?.lentTo ? `${r.best.lentTo.person} has it. You lent it on ${new Date(r.best.lentTo.lentAt).toDateString()}.` : `It's in the ${r.best.place}.`);

say('you', 'Where are my sunglasses?');
r = wdip('find', 'where', 'are', 'my', 'sunglasses');
say('elf', r.found ? r.best.place : "I don't have anything saved for sunglasses yet. Tell me where they are once you find them and I'll remember.");

say('you', "What's in the loft?");
r = wdip('in', 'loft');
say('elf', r.count ? r.items.map((i) => `${i.name} (${i.place})`).join('; ') : 'Nothing saved in the loft yet.');

say('you', 'Moved the passport to the office drawer');
r = wdip('move', '--item', 'passport', '--place', 'top drawer of my office desk');
say('elf', `Updated: passport, ${r.item.place}. It used to be in the ${r.previousPlace}.`);

say('you', 'Oops, no, it is still in the cupboard. Undo that.');
r = wdip('undo');
say('elf', `Done. ${r.summary}`);

console.log('\nEverything saved:', wdip('list').count, 'items in', home);
