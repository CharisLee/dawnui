/* DawnUI — the nav every page shares: language, theme, and the source and license links.
   The theme switch is the library's own Day Night (02 Instant · 20). Its build() renders the switch and
   starts a demo loop that flips it every 1.8 s; the site keeps the rendered markup (a copy) and drives
   its .night class from the theme instead, so the loop is left flipping the unused original.
   Load order: lib/core.js, lib/set-05.js (or every set), this file, then the page's own script. */
const Nav = (() => {
  // ---------- the site's identity; the star count is refreshed from GitHub at load ----------
  const SITE = {
    repo: 'https://github.com/csuyincs-creator/dawnui',     // the repository (the source link and star count)
    stars: 0,     // shown until GitHub answers, or when the request fails
    license: 'PolyForm Noncommercial 1.0.0',
    licenseUrl: 'https://polyformproject.org/licenses/noncommercial/1.0.0',
    contact: 'mailto:csuyincs@gmail.com?subject=DawnUI%20commercial%20license',  // where to ask about commercial use
  };

  const sysDark = matchMedia('(prefers-color-scheme: dark)');
  const dark = () => (document.documentElement.dataset.theme || (sysDark.matches ? 'dark' : 'light')) === 'dark';
  const themeBtn = document.getElementById('themeBtn');
  const set05 = UIM.sets.find(s => s.id === '05');
  const dayNight = set05 && set05.items.find(it => it.en === 'Day Night');
  let dn = null;
  if (themeBtn && dayNight) {
    const tmp = document.createElement('div');
    dayNight.build(tmp);
    dn = tmp.firstElementChild.cloneNode(true);
    dn.classList.toggle('night', dark()); // set before it's on the page, so it doesn't animate on load
    themeBtn.replaceChildren(dn);
  }
  const syncTheme = () => {
    dn?.classList.toggle('night', dark());
    themeBtn?.setAttribute('aria-checked', dark());
  };
  /* MIT License

Copyright (c) 2026 Aashish Kumar

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
  */
  // Dither reveal adapted from designeraashish/skills, theme-switch-transitions.
  const thresholds = (() => {
    let values = [0];
    for (let n = 1; n < 8; n *= 2) {
      const prev = values;
      values = Array.from({length: 4 * n * n}, (_, i) => {
        const row = Math.floor(i / (2*n)), col = i % (2*n);
        return 4 * prev[(row % n)*n + col % n] + [0,2,3,1][2*(row >= n) + (col >= n)];
      });
    }
    return values.map(v => (v + .5) / 64);
  })();

  function paintBand(canvas, x, y, reach, progress, color) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const cell = 5, band = 105;
    const edge = progress * reach;
    const outside = edge + band, inside = Math.max(0, edge - .05 * band);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = color;
    // Only sample rows and columns intersecting the moving ring.
    for (let r = 0; r*cell < canvas.height; r++) {
      const dy = (r + .5)*cell - y;
      if (Math.abs(dy) > outside) continue;
      const dx = Math.sqrt(outside*outside - dy*dy);
      const gap = Math.sqrt(Math.max(0, inside*inside - dy*dy));
      for (let c = Math.max(0, Math.floor((x-dx)/cell)); c*cell < Math.min(x+dx,canvas.width); c++) {
        const offset = (c+.5)*cell - x;
        if (Math.abs(offset) < gap) {
          c = Math.floor((x+gap)/cell - .5);
          continue;
        }
        const d = (Math.sqrt(offset*offset + dy*dy) - edge) / band;
        if (d < thresholds[(r%8)*8 + c%8]) ctx.fillRect(c*cell, r*cell, cell, cell);
      }
    }
  }

  async function revealTheme(apply) {
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      apply();
      return;
    }
    const root = document.documentElement;
    const rect = themeBtn.getBoundingClientRect();
    const x = rect.left + rect.width/2, y = rect.top + rect.height/2;
    const width = innerWidth, height = innerHeight;
    const reach = Math.hypot(Math.max(x,width-x), Math.max(y,height-y)) + 105;
    let frame, canvas, transition;
    root.classList.add('du-switching');
    try {
      transition = document.startViewTransition(() => {
        apply();
        canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.setAttribute('aria-hidden','true');
        canvas.className = 'du-dither';
        document.body.append(canvas);
      });
      await transition.ready;
      const clip = r => ({clipPath:'circle('+r+'px at '+x+'px '+y+'px)'});
      const reveal = root.animate([clip(0),clip(reach)], {
        duration:650, easing:'cubic-bezier(.65,0,.35,1)', fill:'both',
        pseudoElement:'::view-transition-new(root)'
      });
      const color = getComputedStyle(document.body).backgroundColor;
      function tick() {
        const p = reveal.effect.getComputedTiming().progress;
        if (p == null || reveal.playState === 'finished') return;
        paintBand(canvas,x,y,reach,p,color);
        frame = requestAnimationFrame(tick);
      }
      tick();
      await transition.finished;
    } catch {
      transition?.skipTransition();
      apply();
    } finally {
      cancelAnimationFrame(frame);
      canvas?.remove();
      root.classList.remove('du-switching');
    }
  }

  let switching = false, pending = false;
  themeBtn?.addEventListener('click', async () => {
    if (switching) { pending = !pending; return; }
    switching = true;
    try {
      do {
        pending = false;
        const next = dark() ? 'light' : 'dark';
        await revealTheme(() => {
          document.documentElement.dataset.theme = next;
          syncTheme();
          try { localStorage.setItem('dawnui-theme',next); } catch {}
        });
      } while (pending);
    } finally { switching = false; }
  });
  sysDark.addEventListener('change', syncTheme); // following the system until a choice is saved
  syncTheme();

  document.querySelectorAll('#langSeg button').forEach(b => b.addEventListener('click', () => applyLang(b.dataset.lang)));

  /* The GitHub links: the repository, and its star count read from GitHub. The last answer is kept for
     five minutes (the public API allows 60 requests an hour per visitor), so the number stays current
     without a rebuild; a failed request just leaves the number that was already showing. */
  document.querySelectorAll('[data-repo]').forEach(a => { a.href = SITE.repo || 'https://github.com/'; a.target = '_blank'; a.rel = 'noopener'; });
  const showStars = n => {
    SITE.stars = n;
    document.querySelectorAll('[data-stars]').forEach(b => { b.textContent = n; });
    document.querySelectorAll('.hp-gh[data-repo]').forEach(a => { a.setAttribute('aria-label', `DawnUI on GitHub, ${n} stars`); });
  };
  showStars(SITE.stars);
  const STARS_KEY = 'dawnui-stars';
  try {
    const saved = JSON.parse(localStorage.getItem(STARS_KEY) || 'null');
    if (saved && Number.isFinite(saved.n)) showStars(saved.n);
    if (!saved || Date.now() - saved.t > 5 * 60 * 1000) {
      fetch(SITE.repo.replace('github.com', 'api.github.com/repos'), { headers: { Accept: 'application/vnd.github+json' } })
        .then(r => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
        .then(d => {
          if (Number.isFinite(d.stargazers_count)) {
            showStars(d.stargazers_count);
            localStorage.setItem(STARS_KEY, JSON.stringify({ n: d.stargazers_count, t: Date.now() }));
          }
        })
        .catch(() => {}); // offline, or the API said no: keep what is on screen
    }
  } catch { /* storage blocked: still try the request */ }
  document.querySelectorAll('[data-license]').forEach(a => { a.href = SITE.licenseUrl; a.target = '_blank'; a.rel = 'noopener'; });

  // Keep the same three library destinations on every page.
  const links = document.querySelector('.hp-links');
  const entry = links?.querySelector('a[href$="components/"]');
  if (entry) {
    if (!links.querySelector('a[href$="#use"]')) {
      entry.insertAdjacentHTML('afterend', '<a href="/#use" data-zh="使用" data-en="Use it">Use it</a>');
    }
    entry.outerHTML = `<div class="c-library"><button aria-expanded="false" aria-controls="c-pop" id="c-lib"><span data-en="Library" data-zh="设计库">设计库</span><svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7"><path d="m3 6 5 5 5-5"/></svg></button>
<div hidden id="c-pop">
<a data-page="components" href="/components/"><i><svg width="16" height="16" viewBox="0 0 20 20" stroke="currentColor" stroke-width="1.55" fill="none"><rect x="2" y="2" rx="1.5" width="6" height="6"/><rect x="2" y="12" rx="1.5" width="6" height="6"/><rect x="12" y="12" rx="1.5" width="6" height="6"/><path d="M15 1v8m-4-4h8"/></svg></i><span><strong data-en="Components" data-zh="组件"></strong><small data-en="Standalone interactions" data-zh="独立 UI 元素与微交互"></small></span><b>387</b>↗</a>
<a data-page="apps" href="/apps/"><i><svg width="17" height="17" viewBox="0 0 20 20" stroke="currentColor" stroke-width="1.5" fill="none"><rect x="1.5" y="3" width="17" height="14" rx="3"/><path d="M2 7.6h16M5 5.3h1m1 0h1"/></svg></i><span><strong data-en="Applications" data-zh="应用"></strong><small data-en="Interactive product demos" data-zh="工作台、团队分析与航空旅行"></small></span><b>09</b>↗</a>
<a data-page="creative" href="/creative/"><i><svg width="17" height="17" viewBox="0 0 20 20" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="M8.5 2C9.2 7.4 10.6 8.8 16 9.5 10.6 10.2 9.2 11.6 8.5 17 7.8 11.6 6.4 10.2 1 9.5 6.4 8.8 7.8 7.4 8.5 2Z"/><path d="M16 1v5M13.5 3.5h5M16 14v5M13.5 16.5h5"/></svg></i><span><strong data-en="Creative" data-zh="创意"></strong><small data-en="Expressive brand websites" data-zh="唱片厂牌与服饰品牌网站"></small></span><b>02</b>↗</a>
<div class="c-mobile"><a href="/#use" data-en="Use it" data-zh="使用"></a><a href="/works/" data-en="Works" data-zh="作品"></a><a href="/author/" data-en="Author" data-zh="作者"></a></div>
</div></div>`;
    const menu = document.getElementById('c-lib'), pop = document.getElementById('c-pop');
    function disclose(open){pop.hidden=!open;menu.setAttribute('aria-expanded',open)}
    menu.onclick=()=>disclose(pop.hidden)
    menu.onkeydown=e=>{if(e.key==='ArrowDown'){e.preventDefault();disclose(true);pop.querySelector('a').focus()}}
    document.addEventListener('click',e=>{if(!e.target.closest('.c-library')||e.target.closest('#c-pop a'))disclose(false)})
    document.addEventListener('focusin',e=>{if(!e.target.closest('.c-library'))disclose(false)})
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!pop.hidden){disclose(false);menu.focus()}})
  }

  /* The page the nav is on: its link is marked as current. */
  const here = document.body.dataset.page;
  document.querySelectorAll('.hp-links a[data-page]').forEach(a => { if (a.dataset.page === here) a.setAttribute('aria-current', 'page'); });

  return { SITE };
})();
