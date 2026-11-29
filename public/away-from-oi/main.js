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
        const img = entry.target.querySelector('img');
        if (!img || img.complete) {
          entry.target.classList.add('developed');
        } else {
          img.addEventListener('load', () => entry.target.classList.add('developed'), { once: true });
          if (img.decode) img.decode().then(() => entry.target.classList.add('developed')).catch(() => {});
        }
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
  let sQueued = false;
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

  /* 四段刻度：初一 / 初三 / 高一 / 高二 */
  const eras = [...document.querySelectorAll('[data-era]')].map((el) => ({ el, label: el.dataset.era }));
  const ticks = eras.map(({ label }) => {
    const t = document.createElement('div');
    t.className = 'spine-tick';
    const span = document.createElement('span');
    span.textContent = label;
    t.appendChild(span);
    spine.appendChild(t);
    return t;
  });

  let marks = [];

  const placeMarks = () => {
    const vh = window.innerHeight;
    const max = Math.max(1, document.documentElement.scrollHeight - vh);
    const travel = Math.max(1, spine.clientHeight - 6);
    marks = eras.map(({ el }) => {
      const y = el.getBoundingClientRect().top + window.scrollY;
      return Math.min(1, Math.max(0, (y - vh * 0.55) / max));
    });
    marks.forEach((f, i) => {
      ticks[i].style.top = (f * travel + 3).toFixed(1) + 'px';
    });
  };

  // 用实时位置判断读到哪一段，别用缓存的高度
  const lightMark = () => {
    const line = window.innerHeight * 0.55;
    let active = -1;
    eras.forEach(({ el }, i) => {
      if (el.getBoundingClientRect().top <= line) active = i;
    });
    ticks.forEach((t, i) => t.classList.toggle('on', i === active));
  };

  window.addEventListener('scroll', () => {
    if (sQueued) return;
    sQueued = true;
    requestAnimationFrame(() => { sQueued = false; lightMark(); });
  }, { passive: true });

  window.addEventListener('load', placeMarks);
  document.querySelectorAll('.frame img').forEach((img) => {
    if (!img.complete) img.addEventListener('load', placeMarks, { once: true });
  });

  window.addEventListener('resize', placeMarks);
  placeMarks();
  lightMark();

  window.addEventListener('resize', move);
  move();

  /* ── 有的不愿多说：点开是个空盒子 ─────────── */
  const hushBtn = document.querySelector('.hush-trigger');
  const hushBox = document.getElementById('hush-box');
  if (hushBtn && hushBox) {
    hushBtn.addEventListener('click', () => {
      const open = hushBtn.getAttribute('aria-expanded') === 'true';
      hushBtn.setAttribute('aria-expanded', String(!open));
      hushBox.classList.toggle('open', !open);
      hushBox.setAttribute('aria-hidden', String(open));
    });
  }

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
