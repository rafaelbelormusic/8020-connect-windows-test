import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { judgeLessonWindow, judgeMediaFault, judgeSafariRecovery, judgeResolutionSwitch, lessonLimits } from './lesson-quality.mjs';

const sha = value => typeof value === 'string' && /^[a-f0-9]{7,40}$/.test(value);
export const sameBuild = (candidate, actual) => sha(candidate) && sha(actual) &&
  (candidate.startsWith(actual) || actual.startsWith(candidate));

export function gradeMobile(report, candidate, platform, expectedDigest) {
  const issues = [];
  if (!report || !sameBuild(candidate, report.build) || report.platform !== platform ||
    report.runtime !== (platform === 'ios' ? 'simulator' : 'emulator') ||
    report.applicationId !== 'com.paparafa.connect' || !/^[a-f0-9]{64}$/.test(report.packageSha256 ?? '')) {
    return ['missing-or-wrong-package'];
  }
  if (expectedDigest && report.packageSha256 !== expectedDigest) return ['wrong-mobile-package'];
  const visibleCall = Array.isArray(report.hostToGuest) ?
    report.hostToGuest.filter(sample => sample.inCall === true) : [];
  const before = visibleCall.findIndex(sample => sample.fullscreen === false && sample.video?.width > 0);
  const fullscreen = before < 0 ? -1 : visibleCall.findIndex((sample, index) =>
    index > before && sample.fullscreen === true && sample.video?.width > 0);
  const returned = fullscreen >= 0 && visibleCall.some((sample, index) =>
    index > fullscreen && sample.fullscreen === false && sample.video?.width > 0);
  if (report.touch?.enteredFullscreen !== true || report.touch?.exitedFullscreen !== true ||
      report.touch?.appAliveAfterFullscreen !== true || report.touch?.verifiedScreenshots !== true || !returned) issues.push('fullscreen');
  for (const [direction, expectedHz] of [['hostToGuest', 440], ['guestToHost', 660]]) {
    const rows = report[direction];
    issues.push(...judgeLessonWindow({
      rows, expectedHz, durationMs: lessonLimits.mobileDurationMs,
    }).map(code => `${direction}:${code}`));
  }
  return issues;
}

export function gradeSharedMobileLesson(ios, android) {
  if (!ios || !android || !/^[a-f0-9]{32}$/.test(ios.lessonId ?? '') || ios.lessonId !== android.lessonId) {
    return ['missing-shared-mobile-call'];
  }
  const time = [ios.startedAtMs, ios.endedAtMs, android.startedAtMs, android.endedAtMs];
  if (!time.every(Number.isSafeInteger) ||
    Math.min(ios.endedAtMs, android.endedAtMs) - Math.max(ios.startedAtMs, android.startedAtMs) < lessonLimits.mobileDurationMs) {
    return ['shared-mobile-call-under-45-minutes'];
  }
  return [];
}

export function gradeDownload(report, candidate, expectedDigest) {
  if (!report || !sameBuild(candidate, report.build)) return ['missing-or-wrong-build'];
  const browsers = ['safari', 'chrome'];
  const results = browsers.map(browser => report.attempts?.filter(a => a.browser === browser) ?? []);
  const errors = browsers.filter((browser, i) => results[i].length !== 1 || results[i].some(a =>
    a.clicked !== true || a.downloaded !== true || a.installed !== true || a.joined !== true ||
    !(/^[a-f0-9]{64}$/.test(a.fileSha256 ?? '') || /^[a-f0-9]{128}$/.test(a.fileSha512 ?? ''))));
  if (errors.length) return errors;
  const [safari, chrome] = results.map(([attempt]) => attempt);
  const equal = ['fileSha256', 'fileSha512'].find(key => safari[key] && safari[key] === chrome[key]);
  if (!equal) return ['package-bytes-differ'];
  if (expectedDigest && !['fileSha256', 'fileSha512'].some(key => safari[key] === expectedDigest && chrome[key] === expectedDigest)) {
    return ['wrong-download-package'];
  }
  return [];
}

export function gradeIncident(report, candidate, profile) {
  if (!report || !sameBuild(candidate, report.build) || report.infrastructure || report.profile !== profile) {
    return ['missing-or-wrong-build'];
  }
  if (profile === 'safari-recovery' && report.guestEngine !== 'safari') return ['genuine-safari-required'];
  const ids = {
    sequence: ['safari-44100', 'chrome-join-1', 'chrome-join-2', 'chrome-join-3'],
    'safari-recovery': ['safari-repeated-mic-loss-44100'],
    switching: ['iphone-webkit', 'switch-safari', 'switch-chrome', 'ipad-webkit'],
    faults: ['NotAllowedError', 'NotFoundError', 'NotReadableError', 'OverconstrainedError', 'stale-device'],
    stress: ['slow-cpu-and-weak-network'],
    'video-rejoins-control': ['video-rejoin-1', 'video-rejoin-2', 'video-rejoin-3'],
  }[profile];
  if (!ids || !Array.isArray(report.cases) || report.cases.length !== ids.length) return ['missing-case'];
  return ids.flatMap(id => {
    const checked = report.cases.filter(c => c.id === id);
    if (checked.length !== 1) return [`${id}:missing-case`];
    const c = checked[0];
    if (profile === 'safari-recovery') return judgeSafariRecovery(c.rows, c.injections);
    if (profile === 'faults') return judgeMediaFault(id, c.evidence).map(code => `${id}:${code}`);
    const safari = id === 'safari-44100';
    if (!Array.isArray(c.rows) || c.rows.length !== 2) return [`${id}:missing-direction`];
    const failures = c.rows.flatMap((rows, i) => judgeLessonWindow({
      rows, durationMs: safari || profile === 'stress' ? lessonLimits.safariDurationMs : lessonLimits.shortDurationMs,
      sampleRate: (safari || id === 'switch-safari') && i === 1 ? 44_100 : undefined, expectedHz: i === 0 ? 660 : 440, weak: profile === 'stress',
    }));
    if (['stress', 'video-rejoins-control'].includes(profile) &&
      !c.rows.every(rows => Array.isArray(rows) && rows.every(row => row.audioWorklet === true))) {
      failures.push('audio-worklet-coverage');
    }
    if (safari && (c.resizeApplied !== true || !judgeResolutionSwitch(c.rows[0], c.switchAt) ||
        !c.rows[1].slice(-5).every(row => row.sourceSize?.[0] === 1280 && row.sourceSize?.[1] === 960))) failures.push('camera-resolution-transition');
    return [...new Set(failures)].map(code => `${id}:${code}`);
  });
}

export function gradeClassroom(report, candidate) {
  if (!sameBuild(candidate, report?.build) || report.bestanden !== true) return ['missing-or-failed-classroom'];
  const issues = [];
  const browsers = { host: 'mac-app', linux: 'firefox', windows: 'chrome', mac: 'safari', android: 'android' };
  for (const [role, browser] of Object.entries(browsers)) {
    const participant = report.teilnehmer?.[role];
    if (participant?.browser !== browser || participant.ende !== 'ok') issues.push(`participant:${role}`);
  }
  if (!Array.isArray(report.checks) || !report.checks.length) return [...issues, 'missing-checks'];
  const checks = report.checks;
  if (checks.some(check => check?.ok !== true && !(check?.ok === null && check.info === true))) {
    issues.push('failed-or-unrated-check');
  }
  for (const phase of ['Warteraum', 'Ton', 'Tonhöhe', 'Latenz', 'Audiotakt', 'Echo', 'Video']) {
    if (!checks.some(check => check?.gruppe === phase && check.ok === true && check.info !== true)) {
      issues.push(`missing-phase:${phase}`);
    }
  }
  for (const role of Object.keys(browsers)) {
    const label = role === 'host' ? 'Gastgeber teilt den ganzen Bildschirm' : `Gastgeber→${role} Bildschirm`;
    const matching = checks.filter(check => check?.gruppe === 'Freigabe' && check.was === label);
    if (matching.length !== 1 || matching[0].ok !== true || matching[0].info === true) issues.push(`screen-share:${role}`);
  }
  return issues;
}

async function main() {
  const [candidate, workdir, attempt, expectedDigest, mobileDigests] = process.argv.slice(2);
  if (!sha(candidate) || !workdir || !/^[1-9][0-9]*$/.test(attempt ?? '') ||
      !/^([a-f0-9]{64}|[a-f0-9]{128})$/.test(expectedDigest ?? '') ||
      !/^[a-f0-9]{64},[a-f0-9]{64}$/.test(mobileDigests ?? '')) {
    throw Error('Expected candidate, evidence directory, run attempt and approved desktop and mobile package digests.');
  }
  const [iosDigest, androidDigest] = mobileDigests.split(',');
  const read = async (...path) => {
    try { return JSON.parse(await readFile(join(workdir, ...path), 'utf8')); }
    catch { return null; }
  };
  const failed = [];
  const add = (name, issues) => {
    console.log(`${name}: ${issues.length ? issues.join(', ') : 'pass'}`);
    if (issues.length) failed.push(name);
  };
  const lesson = await read('lesson', 'ergebnis.json');
  add('lesson', gradeClassroom(lesson, candidate));
  for (const profile of ['sequence', 'safari-recovery', 'switching', 'faults', 'stress', 'video-rejoins-control']) {
    add(profile, gradeIncident(await read(`incident-${profile}-${attempt}`, `incident-${profile}.json`), candidate, profile));
  }
  const ios = await read('mobile-ios', 'mobile-ios.json');
  const android = await read('mobile-android', 'mobile-android.json');
  add('ios', gradeMobile(ios, candidate, 'ios', iosDigest));
  add('android', gradeMobile(android, candidate, 'android', androidDigest));
  add('mobile-overlap', gradeSharedMobileLesson(ios, android));
  add('downloads', gradeDownload(await read('downloads', 'download-gate.json'), candidate, expectedDigest));
  process.exitCode = Number(failed.length > 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 2; });
}
