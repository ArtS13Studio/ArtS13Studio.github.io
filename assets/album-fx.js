/* Живые плашки альбомов на странице музыки (между фоном-обложкой и текстом).
   #Dark Music — всё время летят пепел и чёрно-золотые угольки.
   Синглы — без анимации.
   3 поколения — всё время, как дуновение ветра, из правого верхнего угла в левый нижний плывут зелёные частички.
   Анимация идёт, только пока плашка видна на экране; при «уменьшении движения» её нет. */
(() => {
  'use strict';
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const rnd = (a, b) => a + Math.random() * (b - a);

  const effects = {
    // Пепел и угольки: тёмные хлопья и редкие золотистые искры медленно поднимаются вверх.
    '#album-dark-music': {
      count: 38,
      make(W, H, anywhere) {
        const gold = Math.random() < .32;
        return { gold, x: rnd(0, W), y: anywhere ? rnd(0, H) : H + 6, vx: rnd(-.12, .22), vy: -rnd(.18, .5), r: gold ? rnd(.7, 1.6) : rnd(.9, 2.2), a: rnd(.45, .9), ph: rnd(0, 6.3), sp: rnd(.02, .05) };
      },
      draw(c, p) {
        p.ph += p.sp; p.x += p.vx + Math.sin(p.ph) * .18; p.y += p.vy;
        if (p.gold) {
          const fl = .65 + .35 * Math.sin(p.ph * 3);
          c.fillStyle = `rgba(255,${180 + 40 * fl | 0},70,${p.a * fl})`; c.shadowColor = 'rgba(255,150,30,.9)'; c.shadowBlur = 6;
        } else { c.fillStyle = `rgba(14,12,10,${p.a})`; c.shadowBlur = 0; }
        c.beginPath(); c.ellipse(p.x, p.y, p.r, p.r * (p.gold ? 1 : .6), p.ph, 0, 7); c.fill();
        return p.y > -8;
      },
    },
    // Ветер: мягкие зелёные частички плывут по диагонали, слегка покачиваясь.
    '#album-three-generations': {
      count: 42,
      make(W, H, anywhere) {
        const fromTop = Math.random() < W / (W + H);
        return { x: anywhere ? rnd(0, W) : fromTop ? rnd(W * .2, W + 10) : W + 6, y: anywhere ? rnd(0, H) : fromTop ? -6 : rnd(-6, H * .8), vx: -rnd(.35, .8), vy: rnd(.18, .42), r: rnd(.8, 2.2), a: rnd(.25, .6), ph: rnd(0, 6.3), sp: rnd(.015, .035) };
      },
      draw(c, p) {
        p.ph += p.sp; p.x += p.vx + Math.sin(p.ph) * .25; p.y += p.vy + Math.cos(p.ph * .7) * .12;
        c.fillStyle = `rgba(128,168,112,${p.a})`; c.shadowColor = 'rgba(140,190,120,.55)'; c.shadowBlur = p.r > 1.6 ? 5 : 0;
        c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill();
        return p.x > -8 && p.y < 9999;
      },
    },
  };

  document.querySelectorAll('.album-index-card').forEach((card) => {
    const fx = effects[card.getAttribute('href')];
    if (!fx) return;
    const cv = document.createElement('canvas');
    cv.className = 'album-fx';
    cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:1;pointer-events:none;'
      + (fx.hoverOnly ? 'opacity:0;transition:opacity .6s ease;mix-blend-mode:screen;' : '');
    card.prepend(cv);
    const c = cv.getContext('2d');
    let W = 0, H = 0, parts = [], visible = false, hovered = false, fadeUntil = 0, running = false;
    const size = () => {
      const r = card.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
      W = r.width; H = r.height; cv.width = Math.round(W * d); cv.height = Math.round(H * d); c.setTransform(d, 0, 0, d, 0, 0);
      if (fx.make) parts = Array.from({ length: fx.count }, () => fx.make(W, H, true));
    };
    const active = () => visible && (!fx.hoverOnly || hovered || performance.now() < fadeUntil);
    const loop = (t) => {
      if (!active()) { running = false; if (fx.hoverOnly) c.clearRect(0, 0, W, H); return; }
      c.clearRect(0, 0, W, H);
      if (fx.frame) fx.frame(c, W, H, t);
      else parts = parts.map((p) => (fx.draw(c, p) && p.x < W + 20 && p.y < H + 20 ? p : fx.make(W, H, false)));
      c.shadowBlur = 0;
      requestAnimationFrame(loop);
    };
    const start = () => { if (!running && active()) { running = true; requestAnimationFrame(loop); } };
    if (fx.hoverOnly) {
      const on = () => { hovered = true; cv.style.opacity = '1'; start(); };
      const off = () => { hovered = false; cv.style.opacity = '0'; fadeUntil = performance.now() + 700; };
      card.addEventListener('pointerenter', on); card.addEventListener('focus', on);
      card.addEventListener('pointerleave', off); card.addEventListener('blur', off);
    }
    new ResizeObserver(size).observe(card);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; start(); }).observe(card);
    size();
  });
})();
