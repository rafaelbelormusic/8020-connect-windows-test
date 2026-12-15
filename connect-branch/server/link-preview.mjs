// Link previews (WhatsApp, iMessage, Telegram …): scrapers do not run JavaScript, so every page gets its own
// og:/twitter: tags in the delivered HTML. Room links stay neutral: never a room name, id, owner key or query.
// Images: public/og/*.png (1200x630), drawn by script/og-images.py.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const downloadUrl = 'https://www.8020musicschool.com/connect';
const productName = '80/20 Connect';

export const previews = {
 start: {image: 'start.png',
  title: '80/20 Connect · Online-Musikunterricht',
  description: 'Der Unterrichtsraum der 80/20 Music School: latenzarmer Ton, Video und Bildschirmfreigabe für den Musikunterricht – im Browser oder als App.',
  alt: '80/20 Connect – Musikunterricht online, 80/20 Music School'},
 invite: {image: 'einladung.png',
  title: 'Einladung zum Online-Unterricht – 80/20 Connect',
  description: 'Du bist zum Online-Unterricht der 80/20 Music School eingeladen. Link öffnen, Namen eingeben und beitreten – im Browser oder in der App.',
  alt: 'Einladung zum Online-Unterricht – 80/20 Connect, 80/20 Music School'},
 download: {image: 'download.png',
  title: '80/20 Connect herunterladen · Mac, Windows, Android',
  description: 'Die App für den Online-Unterricht der 80/20 Music School: für Mac, Windows und Android, dazu Fassungen für ältere Systeme.',
  alt: '80/20 Connect herunterladen – Mac, Windows, Android'},
 audioCheck: {image: 'audiopruefung.png',
  title: '80/20 Connect · Audioprüfung',
  description: 'Prüft den Übersteuerungsschutz von 80/20 Connect direkt im Browser – ohne Mikrofon, Kamera oder hörbare Ausgabe.',
  alt: 'Audioprüfung – Prüfwerkzeug von 80/20 Connect'},
};

/** Which preview a served HTML page gets. Room links (/room/<anything>) are always the neutral invitation. */
export function previewKind(file, pathname) {
 if (file === 'download.html') return 'download';
 if (file === 'audio-protection-check.html') return 'audioCheck';
 if (file === 'index.html') return pathname.startsWith('/room/') && pathname.length > '/room/'.length ? 'invite' : 'start';
 return null;
}

const escape = value => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const versions = new Map();
function version(image) {
 if (!versions.has(image)) {
  let digest = '';
  try { digest = createHash('sha256').update(readFileSync(new URL('../public/og/' + image, import.meta.url))).digest('hex').slice(0, 10); } catch {}
  versions.set(image, digest);
 }
 return versions.get(image);
}

/** base: absolute folder URL of the images, e.g. https://connect.8020musicschool.com/connect/og/ */
export function previewBlock(kind, base) {
 const p = previews[kind], v = version(p.image), image = base + p.image + (v ? '?v=' + v : '');
 const tags = [['name', 'description', p.description], ['property', 'og:type', 'website'], ['property', 'og:site_name', '80/20 Music School · Connect'],
  ['property', 'og:locale', 'de_DE'], ['property', 'og:title', p.title], ['property', 'og:description', p.description],
  ['property', 'og:image', image], ['property', 'og:image:secure_url', image], ['property', 'og:image:type', 'image/png'],
  ['property', 'og:image:width', '1200'], ['property', 'og:image:height', '630'], ['property', 'og:image:alt', p.alt],
  ['name', 'twitter:card', 'summary_large_image'], ['name', 'twitter:title', p.title], ['name', 'twitter:description', p.description],
  ['name', 'twitter:image', image]];
 return tags.map(([key, name, value]) => `<meta ${key}="${name}" content="${escape(value)}">`).join('');
}

function downloadSearchMetadata() {
 const software = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: productName,
  url: downloadUrl,
  description: previews.download.description,
  operatingSystem: 'macOS, Windows, Android',
  applicationCategory: 'EducationalApplication',
  publisher: { '@type': 'Organization', name: '80/20 Music School', url: 'https://www.8020musicschool.com/' },
 };
 return `<link rel="canonical" href="${downloadUrl}"><meta property="og:url" content="${downloadUrl}"><script type="application/ld+json">${JSON.stringify(software)}</script>`;
}

const strip = /<meta\s+(?:property|name)="(?:og:[^"]*|twitter:[^"]*|description)"[^>]*>/gi;
/** Replace earlier description/og/twitter tags with the block, right after </title>. */
export function applyPreview(html, kind, base) {
 const stripped = html.replace(strip, ''), at = stripped.search(/<\/title>/i);
 if (at < 0) return html;
 const end = at + '</title>'.length;
 return stripped.slice(0, end) + previewBlock(kind, base) + (kind === 'download' ? downloadSearchMetadata() : '') + stripped.slice(end);
}
