import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SYNC = path.join(ROOT, 'unterricht-start-sync.sh');

function makeMockGh(dir, { artifacts = [], jobs = [], startMs = null }) {
  const bin = path.join(dir, 'gh');
  const failCount = jobs.filter(j => j.status === 'completed' && j.conclusion !== 'success' && j.conclusion !== 'skipped').length;
  const script = `#!/bin/bash
set -euo pipefail
if [[ "$1" == "api" && "$2" == *"/artifacts"* ]]; then
  cat <<'EOF_ART'
${artifacts.join('\n')}
EOF_ART
  exit 0
fi
if [[ "$1" == "api" && "$2" == *"/jobs"* ]]; then
  echo ${failCount}
  exit 0
fi
if [[ "$1" == "run" && "$2" == "download" ]]; then
  while [[ $# -gt 0 ]]; do
    if [[ "$1" == "-D" ]]; then shift; dest="$1"; fi
    shift || true
  done
  printf '%s\\n' ${JSON.stringify(String(startMs ?? ''))} > "$dest/unterricht-start.txt"
  exit 0
fi
exit 1
`;
  fs.writeFileSync(bin, script, { mode: 0o755 });
}

test('unterricht-start-sync waits for all specified READY_ROLES including mac and rejects incomplete sets', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-ok-'));
  try {
    makeMockGh(dir, {
      artifacts: ['ut-ready-host-1', 'ut-ready-linux-1', 'ut-ready-windows-1', 'ut-ready-mac-1'],
    });
    const out = execFileSync('bash', [SYNC, 'ready', 'owner/repo', '123', '1'], {
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, READY_ROLES: 'host,linux,windows,mac', READY_WAIT_SEC: '10', READY_POLL_SEC: '1' },
      encoding: 'utf8',
    });
    assert.equal(out, '');

    makeMockGh(dir, {
      artifacts: ['ut-ready-host-1', 'ut-ready-linux-1', 'ut-ready-windows-1'],
    });
    assert.throws(
      () => execFileSync('bash', [SYNC, 'ready', 'owner/repo', '123', '1'], {
        env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, READY_ROLES: 'host,linux,windows,mac', READY_WAIT_SEC: '5', READY_POLL_SEC: '1' },
        encoding: 'utf8',
        stdio: 'pipe',
      }),
      err => err.status === 2
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('unterricht-start-sync aborts fast when a required role fails before ready', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-fail-'));
  try {
    makeMockGh(dir, {
      artifacts: ['ut-ready-linux-1', 'ut-ready-windows-1'],
      jobs: [{ name: 'host', status: 'completed', conclusion: 'failure' }],
    });
    assert.throws(
      () => execFileSync('bash', [SYNC, 'ready', 'owner/repo', '123', '1'], {
        env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, READY_ROLES: 'host,linux,windows,mac', READY_WAIT_SEC: '10', READY_POLL_SEC: '1' },
        encoding: 'utf8',
        stdio: 'pipe',
      }),
      err => err.status === 2
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('unterricht-start-sync returns future start and rejects past start', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-start-'));
  try {
    const future = Date.now() + 120_000;
    makeMockGh(dir, { artifacts: ['ut-start-1'], startMs: future });
    const out = execFileSync('bash', [SYNC, 'start', 'owner/repo', '123', '1'], {
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, READY_WAIT_SEC: '10', READY_POLL_SEC: '1' },
      encoding: 'utf8',
    }).trim();
    assert.equal(out, String(future));

    const past = Date.now() - 10_000;
    makeMockGh(dir, { artifacts: ['ut-start-1'], startMs: past });
    assert.throws(
      () => execFileSync('bash', [SYNC, 'start', 'owner/repo', '123', '1'], {
        env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, READY_WAIT_SEC: '10', READY_POLL_SEC: '1' },
        encoding: 'utf8',
        stdio: 'pipe',
      }),
      err => err.status === 2
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
