// Test clicks must never count in analytics or ads (GA4, Tag Manager, Google Ads, Meta, Clarity).
// Automation through WebDriver is recognised by the website itself; these real browser windows are not,
// so every page of the school is opened with the test marker and Chrome cannot resolve measurement hosts.
export const testUrl = url => {
  const u = new URL(url);
  if (/(^|\.)8020musicschool\.com$/.test(u.hostname) && !u.hostname.startsWith('connect.')) u.searchParams.set('8020test', '1');
  return u.href;
};
const HOSTS = ['google-analytics.com', '*.google-analytics.com', 'analytics.google.com', '*.analytics.google.com', 'googletagmanager.com', '*.googletagmanager.com',
  'doubleclick.net', '*.doubleclick.net', 'googleadservices.com', '*.googleadservices.com', 'googlesyndication.com', '*.googlesyndication.com',
  'connect.facebook.net', 'clarity.ms', '*.clarity.ms'];
export const CHROME_BLOCK = '--host-resolver-rules=' + HOSTS.map(h => `MAP ${h} ~NOTFOUND`).join(',');
