// live.js: anonymous "who is on the site now" counter for the admin Live page.
//
// No cookies and nothing stored in the browser. Sends the page path (never the query string), the
// referring site's host name and campaign tags to our own backend when a page opens, then a short
// ping every 20s while the tab is visible. The backend keeps no IP (src/services/live-visitors.js).
//
// It only READS from the page: it changes no page state, no analytics and no booking code. Every
// call is wrapped, and a failed ping is ignored, so it cannot affect a booking.
// NOT included on payment*.html.
(function () {
  try {
    if (!/^(www\.)?wheelso\.gr$/.test(location.hostname) || !window.fetch) return;
    var URL_PING = 'https://wheelso-backend-production.up.railway.app/api/live/ping';
    var q = new URLSearchParams(location.search);
    var refHost = '';
    try { refHost = document.referrer ? new URL(document.referrer).hostname : ''; } catch (_) {}

    function send(type, step) {
      try {
        var d = { t: type, p: location.pathname, l: document.documentElement.lang === 'el' ? 'el' : 'en', r: refHost };
        if (step) d.s = step;
        if (q.get('utm_source')) d.us = q.get('utm_source').slice(0, 60);
        if (q.get('utm_campaign')) d.uc = q.get('utm_campaign').slice(0, 60);
        if (q.get('gclid') || q.get('gbraid') || q.get('wbraid')) d.g = 1;
        if (q.get('fbclid')) d.f = 1;
        fetch(URL_PING, {
          method: 'POST', body: JSON.stringify(d), headers: { 'Content-Type': 'text/plain' },
          credentials: 'omit', keepalive: true,
        }).catch(function () {});
      } catch (_) {}
    }

    // Booking steps, read from the events the search page already writes to dataLayer.
    var EVENTS = { view_item: 'car', begin_checkout: 'driver' };
    var sent = {}, seen = 0;
    function steps() {
      try {
        var dl = window.dataLayer || [];
        if (dl.length < seen) seen = 0;
        for (; seen < dl.length; seen++) {
          var e = dl[seen];
          var s = e && e[0] === 'event' && EVENTS[e[1]];
          if (s && !sent[s]) { sent[s] = 1; send('step', s); }
        }
      } catch (_) {}
    }

    var isSearch = /^\/(el\/)?search(\.html)?$/.test(location.pathname);
    send('view', isSearch ? 'search' : undefined);
    if (isSearch) setInterval(steps, 3000);
    setInterval(function () { if (document.visibilityState === 'visible') send('beat'); }, 20000);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') send('beat');
    });
  } catch (_) {}
})();
