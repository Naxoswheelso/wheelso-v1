// Paid ChatGPT visits only. The first-touch GA landing and the latest paid
// campaign are different things. No OpenAI browser SDK or customer matching.
(function () {
  'use strict';
  try {
    if (!/^(www\.)?wheelso\.gr$/.test(location.hostname)) return;
    const key='wls_chatgpt_ad', ttl=30*86400000;
    const url=new URL(location.href), q=url.searchParams;
    const island=url.pathname.match(/^\/(?:el\/)?car-rental\/(naxos|mykonos|paros)(?:\/(?:index\.html)?)?$/)?.[1];
    const one=k=>q.getAll(k).length===1?q.get(k):null;
    const has=(...keys)=>keys.some(k=>q.has(k));
    let click=one('oppref');
    if (!click || !/^[!-~]{1,2048}$/.test(click) || click.includes('@')) click=null;
    const tagged=!!island && one('utm_source')==='chatgpt' && one('utm_medium')==='cpc' &&
      one('utm_campaign')==='wheelso_'+island+'_car_rental';
    const competing=has('gclid','gbraid','wbraid','msclkid','fbclid') ||
      (has('utm_source','utm_campaign','utm_medium') && !tagged);
    const incoming=has('oppref') || competing || tagged;
    // Keep click references out of GA/Meta landing URLs and copyable links.
    if(q.has('oppref')) {
      q.delete('oppref');
      try {history.replaceState(history.state,'',url.href)} catch {}
    }
    function allowed() {
      const m=document.cookie.match(/(?:^|;\s*)cookieyes-consent=([^;]+)/);
      return !!m && /(?:^|,)advertisement:yes(?:,|$)/.test(decodeURIComponent(m[1]));
    }
    function read() {
      try {return JSON.parse(localStorage.getItem(key))} catch {return null}
    }
    function clear() {try {localStorage.removeItem(key)} catch {}}
    function withdraw() {
      const old=read();
      clear();
      if(old?.withdraw && old.at+ttl>Date.now()) {
        fetch('https://wheelso-backend-production.up.railway.app/api/bookings/withdraw-ad-consent',{
          method:'POST',keepalive:true,credentials:'omit',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({withdraw:old.withdraw})
        }).catch(()=>{});
      }
    }
    let processed=false;
    function sync(change) {
      try {
        if(!allowed()) {
          if(change) {click=null;processed=true}
          withdraw();
          return;
        }
        const old=read(),now=Date.now();
        if(old && !(old.at<=now && old.at+ttl>now)) clear();
        if(processed || !incoming) return;
        processed=true;
        clear();
        if(competing || !island || (!click && !tagged)) {
          // A new campaign ends attribution but must not prevent withdrawing
          // consent for an earlier booking still awaiting payment.
          if(old?.withdraw && old.at<=now && old.at+ttl>now)
            localStorage.setItem(key,JSON.stringify({at:old.at,withdraw:old.withdraw}));
          return;
        }
        const withdrawId=old?.withdraw && old.at+ttl>now ? old.withdraw : crypto.randomUUID();
        localStorage.setItem(key,JSON.stringify({at:now,withdraw:withdrawId,island,tagged,oppref:click}));
      } catch {clear()}
    }
    sync(false);
    document.addEventListener('cookieyes_consent_update',()=>sync(true));
    window.wheelsoPaidAd=function() {
      try {
        if(!allowed()) {withdraw();return null}
        const ad=read();
        if(!ad || !(ad.at<=Date.now() && ad.at+ttl>Date.now())) {clear();return null}
        if(!ad.island) return null;
        return {consent:true,island:ad.island,oppref:ad.oppref,tagged:ad.tagged,withdraw:ad.withdraw,at:ad.at};
      } catch {return null}
    };
  } catch {}
})();


// ga.js — Google Analytics 4 bootstrap for wheelso.gr
//
// GDPR consent-gating is handled by CookieYes (Google Consent Mode v2 enabled in
// the CookieYes dashboard). CookieYes loads earlier in <head> and sets the default
// consent state to "denied", then updates to "granted" when the visitor accepts the
// Analytics category. We therefore just load gtag normally here — no manual consent
// default/update, to avoid race conditions with CookieYes's own sequencing.
//
// NOTE: This file is NOT included on payment*.html (sensitive payment flow).
(function () {
  var GA_ID = 'G-JW04MNN2T0';

  window.dataLayer = window.dataLayer || [];
  function gtag() { dataLayer.push(arguments); }
  window.gtag = gtag;

  // First-touch landing page of this tab's visit — attached to the booking and sent
  // with the server-side GA4 purchase so conversions are attributable to the entry
  // page (e.g. /car-rental/naxos/). First page wins; never overwritten. Functional,
  // first-party, stays in the browser unless the visitor consents and books.
  try {
    if (!sessionStorage.getItem('wls_landing')) {
      var entry = new URL(location.href);
      entry.searchParams.delete('oppref');
      if (entry.searchParams.get('utm_source') === 'chatgpt' &&
          entry.searchParams.get('utm_medium') === 'cpc' && !window.wheelsoPaidAd?.()) {
        entry.search = '';
      }
      sessionStorage.setItem('wls_landing', entry.href);
    }
  } catch (_) {}

  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
  document.head.appendChild(s);

  gtag('js', new Date());
  gtag('config', GA_ID);
})();
