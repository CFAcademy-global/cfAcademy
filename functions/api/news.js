
/* CFAcademy News API
   Shared East African news + community-specific cultural news.
   Powered by Google News RSS.
*/

function clean(value) {
  return (value || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, function (_, n) {
      return String.fromCodePoint(Number(n));
    })
    .replace(/&#x([0-9a-f]+);/gi, function (_, n) {
      return String.fromCodePoint(parseInt(n, 16));
    })
    .trim();
}

function tag(xml, name) {
  var match = xml.match(
    new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>', 'i')
  );
  return match ? clean(match[1]) : '';
}

async function fetchFeed(query, locale) {
  var url = new URL('https://news.google.com/rss/search');

  url.searchParams.set('q', query + ' when:3d');
  url.searchParams.set('hl', locale.hl);
  url.searchParams.set('gl', locale.gl);
  url.searchParams.set('ceid', locale.ceid);

 var response = await fetch(url.toString(), {
  headers: {
    'Accept': 'application/rss+xml, application/xml, text/xml',
    'User-Agent': 'Mozilla/5.0 (compatible; CFAcademyNews/1.0)'
  }
});

  if (!response.ok) {
    throw new Error('News feed unavailable: ' + response.status);
  }

  var xml = await response.text();
  var entries = xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) || [];

  return entries.map(function (entry) {
    return {
      t: tag(entry, 'title'),
      u: tag(entry, 'link'),
      date: Date.parse(tag(entry, 'pubDate'))
    };
  }).filter(function (item) {
    return item.t &&
      /^https:\/\//i.test(item.u) &&
      Number.isFinite(item.date) &&
      item.date <= Date.now() &&
      Date.now() - item.date <= 72 * 60 * 60 * 1000;
  });
}

export async function onRequestGet({ request }) {
  var params = new URL(request.url).searchParams;
  var community = (params.get('community') || '').toLowerCase();
  var lang = (params.get('lang') || 'fr').toLowerCase();

  if (!['cfa', 'lcm', 'mcc'].includes(community)) {
    community = lang === 'zh' ? 'mcc' : 'cfa';
  }

  var feeds = [
    {
      query: 'Kenya breaking news',
      locale: { hl: 'en-KE', gl: 'KE', ceid: 'KE:en' }
    },
    {
      query: 'Tanzania breaking news',
      locale: { hl: 'en-TZ', gl: 'TZ', ceid: 'TZ:en' }
    },
    {
      query: 'Africa major breaking news',
      locale: { hl: 'en-KE', gl: 'KE', ceid: 'KE:en' }
    }
  ];

  if (community === 'cfa' || community === 'lcm') {
    feeds.push({
      query: 'France Francophone Africa French culture major news',
      locale: { hl: 'fr', gl: 'FR', ceid: 'FR:fr' }
    });
  }

  if (community === 'mcc') {
    feeds.push({
      query: 'China Chinese culture major news',
      locale: { hl: 'en', gl: 'US', ceid: 'US:en' }
    });
  }

  var results = await Promise.allSettled(
    feeds.map(function (feed) {
      return fetchFeed(feed.query, feed.locale);
    })
  );

var articles = [];
var successfulFeeds = 0;
var failedFeeds = [];

results.forEach(function (result, index) {
  if (result.status === 'fulfilled') {
    successfulFeeds++;
    articles = articles.concat(result.value);
  } else {
    failedFeeds.push({
      feed: feeds[index].query,
      error: String(result.reason)
    });
  }
});

  var seen = {};

  var unique = articles.filter(function (item) {
    var key = item.t.toLowerCase();

    if (seen[key]) return false;

    seen[key] = true;
    return true;
  });

  unique.sort(function (a, b) {
    return b.date - a.date;
  });

  var items = unique.slice(0, 8).map(function (item) {
    return {
      t: item.t,
      u: item.u,
      d: new Date(item.date).toLocaleDateString('en-KE', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      })
    };
  });

  return new Response(
    JSON.stringify({
      items: items,
      source: 'Google News RSS',
      community: community,
     successfulFeeds: successfulFeeds,
failedFeeds: failedFeeds,
totalFeeds: feeds.length,
    }),
    {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      }
    }
  );
}
