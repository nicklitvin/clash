// Ads: one small banner slot that a game places over a rectangle it draws (Orbit Hop puts it on a TV screen).
// It never covers the whole screen and never blocks play: it only shows while the game asks for it.
//
// In the iOS app, the native shell shows a real AdMob banner exactly over the rectangle (see ios/README.md).
// On the web, it shows an AdSense unit if one is set up below, and otherwise a "house ad" for another game here.
// If no ad loads, the house ad fills the slot, so the screen is never empty.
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
    const here = (window.Arcade && Arcade.GAMES) || [];
    const cur = (location.pathname.match(/(\w+)\.html$/) || [])[1];
    const pool = here.filter((g) => g.id !== cur && g.id !== 'orbit');
    if (!pool.length) { el.innerHTML = ''; return; }
    const g = pool[houseI++ % pool.length];
    el.innerHTML = `<button class="ad-house" style="--c:${g.col}" aria-label="Play ${g.name}">
      <span class="ad-ico"><svg viewBox="0 0 32 32">${g.svg}</svg></span>
      <span class="ad-txt"><b>${g.name}</b><i>${g.sub}</i></span><span class="ad-go">PLAY</span></button>`;
    el.querySelector('button').onclick = () => { if (window.Arcade) { Arcade.buzz('click'); Arcade.go(g.id); } };
    mode = 'house';
  }

  function adsense() {
    if (!ADSENSE.client || !ADSENSE.slot) return false;
    if (!document.getElementById('adsbygoogle-js')) {
      const s = document.createElement('script');
      s.id = 'adsbygoogle-js'; s.async = true; s.crossOrigin = 'anonymous';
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
  // called by the iOS shell
  function _native(what) {
    if (what === 'loaded') { mode = 'ad'; el.hidden = true; }
    else if (what === 'failed') { house(); el.hidden = !shown; }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); });

  // mode: 'idle', 'loading' or 'tuning' (draw static), 'ad' (a real ad is up), 'house'
  window.Ads = { show, hide, _native, get mode() { return mode; }, get shown() { return shown; }, native };
})();
