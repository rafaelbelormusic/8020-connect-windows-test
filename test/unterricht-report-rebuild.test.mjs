import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPORT = path.join(ROOT, 'unterricht-report.mjs');

const START = 1797900000000;
const T = s => START + s * 1000;
const SCHED = {
  join: 0,
  leave: 25,
  admit: 120,
  ton: [150, 340],
  still: [300, 340],
  lat: [345, 390],
  echoOpus: { mac: [395, 425] },
  speechAt: 430,
  echoSpeech: { mac: [445, 475] },
  end: 480,
  close: 495,
};
const FREQ = { host: 440, mac: 770 };

function makeRows(fromS, toS, fn) {
  const out = [];
  for (let s = fromS; s < toS; s += 1) {
    const [db, f] = fn(s);
    out.push([T(s) + 400, db, f, 0, db + 3, 0, 0]);
  }
  return out;
}

function makeVideo(fromS, toS, pcsBySec) {
  const out = [];
  for (let s = fromS; s < toS; s += 5) {
    out.push([T(s) + 200, pcsBySec(s)]);
  }
  return out;
}

function baseParticipant(role) {
  return {
    role,
    browser: role === 'host' ? 'chrome' : 'safari',
    base: 'https://connect.8020musicschool.com:8443',
    build: 'test0000',
    start: START,
    sched: SCHED,
    freq: FREQ,
    quelle: { ton: 'test', kamera: 'test' },
    hook: { sr: 48000, gum: 1, mic: 'mock', spk: 'app-ausgabe' },
    ende: 'ok',
    fehler: [],
    states: Array.from({ length: 34 }, (_, i) => [150 + i * 10, true, false, i * 10 + 150 >= 430 ? 'speech' : 'opus', 'running', '', '']),
    clock: [
      { label: 'ton', perf: 150000, ctx: 150, app: [150], sr: 48000 },
      { label: 'ende', perf: 480000, ctx: 480, app: [480], sr: 48000 },
    ],
    ...(role === 'mac' ? {
      warteraum: {
        anklopfen1: { wartet: true, imRaum: false },
        verlassen: { ziel: 'raumlink', pfad: '/room/<raum>' },
        gewartetS: 75,
        eingelassen: true,
      },
      ende_zustand: { inCall: true },
    } : {}),
  };
}

function runLessonReport(dir, roles, strict = '1') {
  const args = [REPORT, 'all', strict];
  if (roles !== undefined) args.push(roles);
  return spawnSync(process.execPath, args, { cwd: dir, encoding: 'utf8' });
}

function readResult(dir) {
  return JSON.parse(fs.readFileSync(path.join(dir, 'ergebnis.json'), 'utf8'));
}

function checkReportInputs(parent, host, mac) {
  const cases = [
    ['fehlend', undefined, 'linux,windows,mac', '0', /mac: Messbericht fehlt/],
    ['leer', '', 'mac', '0', /mac: Messbericht ist leer/],
    ['unlesbar', Buffer.from([255]), 'mac', '0', /mac: Messbericht ist nicht lesbar/],
    ['ungültig', '{', 'mac', '1', /mac: Messbericht enthält ungültiges JSON/],
    ['ohne Daten', JSON.stringify({ role: 'mac' }), 'mac', '1', /mac: Messbericht hat kein gültiges Format/],
    ['doppelt', JSON.stringify(mac), 'mac', '0', /mac: .*doppelt/],
    ['fremde Rolle', JSON.stringify(mac), 'linux', '1', /mac: .*nicht geplant/],
    ['leer geplant', undefined, '', '0', /Ungültiger Gästeplan/],
    ['falsch geplant', undefined, 'mcc', '0', /Ungültiger Gästeplan/],
    ['doppelt geplant', undefined, 'mac,mac', '0', /Ungültiger Gästeplan/],
  ];

  for (const [label, macReport, roles, strict, message] of cases) {
    const dir = fs.mkdtempSync(path.join(parent, 'reports-'));
    const all = path.join(dir, 'all');
    fs.mkdirSync(all);
    fs.writeFileSync(path.join(all, 'ut-host.json'), JSON.stringify(host));
    if (macReport !== undefined) fs.writeFileSync(path.join(all, 'ut-mac.json'), macReport);
    if (label === 'doppelt') {
      fs.mkdirSync(path.join(all, 'duplicate'));
      fs.copyFileSync(path.join(all, 'ut-mac.json'), path.join(all, 'duplicate', 'ut-mac.json'));
    }
    const result = runLessonReport(dir, roles, strict);
    assert.equal(result.status, 1, `${label}: Exit 1 erwartet`);
    assert.match(result.stdout + result.stderr, message, label);
    assert.equal(readResult(dir).bestanden, false, label);
  }
}

function checkFullReport(parent, host, mac) {
  const dir = fs.mkdtempSync(path.join(parent, 'full-'));
  const all = path.join(dir, 'all');
  fs.mkdirSync(all);
  const expandedHost = structuredClone(host);
  const guests = { linux: 550, windows: 660, mac: FREQ.mac };
  for (const [role, freq] of Object.entries(guests)) {
    const guest = structuredClone(mac);
    guest.role = role;
    guest.chs.eigen.rows = guest.chs.eigen.rows.map(([ts, db, hz, ...rest]) =>
      [ts, db, hz === FREQ.mac ? freq : hz, ...rest]);
    fs.writeFileSync(path.join(all, `ut-${role}.json`), JSON.stringify(guest));
    if (role === 'mac') continue;
    const pc = role === 'linux' ? 4 : 5;
    const channel = structuredClone(host.chs['pc3:new']);
    channel.info.pc = pc;
    channel.rows = channel.rows.map(([ts, db, hz, ...rest]) =>
      [ts, db, hz === FREQ.mac ? freq : hz, ...rest]);
    expandedHost.chs[`pc${pc}:guest`] = channel;
    for (const [, samples] of expandedHost.video) {
      const macSample = samples.find(sample => sample.pc === 3);
      if (macSample) samples.push({ ...macSample, pc });
    }
    expandedHost.freq[role] = freq;
    expandedHost.sched.echoOpus[role] = SCHED.echoOpus.mac;
    expandedHost.sched.echoSpeech[role] = SCHED.echoSpeech.mac;
  }
  fs.writeFileSync(path.join(all, 'ut-host.json'), JSON.stringify(expandedHost));
  const result = runLessonReport(dir, undefined);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /Unterrichts-Gesamttest/);
  assert.equal(readResult(dir).bestanden, true);
  assert.deepEqual(readResult(dir).geplanteRollen, ['host', 'linux', 'windows', 'mac']);
  fs.unlinkSync(path.join(all, 'ut-mac.json'));
  const missing = runLessonReport(dir, undefined);
  assert.equal(missing.status, 1);
  assert.match(missing.stdout + missing.stderr, /mac: Messbericht fehlt/);
}

function runReport(hostData, macData, checkInputs = false) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ut-rebuild-'));
  try {
    fs.writeFileSync(path.join(dir, 'ut-host.json'), JSON.stringify(hostData));
    fs.writeFileSync(path.join(dir, 'ut-mac.json'), JSON.stringify(macData));
    const md = execFileSync(process.execPath, [REPORT, dir, '1', 'mac'], { cwd: dir, encoding: 'utf8' });
    const ergebnis = JSON.parse(fs.readFileSync(path.join(dir, 'ergebnis.json'), 'utf8'));
    assert.match(md, /Unterrichts-Teillauf/);
    assert.equal(ergebnis.pruefungenBestanden, true);
    assert.equal(ergebnis.bestanden, false);
    if (checkInputs) {
      checkReportInputs(dir, hostData, macData);
      checkFullReport(dir, hostData, macData);
    }
    return { md, ergebnis };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('early Safari in-room rebuild selects new PCs (Host 3 / Mac 3) over dead PCs with more raw rows', () => {
  const clicks = Array.from({ length: 15 }, (_, i) => [350 + i * 2, T(350 + i * 2)]);
  const host = {
    ...baseParticipant('host'),
    chs: {
      eigen: { info: { own: true }, rows: makeRows(140, 480, s => s < 300 ? [-23, 440] : [-150, null]), clicks },
      'pc2:old': {
        info: { pc: 2, remote: true },
        // Old dead PC started earlier (more total rows in S.ton!), but went silent at 157s
        rows: makeRows(130, 480, s => s < 157 ? [-22.6, 770] : [-150, null]),
        clicks: [],
      },
      'pc3:new': {
        info: { pc: 3, remote: true },
        rows: makeRows(158, 480, s => {
          if (s < 340) return [-22.6, 770];
          if (s >= 395 && s < 425) return [-96.6, null];
          if (s >= 445 && s < 475) return [-98.3, null];
          return [-150, null];
        }),
        clicks: clicks.map(([ct, wt]) => [ct + 0.12, wt + 120]),
      },
    },
    video: makeVideo(145, 480, s => s < 155
      ? [{ pc: 2, vi: [[640, 480, (s - 140) * 15, T(s), 'H264', null, 0, '0']], vo: [] }]
      : [{ pc: 3, vi: [[1280, 960, (s - 155) * 20, T(s), 'H264', null, 0, '0']], vo: [] }]),
  };

  const mac = {
    ...baseParticipant('mac'),
    chs: {
      eigen: { info: { own: true }, rows: makeRows(140, 480, s => s < 340 ? [-22, 770] : [-150, null]), clicks: clicks.map(([ct, wt]) => [ct + 0.08, wt + 80]) },
      schleife: { info: { loop: true }, rows: makeRows(140, 480, s => (s >= 395 && s < 425) || (s >= 445 && s < 475) ? [-22.4, null] : [-150, null]), clicks: [] },
      'pc0:old': {
        info: { pc: 0, remote: true },
        rows: makeRows(130, 480, s => s < 157 ? [-25.3, 440] : [-150, null]),
        clicks: [],
      },
      'pc3:new': {
        info: { pc: 3, remote: true },
        rows: makeRows(158, 480, s => s < 300 ? [-25.4, 440] : [-150, null]),
        clicks: clicks.map(([ct, wt]) => [ct + 0.04, wt + 40]),
      },
    },
    video: makeVideo(135, 480, s => s < 155
      ? [{ pc: 0, vi: [[0, 0, 0, T(s), 'H264', null, 0, '0']], vo: [] }]
      : [{ pc: 3, vi: [[1280, 720, (s - 155) * 22, T(s), 'H264', null, 0, '0']], vo: [] }]),
  };

  const { ergebnis } = runReport(host, mac, true);
  assert.equal(ergebnis.pruefungenBestanden, true, JSON.stringify(ergebnis.checks.filter(c => c.ok !== true), null, 2));
  assert.equal(ergebnis.ergebnisse['video_Gastgeber→mac'].res, '1280x720');
  assert.equal(ergebnis.ergebnisse['video_mac→Gastgeber'].res, '1280x960');
  assert.equal(ergebnis.ergebnisse.echo_opus_mac.zurueckBeimHost, -96.6);
  assert.equal(ergebnis.ergebnisse.echo_speech_mac.zurueckBeimHost, -98.3);
  assert.equal(ergebnis.ergebnisse.rundlauf_mac.antworten, 15);
});

test('late in-room rebuild switches still, latency and quiet echo phases to the new live PC', () => {
  const clicks = Array.from({ length: 14 }, (_, i) => [350 + i * 2, T(350 + i * 2)]);
  const host = {
    ...baseParticipant('host'),
    chs: {
      eigen: { info: { own: true }, rows: makeRows(140, 480, s => s < 300 ? [-23, 440] : [-150, null]), clicks },
      'pc2:old': {
        info: { pc: 2, remote: true },
        // Active for most of S.ton (150..275), then closed; dead silence (-150) during echo would falsely look like "great echo" if chosen!
        rows: makeRows(140, 480, s => s < 275 ? [-22.6, 770] : [-150, null]),
        clicks: [],
      },
      'pc3:new': {
        info: { pc: 3, remote: true },
        // Rebuilt late at 276s: carries S.still, S.lat and Echo
        rows: makeRows(276, 480, s => {
          if (s < 340) return [-22.6, 770];
          if (s >= 395 && s < 425) return [-92.1, null];
          if (s >= 445 && s < 475) return [-94.5, null];
          return [-150, null];
        }),
        clicks: clicks.map(([ct, wt]) => [ct + 0.11, wt + 110]),
      },
    },
    video: makeVideo(145, 480, s => s < 275
      ? [{ pc: 2, vi: [[1280, 960, (s - 140) * 20, T(s), 'H264', null, 0, '0']], vo: [] }]
      : [{ pc: 3, vi: [[1280, 960, (s - 275) * 20, T(s), 'H264', null, 0, '0']], vo: [] }]),
  };

  const mac = {
    ...baseParticipant('mac'),
    chs: {
      eigen: { info: { own: true }, rows: makeRows(140, 480, s => s < 340 ? [-22, 770] : [-150, null]), clicks: clicks.map(([ct, wt]) => [ct + 0.06, wt + 60]) },
      schleife: { info: { loop: true }, rows: makeRows(140, 480, s => (s >= 395 && s < 425) || (s >= 445 && s < 475) ? [-22.4, null] : [-150, null]), clicks: [] },
      'pc0:old': {
        info: { pc: 0, remote: true },
        rows: makeRows(140, 480, s => s < 275 ? [-25.4, 440] : [-150, null]),
        clicks: [],
      },
      'pc3:new': {
        info: { pc: 3, remote: true },
        rows: makeRows(276, 480, s => s < 300 ? [-25.4, 440] : [-150, null]),
        clicks: clicks.map(([ct, wt]) => [ct + 0.03, wt + 30]),
      },
    },
    video: makeVideo(145, 480, s => s < 275
      ? [{ pc: 0, vi: [[1280, 720, (s - 140) * 22, T(s), 'H264', null, 0, '0']], vo: [] }]
      : [{ pc: 3, vi: [[1280, 720, (s - 275) * 22, T(s), 'H264', null, 0, '0']], vo: [] }]),
  };

  const { ergebnis } = runReport(host, mac);
  assert.equal(ergebnis.pruefungenBestanden, true, JSON.stringify(ergebnis.checks.filter(c => c.ok !== true), null, 2));
  assert.equal(ergebnis.ergebnisse.gastAllein_mac.pegel, -22.6);
  assert.equal(ergebnis.ergebnisse.rundlauf_mac.antworten, 14);
  assert.equal(ergebnis.ergebnisse.echo_opus_mac.zurueckBeimHost, -92.1);
  assert.equal(ergebnis.ergebnisse.echo_speech_mac.zurueckBeimHost, -94.5);
});
