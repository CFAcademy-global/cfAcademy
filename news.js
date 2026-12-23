// Cloudflare Pages Function: GET /api/news?lang=fr|zh  ->  { source, items: [{ t, u, d }], failedFeeds }
// Shared East African news plus cultural news for the community. To change the topics, edit the lists below.

const google = (q, hl, gl, ceid) =>
  `https://news.google.com/rss/search?q=${encodeURIComponent(q + ' when:3d')}&hl=${hl}&gl=${gl}&ceid=${ceid}`;

// English headlines, and headlines in the community's language
const ENGLISH = [
  { name: 'Kenya', url: google('Kenya', 'en-KE', 'KE', 'KE:en') },
  { name: 'East Africa', url: google('East Africa OR Tanzania', 'en-KE', 'KE', 'KE:en') }
];
const OWN = {
  fr: [
    { name: 'Kenya en fran\u00e7ais', url: google('Kenya OR Tanzanie OR "Afrique de l\u2019Est"', 'fr', 'FR', 'FR:fr') },
    { name: 'Francophonie', url: google('Francophonie OR culture fran\u00e7aise', 'fr', 'FR', 'FR:fr') }
  ],
  // Chinese headlines cannot be turned into pinyin, so the Chinese club reads these in English
  zh: [
    { name: 'China in Africa', url: google('China Africa', 'en-KE', 'KE', 'KE:en') },
    { name: 'Chinese culture', url: google('Chinese culture', 'en-KE', 'KE', 'KE:en') }
  ]
};
// Used only when none of the feeds above answers
const BACKUP = {
  fr: [{ name: 'BBC Africa', url: 'https://feeds.bbci.co.uk/news/world/africa/rss.xml' }, { name: 'RFI', url: 'https://www.rfi.fr/fr/rss' }],
  zh: [{ name: 'BBC Africa', url: 'https://feeds.bbci.co.uk/news/world/africa/rss.xml' }]
};

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function clean(s) {
  return (s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, k) => {
      if (k[0] !== '#') return ENTITIES[k.toLowerCase()] ?? all;
      const n = k[1].toLowerCase() === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
      return n <= 0x10ffff ? String.fromCodePoint(n) : all;
    })
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function tag(block, name) {
  const m = block.match(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>', 'i'));
  return m ? clean(m[1]) : '';
}

async function read(feed) {
  const r = await fetch(feed.url, {
    headers: { 'user-agent': 'Mozilla/5.0 (compatible; cfAcademy-news/1.1)', accept: 'application/rss+xml, application/xml, text/xml' },
    signal: AbortSignal.timeout(7000),
    cf: { cacheTtlByStatus: { '200-299': 900, '300-599': 0 }, cacheEverything: true }
  });
  if (!r.ok) throw new Error('status ' + r.status);
  const xml = await r.text();
  const old = Date.now() - 4 * 24 * 3600 * 1000;
  const items = (xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [])
    .map((b) => ({ t: tag(b, 'title'), u: tag(b, 'link'), date: Date.parse(tag(b, 'pubDate')) || 0 }))
    .filter((x) => x.t && /^https?:\/\//i.test(x.u) && (!x.date || x.date > old))
    .sort((a, b) => b.date - a.date);
  if (!items.length) throw new Error('no recent stories');
  return items;
}

// One story from each feed in turn, so every topic gets a place
async function gather(feeds) {
  const results = await Promise.allSettled(feeds.map(read));
  const lists = [], failed = [], names = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') { lists.push(r.value); names.push(feeds[i].name); }
    else failed.push(feeds[i].name + ': ' + (r.reason && r.reason.message));
  });
  const items = [], seen = new Set();
  for (let i = 0; items.length < 8 && lists.some((l) => i < l.length); i++) {
    for (const list of lists) {
      const x = list[i];
      if (!x || items.length >= 8 || seen.has(x.t.toLowerCase())) continue;
      seen.add(x.t.toLowerCase());
      items.push({ t: x.t, u: x.u, d: x.date ? new Date(x.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '' });
    }
  }
  return { items, failed, names };
}

export async function onRequestGet({ request }) {
  const q = new URL(request.url).searchParams;
  const lang = q.get('lang') === 'zh' || q.get('community') === 'mcc' ? 'zh' : 'fr';
  let got = await gather([ENGLISH[0], OWN[lang][0], ENGLISH[1], OWN[lang][1]]);
  let source = 'Google News';
  if (!got.items.length) {
    const first = got.failed;
    got = await gather(BACKUP[lang]);
    got.failed = [...first, ...got.failed];
    source = got.names.join(' and ');
  }
  return new Response(JSON.stringify({ source, items: got.items, failedFeeds: got.failed }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=' + (got.items.length ? 900 : 60) }
  });
}
