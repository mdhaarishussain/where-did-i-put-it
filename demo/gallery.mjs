// Opens the gallery on the made-up household from `npm run seed`, never on real data.
// A script instead of WDIP_HOME=... in package.json, so it works on Windows too.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../skills/where-did-i-put-it/scripts/serve.mjs';

process.env.WDIP_HOME = path.join(path.dirname(fileURLToPath(import.meta.url)), '.data');
serve();
