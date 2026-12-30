import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOCKED_HOSTS, CHROME_BLOCK, testFetchHeaders, testUrl } from './no-tracking.mjs';

test('testUrl marks 8020musicschool.com pages and preserves existing query/hash without duplicates', () => {
  assert.equal(testUrl('https://www.8020musicschool.com/connect'), 'https://www.8020musicschool.com/connect?8020test=1');
  assert.equal(testUrl('https://8020musicschool.com/plugins?foo=bar#eq'), 'https://8020musicschool.com/plugins?foo=bar&8020test=1#eq');
  assert.equal(testUrl('https://www.8020musicschool.com/connect?8020test=1'), 'https://www.8020musicschool.com/connect?8020test=1');
  assert.equal(testUrl('/piano-app/downloads'), 'https://www.8020musicschool.com/piano-app/downloads?8020test=1');
});

test('testUrl never alters connect.8020musicschool.com or external download URLs', () => {
  assert.equal(testUrl('https://connect.8020musicschool.com/download'), 'https://connect.8020musicschool.com/download');
  assert.equal(testUrl('https://connect.8020musicschool.com/releases/stable/downloads.json'), 'https://connect.8020musicschool.com/releases/stable/downloads.json');
  assert.equal(testUrl('https://example.org/file.zip'), 'https://example.org/file.zip');
});

test('testFetchHeaders adds x-8020-test only for public school pages', () => {
  assert.deepEqual(testFetchHeaders('https://www.8020musicschool.com/connect'), { 'x-8020-test': '1' });
  assert.deepEqual(testFetchHeaders('https://connect.8020musicschool.com/releases/stable/downloads.json'), {});
  assert.deepEqual(testFetchHeaders('https://example.org/'), {});
});

test('CHROME_BLOCK maps GA4, GTM, Google Ads, Meta/Facebook, and Clarity hosts to ~NOTFOUND', () => {
  assert.ok(CHROME_BLOCK.startsWith('--host-resolver-rules='));
  for (const required of [
    'google-analytics.com',
    '*.google-analytics.com',
    'analytics.google.com',
    'googletagmanager.com',
    'doubleclick.net',
    'googleadservices.com',
    'googlesyndication.com',
    'connect.facebook.net',
    'www.facebook.com',
    'facebook.com',
    'clarity.ms',
    '*.clarity.ms',
  ]) {
    assert.ok(BLOCKED_HOSTS.includes(required), `missing blocked host: ${required}`);
    assert.ok(CHROME_BLOCK.includes(`MAP ${required} ~NOTFOUND`), `missing resolver rule: ${required}`);
  }
});
