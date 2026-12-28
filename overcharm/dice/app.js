// What only the iPhone app can do: the banner ad in the shop, the purchase that removes it, the weekly reminder, and App Store reviews (clatter/ios/Clatter/GameView.swift).
// In a browser the ad's place shows a grey box, so the layout can be judged there too.
(function () {
  'use strict';
  const h = window.webkit && window.webkit.messageHandlers, native = !!(h && h.ads), clip = !!window.CLIP;   // clip: the App Clip, a small free taste of the game (clatter/ios/ClatterClip)
  const send = (to, msg) => { try { h[to].postMessage(msg); } catch (e) { /* ignore */ } };
  let ready = !native, shown = false, owned = clip || !!window.NO_ADS, price = '', nudge = false, choices = false;
  window.App = {
    native, clip, getApp: () => send('clip', 'get'),   // getApp: Apple's own sheet for installing the full app
    canRate: !!window.APP_STORE_ID,
    track: (event, props) => { if (native) send('track', { event, props }); },   // usage counts (Track.swift)
    get choices() { return choices; }, _choices(on) { choices = on; }, adChoices: () => send('ads', { op: 'choices' }),   // EU, UK and Switzerland: Google's form about ads, again
    // the shop only leaves room for an ad that has already loaded, so nothing jumps around
    adReady: () => { if (owned) return false; if (native && !ready) send('ads', { op: 'load' }); return ready; },
    showAd(el) { if (!native) { return; } const r = el.getBoundingClientRect(); shown = true; send('ads', { op: 'show', x: r.left + (r.width - 320) / 2, y: r.top + (r.height - 50) / 2 }); },
    hideAd() { if (shown) { shown = false; send('ads', { op: 'hide' }); } },
    review: () => send('review', 'ask'), rate: () => send('review', 'rate'),
    // the one-time "Remove ads" purchase (NoAds.swift). The App Store gives the price; the kit sets onNoAds and onSaid
    get adsRemoved() { return owned; }, get price() { return price; }, onNoAds: null, onSaid: null,
    removeAds: () => send('noads', 'buy'), restore: () => send('noads', 'restore'),
    _noAds(o, p) { const was = owned + price; owned = o; price = p; if (o) App.hideAd(); if (was !== owned + price && App.onNoAds) App.onNoAds(); },
    _said(t) { if (App.onSaid) App.onSaid(t); },
    // the weekly reminder (Nudge.swift)
    get nudge() { return nudge; }, onNudge: null, setNudge: (on) => send('nudge', on ? 'on' : 'off'),
    _nudge(on) { nudge = on; if (App.onNudge) App.onNudge(); },
    _ad(e) { ready = e === 'loaded'; },
  };
  if (native) { send('noads', 'state'); send('nudge', 'ask'); /* iOS's question about notifications, only the first time */ if (!owned) send('ads', { op: 'load' }); }
})();
