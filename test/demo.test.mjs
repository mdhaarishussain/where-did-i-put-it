import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const demo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'demo');

test('filling the demo household never touches the folder WDIP_HOME points to', () => {
  const real = fs.mkdtempSync(path.join(os.tmpdir(), 'wdip-real-'));
  const precious = path.join(real, 'items.db');
  fs.writeFileSync(precious, 'real data');
  const env = { ...process.env, WDIP_HOME: real };
  const out = JSON.parse(execFileSync(process.execPath, ['--no-warnings', path.join(demo, 'seed.mjs')], { env }).toString());
  assert.equal(fs.existsSync(precious) && fs.readFileSync(precious, 'utf8'), 'real data');
  assert.equal(out.folder, path.join(demo, '.data'));
  fs.rmSync(real, { recursive: true, force: true });
});
