// live.js: visitor statistics for our own admin Live page. No third party, no cookies of its own.
//
// CONSENT: visits are recorded only while the visitor has accepted the Analytics category in the
// CookieYes banner (same cookie check as meta-pixel.js), and stop as soon as that is withdrawn.
// Without it, the only thing ever sent is the answer itself when someone answers the banner: a bare
// yes or no that adds 1 to a daily total, with nothing about the visitor.
//
// It only READS from the page: it changes no page state, no analytics and no booking code. Every
// call is wrapped, and a failed ping is ignored, so it cannot affect a booking.
// NOT included on payment*.html.
(function () {
  try {
    if (!/^(www\.)?wheelso\.gr$/.test(location.hostname) || !window.fetch) return;
    var URL_PING = 'https://wheelso-backend-production.up.railway.app/api/live/ping';
    var isSearch = /^\/(el\/)?search(\.html)?$/.test(location.pathname);
    var on = false;

    function consent() {
      try {
        var m = document.cookie.match(/(?:^|;\s*)cookieyes-consent=([^;]+)/);
        var v = m ? decodeURIComponent(m[1]) : '';
        return { answered: /(?:^|,)action:yes(?:,|$)/.test(v), stats: /(?:^|,)analytics:yes(?:,|$)/.test(v) };
      } catch (_) { return { answered: false, stats: false }; }
    }

    function post(d) {
      try {
        fetch(URL_PING, {
          method: 'POST', body: JSON.stringify(d), headers: { 'Content-Type': 'text/plain' },
          credentials: 'omit', keepalive: true,
        }).catch(function () {});
      } catch (_) {}
    }

    // ── Visits: only with consent ──
    function send(type, extra) {
      try {
        if (!on || !consent().stats) return;
        var q = new URLSearchParams(location.search);
        var ref = '';
        try { ref = document.referrer ? new URL(document.referrer).hostname : ''; } catch (_) {}
        var d = { t: type, c: 1, p: location.pathname, l: document.documentElement.lang === 'el' ? 'el' : 'en', r: ref };
        for (var k in extra || {}) if (extra[k]) d[k] = extra[k];
        if (q.get('utm_source')) d.us = q.get('utm_source').slice(0, 60);
        if (q.get('utm_campaign')) d.uc = q.get('utm_campaign').slice(0, 60);
        if (q.get('gclid') || q.get('gbraid') || q.get('wbraid')) d.g = 1;
        if (q.get('fbclid')) d.f = 1;
        post(d);
      } catch (_) {}
    }

    // Booking steps, read from the events the search page already writes to dataLayer.
    var last = {}, seen = 0, protection = false;
    function step(name, extra, mark) {
      if (last[name] === mark) return;
      last[name] = mark;
      extra = extra || {};
      extra.s = name;
      send('step', extra);
    }
    function steps() {
      try {
        var dl = window.dataLayer || [];
        if (dl.length < seen) seen = 0;
        for (; seen < dl.length; seen++) {
          var e = dl[seen];
          if (!e || e[0] !== 'event') continue;
          var p = e[2] || {}, item = (p.items && p.items[0]) || {};
          if (e[1] === 'view_item_list') step('search', { k: p.item_list_id }, p.item_list_id);
          if (e[1] === 'view_item') step('car', { n: item.item_name }, item.item_name);
          if (e[1] === 'begin_checkout') step('driver', { n: item.item_name }, item.item_name);
        }
        if (protection) step('protection', null, 1);
      } catch (_) {}
    }
    if (isSearch && window.PerformanceObserver) {
      try {
        new PerformanceObserver(function (l) {
          l.getEntries().forEach(function (e) { if (on && e.name.indexOf('/api/protection') > 0) protection = true; });
        }).observe({ entryTypes: ['resource'] });
      } catch (_) {}
    }

    // Starts, or stops, with the visitor's choice. Accepting later never sends what came before.
    function sync(atLoad) {
      var ok = consent().stats;
      if (ok && !on) {
        on = true;
        if (!atLoad) seen = (window.dataLayer || []).length;
        send('view', isSearch ? { s: 'search', k: new URLSearchParams(location.search).get('pickup') } : null);
      } else if (!ok && on) {
        on = false;
        last = {};
        protection = false;
      }
    }

    // ── The banner answer itself: yes or no, once per change ──
    var before = consent();
    document.addEventListener('cookieyes_consent_update', function () {
      setTimeout(function () {
        var c = consent();
        if (c.answered && (!before.answered || before.stats !== c.stats)) post({ t: 'choice', a: c.stats ? 1 : 0 });
        before = c;
        sync(false);
      }, 400);
    });

    sync(true);
    setInterval(function () { sync(false); if (on && isSearch) steps(); }, 3000);
    setInterval(function () { if (document.visibilityState === 'visible') send('beat'); }, 20000);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') send('beat');
    });
  } catch (_) {}
})();
