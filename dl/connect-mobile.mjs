const connect = 'https://connect.8020musicschool.com/releases/stable/';
const school = 'https://www.8020musicschool.com/connect?8020test=1';
const androidAgent = 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const iphoneAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';

async function get(url, options = {}) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000), ...options });
  if (!response.ok) throw Error(`HTTP ${response.status} · ${url}`);
  return response;
}

async function assertButton(userAgent, href) {
  const page = await get(school, { headers: { 'user-agent': userAgent } });
  if (!(await page.text()).includes(`href="${href}"`)) {
    throw Error('der öffentliche App-Knopf fehlt oder zeigt eine andere Version');
  }
}

const index = await (await get(connect + 'downloads.json')).json();
if (typeof index.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(index.version)) {
  throw Error('Connect: aktuelle Version im Downloadindex fehlt');
}
const { version, downloads } = index;
const checks = [
  ['Android', async () => {
    const entry = downloads?.android;
    const file = `8020-Connect-${version}-universal.apk`;
    if (entry?.version !== version || entry.file !== file || !Number.isSafeInteger(entry.bytes) || entry.bytes < 1 ||
        !Number.isInteger(entry.versionCode) || entry.versionCode < 1 ||
        !/^[0-9a-f]{64}$/i.test(entry.certificateSha256 ?? '') || !/^[0-9a-f]{128}$/i.test(entry.sha512 ?? '')) {
      throw Error('aktueller signierter APK-Eintrag fehlt');
    }
    const url = connect + file;
    const fileResponse = await get(url, { method: 'HEAD', redirect: 'error' });
    if (Number(fileResponse.headers.get('content-length')) !== entry.bytes) {
      throw Error('Dateigröße stimmt nicht mit dem Downloadindex überein');
    }
    await assertButton(androidAgent, url);
  }],
];

if (downloads?.ios || process.env.CONNECT_REQUIRE_IOS === 'true') {
  checks.push(['iPhone/iPad', async () => {
    const entry = downloads?.ios;
    if (entry?.version !== version || !Number.isSafeInteger(entry.appStoreId) || entry.appStoreId < 1) {
      throw Error('aktueller App-Store-Eintrag fehlt');
    }
    const lookup = await get(`https://itunes.apple.com/lookup?country=de&id=${entry.appStoreId}`);
    const listing = await lookup.json();
    if (!Array.isArray(listing?.results) || !listing.results.some(app =>
      app?.trackId === entry.appStoreId && app.bundleId === 'com.paparafa.connect' && app.version === version)) {
      throw Error('aktueller Download im deutschen App Store fehlt');
    }
    await assertButton(iphoneAgent, `https://apps.apple.com/de/app/id${entry.appStoreId}`);
  }]);
}

const results = await Promise.allSettled(checks.map(([, check]) => check()));
for (const [i, result] of results.entries()) {
  const [name] = checks[i];
  if (result.status === 'fulfilled') console.log(`Connect ${name} ${version}: Download und Seitenlink erreichbar`);
  else {
    console.error(`Connect ${name} ${version}: ${result.reason.message}`);
    process.exitCode = 1;
  }
}
