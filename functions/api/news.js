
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

  async function fetchFeed(query, locale) {
  var url = new URL('https://news.google.com/rss/search');
  url.searchParams.set('q', query + ' when:3d');
  url.searchParams.set('hl', locale.hl);
  url.searchParams.set('gl', locale.gl);
  url.searchParams.set('ceid', locale.ceid);

  var response = await fetch(url.toString(), {
    headers: {
      'Accept': 'application/rss+xml, application/xml, text/xml'
    }
  });

  if (!response.ok) {
    throw new Error('News feed unavailable: ' + response.status);
  }

  var xml = await response.text();

  var doc = new DOMParser().parseFromString(xml, 'application/xml');

  if (doc.querySelector('parsererror')) {
    throw new Error('Invalid RSS XML');
  }

  return Array.from(doc.querySelectorAll('item'))
    .map(function (entry) {
      var title = entry.querySelector('title');
      var link = entry.querySelector('link');
      var date = entry.querySelector('pubDate');

      return {
        t: title ? title.textContent.trim() : '',
        u: link ? link.textContent.trim() : '',
        date: date ? Date.parse(date.textContent) : NaN
      };
    })
    .filter(function (item) {
      return item.t &&
        /^https:\/\//i.test(item.u) &&
        Number.isFinite(item.date) &&
        Date.now() - item.date <= 72 * 60 * 60 * 1000;
    });
}

  var articles = [];
  var successfulFeeds = 0;

  results.forEach(function (result) {
    if (result.status === 'fulfilled') {
      successfulFeeds++;
      articles = articles.concat(result.value);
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
      updated: new Date().toISOString()
    }),
    {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=900'
      }
    }
  );
}
