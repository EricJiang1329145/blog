// Away From OI — 一点点动静
(() => {
  window.__aoiRunning = true;

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ── 出现的时机 ─────────────────────────── */
  const frames = document.querySelectorAll('.frame, .break');

  if (reduce || !('IntersectionObserver' in window)) {
    frames.forEach(el => el.classList.add('is-in'));
  } else {
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-in');
        io.unobserve(entry.target);
      }
    }, { threshold: 0.1, rootMargin: '0px 0px -10% 0px' });

    frames.forEach(el => io.observe(el));
  }

  /* ── 灯跟着手走 ─────────────────────────── */
  if (fine && !reduce) {
    let raf = 0;
    let mx = 0, my = 0;

    window.addEventListener('pointermove', (e) => {
      mx = e.clientX; my = e.clientY;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        document.documentElement.style.setProperty('--mx', mx + 'px');
        document.documentElement.style.setProperty('--my', my + 'px');
      });
    }, { passive: true });
  } else {
    document.querySelector('.lamp')?.remove();
  }

  /* ── 照片会侧一下身 ─────────────────────── */
  if (fine && !reduce) {
    document.querySelectorAll('.frame').forEach((frame) => {
      const img = frame.querySelector('img');
      if (!img) return;

      let ticking = false;
      let cx = 0.5, cy = 0.5;

      const paint = () => {
        ticking = false;
        const rx = (0.5 - cy) * 4.4;
        const ry = (cx - 0.5) * 5.2;
        img.style.transform =
          `perspective(1400px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(1.014)`;
      };

      frame.addEventListener('pointerenter', () => frame.classList.add('tilting'));

      frame.addEventListener('pointermove', (e) => {
        const r = frame.getBoundingClientRect();
        cx = (e.clientX - r.left) / r.width;
        cy = (e.clientY - r.top) / r.height;
        if (!ticking) { ticking = true; requestAnimationFrame(paint); }
      }, { passive: true });

      frame.addEventListener('pointerleave', () => {
        frame.classList.remove('tilting');
        img.style.transform = '';
      });
    });
  }

  /* ── 左边那条线 ─────────────────────────── */
  const spine = document.createElement('div');
  spine.className = 'spine';
  const dot = document.createElement('div');
  dot.className = 'spine-dot';
  spine.appendChild(dot);
  document.body.appendChild(spine);

  let queued = false;
  const move = () => {
    queued = false;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    const travel = spine.clientHeight - 5;
    dot.style.transform = `translateY(${(p * travel).toFixed(1)}px)`;
  };

  window.addEventListener('scroll', () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(move);
  }, { passive: true });

  window.addEventListener('resize', move);
  move();

  /* ── 点一下台阶，照片站起来 ───────────────── */
  const splatTrigger = document.querySelector('[data-splat]');
  if (splatTrigger) {
    let mod = null;
    const load = () => mod ? Promise.resolve(mod) : import('./splat.js').then((m) => (mod = m));

    splatTrigger.addEventListener('click', (e) => {
      e.preventDefault();
      load().then((m) => m.open()).catch((err) => console.error(err));
    });

    // 指针停上去就先热身：先取代码，再顺手取那 36MB 的点
    const warm = () => load().then((m) => m.warm?.()).catch(() => {});
    splatTrigger.addEventListener('pointerenter', warm, { once: true, passive: true });
    splatTrigger.addEventListener('focus', warm, { once: true });

    if ('requestIdleCallback' in window) {
      requestIdleCallback(() => load().catch(() => {}), { timeout: 5000 });
    }
  }
})();
