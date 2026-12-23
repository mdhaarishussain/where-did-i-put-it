// Fills demo/.data with a made-up household (illustrated photos, no real homes) for screenshots and the video.
//   npm run seed          then   npm run gallery:demo
// Running it again starts from scratch.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from '../skills/where-did-i-put-it/scripts/store.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
// Always the demo's own folder, never WDIP_HOME: that can be someone's real data, and this folder is emptied first.
const home = path.join(here, '.data');
fs.rmSync(home, { recursive: true, force: true });
const photo = (n) => path.join(here, 'photos', `${n}.jpg`);

const DAY = 86400000;
let clock = Date.now() - 40 * DAY;
const at = (daysAgo) => (clock = Date.now() - daysAgo * DAY);
const store = new Store(home, { now: () => new Date(clock) });

at(38); store.save({ name: 'passport', place: 'office drawer', by: 'Haaris' });
at(21); store.move({ name: 'passport', place: 'blue file, top shelf of the bedroom cupboard', photo: photo('blue-file'), by: 'Haaris' });
at(30); store.save({ name: 'spare house key', aliases: ['duplicate key'], place: 'under the plant pot by the front door', photo: photo('plant-pot-key'), by: 'Ammi' });
at(12); store.save({ name: "kids' presents", aliases: ['gifts'], place: 'behind the winter blankets in the loft', photo: photo('loft-presents'), notes: 'Lego set and two books', by: 'Haaris' });
at(9); store.save({ name: 'laptop charger', place: 'second drawer of the study desk', photo: photo('study-drawer-charger'), by: 'Haaris' });
at(26); store.save({ name: 'gold bangles', place: 'locker in the bedroom, middle shelf', photo: photo('locker-bangles'), by: 'Ammi' });
at(25); store.save({ name: 'drill', place: 'red tool box on the balcony', photo: photo('balcony-toolbox'), by: 'Abbu' });
at(18); store.lend({ name: 'drill', to: 'Ravi', days: 14, by: 'Abbu' });
at(15); store.save({ name: 'car papers', aliases: ['rc', 'puc', 'insurance papers'], place: 'glove box of the car', photo: photo('car-glovebox'), by: 'Abbu' });
at(6); store.save({ name: 'winter blankets', place: 'loft, left side', by: 'Ammi' });
at(4); store.lend({ name: 'Harry Potter book', to: 'Asha', days: 21, by: 'Haaris' });
at(2); store.save({ name: 'birth certificates', place: 'red folder in the bedroom almirah', by: 'Ammi' });
at(1); store.save({ name: 'TV remote', place: 'basket on the living room shelf', by: 'Abbu' });

clock = Date.now();
console.log(JSON.stringify({ ok: true, folder: home, ...store.stats() }, null, 2));
store.close();
