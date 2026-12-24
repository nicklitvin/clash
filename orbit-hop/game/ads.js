// Ads: one small banner slot that a game places over a rectangle it draws (Orbit Hop puts it on a TV screen).
// It never covers the whole screen and never blocks play: it only shows while the game asks for it.
//
// In the iOS app, the native shell shows a real AdMob banner exactly over the rectangle (see ios/README.md).
// On the web, it shows an AdSense unit if one is set up below. If no ad loads, the TV shows a little
// "Orbit Hop" card instead, so the screen is never empty.
(function () {
  // Web ads: fill these in with your AdSense publisher id ("ca-pub-...") and a 320x100 display ad slot id.
  const ADSENSE = { client: '', slot: '' };

  const native = !!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.ads);
  const el = document.createElement('div');
  el.className = 'ad-slot';
  el.hidden = true;
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  (document.body || document.documentElement).append(el);

  let rect = null, shown = false, mode = 'idle', houseI = Math.floor(Math.random() * 3), webTried = false, shownAt = 0;
  const send = (msg) => { try { window.webkit.messageHandlers.ads.postMessage(msg); } catch (e) { /* ignore */ } };
  const same = (a, b) => a && b && Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1 && a.w === b.w && a.h === b.h;

  function house() {
    // no ad: a card for the game itself (the best score, and a nudge to go again)
    const g = ((window.Arcade && Arcade.GAMES) || [])[0];
    if (!g) { el.innerHTML = ''; return; }
    const tips = ['Skip a planet for a bigger combo', 'Crystals buy skills and paint jobs', 'Every paint job has its own trail', 'Claim your achievements for crystals'];
    el.innerHTML = `<div class="ad-house" style="--c:${g.col}">
      <span class="ad-ico"><svg viewBox="0 0 32 32">${g.svg}</svg></span>
      <span class="ad-txt"><b>${g.name}</b><i>${tips[houseI++ % tips.length]}</i></span></div>`;
    mode = 'house';
  }

  function adsense() {
    if (!ADSENSE.client || !ADSENSE.slot) return false;
    if (!document.getElementById('adsbygoogle-js')) {
      const s = document.createElement('script');
      s.id = 'adsbygoogle-js'; s.async = true; s.crossOrigin = 'anonymous'; s.dataset.adClient = ADSENSE.client;
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE.client}`;
      s.onerror = () => { if (mode === 'loading') house(); };
      document.head.append(s);
    }
    el.innerHTML = `<ins class="adsbygoogle" style="display:inline-block;width:${rect.w}px;height:${rect.h}px" data-ad-client="${ADSENSE.client}" data-ad-slot="${ADSENSE.slot}"></ins>`;
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { return false; }
    mode = 'loading';
    // no fill after a few seconds: show the house ad instead
    setTimeout(() => { const ins = el.querySelector('ins'); if (mode === 'loading' && (!ins || ins.dataset.adStatus !== 'filled')) house(); else if (mode === 'loading') mode = 'ad'; }, 3500);
    return true;
  }

  function place() {
    Object.assign(el.style, { left: rect.x + 'px', top: rect.y + 'px', width: rect.w + 'px', height: rect.h + 'px' });
  }

  // Show the slot over this rectangle (CSS pixels from the top left of the page). Call it every frame; it only acts on changes.
  function show(r) {
    if (shown && same(r, rect)) return;
    rect = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) };
    place();
    if (native && rect.w >= 320 && rect.h >= 100) {
      if (!shown) mode = mode === 'ad' ? 'ad' : 'loading';
      el.hidden = mode !== 'house';
      send({ op: 'show', x: rect.x, y: rect.y, w: rect.w, h: rect.h });
    } else if (!shown) {
      el.hidden = false; shownAt = performance.now();
      if (!webTried) { webTried = true; if (adsense()) { shown = true; return; } }
      if (mode !== 'ad') { mode = 'tuning'; el.innerHTML = ''; setTimeout(() => { if (shown && mode === 'tuning') house(); }, 450); }
    }
    shown = true;
  }
  function hide() {
    if (!shown) return;
    shown = false; el.hidden = true;
    if (native) send({ op: 'hide' });
    if (mode === 'house' || mode === 'tuning') mode = 'idle';
  }
  // ---- rewarded video: "watch an ad to continue" on the game-over screen ----
  // In the app it is an AdMob rewarded ad (OrbitRewardedAdUnitID in Info.plist). The player only gets the
  // reward if they watch it to the end; closing it early forfeits the continue. On the web it uses Google's
  // H5 games ads (Ad Placement API, part of AdSense for games) once ADSENSE.client is set.
  // Add ?fakeads to the page address to try the whole flow with a pretend 5 second ad.
  const fake = /[?&]fakeads\b/.test(location.search);
  let rwReady = false, rwCb = null, webShow = null;
  function rwDone(ok) { const cb = rwCb; rwCb = null; webShow = null; rwReady = false; if (cb) cb(ok); }
  function rewardPrepare() {
    if (rwCb) return;
    if (fake) { rwReady = true; return; }
    if (native) { send({ op: 'rewardLoad' }); return; }
    if (!ADSENSE.client) return;
    if (!document.getElementById('adsbygoogle-js')) {
      const s = document.createElement('script');
      s.id = 'adsbygoogle-js'; s.async = true; s.crossOrigin = 'anonymous'; s.dataset.adClient = ADSENSE.client;
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE.client}`;
      document.head.append(s);
    }
    window.adsbygoogle = window.adsbygoogle || [];
    try {
      window.adsbygoogle.push({ type: 'reward', name: 'continue',
        beforeReward: (showAdFn) => { webShow = showAdFn; rwReady = true; },
        adViewed: () => rwDone(true), adDismissed: () => rwDone(false),
        adBreakDone: (info) => { if (rwCb && info && info.breakStatus !== 'viewed' && info.breakStatus !== 'dismissed') rwDone(false); } });
    } catch (e) { /* no rewarded ad on this page */ }
  }
  // cb(true) once the ad was watched to the end, cb(false) if it was closed early or could not play
  function rewardShow(cb) {
    if (rwCb || !rwReady) { cb(false); return; }
    rwCb = cb;
    if (fake) fakeAd();
    else if (native) send({ op: 'rewardShow' });
    else if (webShow) webShow();
    else rwDone(false);
  }
  function fakeAd() {
    const d = document.createElement('div'); d.className = 'ad-fake';
    let left = 5;
    d.innerHTML = '<div class="ad-fake-tag">Pretend ad</div><b>Your ad here</b><i>Reward in <span>5</span></i><button aria-label="Close">✕</button>';
    document.body.append(d);
    const tick = setInterval(() => { left--; d.querySelector('span').textContent = Math.max(0, left); if (left <= 0) { clearInterval(tick); d.querySelector('i').textContent = 'Reward earned: close the ad'; } }, 1000);
    d.querySelector('button').onclick = (e) => { e.stopPropagation(); clearInterval(tick); d.remove(); rwDone(left <= 0); };
  }

  // called by the iOS shell
  function _native(what) {
    if (what === 'loaded') { mode = 'ad'; el.hidden = true; }
    else if (what === 'failed') { house(); el.hidden = !shown; }
    else if (what === 'rewardReady') rwReady = true;
    else if (what === 'rewardFailed') { rwReady = false; if (rwCb) rwDone(false); }
    else if (what === 'rewardEarned') rwDone(true);
    else if (what === 'rewardSkipped') rwDone(false);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); });

  // mode: 'idle', 'loading' or 'tuning' (draw static), 'ad' (a real ad is up), 'house'
  const reward = { prepare: rewardPrepare, show: rewardShow, get ready() { return rwReady; }, get busy() { return !!rwCb; } };
  window.Ads = { show, hide, _native, reward, get mode() { return mode; }, get shown() { return shown; }, native };
})();
