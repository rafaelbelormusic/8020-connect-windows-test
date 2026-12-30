import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2];
const { EXPECTED_BUILD, BASE, ONLY } = process.env;
const browsers = { host: 'mac-app', linux: 'firefox', windows: 'chrome', mac: 'safari', android: 'android' };
const expected = new Set(['host', ...ONLY.split(',')]);
assert.match(EXPECTED_BUILD, /^(?:[a-f0-9]{8}|[a-f0-9]{40})$/);
const records = readdirSync(root, { recursive: true })
  .filter(file => /(?:^|\/)ut-\w+\.json$/.test(file))
  .map(file => JSON.parse(readFileSync(join(root, file), 'utf8')));
assert.equal(records.length, expected.size, 'Missing or duplicate lesson participants');
let start;
for (const record of records) {
  assert.ok(expected.delete(record.role), `Unexpected or duplicate role ${record.role}`);
  assert.equal(record.browser, browsers[record.role], `Browser for ${record.role}`);
  assert.equal(record.build, EXPECTED_BUILD, `Staging build for ${record.role}`);
  assert.equal(record.base, BASE, `Test address for ${record.role}`);
  assert.ok(Number.isSafeInteger(record.start) && record.start > 0, 'Invalid lesson start');
  start ??= record.start;
  assert.equal(record.start, start, `Common start for ${record.role}`);
}
console.log(`${records.length} participants on ${EXPECTED_BUILD}, measured at the same start time`);
