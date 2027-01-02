// Gives the title pages of the sources to the app. The app decides which addresses it can show.
const APP = 'http://127.0.0.1:3000/api/open-page';
// The app adds this to its own links to a source, because these links must open the site.
const STAY = '#nihongotracker';
const SITES = {
  url: [
    { hostEquals: 'vndb.org' },
    { hostEquals: 'anilist.co' },
    { hostSuffix: '.igdb.com', pathPrefix: '/games/' },
    { hostEquals: 'jiten.moe', pathPrefix: '/decks/' },
    { hostSuffix: '.tvmaze.com', pathPrefix: '/shows/' },
    { hostPrefix: 'books.google.' },
    { hostPrefix: 'www.google.', pathPrefix: '/books/edition/' },
    { hostEquals: 'openlibrary.org', pathPrefix: '/works/' },
  ],
};

/** The titles with an open question, by tab. A site can change its address twice for one click. */
const busy = new Set();

/** The same title with another end of the address has the same key. */
function titleKey(address) {
  const { hostname, pathname, searchParams } = new URL(address);
  return [hostname, ...pathname.split('/').slice(1, 3), searchParams.get('id') ?? ''].join('/');
}

const stayKey = (tabId) => `stay:${tabId}`;

async function mustStay(tabId, url) {
  const key = stayKey(tabId);
  if (url.endsWith(STAY)) {
    await chrome.storage.session.set({ [key]: titleKey(url) });
    return true;
  }
  // The site can remove the mark from its address.
  const saved = await chrome.storage.session.get(key);
  return saved[key] === titleKey(url);
}

async function opensInApp(url) {
  try {
    const response = await fetch(APP, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
      signal: AbortSignal.timeout(12_000),
    });
    return response.ok && (await response.json()).opened === true;
  } catch {
    // The app does not run, so the site opens as usual.
    return false;
  }
}

/** Goes back to the page with the link. A new tab has no such page, so it closes. */
async function leave(tabId, url) {
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  // The owner can go to another page before the app answers.
  if (!tab || (tab.url && titleKey(tab.url) !== titleKey(url))) return;
  await chrome.tabs.goBack(tabId).catch(() => chrome.tabs.remove(tabId).catch(() => {}));
}

async function isOff() {
  return (await chrome.storage.local.get('isOff')).isOff === true;
}

async function follow({ tabId, frameId, url, documentLifecycle, transitionQualifiers = [] }) {
  // The browser can load a page before a click. Back and Forward must still reach a page.
  const isSeen = frameId === 0 && (documentLifecycle ?? 'active') === 'active';
  const question = `${tabId}:${titleKey(url)}`;
  if (!isSeen || transitionQualifiers.includes('forward_back') || busy.has(question)) return;
  busy.add(question);
  try {
    if ((await mustStay(tabId, url)) || (await isOff())) return;
    if (await opensInApp(url)) await leave(tabId, url);
  } finally {
    busy.delete(question);
  }
}

async function showSwitch() {
  const off = await isOff();
  await chrome.action.setBadgeText({ text: off ? 'OFF' : '' });
  await chrome.action.setTitle({ title: `NihongoTracker links: ${off ? 'off' : 'on'}` });
}

chrome.webNavigation.onCommitted.addListener(follow, SITES);
// AniList and Jiten change the page without a new load.
chrome.webNavigation.onHistoryStateUpdated.addListener(follow, SITES);
chrome.tabs.onRemoved.addListener((tabId) => chrome.storage.session.remove(stayKey(tabId)));
chrome.action.onClicked.addListener(async () => {
  await chrome.storage.local.set({ isOff: !(await isOff()) });
  await showSwitch();
});
chrome.runtime.onInstalled.addListener(showSwitch);
chrome.runtime.onStartup.addListener(showSwitch);
