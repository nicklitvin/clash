// What only the iPhone app can do: the banner ad in the shop and App Store reviews (clatter/ios/Clatter/GameView.swift).
// In a browser the ad's place shows a grey "Ad" box, so the layout can be judged there too.
(function () {
  'use strict';
  const h = window.webkit && window.webkit.messageHandlers, native = !!(h && h.ads);
  const send = (to, msg) => { try { h[to].postMessage(msg); } catch (e) { /* ignore */ } };
  let ready = !native, shown = false;
  window.App = {
    native, canRate: !!window.APP_STORE_ID,
    // the shop only leaves room for an ad that has already loaded, so nothing jumps around
    adReady: () => { if (native && !ready) send('ads', { op: 'load' }); return ready; },
    showAd(el) { if (!native) { el.textContent = 'Ad'; return; } const r = el.getBoundingClientRect(); shown = true; send('ads', { op: 'show', x: r.left + (r.width - 320) / 2, y: r.top + (r.height - 50) / 2 }); },
    hideAd() { if (shown) { shown = false; send('ads', { op: 'hide' }); } },
    review: () => send('review', 'ask'), rate: () => send('review', 'rate'),
    _ad(e) { ready = e === 'loaded'; },
  };
  if (native) send('ads', { op: 'load' });
})();
