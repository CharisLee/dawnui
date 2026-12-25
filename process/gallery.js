
/*!
 * Widget runtime — a tiny, dependency-free base for custom-element widgets.
 *
 * Every widget in every collection is a Custom Element with its own Shadow DOM
 * (style isolation), a declarative `defaults` object (public props), `emit()`
 * for events, a shared frame scheduler that only runs while the widget is on
 * screen, automatic cleanup on disconnect, reduced-motion awareness and a set
 * of operational states (loading / empty / error / disconnected / disabled).
 *
 * The runtime is intentionally small (~10 KB) so that any single widget can be
 * lifted out with nothing more than this file and its own source file.
 */
(function (global) {
  'use strict';
  if (global.BW) return;

  /* ------------------------------------------------------------------ math */
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const invLerp = (a, b, v) => (v - a) / (b - a);
  const remap = (v, a, b, c, d) => lerp(c, d, invLerp(a, b, v));
  const TAU = Math.PI * 2;
  const deg = (d) => (d * Math.PI) / 180;
  const polar = (cx, cy, r, a) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  /** SVG arc path from angle a0 to a1 (radians, 0 = 3 o'clock, clockwise). */
  function arc(cx, cy, r, a0, a1) {
    const [x0, y0] = polar(cx, cy, r, a0);
    const [x1, y1] = polar(cx, cy, r, a1);
    const large = Math.abs(a1 - a0) > Math.PI ? 1 : 0;
    const sweep = a1 > a0 ? 1 : 0;
    return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${large} ${sweep} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  }
  /** Smooth monotone-ish path through points using Catmull-Rom -> cubic Bezier. */
  function smoothPath(pts, tension = 0.5) {
    if (!pts.length) return '';
    let d = `M${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const t = tension / 3;
      const c1 = [p1[0] + (p2[0] - p0[0]) * t, p1[1] + (p2[1] - p0[1]) * t];
      const c2 = [p2[0] - (p3[0] - p1[0]) * t, p2[1] - (p3[1] - p1[1]) * t];
      d += `C${c1[0].toFixed(2)} ${c1[1].toFixed(2)} ${c2[0].toFixed(2)} ${c2[1].toFixed(2)} ${p2[0].toFixed(2)} ${p2[1].toFixed(2)}`;
    }
    return d;
  }

  const ease = {
    linear: (t) => t,
    inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    out: (t) => 1 - Math.pow(1 - t, 3),
    outQuint: (t) => 1 - Math.pow(1 - t, 5),
    in: (t) => t * t * t,
    outBack: (t) => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
    outElastic: (t) => (t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1),
  };

  /** Critically-damped-capable spring. k = stiffness, c = damping, m = mass. */
  class Spring {
    constructor(value = 0, { k = 170, c = 26, m = 1, precision = 0.0005 } = {}) {
      this.x = value; this.v = 0; this.target = value; this.k = k; this.c = c; this.m = m; this.p = precision;
    }
    set(v) { this.x = v; this.target = v; this.v = 0; return this; }
    to(v) { this.target = v; return this; }
    get settled() { return Math.abs(this.v) < this.p && Math.abs(this.target - this.x) < this.p; }
    step(dt) {
      // semi-implicit Euler with sub-steps for stability at low frame-rates
      const n = Math.max(1, Math.ceil(dt / (1 / 120)));
      const h = dt / n;
      for (let i = 0; i < n; i++) {
        const f = -this.k * (this.x - this.target) - this.c * this.v;
        this.v += (f / this.m) * h;
        this.x += this.v * h;
      }
      if (this.settled) { this.x = this.target; this.v = 0; }
      return this.x;
    }
  }

  /** Deterministic PRNG (mulberry32). */
  function rng(seed = 1) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** 2D/3D gradient noise (compact Perlin, improved). */
  const noise = (() => {
    const p = new Uint8Array(512); const r = rng(1337);
    const perm = [...Array(256).keys()].sort(() => r() - 0.5);
    for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
    const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    const grad = (h, x, y, z) => { const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };
    function n3(x, y, z = 0) {
      const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
      x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
      const u = fade(x), v = fade(y), w = fade(z);
      const A = p[X] + Y, AA = p[A] + Z, AB = p[A + 1] + Z, B = p[X + 1] + Y, BA = p[B] + Z, BB = p[B + 1] + Z;
      return lerp(lerp(lerp(grad(p[AA] & 15, x, y, z), grad(p[BA] & 15, x - 1, y, z), u), lerp(grad(p[AB] & 15, x, y - 1, z), grad(p[BB] & 15, x - 1, y - 1, z), u), v),
        lerp(lerp(grad(p[AA + 1] & 15, x, y, z - 1), grad(p[BA + 1] & 15, x - 1, y, z - 1), u), lerp(grad(p[AB + 1] & 15, x, y - 1, z - 1), grad(p[BB + 1] & 15, x - 1, y - 1, z - 1), u), v), w);
    }
    n3.fbm = (x, y, z = 0, oct = 4) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { s += a * n3(x * f, y * f, z * f); f *= 2; a *= 0.5; } return s; };
    return n3;
  })();

  /* ------------------------------------------------------------------- dom */
  const SVGNS = 'http://www.w3.org/2000/svg';
  function applyAttrs(el, attrs) {
    if (!attrs) return el;
    for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    return el;
  }
  function append(el, kids) {
    if (kids == null) return el;
    (Array.isArray(kids) ? kids : [kids]).forEach((c) => c != null && el.append(c.nodeType ? c : document.createTextNode(c)));
    return el;
  }
  /** h('div.cls#id', attrs, children) */
  function h(sel, attrs, kids) {
    const [tag, ...rest] = sel.split(/(?=[.#])/);
    const el = document.createElement(tag || 'div');
    rest.forEach((s) => (s[0] === '.' ? el.classList.add(s.slice(1)) : (el.id = s.slice(1))));
    return append(applyAttrs(el, attrs), kids);
  }
  function s(tag, attrs, kids) { return append(applyAttrs(document.createElementNS(SVGNS, tag), attrs), kids); }

  /* -------------------------------------------------------------- formatting */
  const nf = new Map();
  function fmt(v, opts = {}, locale) {
    const key = JSON.stringify([opts, locale]);
    if (!nf.has(key)) nf.set(key, new Intl.NumberFormat(locale, opts));
    return nf.get(key).format(v);
  }
  const pad = (n, w = 2) => String(Math.floor(Math.abs(n))).padStart(w, '0');

  /* ---------------------------------------------------------------- motion */
  const reduceMQ = global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false, addEventListener() {} };

  /** One shared requestAnimationFrame loop for every widget on the page. */
  const Ticker = (() => {
    const subs = new Set();
    let raf = 0, last = 0;
    function loop(now) {
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
      last = now;
      const t = now / 1000;
      subs.forEach((fn) => { try { fn(t, dt); } catch (e) { console.error(e); subs.delete(fn); } });
      raf = subs.size ? requestAnimationFrame(loop) : 0;
    }
    return {
      add(fn) { subs.add(fn); if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } },
      remove(fn) { subs.delete(fn); },
      get size() { return subs.size; },
    };
  })();

  /** Tween a value with an easing curve on the shared ticker. Returns cancel(). */
  function tween(from, to, dur, fn, easing = ease.out, done) {
    let t0 = null;
    const tick = (t) => {
      if (t0 == null) t0 = t;
      const k = clamp((t - t0) / dur);
      fn(lerp(from, to, easing(k)), k);
      if (k >= 1) { Ticker.remove(tick); done && done(); }
    };
    if (dur <= 0) { fn(to, 1); done && done(); return () => {}; }
    Ticker.add(tick);
    return () => Ticker.remove(tick);
  }

  /** Pointer drag helper with capture. Returns cleanup. */
  function drag(el, { start, move, end, threshold = 0 } = {}) {
    let id = null, sx = 0, sy = 0, moved = false, ctx = null;
    const down = (e) => {
      if (e.button > 0) return;
      id = e.pointerId; sx = e.clientX; sy = e.clientY; moved = false;
      try { el.setPointerCapture(id); } catch (err) { /* capture can fail (synthetic or already-released pointers); dragging still works without it */ }
      ctx = start ? start(e) : null;
      if (ctx === false) { id = null; return; }
    };
    const mv = (e) => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!moved && Math.hypot(dx, dy) < threshold) return;
      moved = true;
      move && move(e, dx, dy, ctx);
    };
    const up = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      end && end(e, moved, ctx);
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', mv);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.style.touchAction = el.style.touchAction || 'none';
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
  }

  /* ------------------------------------------------------------ base styles */
  const BASE_CSS = `
:host{display:block;position:relative;box-sizing:border-box;min-width:0;min-height:0;container-type:size;contain:layout style;-webkit-tap-highlight-color:transparent}
:host([hidden]){display:none}
*,*::before,*::after{box-sizing:border-box}
button{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;cursor:pointer}
button:focus-visible,[tabindex]:focus-visible,input:focus-visible{outline:2px solid var(--bw-focus,currentColor);outline-offset:2px}
svg{display:block;overflow:visible}
.sr{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.bw-surface{position:absolute;inset:0}
.bw-state{position:absolute;inset:0;z-index:50;display:none;place-items:center;text-align:center;border-radius:inherit;
  background:var(--bw-state-bg,rgba(250,250,248,.92));color:var(--bw-state-fg,#222);font:500 13px/1.35 var(--bw-state-font,system-ui,sans-serif);
  backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);padding:16px}
:host([data-state=loading]) .bw-state,:host([data-state=empty]) .bw-state,:host([data-state=error]) .bw-state,:host([data-state=disconnected]) .bw-state{display:grid}
:host([data-state=disabled]) .bw-surface{filter:grayscale(1);opacity:.45;pointer-events:none}
.bw-state .ico{width:28px;height:28px;margin:0 auto 8px;opacity:.75}
.bw-state .msg{max-width:22ch;margin:0 auto;opacity:.85}
.bw-state .act{margin-top:10px;padding:6px 12px;border-radius:var(--bw-state-radius,999px);border:1px solid currentColor;font-size:12px;letter-spacing:.02em;opacity:.9}
.bw-state .act:hover{opacity:1;background:var(--bw-state-hover,rgba(0,0,0,.05))}
:host([data-state=loading]) .bw-state{background:var(--bw-state-bg,rgba(250,250,248,.6))}
.bw-spin{width:22px;height:22px;margin:0 auto 8px;border-radius:50%;border:2px solid currentColor;border-right-color:transparent;opacity:.6;animation:bw-spin .8s linear infinite}
@keyframes bw-spin{to{transform:rotate(1turn)}}
@media (prefers-reduced-motion:reduce){.bw-spin{animation-duration:2.4s}}
`;
  const STATE_ICONS = {
    empty: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 13h4l1.5 2h5L16 13h4"/></svg>',
    error: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M12 3.5 21.5 20h-19z"/><path d="M12 10v4.5M12 17.2v.3"/></svg>',
    disconnected: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M9 7l-2.5 2.5a3.5 3.5 0 0 0 5 5L14 12M15 17l2.5-2.5a3.5 3.5 0 0 0-5-5L10 12M4 4l16 16"/></svg>',
  };
  const STATE_TEXT = {
    loading: 'Loading…', empty: 'Nothing to show yet', error: 'Couldn’t load data', disconnected: 'Connection lost',
  };

  /* ------------------------------------------------------------ base class */
  const kebab = (s) => s.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
  const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  const clone = (v) => (v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v);

  class Widget extends HTMLElement {
    /** Public props with defaults. Primitive props are also exposed as attributes. */
    static defaults = {};
    /** Shadow-scoped CSS for the widget. */
    static styles = '';
    static get observedAttributes() {
      return ['state', 'motion', ...Object.keys(this.defaults).filter((k) => { const v = this.defaults[k]; return v == null || typeof v !== 'object'; }).map(kebab)];
    }

    constructor() {
      super();
      this.root = this.attachShadow({ mode: 'open' });
      this.props = clone(this.constructor.defaults);
      this._cleanups = [];
      this._built = false;
      this._onScreen = true;
      this._tickFn = (t, dt) => this.tick && this.tick(t, dt);
      this._ticking = false;
      this.width = 0; this.height = 0;
    }

    /* -- public API ---------------------------------------------------- */
    /** Merge new props and re-render the parts that changed. */
    set(patch = {}) {
      const changed = [];
      for (const k in patch) {
        if (JSON.stringify(this.props[k]) !== JSON.stringify(patch[k])) { this.props[k] = clone(patch[k]); changed.push(k); }
      }
      if (changed.length && this._built) this.update(changed);
      return this;
    }
    get(k) { return this.props[k]; }
    /** Operational state: ready | loading | empty | error | disconnected | disabled */
    get state() { return this.getAttribute('state') || 'ready'; }
    set state(v) { v && v !== 'ready' ? this.setAttribute('state', v) : this.removeAttribute('state'); }
    get reducedMotion() { const m = this.getAttribute('motion'); return m === 'reduce' || (m !== 'full' && reduceMQ.matches); }

    /** Dispatch a namespaced CustomEvent that crosses the shadow boundary. */
    emit(name, detail) {
      this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
      const cb = this['on' + name];
      if (typeof cb === 'function' && !this.hasAttribute('on' + name)) { try { cb.call(this, { detail }); } catch (e) { console.error(e); } }
    }

    /* -- hooks for subclasses ----------------------------------------- */
    build() {}          // create DOM once (this.surface is the root container)
    update(changed) {}  // props changed
    resized(w, h) {}    // element resized
    mounted() {}        // connected: add external listeners/timers here
    unmounted() {}      // disconnected: extra cleanup
    // tick(t, dt) {}   // define to receive frames while visible
    stateChanged(s) {}

    /* -- helpers ------------------------------------------------------- */
    listen(target, type, fn, opts) { target.addEventListener(type, fn, opts); this._cleanups.push(() => target.removeEventListener(type, fn, opts)); }
    every(ms, fn) { const id = setInterval(fn, ms); this._cleanups.push(() => clearInterval(id)); return id; }
    later(ms, fn) { const id = setTimeout(fn, ms); this._cleanups.push(() => clearTimeout(id)); return id; }
    $(sel) { return this.root.querySelector(sel); }
    $$(sel) { return [...this.root.querySelectorAll(sel)]; }
    /** Size a canvas to its CSS box at device pixel ratio; returns 2d context. */
    fitCanvas(cv, w, h) {
      const dpr = Math.min(2.5, global.devicePixelRatio || 1);
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); return ctx;
    }

    /* -- lifecycle ----------------------------------------------------- */
    connectedCallback() {
      if (!this._built) {
        // pick up primitive attributes set before upgrade
        for (const a of this.attributes) this._attr(a.name, a.value);
        this.root.innerHTML = `<style>${BASE_CSS}${this.constructor.styles}</style><div class="bw-surface" part="surface"></div><div class="bw-state" role="status" aria-live="polite"></div>`;
        this.surface = this.root.querySelector('.bw-surface');
        this._stateEl = this.root.querySelector('.bw-state');
        this.build();
        this._built = true;
        this._renderState();
      }
      const ro = new ResizeObserver((entries) => {
        const r = entries[0].contentRect;
        if (Math.abs(r.width - this.width) < 0.5 && Math.abs(r.height - this.height) < 0.5) return;
        this.width = r.width; this.height = r.height; this.resized(r.width, r.height);
      });
      ro.observe(this);
      this._cleanups.push(() => ro.disconnect());
      if ('IntersectionObserver' in global) {
        const io = new IntersectionObserver((e) => { this._onScreen = e[e.length - 1].isIntersecting; this._sync(); }, { rootMargin: '80px' });
        io.observe(this);
        this._cleanups.push(() => io.disconnect());
      }
      this.listen(document, 'visibilitychange', () => this._sync());
      this._connected = true;
      this.mounted();
      global.WidgetText?.observe(this.root);
      this._sync();
    }
    disconnectedCallback() {
      this._connected = false;
      this._sync();
      global.WidgetText?.forget(this.root);
      this._cleanups.splice(0).forEach((f) => f());
      this.unmounted();
    }
    attributeChangedCallback(n, o, v) { if (o !== v) this._attr(n, v); }
    _attr(n, v) {
      if (n === 'state') { if (this._built) this._renderState(); return; }
      if (n === 'motion') return;
      const k = camel(n);
      if (!(k in this.constructor.defaults)) return;
      const d = this.constructor.defaults[k];
      const val = typeof d === 'number' ? parseFloat(v) : typeof d === 'boolean' ? v !== null && v !== 'false' : v;
      if (typeof d === 'number' && Number.isNaN(val)) return;
      this.set({ [k]: val });
    }
    _sync() {
      const want = !!(this.tick && this._connected && this._onScreen && !document.hidden && this.state !== 'disabled');
      if (want && !this._ticking) { Ticker.add(this._tickFn); this._ticking = true; }
      else if (!want && this._ticking) { Ticker.remove(this._tickFn); this._ticking = false; }
    }
    _renderState() {
      const st = this.state;
      this.dataset.state = st;
      const el = this._stateEl;
      const custom = this.stateMessage && this.stateMessage(st);
      if (st === 'loading') el.innerHTML = `<div><div class="bw-spin"></div><div class="msg">${custom || STATE_TEXT.loading}</div></div>`;
      else if (STATE_ICONS[st]) {
        const act = st === 'error' ? 'Retry' : st === 'disconnected' ? 'Reconnect' : '';
        el.innerHTML = `<div>${STATE_ICONS[st]}<div class="msg">${custom || STATE_TEXT[st]}</div>${act ? `<button class="act" part="retry">${this.stateAction ? this.stateAction(act) : act}</button>` : ''}</div>`;
        const b = el.querySelector('.act');
        if (b) b.onclick = () => this.emit('retry', { from: st });
      } else el.innerHTML = '';
      this.surface && (this.surface.inert = st !== 'ready');
      this._sync();
      this.stateChanged(st);
    }
  }

  const registry = new Map();
  function define(cls) {
    const tag = cls.tag;
    if (!tag) throw new Error('Widget class needs static tag');
    registry.set(tag, cls);
    if (!customElements.get(tag)) customElements.define(tag, cls);
    return cls;
  }

  global.BW = { Widget, define, registry, Ticker, Spring, tween, ease, drag, h, s, fmt, pad, clamp, lerp, invLerp, remap, TAU, deg, polar, arc, smoothPath, rng, noise, reduceMQ, version: '1.0.0' };
})(typeof window !== 'undefined' ? window : globalThis);


;

/*
 * Collection 13 · Commerce — studio product kit.
 * A configurable three-hand mechanical watch rendered entirely in SVG:
 * case metals, sunburst dials, applied indices, dauphine hands, date window,
 * small seconds, crown, three straps; and an exhibition caseback with a
 * decorated movement (Geneva stripes, jewels, balance wheel, rotor).
 * Every render takes an id prefix so several watches can share a shadow root.
 */
(function () {
  const INK = '#141414', BRASS = '#b08a4a';
  const METALS = {
    steel: { name: 'Steel', stops: ['#fbfbfb', '#d9dadc', '#8e9196', '#e9eaec', '#7b7e83'], edge: '#5d6064', price: 0 },
    gold: { name: 'Yellow gold', stops: ['#fff3c9', '#ecd08a', '#a87a2d', '#f3dd9c', '#8d6423'], edge: '#6f4e18', price: 2400 },
    dlc: { name: 'Black DLC', stops: ['#6b6d70', '#3a3b3d', '#121213', '#4a4b4e', '#0c0c0d'], edge: '#000', price: 450 },
  };
  const DIALS = {
    midnight: { name: 'Midnight', c: ['#2b4a7a', '#14243f', '#0b1426'], ink: '#e9edf5' },
    salmon: { name: 'Salmon', c: ['#f6cdb6', '#e9a98b', '#c98067'], ink: '#3a2018' },
    ivory: { name: 'Ivory', c: ['#fbf7ee', '#efe7d6', '#d9cdb5'], ink: '#1d1d1d' },
    forest: { name: 'Forest', c: ['#3f6b4f', '#22412f', '#13281b'], ink: '#eef2ea' },
    onyx: { name: 'Onyx', c: ['#3b3b3d', '#1a1a1b', '#070707'], ink: '#efefef' },
  };
  const STRAPS = { leather: { name: 'Calf leather', price: 0 }, mesh: { name: 'Milanese mesh', price: 220 }, rubber: { name: 'FKM rubber', price: 90 } };
  const BASE = 3150;
  const price = (c) => BASE + METALS[c.case].price + STRAPS[c.strap].price + (c.size === 41 ? 150 : 0) + (c.engraving ? 120 : 0);
  const fmt = (n) => `€${Math.round(n).toLocaleString('en-US')}`;

  function metalGrad(id, m, x1 = 0, y1 = 0, x2 = 1, y2 = 1) { const s = METALS[m].stops; return `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${s.map((c, i) => `<stop offset="${(i / (s.length - 1)).toFixed(2)}" stop-color="${c}"/>`).join('')}</linearGradient>`; }
  function strap(P, c, R) {
    const w = R * 0.86, top = -R - 6, len = 150;
    if (c.strap === 'leather') return `<g><path d="M${-w / 2} ${top}l4 ${-len}h${w - 8}l4 ${len}z" fill="url(#${P}lea)"/><path d="M${-w / 2 + 6} ${top}l3.4 ${-len}M${w / 2 - 6} ${top}l-3.4 ${-len}" stroke="#e8d6b8" stroke-opacity=".7" stroke-width="1" stroke-dasharray="3 2.4" fill="none"/></g><g transform="scale(1 -1)"><path d="M${-w / 2} ${top}l4 ${-len}h${w - 8}l4 ${len}z" fill="url(#${P}lea)"/><path d="M${-w / 2 + 6} ${top}l3.4 ${-len}M${w / 2 - 6} ${top}l-3.4 ${-len}" stroke="#e8d6b8" stroke-opacity=".7" stroke-width="1" stroke-dasharray="3 2.4" fill="none"/>${[40, 58, 76].map((y) => `<ellipse cx="0" cy="${-R - y - 20}" rx="2.6" ry="1.8" fill="#2a1a10"/>`).join('')}</g>`;
    if (c.strap === 'mesh') return `<path d="M${-w / 2} ${top}v${-len}h${w}v${len}z" fill="url(#${P}mesh)"/><path d="M${-w / 2} ${-top}v${len}h${w}v${-len}z" fill="url(#${P}mesh)"/><rect x="${-w / 2 - 1}" y="${-top + 60}" width="${w + 2}" height="16" rx="2" fill="url(#${P}m)"/>`;
    return `<path d="M${-w / 2} ${top}l3 ${-len}h${w - 6}l3 ${len}z" fill="#1c1c1e"/><path d="M${-w / 2} ${-top}l3 ${len}h${w - 6}l3 ${-len}z" fill="#1c1c1e"/>${[...Array(9)].map((_, i) => `<rect x="${-w / 2 + 8}" y="${top - 22 - i * 13}" width="${w - 16}" height="3.4" rx="1.7" fill="#0c0c0d"/><rect x="${-w / 2 + 8}" y="${-top + 18 + i * 13}" width="${w - 16}" height="3.4" rx="1.7" fill="#0c0c0d"/>`).join('')}`;
  }
  /** Front view. Returns {defs, body}; hands carry classes hh/mh/sh for animation. viewBox suggestion: -120 -160 240 320 */
  function front(c, P = 'w', opt = {}) {
    const R = c.size === 41 ? 80 : 76, d = DIALS[c.dial], m = METALS[c.case];
    let defs = metalGrad(`${P}m`, c.case) + metalGrad(`${P}mr`, c.case, 1, 0, 0, 1)
      + `<radialGradient id="${P}dial" cx=".45" cy=".4" r=".75"><stop offset="0" stop-color="${d.c[0]}"/><stop offset=".6" stop-color="${d.c[1]}"/><stop offset="1" stop-color="${d.c[2]}"/></radialGradient>`
      + `<linearGradient id="${P}lea" x1="0" x2="1"><stop offset="0" stop-color="#4a2c1a"/><stop offset=".5" stop-color="#6b4026"/><stop offset="1" stop-color="#3e2415"/></linearGradient>`
      + `<pattern id="${P}mesh" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="${m.stops[2]}"/><path d="M0 4L4 0" stroke="${m.stops[0]}" stroke-width="1.2" opacity=".8"/><path d="M0 0L4 4" stroke="${m.stops[4]}" stroke-width=".6" opacity=".6"/></pattern>`
      + `<radialGradient id="${P}glass" cx=".3" cy=".2" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".35" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>`
      + `<filter id="${P}sh" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="1.2" stdDeviation="1" flood-opacity=".45"/></filter>`;
    let b = strap(P, c, R);
    // lugs
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy]) => (b += `<path d="M${sx * R * 0.42} ${sy * R * 0.75}L${sx * R * 0.46} ${sy * (R + 14)}L${sx * R * 0.3} ${sy * (R + 14)}L${sx * R * 0.22} ${sy * R * 0.85}Z" fill="url(#${P}m)" stroke="${m.edge}" stroke-width=".5"/>`));
    // crown
    b += `<g transform="translate(${R + 3} 0)"><rect x="0" y="-4" width="5" height="8" fill="url(#${P}mr)"/><rect x="4" y="-9" width="9" height="18" rx="2" fill="url(#${P}m)" stroke="${m.edge}" stroke-width=".5"/>${[...Array(7)].map((_, i) => `<line x1="5" x2="12" y1="${-7 + i * 2.3}" y2="${-7 + i * 2.3}" stroke="${m.edge}" stroke-width=".5" opacity=".6"/>`).join('')}</g>`;
    // case + bezel
    b += `<circle r="${R + 2}" fill="${m.edge}" opacity=".5"/><circle r="${R}" fill="url(#${P}m)"/><circle r="${R - 5}" fill="url(#${P}mr)"/><circle r="${R - 8}" fill="${m.edge}" opacity=".6"/>`;
    // dial
    const Rd = R - 9; b += `<circle r="${Rd}" fill="url(#${P}dial)"/>`;
    for (let i = 0; i < 90; i++) { const a0 = (i / 90) * Math.PI * 2, a1 = ((i + 0.5) / 90) * Math.PI * 2; b += `<path d="M0 0L${(Math.sin(a0) * Rd).toFixed(1)} ${(-Math.cos(a0) * Rd).toFixed(1)}L${(Math.sin(a1) * Rd).toFixed(1)} ${(-Math.cos(a1) * Rd).toFixed(1)}Z" fill="#fff" opacity="${i % 2 ? 0.035 : 0}"/>`; }
    // minute track
    for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2; if (i % 5) b += `<line x1="${(Math.sin(a) * (Rd - 3)).toFixed(2)}" y1="${(-Math.cos(a) * (Rd - 3)).toFixed(2)}" x2="${(Math.sin(a) * (Rd - 6.5)).toFixed(2)}" y2="${(-Math.cos(a) * (Rd - 6.5)).toFixed(2)}" stroke="${d.ink}" stroke-width=".7" opacity=".75"/>`; }
    // applied indices (skip 3 for date, 6 for small seconds)
    for (let i = 0; i < 12; i++) { if (i === 3 || i === 6) continue; const a = (i / 12) * 360, dbl = i === 0; b += `<g transform="rotate(${a})" filter="url(#${P}sh)">${dbl ? `<rect x="-5" y="${-Rd + 7}" width="3.6" height="15" rx=".6" fill="url(#${P}m)"/><rect x="1.4" y="${-Rd + 7}" width="3.6" height="15" rx=".6" fill="url(#${P}m)"/>` : `<rect x="-1.8" y="${-Rd + 7}" width="3.6" height="13" rx=".6" fill="url(#${P}m)"/><rect x="-.7" y="${-Rd + 8.5}" width="1.4" height="9" fill="#f4f1de" opacity=".9"/>`}</g>`; }
    // brand-free wordmark: model name in Bodoni small caps
    b += `<text y="${-Rd * 0.42}" text-anchor="middle" style="font:400 9.5px 'Bodoni 72 Smallcaps','Bodoni 72',serif;letter-spacing:.28em;fill:${d.ink}">MERIDIAN</text><text y="${-Rd * 0.42 + 9}" text-anchor="middle" style="font:italic 400 5.6px 'Bodoni 72',serif;letter-spacing:.1em;fill:${d.ink};opacity:.75">automatic</text>`;
    // date window at 3
    b += `<g transform="translate(${Rd - 21} 0)"><rect x="-7" y="-5.5" width="14" height="11" rx="1" fill="url(#${P}m)"/><rect x="-5.6" y="-4.4" width="11.2" height="8.8" fill="#f7f5ee"/><text class="dt" y="3.2" text-anchor="middle" style="font:400 8px 'Bodoni 72',serif;fill:#111">${opt.date || new Date().getDate()}</text></g>`;
    // small seconds at 6
    const ss = Rd * 0.26, sy = Rd * 0.48; b += `<g transform="translate(0 ${sy})"><circle r="${ss}" fill="${d.c[2]}" opacity=".45"/>${[...Array(12)].map((_, i) => `<line x1="0" y1="${-ss + 1}" x2="0" y2="${-ss + (i % 3 ? 3 : 5)}" stroke="${d.ink}" stroke-width=".6" transform="rotate(${i * 30})"/>`).join('')}<g class="sh"><line y1="3" y2="${-ss + 2}" stroke="${opt.accent || '#c2452d'}" stroke-width=".9"/><circle r="1.6" fill="url(#${P}m)"/></g></g>`;
    // hands: dauphine with lume
    b += `<g class="hh" filter="url(#${P}sh)"><path d="M0 ${Rd * 0.14}L-4 0L0 ${-Rd * 0.58}L4 0Z" fill="url(#${P}mr)"/><path d="M0 -8L-1.2 -6L0 ${-Rd * 0.5}L1.2 -6Z" fill="#f4f1de" opacity=".9"/></g>`;
    b += `<g class="mh" filter="url(#${P}sh)"><path d="M0 ${Rd * 0.16}L-3.4 0L0 ${-Rd * 0.86}L3.4 0Z" fill="url(#${P}mr)"/><path d="M0 -8L-1 -6L0 ${-Rd * 0.76}L1 -6Z" fill="#f4f1de" opacity=".9"/></g>`;
    b += `<circle r="4" fill="url(#${P}m)"/><circle r="1.4" fill="${m.edge}"/>`;
    // crystal reflection
    b += `<circle r="${Rd}" fill="url(#${P}glass)" pointer-events="none"/><path d="M${-Rd * 0.72} ${-Rd * 0.45}A${Rd} ${Rd} 0 0 1 ${Rd * 0.2} ${-Rd * 0.85}" stroke="#fff" stroke-opacity=".22" stroke-width="5" fill="none" stroke-linecap="round"/>`;
    return { defs, body: b, R };
  }
  /** Exhibition caseback; movement parts carry classes bal (balance), rot (rotor), esc (escape wheel). */
  function back(c, P = 'b', engraving = '') {
    const R = c.size === 41 ? 80 : 76, m = METALS[c.case];
    let defs = metalGrad(`${P}m`, c.case) + metalGrad(`${P}mr`, c.case, 1, 0, 0, 1)
      + `<pattern id="${P}cg" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)"><rect width="9" height="9" fill="#d2ccbd"/><rect width="9" height="4.5" fill="#ece8dd"/></pattern>`
      + `<radialGradient id="${P}sap" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".25"/><stop offset=".5" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#9fb4ff" stop-opacity=".08"/></radialGradient>`
      + `<linearGradient id="${P}lea" x1="0" x2="1"><stop offset="0" stop-color="#3e2415"/><stop offset=".5" stop-color="#5a3520"/><stop offset="1" stop-color="#3a2213"/></linearGradient>`
      + `<pattern id="${P}mesh" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="${m.stops[2]}"/><path d="M0 4L4 0" stroke="${m.stops[0]}" stroke-width="1.2" opacity=".8"/><path d="M0 0L4 4" stroke="${m.stops[4]}" stroke-width=".6" opacity=".6"/></pattern>`
      + `<linearGradient id="${P}rot" x1="0" x2="1"><stop offset="0" stop-color="#b9b3a3"/><stop offset=".5" stop-color="#efe9da"/><stop offset="1" stop-color="#a59f8f"/></linearGradient>`;
    let b = strap(P, c, R);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy]) => (b += `<path d="M${sx * R * 0.42} ${sy * R * 0.75}L${sx * R * 0.46} ${sy * (R + 14)}L${sx * R * 0.3} ${sy * (R + 14)}L${sx * R * 0.22} ${sy * R * 0.85}Z" fill="url(#${P}m)" stroke="${m.edge}" stroke-width=".5"/>`));
    b += `<circle r="${R + 2}" fill="${m.edge}" opacity=".5"/><circle r="${R}" fill="url(#${P}m)"/><circle r="${R - 6}" fill="url(#${P}mr)"/>`;
    const Rw = R - 20;
    // engraving ring text
    b += `<path id="${P}ring" d="M0 ${R - 13}A${R - 13} ${R - 13} 0 1 1 0.01 ${R - 13}" fill="none"/><text style="font:400 6.4px 'Bodoni 72 Smallcaps','Bodoni 72',serif;letter-spacing:.22em;fill:${m.edge};opacity:.85"><textPath href="#${P}ring" startOffset="50%" text-anchor="middle" class="eng" ${engraving ? 'data-i18n-ignore' : ''}>${(engraving || 'SAPPHIRE · WATER RESISTANT 100 M · CAL. M-21 · Nº 0482').toUpperCase()}</textPath></text>`;
    // movement plate with Geneva stripes
    b += `<circle r="${Rw}" fill="url(#${P}cg)"/><circle r="${Rw}" fill="none" stroke="#8a8474" stroke-width="1"/>`;
    // gear train: gilt wheels with crossings, partly under the bridges
    const wheel = (x, y, r, sp, teeth) => { let g = `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="${r}" fill="none" stroke="#c9a25b" stroke-width="${Math.max(1.2, r * 0.12)}"/>`; for (let i = 0; i < sp; i++) g += `<line x1="0" y1="0" x2="0" y2="${-r}" stroke="#c9a25b" stroke-width="${Math.max(1, r * 0.1)}" transform="rotate(${i * 360 / sp})"/>`; g += `<circle r="${r + 1.2}" fill="none" stroke="#a8823f" stroke-width="1" stroke-dasharray="${(Math.PI * 2 * (r + 1.2) / teeth / 2).toFixed(2)}"/><circle r="${Math.max(1.6, r * 0.18)}" fill="#d3b26a"/></g>`; return g; };
    b += wheel(Rw * 0.05, -Rw * 0.05, Rw * 0.3, 4, 64) + wheel(Rw * 0.42, Rw * 0.1, Rw * 0.2, 4, 48) + wheel(Rw * 0.4, Rw * 0.48, Rw * 0.13, 3, 36) + wheel(-Rw * 0.18, Rw * 0.18, Rw * 0.11, 3, 30);
    // bridges outlines + screws
    b += `<path d="M${-Rw * 0.9} ${-Rw * 0.1}Q${-Rw * 0.3} ${-Rw * 0.6} ${Rw * 0.5} ${-Rw * 0.55}L${Rw * 0.62} ${-Rw * 0.2}Q${0} ${-Rw * 0.05} ${-Rw * 0.8} ${Rw * 0.25}Z" fill="none" stroke="#8a8474" stroke-width=".8"/>`;
    [[-Rw * 0.62, -Rw * 0.12], [Rw * 0.45, -Rw * 0.42], [-Rw * 0.2, Rw * 0.55], [Rw * 0.55, Rw * 0.35]].forEach(([x, y]) => (b += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="3" fill="#2b3a8a"/><line x1="-2.4" x2="2.4" stroke="#0c1440" stroke-width=".8"/></g>`));
    // jewels
    [[-Rw * 0.35, -Rw * 0.3], [Rw * 0.1, -Rw * 0.38], [Rw * 0.3, Rw * 0.08], [-Rw * 0.1, Rw * 0.25], [0, 0]].forEach(([x, y]) => (b += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="3.2" fill="#d3b26a"/><circle r="1.8" fill="#b0121f"/><circle r=".6" cx="-.5" cy="-.5" fill="#ff8a8a"/></g>`));
    // escape wheel
    const ex = Rw * 0.18, ey = Rw * 0.45; b += `<g transform="translate(${ex.toFixed(1)} ${ey.toFixed(1)})"><g class="esc">${[...Array(15)].map((_, i) => `<path d="M0 -6.5L1.4 -8.6L-0.2 -6.4Z" fill="#7b7466" transform="rotate(${i * 24})"/>`).join('')}<circle r="6.6" fill="none" stroke="#7b7466" stroke-width="1"/><circle r="1.4" fill="#b0121f"/></g></g>`;
    // balance wheel + hairspring
    const bx = -Rw * 0.42, by = Rw * 0.4, br = Rw * 0.26; let spiral = 'M0 0'; for (let t = 0; t < 26; t += 0.3) { const rr = 1.5 + t * (br * 0.65 / 26); spiral += `L${(Math.cos(t) * rr).toFixed(2)} ${(Math.sin(t) * rr).toFixed(2)}`; }
    b += `<g transform="translate(${bx.toFixed(1)} ${by.toFixed(1)})"><path d="${spiral}" fill="none" stroke="#3a5bd6" stroke-width=".45" opacity=".9"/><g class="bal"><circle r="${br}" fill="none" stroke="#c9a25b" stroke-width="3"/>${[0, 120, 240].map((a) => `<line x1="0" y1="0" x2="0" y2="${-br}" stroke="#c9a25b" stroke-width="1.6" transform="rotate(${a})"/>`).join('')}${[30, 90, 150, 210, 270, 330].map((a) => `<circle cx="0" cy="${-br}" r="1.2" fill="#e8d29a" transform="rotate(${a})"/>`).join('')}</g><circle r="2.4" fill="#d3b26a"/><circle r="1.3" fill="#b0121f"/></g>`;
    b += `<path d="M${(bx - br * 0.3).toFixed(1)} ${(by - br * 0.2).toFixed(1)}L${(-Rw * 0.95).toFixed(1)} ${(Rw * 0.05).toFixed(1)}A${Rw} ${Rw} 0 0 0 ${(-Rw * 0.75).toFixed(1)} ${(Rw * 0.62).toFixed(1)}L${(bx + br * 0.2).toFixed(1)} ${(by + br * 0.25).toFixed(1)}Z" fill="url(#${P}cg)" stroke="#8a8474" stroke-width=".8" opacity=".95"/><g transform="translate(${bx.toFixed(1)} ${by.toFixed(1)})"><circle r="3.4" fill="#d3b26a"/><circle r="1.9" fill="#b0121f"/></g><circle cx="${(-Rw * 0.82).toFixed(1)}" cy="${(Rw * 0.33).toFixed(1)}" r="2.6" fill="#2b3a8a"/>`;
    // rotor (half moon) with engraving
    b += `<g class="rot"><path d="M${-Rw + 2} 0A${Rw - 2} ${Rw - 2} 0 0 1 ${Rw - 2} 0L${Rw * 0.2} 0A${Rw * 0.2} ${Rw * 0.2} 0 0 0 ${-Rw * 0.2} 0Z" fill="url(#${P}rot)" opacity=".94"/><path d="M${-Rw * 0.82} -3A${Rw * 0.82} ${Rw * 0.82} 0 0 1 ${Rw * 0.82} -3" fill="none" stroke="#8a8474" stroke-width=".5" stroke-dasharray="1 2"/><text y="${-Rw * 0.52}" text-anchor="middle" style="font:400 6px 'Bodoni 72 Smallcaps','Bodoni 72',serif;letter-spacing:.25em;fill:#5f5a4e">MERIDIAN · 28 JEWELS</text><circle r="${Rw * 0.12}" fill="#d9d4c7" stroke="#8a8474" stroke-width=".6"/></g>`;
    // sapphire
    b += `<circle r="${Rw}" fill="url(#${P}sap)" pointer-events="none"/>`;
    return { defs, body: b, R };
  }
  const svgWatch = (c, P, opt) => { const w = front(c, P, opt); return `<defs>${w.defs}</defs>${w.body}`; };
  const STUDIO = `radial-gradient(130% 90% at 50% 0%,#ffffff 0%,#f4f2ee 45%,#e4e0d9 100%)`;
  const CSS = `
:host{--ink:var(--cm-ink,${INK});--ink2:var(--cm-ink-2,#6b6862);--ink3:var(--cm-ink-3,#a6a29a);--brass:var(--cm-brass,${BRASS});--rule:var(--cm-rule,rgba(20,20,20,.1));--ok:var(--cm-ok,#3d7a53);--err:var(--cm-err,#b23a2a);
  --fd:var(--cm-display,"Bodoni 72","Bodoni 72 OS",Didot,serif);--fs:var(--cm-smallcaps,"Bodoni 72 Smallcaps","Bodoni 72",serif);--fb:var(--cm-text,Seravek,"Gill Sans","Segoe UI",sans-serif);
  color:var(--ink);font:400 13px/1.4 var(--fb);--bw-state-bg:rgba(250,249,246,.94);--bw-state-fg:var(--ink);--bw-focus:var(--brass);--bw-state-font:var(--fb);--bw-state-radius:14px}
.bw-surface{border-radius:16px;padding:16px 18px;display:flex;flex-direction:column;overflow:hidden;background:${STUDIO};box-shadow:0 1px 0 #fff inset,0 0 0 1px rgba(20,20,20,.05),0 30px 50px -36px rgba(60,50,30,.45)}
.hd{display:flex;align-items:baseline;gap:10px;flex:none}
.hd .t{font:400 13px/1 var(--fs);letter-spacing:.2em;text-transform:lowercase}
.hd .sp{flex:1}.hd .m{font:400 12px/1 var(--fb);color:var(--ink2)}
.v{font-family:var(--fd);font-variant-numeric:lining-nums tabular-nums;line-height:1}
.lab{font:400 11px/1.2 var(--fs);letter-spacing:.18em;text-transform:lowercase;color:var(--ink2)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:40px;padding:0 20px;border-radius:20px;font:500 13px/1 var(--fb);letter-spacing:.02em;color:var(--ink);box-shadow:inset 0 0 0 1px rgba(20,20,20,.25);transition:background .2s,color .2s,transform .15s}
.btn:hover{background:var(--ink);color:#fff}.btn:active{transform:scale(.97)}
.btn.pri{background:var(--ink);color:#fff;box-shadow:none}.btn.pri:hover{background:#000}
.btn:disabled{opacity:.4;pointer-events:none}
.sw{display:flex;gap:8px;flex-wrap:wrap}
.sw button{width:30px;height:30px;border-radius:50%;box-shadow:0 0 0 1px rgba(20,20,20,.15),inset 0 1px 2px rgba(255,255,255,.6);transition:box-shadow .2s,transform .2s}
.sw button[aria-pressed=true]{box-shadow:0 0 0 2px #fff,0 0 0 3.5px var(--ink)}
.sw button:hover{transform:scale(1.08)}
.chip{display:inline-flex;height:30px;align-items:center;padding:0 12px;border-radius:15px;font:400 12px var(--fb);box-shadow:inset 0 0 0 1px rgba(20,20,20,.18)}
.chip[aria-pressed=true]{background:var(--ink);color:#fff;box-shadow:none}
`;
  const swatch = (kind, k) => kind === 'case' ? `linear-gradient(135deg,${METALS[k].stops.join(',')})` : kind === 'dial' ? `radial-gradient(circle at 40% 35%,${DIALS[k].c.join(',')})` : k === 'leather' ? 'linear-gradient(90deg,#4a2c1a,#6b4026,#3e2415)' : k === 'mesh' ? 'repeating-linear-gradient(45deg,#cfd1d4 0 2px,#8e9196 2px 4px)' : 'repeating-linear-gradient(0deg,#1c1c1e 0 5px,#0c0c0d 5px 7px)';
  window.ComArt = { INK, BRASS, METALS, DIALS, STRAPS, BASE, price, fmt, front, back, svgWatch, swatch, CSS, STUDIO };
})();


;

/*@meta
{
  "tag": "cm-watch",
  "name": "Watch Configurator",
  "category": "Device control",
  "summary": "The product as the hero: a three-hand automatic drawn in full — case metal, sunburst dial, applied indices, date and small seconds — keeping your real local time with a mechanical 6-beat seconds hand. Choose metal, dial, strap and size and the watch re-renders in place. Turn it over to see the movement through the sapphire caseback: the balance wheel oscillates, the escape wheel ticks, and you can flick the rotor to wind it. Tilt follows the pointer, moving the crystal’s reflection.",
  "preview": [720, 620],
  "props": {
    "config": {"type": "{case:'steel'|'gold'|'dlc', dial:'midnight'|'salmon'|'ivory'|'forest'|'onyx', strap:'leather'|'mesh'|'rubber', size:39|41, engraving}", "desc": "Configuration"},
    "side": {"type": "'front'|'back'", "desc": "Side shown"}
  },
  "events": {"configchange": "{case?|dial?|strap?|size?}", "flip": "{side}"},
  "states": ["loading", "error", "disabled"],
  "usage": "<cm-watch></cm-watch>"
}
@meta*/
(function () {
  const A = window.ComArt;
  class Watch extends BW.Widget {
    static tag = 'cm-watch';
    static defaults = { config: { case: 'steel', dial: 'midnight', strap: 'leather', size: 39, engraving: '' }, side: 'front' };
    static styles = A.CSS + `
.bw-surface{padding:0;display:grid;grid-template-columns:minmax(0,1.5fr) minmax(220px,1fr)}
.stage{position:relative;min-height:0;perspective:1200px;overflow:hidden}
.stage::after{content:"";position:absolute;left:18%;right:18%;bottom:5%;height:7%;border-radius:50%;background:radial-gradient(closest-side,rgba(40,30,15,.32),transparent);pointer-events:none}
.card{position:absolute;inset:4% 6% 9%;transform-style:preserve-3d;transition:transform .9s cubic-bezier(.3,.7,.2,1)}
.card.back{transform:rotateY(180deg)}
.face{position:absolute;inset:0;backface-visibility:hidden}
.face svg{width:100%;height:100%;overflow:visible}
.face.bk{transform:rotateY(180deg)}
.tilt{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .25s ease-out}
.fl{position:absolute;left:16px;bottom:14px;display:flex;gap:8px}
.side{padding:22px 22px 18px;display:flex;flex-direction:column;gap:14px;border-left:1px solid var(--rule);background:rgba(255,255,255,.45);min-width:0}
.side h2{margin:0;font:400 32px/1 var(--fd)}.side h2 small{display:block;font:italic 400 14px/1.4 var(--fd);color:var(--ink2);margin-top:4px}
.grp{display:flex;flex-direction:column;gap:8px}
.grp .lab b{font:400 13px var(--fb);letter-spacing:0;text-transform:none;color:var(--ink);margin-left:6px}
.sizes{display:flex;gap:8px}
.lv{margin-top:auto;font:400 11.5px/1.4 var(--fb);color:var(--ink2)}
.lv i{display:inline-block;width:7px;height:7px;border-radius:50%;background:#3d7a53;margin-right:6px;box-shadow:0 0 0 3px rgba(61,122,83,.18)}
`;
    build() {
      this.surface.innerHTML = `<div class="stage"><div class="tilt"><div class="card"><div class="face fr"><svg viewBox="-120 -175 240 350" role="img"></svg></div><div class="face bk"><svg viewBox="-120 -175 240 350" role="img"></svg></div></div></div>
        <div class="fl"><button class="chip sd" data-s="front">Dial</button><button class="chip sd" data-s="back">Movement</button></div></div>
        <div class="side"><h2>Meridian<small class="sub"></small></h2>
          <div class="grp"><span class="lab">case<b class="cn"></b></span><div class="sw" data-k="case">${Object.keys(A.METALS).map((k) => `<button data-v="${k}" style="background:${A.swatch('case', k)}" aria-label="${A.METALS[k].name}"></button>`).join('')}</div></div>
          <div class="grp"><span class="lab">dial<b class="dn"></b></span><div class="sw" data-k="dial">${Object.keys(A.DIALS).map((k) => `<button data-v="${k}" style="background:${A.swatch('dial', k)}" aria-label="${A.DIALS[k].name} dial"></button>`).join('')}</div></div>
          <div class="grp"><span class="lab">strap<b class="sn"></b></span><div class="sw" data-k="strap">${Object.keys(A.STRAPS).map((k) => `<button data-v="${k}" style="background:${A.swatch('strap', k)}" aria-label="${A.STRAPS[k].name}"></button>`).join('')}</div></div>
          <div class="grp"><span class="lab">size</span><div class="sizes">${[39, 41].map((s) => `<button class="chip sz" data-v="${s}">${s} mm</button>`).join('')}</div></div>
          <div class="lv"><i></i>Showing your local time · <span class="tz"></span></div></div>`;
      this.$$('.sw button').forEach((b) => (b.onclick = () => this.emit('configchange', { [b.parentElement.dataset.k]: b.dataset.v })));
      this.$$('.sz').forEach((b) => (b.onclick = () => this.emit('configchange', { size: +b.dataset.v })));
      this.$$('.sd').forEach((b) => (b.onclick = () => { this.set({ side: b.dataset.s }); this.emit('flip', { side: b.dataset.s }); }));
      const st = this.$('.stage');
      st.addEventListener('pointermove', (e) => { if (this.reducedMotion || this.rotDrag) return; const r = st.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5; this.$('.tilt').style.transform = `rotateY(${x * 14}deg) rotateX(${-y * 10}deg)`; this.$$('.glare').forEach((g) => g.setAttribute('transform', `translate(${x * -30} ${y * -30})`)); });
      st.addEventListener('pointerleave', () => { this.$('.tilt').style.transform = ''; });
      try { this.$('.tz').textContent = Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, ' '); } catch (e) { /* ignore */ }
      this.rot = 0; this.rotV = 0; this.update(['config']);
    }
    update(ch) {
      const p = this.props, c = p.config, key = JSON.stringify(c);
      if (key !== this._key) {
        this._key = key;
        const f = A.front(c, 'f'), b = A.back(c, 'k', c.engraving ? `${c.engraving} · MERIDIAN · CAL. M-21` : '');
        this.$('.fr svg').innerHTML = `<defs>${f.defs}</defs>${f.body.replace('<circle r="' + (f.R - 9) + '" fill="url(#fglass)"', '<circle class="glare" r="' + (f.R - 9) + '" fill="url(#fglass)"')}`;
        this.$('.bk svg').innerHTML = `<defs>${b.defs}</defs>${b.body}`;
        this.$('.fr svg').setAttribute('aria-label', `${A.METALS[c.case].name} ${c.size} millimetre watch, ${A.DIALS[c.dial].name} dial, ${A.STRAPS[c.strap].name}`);
        this.$('.bk svg').setAttribute('aria-label', 'Caseback showing the automatic movement');
        const rot = this.$('.bk .rot'); BW.drag(rot, { start: (e) => { this.rotDrag = { a: this.ang(e), t: performance.now() }; }, move: (e) => { const a = this.ang(e), d = Math.atan2(Math.sin(a - this.rotDrag.a), Math.cos(a - this.rotDrag.a)), now = performance.now(); this.rot += d; this.rotV = d / Math.max(0.008, (now - this.rotDrag.t) / 1000); this.rotDrag = { a, t: now }; }, end: () => { this.rotDrag = null; } }); rot.style.cursor = 'grab';
        this.draw(performance.now() / 1000);
      }
      this.$('.card').classList.toggle('back', p.side === 'back');
      this.$$('.sd').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.s === p.side)));
      this.$$('.sw').forEach((g) => g.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(c[g.dataset.k] === b.dataset.v))));
      this.$$('.sz').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.v === c.size)));
      this.$('.cn').textContent = A.METALS[c.case].name; this.$('.dn').textContent = A.DIALS[c.dial].name; this.$('.sn').textContent = A.STRAPS[c.strap].name;
      this.$('.sub').textContent = `${c.size} mm automatic · ${A.fmt(A.price(c))}`;
    }
    ang(e) { const r = this.$('.bk svg').getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; return Math.atan2(e.clientY - cy, e.clientX - cx); }
    draw(t) {
      const d = new Date(), s = d.getSeconds() + d.getMilliseconds() / 1000, beat = this.reducedMotion ? Math.floor(s) : Math.floor(s * 6) / 6, m = d.getMinutes() + s / 60, h = (d.getHours() % 12) + m / 60;
      const set = (sel, deg) => { const el = this.$(sel); if (el) el.setAttribute('transform', `rotate(${deg.toFixed(2)})`); };
      set('.fr .hh', h * 30); set('.fr .mh', m * 6); set('.fr .sh', beat * 6);
      if (this.props.side === 'back' || this._flipping) {
        set('.bk .bal', this.reducedMotion ? 0 : Math.sin(t * Math.PI * 2 * 3) * 220);
        set('.bk .esc', Math.floor(t * 6) * 12);
        if (!this.rotDrag) { this.rot += this.rotV * (1 / 60); this.rotV *= 0.97; this.rot += Math.sin(t * 0.7) * 0.0015; }
        set('.bk .rot', (this.rot * 180) / Math.PI);
      }
      const dt = this.$('.fr .dt'); if (dt && dt.textContent !== String(d.getDate())) dt.textContent = d.getDate();
    }
    tick(t) { this.draw(t); }
  }
  BW.define(Watch);
})();


;

/*
 * Collection 07 · Smart home — isometric diorama kit & clay material.
 *
 * World units: 1 = 0.5 m. Isometric projection (30°): x runs down-right,
 * y runs down-left, z up. `box()` emits three shaded faces (top/left/right)
 * lit from the upper left; furniture is composed from boxes, prisms and
 * ellipses and depth-sorted with the painter's algorithm.
 */
(function () {
  const C30 = Math.cos(Math.PI / 6), S30 = 0.5;
  const P = {
    ink: '#3d3a36', ink2: '#7b756d', ink3: '#aaa39a', floor: '#ead9c2', floorLine: '#dcc7ab', wall: '#f4eee6', wallL: '#e8dfd2', wallR: '#efe7dc', wallTop: '#fbf8f3',
    sage: '#8fae96', peach: '#f0b58f', lav: '#b7acd9', sky: '#9cc3dc', butter: '#f2d27a', wood: '#c9a27a', woodD: '#a9825c', linen: '#f7f2ea', plant: '#7fa77a', plantD: '#5f8a5b', metal: '#c9ccd0', dark: '#5b5f66',
  };
  /** shade a hex colour by factor (<1 darker) */
  function sh(hex, f) { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v * f))).toString(16).padStart(2, '0')).join(''); }
  function makeIso(scale = 14, ox = 0, oy = 0) {
    const pt = (x, y, z = 0) => [ox + (x - y) * C30 * scale, oy + (x + y) * S30 * scale - z * scale];
    const poly = (pts, fill, extra = '') => `<path d="M${pts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')}Z" fill="${fill}" ${extra}/>`;
    /** box at (x,y,z) size (w along x, d along y, h up). Visible faces: top, front-left (y+d plane), front-right (x+w plane). */
    function box(x, y, z, w, d, h, color, o = {}) {
      const t = [pt(x, y, z + h), pt(x + w, y, z + h), pt(x + w, y + d, z + h), pt(x, y + d, z + h)];
      const l = [pt(x, y + d, z), pt(x + w, y + d, z), pt(x + w, y + d, z + h), pt(x, y + d, z + h)];
      const r = [pt(x + w, y, z), pt(x + w, y + d, z), pt(x + w, y + d, z + h), pt(x + w, y, z + h)];
      const st = o.stroke ? `stroke="${o.stroke}" stroke-width="${o.sw || 0.6}" stroke-linejoin="round"` : '';
      return `<g ${o.cls ? `class="${o.cls}"` : ''}>${poly(l, o.l || sh(color, 0.86), st)}${poly(r, o.r || sh(color, 0.74), st)}${poly(t, o.t || color, st)}</g>`;
    }
    /** flat quad on the floor plane */
    const floorQuad = (x, y, w, d, fill, z = 0, extra = '') => poly([pt(x, y, z), pt(x + w, y, z), pt(x + w, y + d, z), pt(x, y + d, z)], fill, extra);
    /** wall segment along x (on plane y) or along y (on plane x) */
    const wallX = (x, y, w, h, fill, z = 0) => poly([pt(x, y, z), pt(x + w, y, z), pt(x + w, y, z + h), pt(x, y, z + h)], fill);
    const wallY = (x, y, d, h, fill, z = 0) => poly([pt(x, y, z), pt(x, y + d, z), pt(x, y + d, z + h), pt(x, y, z + h)], fill);
    /** iso ellipse (circle lying on a horizontal plane) */
    function disc(cx, cy, z, r, fill, extra = '') { const [x, y] = pt(cx, cy, z); return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(r * scale * C30 * 1.414).toFixed(1)}" ry="${(r * scale * S30 * 1.414).toFixed(1)}" fill="${fill}" ${extra}/>`; }
    /** vertical cylinder */
    function cyl(cx, cy, z, r, h, color) {
      const [bx, by] = pt(cx, cy, z), [tx, ty] = pt(cx, cy, z + h), rx = r * scale * C30 * 1.414, ry = r * scale * S30 * 1.414;
      return `<path d="M${(bx - rx).toFixed(1)} ${by.toFixed(1)}A${rx.toFixed(1)} ${ry.toFixed(1)} 0 0 0 ${(bx + rx).toFixed(1)} ${by.toFixed(1)}L${(tx + rx).toFixed(1)} ${ty.toFixed(1)}L${(tx - rx).toFixed(1)} ${ty.toFixed(1)}Z" fill="${sh(color, 0.82)}"/>
        <path d="M${(bx).toFixed(1)} ${(by + ry).toFixed(1)}A${rx.toFixed(1)} ${ry.toFixed(1)} 0 0 0 ${(bx + rx).toFixed(1)} ${by.toFixed(1)}L${(tx + rx).toFixed(1)} ${ty.toFixed(1)}A${rx.toFixed(1)} ${ry.toFixed(1)} 0 0 1 ${tx.toFixed(1)} ${(ty + ry).toFixed(1)}Z" fill="${sh(color, 0.7)}"/>
        <ellipse cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="${color}"/>`;
    }
    return { pt, poly, box, floorQuad, wallX, wallY, disc, cyl, scale };
  }

  /* Drawn device glyphs for controls */
  const I = {
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    unlock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 7.7-1.5"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    moon: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>',
    film: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M17 5v14M3 9h4M3 15h4M17 9h4M17 15h4"/>',
    leave: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l4-4-4-4M14 12H4"/>',
    shield: '<path d="M12 3l7 3v5c0 5-3.2 8.4-7 10-3.8-1.6-7-5-7-10V6z"/>',
    fan: '<circle cx="12" cy="12" r="1.6"/><path d="M12 10.4C12 6 14 4 16 4.6c2 .7 1 4-3 6.4M13.6 12.6c4 .6 5.8 2.8 5 4.6-.8 1.8-4 .6-5.8-3M10.6 13c-2.5 3.4-5 3.8-6 2.2-1-1.6 1.5-4 5.6-4"/>',
    flame: '<path d="M12 21c-4 0-6.5-2.6-6.5-6 0-4 4-6 4-10 3 2 3.5 4.5 3 6.5 1-.6 2-2 2-3.5 2 1.8 4 4.2 4 7 0 3.4-2.5 6-6.5 6z"/>',
    snow: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/>',
    auto: '<path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4"/>',
    door: '<path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M3 21h18"/><circle cx="14.5" cy="12" r="1"/>',
    window: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M12 3v18M4 12h16"/>',
    motion: '<circle cx="12" cy="6" r="2"/><path d="M9 21l2-6 3 2v4M8 12l3-3 3 3 3 1"/>',
    cam: '<rect x="3" y="7" width="13" height="10" rx="2"/><path d="M16 11l5-3v8l-5-3"/>',
    play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    home: '<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z"/>',
  };
  const icon = (k, s = 18, sw = 1.7) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k] || ''}</svg>`;
  /** colour temperature (K) → sRGB hex (Tanner Helland approximation) */
  function kelvin(k) {
    const t = k / 100; let r, g, b;
    r = t <= 66 ? 255 : 329.7 * Math.pow(t - 60, -0.1332);
    g = t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * Math.pow(t - 60, -0.0755);
    b = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
    return '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  }

  const CSS = `
:host{--ink:var(--hm-ink,${P.ink});--ink2:var(--hm-ink-2,${P.ink2});--ink3:var(--hm-ink-3,${P.ink3});--tile:var(--hm-tile,#fbf8f3);--tile2:var(--hm-tile-2,#f3ede4);--line:var(--hm-line,rgba(90,70,50,.1));
  --sage:var(--hm-sage,${P.sage});--peach:var(--hm-peach,${P.peach});--lav:var(--hm-lav,${P.lav});--sky:var(--hm-sky,${P.sky});--butter:var(--hm-butter,${P.butter});--warn:var(--hm-warn,#e0745a);
  --f:var(--hm-font,Optima,"Candara","Segoe UI",system-ui,sans-serif);--r:var(--hm-radius,30px);
  color:var(--ink);font:400 13px/1.35 var(--f);--bw-state-bg:color-mix(in srgb,var(--tile) 88%,transparent);--bw-state-fg:var(--ink);--bw-focus:var(--sage);--bw-state-font:var(--f)}
.bw-surface{border-radius:var(--r);padding:18px 20px;display:flex;flex-direction:column;overflow:hidden;background:linear-gradient(165deg,var(--tile),var(--tile2));
  box-shadow:inset 0 2px 0 rgba(255,255,255,.9),inset 0 -3px 6px rgba(120,95,70,.05),0 1px 2px rgba(120,95,70,.08),0 26px 40px -26px rgba(120,90,60,.45)}
.hd{display:flex;align-items:center;gap:8px;flex:none}
.hd .t{font:600 14px/1 var(--f);letter-spacing:.01em}
.hd .sp{flex:1}
.hd .m{font:400 12px/1 var(--f);color:var(--ink3)}
.num{font-family:var(--f);font-variant-numeric:tabular-nums lining-nums;letter-spacing:-.01em}
.u{font-size:.42em;color:var(--ink3);margin-left:.12em}
.chip{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 14px;border-radius:17px;font:600 12.5px/1 var(--f);color:var(--ink);background:#fff;box-shadow:0 0 0 1px var(--line),0 3px 8px -4px rgba(120,90,60,.35);transition:transform .2s cubic-bezier(.3,1.5,.5,1),background .25s,color .25s,box-shadow .25s}
.chip:hover{transform:translateY(-1px)}
.chip:active{transform:scale(.97)}
.chip[aria-pressed=true]{background:var(--ink);color:#fff;box-shadow:0 6px 14px -6px rgba(61,58,54,.6)}
.tog{position:relative;width:46px;height:28px;border-radius:14px;background:#e6ddd1;box-shadow:inset 0 1px 3px rgba(90,70,50,.2);transition:background .25s;flex:none}
.tog::after{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 2px 4px rgba(90,70,50,.3);transition:transform .3s cubic-bezier(.3,1.5,.5,1)}
.tog[aria-checked=true]{background:var(--sage)}
.tog[aria-checked=true]::after{transform:translateX(18px)}
`;
  window.HomeArt = { P, sh, makeIso, icon, kelvin, CSS };
})();


;

/*@meta
{
  "tag": "hm-home",
  "name": "Home Diorama",
  "category": "Spatial & maps",
  "summary": "The flat as an isometric clay miniature with the walls cut away: furniture in every room, lights that pool on the floor in their own colour temperature and brightness, curtains that draw across the windows, the robot vacuum crossing the living room in real time, a radiator that shimmers when heating, the purifier’s ring glowing by speed and the front-door lock LED. After dark the whole model dims and only lit rooms glow. Tap a room to select it; double-tap to switch its light.",
  "preview": [720, 620],
  "props": {
    "rooms": {"type": "Record<key,{name, light:{on,bri,k}, curtain:0–1|null}>", "desc": "living, kitchen, bedroom, bath"},
    "selected": {"type": "string", "desc": "Selected room key"},
    "night": {"type": "number", "desc": "Darkness 0 (day) … 1 (night)"},
    "vacuum": {"type": "{x, y, state}", "desc": "Robot position in plan units (1 = 0.5 m)"},
    "locked": {"type": "boolean", "desc": "Front-door lock"},
    "hvac": {"type": "'heating'|'cooling'|'idle'", "desc": "Climate activity"},
    "purifier": {"type": "number", "desc": "Purifier speed 0–3"}
  },
  "events": {"roomselect": "{room}", "lighttoggle": "{room, on}"},
  "states": ["loading", "error", "disconnected"],
  "usage": "<hm-home></hm-home>\n<script>home.set({ rooms, selected:'living', night:.2 })<\/script>"
}
@meta*/
(function () {
  const H = window.HomeArt, P = H.P;
  const W = 20, D = 16, WALL = 6, PART = 2.1;
  class Home extends BW.Widget {
    static tag = 'hm-home';
    static defaults = { rooms: {}, selected: 'living', night: 0, vacuum: { x: 1.2, y: 15.4, state: 'docked' }, locked: true, hvac: 'idle', purifier: 2, scene: null };
    static styles = H.CSS + `
.stage{flex:1;min-height:0;position:relative;margin:4px -10px -6px}
.stage svg{position:absolute;inset:0;width:100%;height:100%}
.hit{fill:transparent;cursor:pointer}
.hit:focus{outline:none}
.tag{pointer-events:none;transition:opacity .3s}
.dyn{transition:opacity .6s}
.foot{display:flex;gap:6px;flex-wrap:wrap}
.foot .chip{height:30px;font-size:12px;padding:0 11px}
.foot .chip i{width:8px;height:8px;border-radius:50%;background:#d8cfc3;transition:background .3s,box-shadow .3s}
.foot .chip.lit i{background:var(--c,#f2d27a);box-shadow:0 0 6px var(--c,#f2d27a)}
`;
    build() {
      this.surface.innerHTML = `<div class="hd"><span class="t">Home</span><span class="sp"></span><span class="m st"></span></div><div class="stage"><svg role="img"></svg></div><div class="foot"></div>`;
      const s = 16, iso = (this.iso = H.makeIso(s, D * 0.866 * s + 20, WALL * s + 18));
      this.vb = [0, 0, (W + D) * 0.866 * s + 40, (W + D) * 0.5 * s + WALL * s + 40];
      const svg = this.$('svg'); svg.setAttribute('viewBox', this.vb.join(' '));
      svg.innerHTML = `<defs><filter id="hb" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter><filter id="hb2"><feGaussianBlur stdDeviation="2"/></filter></defs>
        <g class="base"></g><g class="night dyn"></g><g class="glows"></g><g class="furn"></g><g class="over"></g><g class="hits"></g><g class="tags"></g>`;
      this.drawBase();
      this.drawHits();
      this.update(Object.keys(this.props));
    }
    drawBase() {
      const { box, floorQuad, wallX, wallY, pt, poly } = this.iso;
      let g = '';
      // ground shadow & plinth slab
      g += poly([pt(-0.8, -0.8, -0.8), pt(W + 0.8, -0.8, -0.8), pt(W + 0.8, D + 0.8, -0.8), pt(-0.8, D + 0.8, -0.8)], '#d9c8b2');
      g += box(-0.6, -0.6, -0.8, W + 1.2, D + 1.2, 0.8, '#efe5d7', { l: '#e1d3c0', r: '#d6c6b0' });
      // floors: oak planks (living, bedroom), tiles (kitchen, bath)
      g += floorQuad(0, 0, W, D, P.floor);
      for (let y = 7.5; y < D; y += 1) g += `<path d="M${pt(0, y).join(' ')}L${pt(W, y).join(' ')}" stroke="${P.floorLine}" stroke-width=".6"/>`;
      for (let y = 0.5; y < 7; y += 1) g += `<path d="M${pt(0, y).join(' ')}L${pt(8, y).join(' ')}" stroke="${P.floorLine}" stroke-width=".6"/>`;
      g += floorQuad(8, 0, 5, 7, '#e3e8ea'); g += floorQuad(13, 0, 7, 7, '#efe6da');
      for (let i = 9; i < 13; i++) g += `<path d="M${pt(i, 0).join(' ')}L${pt(i, 7).join(' ')}" stroke="#d3dadd" stroke-width=".6"/>`;
      for (let j = 1; j < 7; j++) g += `<path d="M${pt(8, j).join(' ')}L${pt(13, j).join(' ')}" stroke="#d3dadd" stroke-width=".6"/>`;
      for (let i = 14; i < 20; i++) g += `<path d="M${pt(i, 0).join(' ')}L${pt(i, 7).join(' ')}" stroke="#e2d6c6" stroke-width=".6"/>`;
      for (let j = 1; j < 7; j++) g += `<path d="M${pt(13, j).join(' ')}L${pt(20, j).join(' ')}" stroke="#e2d6c6" stroke-width=".6"/>`;
      // back walls with skirting and windows
      g += wallX(0, 0, W, WALL, P.wallR); g += wallY(0, 0, D, WALL, P.wallL);
      g += wallX(0, 0, W, 0.25, '#e2d8ca'); g += wallY(0, 0, D, 0.25, '#d9cfc1');
      g += box(-0.3, -0.3, WALL, W + 0.3, 0.3, 0.25, P.wallTop); g += box(-0.3, 0, WALL, 0.3, D, 0.25, P.wallTop);
      const win = (x0, x1, z0, z1, alongY) => alongY ? `${wallY(0.02, x0, x1 - x0, z1 - z0, '#cfe2ec', z0)}<path d="M${pt(0.03, (x0 + x1) / 2, z0).join(' ')}L${pt(0.03, (x0 + x1) / 2, z1).join(' ')}M${pt(0.03, x0, (z0 + z1) / 2).join(' ')}L${pt(0.03, x1, (z0 + z1) / 2).join(' ')}" stroke="#fff" stroke-width="1.6"/>` :
        `${wallX(x0, 0.02, x1 - x0, z1 - z0, '#cfe2ec', z0)}<path d="M${pt((x0 + x1) / 2, 0.03, z0).join(' ')}L${pt((x0 + x1) / 2, 0.03, z1).join(' ')}M${pt(x0, 0.03, (z0 + z1) / 2).join(' ')}L${pt(x1, 0.03, (z0 + z1) / 2).join(' ')}" stroke="#fff" stroke-width="1.6"/>`;
      g += `<g class="sky">${win(2, 6, 2, 4.8)}${win(15, 18.5, 2.6, 4.8)}${win(9.5, 14.5, 1.8, 4.8, true)}</g>`;
      // wall art & thermostat
      g += wallX(9, 0.03, 3, 1.6, '#f6d8c3', 3); g += wallY(0.03, 16 - 0.6 - 0.4, 0.6, 0.8, '#fff', 3.2);
      this.$('.base').innerHTML = g;
    }
    furniture() {
      const p = this.props, { box, floorQuad, cyl, disc, pt, poly, wallX } = this.iso, R = p.rooms;
      const items = []; // [depthKey, svg]
      const add = (k, svg) => items.push([k, svg]);
      // partitions (cut at PART)
      const part = (x, y, w, d, h = PART) => add(x + w + y + d - 0.2, box(x, y, 0, w, d, h, P.wall, { t: '#fff', l: '#efe8de', r: '#e6ddd0' }));
      part(8, 0, 0.3, 7); part(13, 0, 0.3, 7);
      part(0, 7, 3, 0.3); part(5, 7, 4.5, 0.3); part(11, 7, 4, 0.3); part(17.5, 7, 2.5, 0.3);
      // front-right cut wall with door opening and the front door
      add(W + 7, box(W, 7, 0, 0.3, 5, 1.0, P.wall, { t: '#fff' })); add(W + 15.5, box(W, 14, 0, 0.3, 2, 1.0, P.wall, { t: '#fff' }));
      add(W + 13, `<g>${box(W + 0.05, 12, 0, 0.22, 2, 4.2, '#c99f78', { t: '#e2c19e' })}<circle cx="${pt(W + 0.3, 12.5, 2.1)[0]}" cy="${pt(W + 0.3, 12.5, 2.1)[1]}" r="2.6" fill="${p.locked ? '#7fb08a' : '#e0745a'}" class="lockled"/></g>`);
      // bedroom
      add(3.5, floorQuad(1.6, 1.8, 4.6, 4.8, '#e7e0f0'));
      add(3, box(1, 0.5, 0, 4, 0.4, 2.4, P.wood));
      add(5.5, box(1, 0.9, 0, 4, 4.6, 0.8, '#f3eee6'));
      add(6.0, box(1.05, 2.6, 0.8, 3.9, 2.9, 0.25, P.lav));
      add(4.2, box(1.4, 1.1, 0.8, 1.5, 1.1, 0.4, P.linen) + box(3.1, 1.1, 0.8, 1.5, 1.1, 0.4, P.linen));
      add(6.2, box(5.4, 0.7, 0, 1.2, 1.2, 1.1, P.wood) + cyl(6, 1.3, 1.1, 0.25, 0.7, '#e9dccb') + cyl(6, 1.3, 1.8, 0.5, 0.5, R.bedroom && R.bedroom.light.on ? '#ffe7b8' : '#f2ead9'));
      // bath
      add(11, box(8.5, 0.5, 0, 4.2, 2.3, 1.1, '#f7f7f5') + floorQuad(8.8, 0.8, 3.6, 1.7, '#bcdcea', 1.0));
      add(16.5, box(11.3, 4.3, 0, 1.5, 2.3, 1.6, '#f0efeb', { t: '#e2ded6' }) + disc(12.05, 5.45, 1.62, 0.45, '#d6e6ec'));
      add(14, cyl(9.4, 5.8, 0, 0.5, 1.4, '#f7f7f5'));
      // kitchen
      add(17.5, box(13.4, 0.4, 0, 6.5, 1.6, 1.8, '#f3eee6', { t: '#cfc6ba' }) + disc(15.2, 1.2, 1.82, 0.5, '#bfc5c9') + disc(17.4, 0.9, 1.82, 0.3, '#5b5f66') + disc(18.2, 0.9, 1.82, 0.3, '#5b5f66') + disc(17.4, 1.6, 1.82, 0.3, '#5b5f66'));
      add(23, box(18.2, 2.2, 0, 1.7, 1.6, 4.4, '#e9eef2', { t: '#f6f8fa' }) + `<path d="M${pt(18.2, 3.82, 2.6).join(' ')}L${pt(18.2, 3.82, 3.6).join(' ')}" stroke="#aab2b9" stroke-width="2" stroke-linecap="round"/>`);
      add(20.3, cyl(15.6, 4.6, 0, 1.15, 1.5, P.wood) + cyl(15.6, 4.6, 0, 0.18, 1.45, P.woodD));
      add(19.2, box(14, 5.3, 0, 0.9, 0.9, 0.9, P.peach) + box(14, 5.3, 0.9, 0.9, 0.2, 1.1, P.peach));
      add(22.4, box(16.6, 5.6, 0, 0.9, 0.9, 0.9, P.peach) + box(16.6, 6.3, 0.9, 0.9, 0.2, 1.1, P.peach));
      // living
      add(17, floorQuad(2.4, 8.6, 8.2, 5.2, '#ecd2c0') + floorQuad(2.9, 9.1, 7.2, 4.2, '#f2dccc'));
      add(17, box(3, 7.3, 0, 4, 1, 1.2, P.woodD, { t: P.wood }) + box(3.6, 7.45, 1.2, 2.8, 0.2, 1.5, '#3b3e44', { t: '#2c2f34' }));
      add(27, box(14, 7.3, 0, 5, 1.2, 1.4, '#f1e8dc', { t: '#e3d6c4' }) + cyl(15, 7.9, 1.4, 0.3, 0.5, P.sage) + cyl(18, 7.9, 1.4, 0.45, 0.25, '#f2d27a'));
      add(19.8, box(3.5, 9.6, 0, 3, 1.6, 0.8, P.wood) + box(3.6, 9.7, 0.8, 2.8, 1.4, 0.08, '#e2c19e'));
      add(22.2, box(2, 12, 0, 6, 2.6, 0.9, P.sage) + box(2, 14, 0.9, 6, 0.6, 1.1, P.sage) + box(1.6, 12, 0, 0.5, 2.6, 1.4, '#86a58d') + box(8, 12, 0, 0.5, 2.6, 1.4, '#86a58d') + box(2.3, 12.2, 0.9, 2.7, 1.8, 0.3, '#a6c0ab') + box(5.1, 12.2, 0.9, 2.7, 1.8, 0.3, '#a6c0ab') + box(2.6, 13.5, 1.15, 1.2, 0.5, 1, P.butter));
      add(23, cyl(9, 14.5, 0, 0.35, 0.15, '#7b756d') + cyl(9, 14.5, 0.15, 0.06, 3.8, '#7b756d') + cyl(9, 14.5, 3.9, 0.6, 0.7, R.living && R.living.light.on ? '#ffe7b8' : '#efe6d6'));
      add(8.5, cyl(0.9, 8, 0, 0.5, 1, '#e8d8c6') + `<g>${[...Array(7)].map((_, i) => { const a = i * 0.9, [x, y] = pt(0.9 + Math.cos(a) * 0.45, 8 + Math.sin(a) * 0.45, 1.6 + (i % 3) * 0.4); return `<ellipse cx="${x}" cy="${y}" rx="${7 + (i % 2) * 2}" ry="4" transform="rotate(${-30 + i * 20} ${x} ${y})" fill="${i % 2 ? P.plant : P.plantD}"/>`; }).join('')}</g>`);
      // radiator under the living window (shimmers when heating)
      add(10, box(0.05, 10, 0.3, 0.35, 4, 1.4, '#f6f2ec', { t: '#fff' }));
      // purifier
      add(33.2, cyl(19, 15, 0, 0.6, 2.4, '#f4f1ec') + `<ellipse class="pring" cx="${pt(19, 15, 2.4)[0]}" cy="${pt(19, 15, 2.4)[1]}" rx="9" ry="4.6" fill="none" stroke="#9cc3dc" stroke-width="2.4"/>`);
      // vacuum dock
      add(16.4, box(0.5, 15.6, 0, 1.4, 0.4, 0.5, '#e6e1d9'));
      // pendant lights
      const pend = (x, y, room) => { const on = R[room] && R[room].light.on, [cx, cy] = pt(x, y, WALL - 0.2), [bx, by] = pt(x, y, 4.1); return `<path d="M${cx} ${cy}L${bx} ${by}" stroke="#9a948b" stroke-width=".8"/>` + cyl(x, y, 3.6, 0.55, 0.5, on ? H.kelvin(R[room].light.k) : '#ece3d6'); };
      add(30, pend(10.5, 11.5, 'living')); add(30, pend(16.6, 3.6, 'kitchen')); add(30, pend(10.6, 3.2, 'bath'));
      // vacuum (dynamic)
      const v = p.vacuum; add(v.x + v.y, `<g class="vac">${disc(v.x, v.y, 0, 0.55, 'rgba(60,40,20,.18)', 'filter="url(#hb2)"')}${cyl(v.x, v.y, 0.02, 0.48, 0.22, '#f7f5f1')}${disc(v.x, v.y, 0.25, 0.18, v.state === 'cleaning' ? '#7fb08a' : '#c9c1b6')}</g>`);
      items.sort((a, b) => a[0] - b[0]);
      return items.map((i) => i[1]).join('');
    }
    drawHits() {
      const { poly, pt } = this.iso;
      const areas = { bedroom: [0, 0, 8, 7], bath: [8, 0, 5, 7], kitchen: [13, 0, 7, 7], living: [0, 7, 20, 9] };
      this.areas = areas;
      this.$('.hits').innerHTML = Object.entries(areas).map(([k, [x, y, w, d]]) => poly([pt(x, y), pt(x + w, y), pt(x + w, y + d), pt(x, y + d)], 'transparent', `class="hit" data-r="${k}" tabindex="0" role="button"`)).join('');
      this.$$('.hit').forEach((h) => {
        h.addEventListener('click', () => this.emit('roomselect', { room: h.dataset.r }));
        h.addEventListener('dblclick', () => { const l = this.props.rooms[h.dataset.r]?.light; if (l) this.emit('lighttoggle', { room: h.dataset.r, on: !l.on }); });
        h.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.emit('roomselect', { room: h.dataset.r }); if (e.key === ' ') { e.preventDefault(); const l = this.props.rooms[h.dataset.r]?.light; if (l) this.emit('lighttoggle', { room: h.dataset.r, on: !l.on }); } });
      });
    }
    update(ch) {
      const p = this.props, { poly, pt, floorQuad, wallY, wallX } = this.iso;
      if (!p.rooms.living) return;
      this.$('.furn').innerHTML = this.furniture();
      // curtains
      let cg = '';
      const curtain = (open, x0, x1, z0, z1, alongY) => {
        const span = x1 - x0, wv = span * (1 - open) / 2 + 0.25;
        const folds = (a, b) => { let d = ''; const n = 5; for (let i = 0; i <= n; i++) { const u = a + ((b - a) * i) / n; d += alongY ? `${pt(0.08, u, z1 + 0.3).join(' ')} ` : `${pt(u, 0.08, z1 + 0.3).join(' ')} `; } return d; };
        const panel = (a, b) => alongY ? poly([pt(0.06, a, z0 - 0.4), pt(0.06, b, z0 - 0.4), pt(0.06, b, z1 + 0.3), pt(0.06, a, z1 + 0.3)], '#f2e3d3', 'opacity=".96"') : poly([pt(a, 0.06, z0 - 0.4), pt(b, 0.06, z0 - 0.4), pt(b, 0.06, z1 + 0.3), pt(a, 0.06, z1 + 0.3)], '#efe0f0', 'opacity=".96"');
        let s = panel(x0 - 0.25, x0 + wv) + panel(x1 - wv, x1 + 0.25);
        [x0 - 0.25, x1 - wv].forEach((a) => { for (let i = 1; i < 4; i++) { const u = a + (wv * i) / 4; const [ax, ay] = alongY ? pt(0.07, u, z0 - 0.4) : pt(u, 0.07, z0 - 0.4), [bx, by] = alongY ? pt(0.07, u, z1 + 0.3) : pt(u, 0.07, z1 + 0.3); s += `<path d="M${ax} ${ay}L${bx} ${by}" stroke="rgba(120,90,60,.16)" stroke-width="1.2"/>`; } });
        void folds; return s;
      };
      if (p.rooms.living.curtain != null) cg += curtain(p.rooms.living.curtain, 9.5, 14.5, 1.8, 4.8, true);
      if (p.rooms.bedroom.curtain != null) cg += curtain(p.rooms.bedroom.curtain, 2, 6, 2, 4.8, false);
      // radiator heat shimmer & sunlight patches
      const day = 1 - p.night;
      if (day > 0.2 && p.rooms.living.curtain > 0.1) cg += `<g opacity="${(day * p.rooms.living.curtain * 0.45).toFixed(2)}">${floorQuad(0.2, 9.8, 4.5 * p.rooms.living.curtain + 1, 4.6, '#fff4d6')}</g>`;
      if (day > 0.2 && p.rooms.bedroom.curtain > 0.1) cg += `<g opacity="${(day * p.rooms.bedroom.curtain * 0.4).toFixed(2)}">${floorQuad(2, 0.2, 4, 3 * p.rooms.bedroom.curtain + 0.5, '#fff4d6', 0.05)}</g>`;
      this.$('.over').innerHTML = cg + `<g class="heat" opacity="${p.hvac === 'heating' ? 1 : 0}"></g>`;
      // darkness and light pools
      const n = p.night;
      this.$('.night').innerHTML = poly([pt(-0.6, D + 0.6, -0.8), pt(-0.3, D, WALL + 0.25), pt(-0.3, -0.3, WALL + 0.25), pt(W, -0.3, WALL + 0.25), pt(W + 0.6, -0.6, -0.8), pt(W + 0.6, D + 0.6, -0.8)], '#26324d', `opacity="${(n * 0.55).toFixed(2)}" style="mix-blend-mode:multiply"`);
      let gl = '';
      for (const [k, [x, y, w, d]] of Object.entries(this.areas)) {
        const L = p.rooms[k].light; if (!L.on) continue;
        const c = H.kelvin(L.k), [cx, cy] = pt(x + w / 2, y + d / 2), rr = Math.max(w, d) * 16 * 0.9;
        gl += `<defs><radialGradient id="g${k}" cx="${cx}" cy="${cy}" r="${rr}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${c}" stop-opacity="${(0.25 + 0.55 * L.bri * (0.4 + n)).toFixed(2)}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs>`;
        gl += poly([pt(x, y), pt(x + w, y), pt(x + w, y + d), pt(x, y + d)], `url(#g${k})`, 'style="mix-blend-mode:screen"');
        gl += `<g style="mix-blend-mode:screen">${wallX(x, 0.01, w, WALL * 0.9, `url(#g${k})`)}${x === 0 ? wallY(0.01, y, d, WALL * 0.9, `url(#g${k})`) : ''}</g>`;
      }
      this.$('.glows').innerHTML = gl;
      // selected outline + tags
      const [sx, sy, sw, sd] = this.areas[p.selected] || this.areas.living;
      let tg = poly([pt(sx + 0.15, sy + 0.15), pt(sx + sw - 0.15, sy + 0.15), pt(sx + sw - 0.15, sy + sd - 0.15), pt(sx + 0.15, sy + sd - 0.15)], 'none', 'stroke="#3d3a36" stroke-width="1.6" stroke-dasharray="5 4" opacity=".55"');
      this.$('.tags').innerHTML = tg;
      this.$('.st').textContent = `${Object.values(p.rooms).filter((r) => r.light.on).length} lights on · door ${p.locked ? 'locked' : 'unlocked'}`;
      this.$('.foot').innerHTML = Object.entries(p.rooms).map(([k, r]) => `<button class="chip ${r.light.on ? 'lit' : ''}" data-r="${k}" aria-pressed="${k === p.selected}" style="--c:${H.kelvin(r.light.k)}"><i></i>${r.name}</button>`).join('');
      this.$$('.foot .chip').forEach((b) => (b.onclick = () => this.emit('roomselect', { room: b.dataset.r })));
      this.$('svg').setAttribute('aria-label', `Home model. ${this.$('.st').textContent}. Selected: ${p.rooms[p.selected]?.name}`);
    }
    tick(t) {
      if (this.reducedMotion) return;
      const p = this.props, ring = this.$('.pring');
      if (ring) ring.setAttribute('opacity', p.purifier ? (0.55 + 0.45 * Math.sin(t * (1 + p.purifier))).toFixed(2) : 0.15);
      const heat = this.$('.heat');
      if (heat && p.hvac === 'heating') {
        const { pt } = this.iso; let d = '';
        for (let i = 0; i < 4; i++) { const yy = 10.6 + i * 0.9; let s = ''; for (let z = 0; z <= 2.4; z += 0.3) { const [x, y] = pt(0.45 + Math.sin(z * 3 + t * 2 + i) * 0.12, yy, 1.8 + z); s += `${z ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; } d += `<path d="${s}" fill="none" stroke="#f0b58f" stroke-width="1.2" opacity="${(0.25 + 0.2 * Math.sin(t * 2 + i)).toFixed(2)}" stroke-linecap="round"/>`; }
        heat.innerHTML = d;
      }
    }
  }
  BW.define(Home);
})();


;

/*
 * Collection 12 · Travel — cartographic journal & ephemera kit.
 * Ivory chart paper, navy ink, poster colours; real airport coordinates and
 * time zones; great-circle maths; Code 39 barcode encoder (validated against
 * the published table); procedural passport stamps; aircraft plan-view.
 */
(function () {
  const NAVY = '#1c2a4a', IVORY = '#f3ecdc', VERM = '#d9472b', OCHRE = '#e0a730', TEAL = '#2b7a78';
  const AIRPORTS = {
    LIS: { city: 'Lisbon', lat: 38.7742, lon: -9.1342, tz: 'Europe/Lisbon' }, CPH: { city: 'Copenhagen', lat: 55.6181, lon: 12.6561, tz: 'Europe/Copenhagen' },
    KEF: { city: 'Reykjavík', lat: 63.985, lon: -22.6056, tz: 'Atlantic/Reykjavik' }, RAK: { city: 'Marrakesh', lat: 31.6069, lon: -8.0363, tz: 'Africa/Casablanca' },
    JFK: { city: 'New York', lat: 40.6413, lon: -73.7781, tz: 'America/New_York' }, IST: { city: 'Istanbul', lat: 41.2753, lon: 28.7519, tz: 'Europe/Istanbul' },
    ZRH: { city: 'Zürich', lat: 47.4582, lon: 8.5555, tz: 'Europe/Zurich' }, FNC: { city: 'Funchal', lat: 32.6979, lon: -16.7745, tz: 'Atlantic/Madeira' },
    ATH: { city: 'Athens', lat: 37.9364, lon: 23.9445, tz: 'Europe/Athens' }, HND: { city: 'Tokyo', lat: 35.5494, lon: 139.7798, tz: 'Asia/Tokyo' },
  };
  const R2 = Math.PI / 180;
  /** great-circle distance (km) and interpolation */
  function gcDist(a, b) { const f1 = a.lat * R2, f2 = b.lat * R2, dl = (b.lon - a.lon) * R2, h = Math.sin((f2 - f1) / 2) ** 2 + Math.cos(f1) * Math.cos(f2) * Math.sin(dl / 2) ** 2; return 2 * 6371 * Math.asin(Math.sqrt(h)); }
  function gcPoint(a, b, t) { const f1 = a.lat * R2, l1 = a.lon * R2, f2 = b.lat * R2, l2 = b.lon * R2, d = gcDist(a, b) / 6371; if (d < 1e-9) return { lat: a.lat, lon: a.lon }; const A = Math.sin((1 - t) * d) / Math.sin(d), B = Math.sin(t * d) / Math.sin(d), x = A * Math.cos(f1) * Math.cos(l1) + B * Math.cos(f2) * Math.cos(l2), y = A * Math.cos(f1) * Math.sin(l1) + B * Math.cos(f2) * Math.sin(l2), z = A * Math.sin(f1) + B * Math.sin(f2); return { lat: Math.atan2(z, Math.hypot(x, y)) / R2, lon: Math.atan2(y, x) / R2 }; }
  function bearing(a, b) { const f1 = a.lat * R2, f2 = b.lat * R2, dl = (b.lon - a.lon) * R2; return ((Math.atan2(Math.sin(dl) * Math.cos(f2), Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl)) / R2) + 360) % 360; }
  function tzOffset(tz, at = new Date()) { try { const l = new Date(at.toLocaleString('en-US', { timeZone: tz, hour12: false })), u = new Date(at.toLocaleString('en-US', { timeZone: 'UTC', hour12: false })); return Math.round((l - u) / 60000); } catch (e) { return 0; } }
  /** Code 39: 9 elements per char (5 bars, 4 spaces), 3 wide. Returns module widths incl. start/stop and gaps. */
  const C39 = { '0': '000110100', '1': '100100001', '2': '001100001', '3': '101100000', '4': '000110001', '5': '100110000', '6': '001110000', '7': '000100101', '8': '100100100', '9': '001100100', A: '100001001', B: '001001001', C: '101001000', D: '000011001', E: '100011000', F: '001011000', G: '000001101', H: '100001100', I: '001001100', J: '000011100', K: '100000011', L: '001000011', M: '101000010', N: '000010011', O: '100010010', P: '001010010', Q: '000000111', R: '100000110', S: '001000110', T: '000010110', U: '110000001', V: '011000001', W: '111000000', X: '010010001', Y: '110010000', Z: '011010000', '-': '010000101', '.': '110000100', ' ': '011000100', '*': '010010100' };
  function code39(text, h = 40, narrow = 1.4, ratio = 2.6) {
    const s = `*${text.toUpperCase()}*`; let x = 0, out = '';
    for (const ch of s) { const p = C39[ch]; if (!p) continue; for (let i = 0; i < 9; i++) { const w = p[i] === '1' ? narrow * ratio : narrow; if (i % 2 === 0) out += `<rect x="${x.toFixed(2)}" y="0" width="${w.toFixed(2)}" height="${h}"/>`; x += w; } x += narrow; }
    return { svg: out, width: x - narrow };
  }
  /** Procedural passport stamp. kind 0 circle, 1 rect, 2 octagon, 3 arch-top. */
  function stamp(code, city, date, seed, colour, arrival = true) {
    const r = BW.rng(seed), kind = Math.floor(r() * 4), rot = (r() - 0.5) * 30, id = `sf${seed}`;
    const txt = (y, s, w = 700, sz = 9) => `<text x="0" y="${y}" text-anchor="middle" style="font:${w} ${sz}px 'American Typewriter',Courier,monospace;letter-spacing:.08em" fill="${colour}">${s}</text>`;
    let g = '';
    if (kind === 0) g = `<circle r="42" fill="none" stroke="${colour}" stroke-width="3"/><circle r="35" fill="none" stroke="${colour}" stroke-width="1"/><path id="${id}a" d="M-30 0A30 30 0 0 1 30 0" fill="none"/><text style="font:700 8px 'American Typewriter',Courier,monospace;letter-spacing:.2em" fill="${colour}"><textPath href="#${id}a" startOffset="50%" text-anchor="middle">${city.toUpperCase()}</textPath></text>${txt(6, code, 700, 16)}${txt(20, date, 400, 7.5)}${txt(-14, arrival ? '▲ ENTRY' : '▼ EXIT', 400, 6.5)}`;
    if (kind === 1) g = `<rect x="-50" y="-28" width="100" height="56" rx="4" fill="none" stroke="${colour}" stroke-width="3"/><line x1="-44" x2="44" y1="-10" y2="-10" stroke="${colour}"/>${txt(-15, city.toUpperCase(), 700, 8)}${txt(9, code, 700, 18)}${txt(22, `${arrival ? 'ADMITTED' : 'DEPARTED'} · ${date}`, 400, 6.5)}`;
    if (kind === 2) { const pts = [...Array(8)].map((_, i) => { const a = (i / 8) * BW.TAU + Math.PI / 8; return `${(Math.cos(a) * 44).toFixed(1)},${(Math.sin(a) * 44).toFixed(1)}`; }).join(' '); g = `<polygon points="${pts}" fill="none" stroke="${colour}" stroke-width="2.5"/>${txt(-12, city.toUpperCase(), 700, 7.5)}${txt(8, code, 700, 17)}${txt(22, date, 400, 7)}`; }
    if (kind === 3) g = `<path d="M-46 30V-6A46 40 0 0 1 46 -6V30Z" fill="none" stroke="${colour}" stroke-width="3"/><path d="M-40 24V-5A40 34 0 0 1 40 -5V24Z" fill="none" stroke="${colour}" stroke-width=".8"/>${txt(-14, city.toUpperCase(), 700, 7.5)}${txt(6, code, 700, 16)}${txt(18, date, 400, 7)}`;
    return `<g transform="rotate(${rot.toFixed(1)})" filter="url(#inkf)" opacity=".86">${g}</g>`;
  }
  const INKF = `<filter id="inkf" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7" result="n"/><feColorMatrix in="n" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -2.4 1.7" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter>`;
  /** narrow-body aircraft in plan view, nose to +x, length ~ 2*s */
  const plane = (s = 10, fill = NAVY) => `<path d="M${s} 0c-.3-.8-1.3-1.3-2.6-1.3H${-s * 0.1}L${-s * 0.35} ${-s * 0.95}h${-s * 0.13}L${-s * 0.25} ${-s * 0.12}H${-s * 0.75}L${-s * 0.9} ${-s * 0.4}h${-s * 0.09}l${s * 0.05} ${s * 0.4}l${-s * 0.05} ${s * 0.4}h${s * 0.09}L${-s * 0.75} ${s * 0.12}H${-s * 0.25}L${-s * 0.48} ${s * 0.95}h${s * 0.13}L${-s * 0.1} ${s * 0.13}H${s * 0.74}c1.3 0 2.3-.5 2.6-1.3z" fill="${fill}"/>`;
  const PAPER = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><filter id="f"><feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="3" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .45  0 0 0 0 .36  0 0 0 0 .2  0 0 0 .07 0"/></filter><rect width="200" height="200" filter="url(#f)"/></svg>')}")`;
  const CSS = `
:host{--navy:var(--tr-navy,${NAVY});--ivory:var(--tr-ivory,${IVORY});--verm:var(--tr-vermilion,${VERM});--ochre:var(--tr-ochre,${OCHRE});--teal:var(--tr-teal,${TEAL});--ink2:var(--tr-ink-2,#5a6478);--ink3:var(--tr-ink-3,#97907e);--rule:var(--tr-rule,rgba(28,42,74,.18));
  --fd:var(--tr-display,"Big Caslon","Hoefler Text",Georgia,serif);--fb:var(--tr-text,"Hoefler Text",Georgia,serif);--fm:var(--tr-type,"American Typewriter",Courier,monospace);--fx:var(--tr-flap,"Arial Narrow","Helvetica Neue",Arial,sans-serif);
  color:var(--navy);font:400 13px/1.35 var(--fb);--bw-state-bg:rgba(243,236,220,.94);--bw-state-fg:var(--navy);--bw-focus:var(--verm);--bw-state-font:var(--fb);--bw-state-radius:4px}
.bw-surface{border-radius:4px;padding:14px 16px;display:flex;flex-direction:column;overflow:hidden;background:${PAPER},var(--ivory);box-shadow:0 0 0 1px rgba(28,42,74,.22),0 1px 0 rgba(255,255,255,.6) inset,0 16px 30px -22px rgba(28,42,74,.6)}
.hd{display:flex;align-items:baseline;gap:10px;flex:none;border-bottom:1px solid var(--navy);padding-bottom:6px}
.hd .t{font:400 19px/1 var(--fd);letter-spacing:.01em}
.hd .k{font:400 10.5px/1 var(--fm);letter-spacing:.14em;color:var(--verm);text-transform:uppercase}
.hd .sp{flex:1}.hd .m{font:italic 400 12px/1 var(--fb);color:var(--ink2)}
.v{font-family:var(--fd);font-variant-numeric:lining-nums tabular-nums;line-height:.95}
.lab{font:400 9.5px/1.1 var(--fm);letter-spacing:.14em;text-transform:uppercase;color:var(--ink2)}
.btn{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 12px;border-radius:15px;font:400 11px/1 var(--fm);letter-spacing:.08em;text-transform:uppercase;color:var(--navy);box-shadow:inset 0 0 0 1.2px var(--navy)}
.btn:hover{background:var(--navy);color:var(--ivory)}.btn.pri{background:var(--verm);color:#fff;box-shadow:none}.btn.pri:hover{background:var(--navy)}.btn:disabled{opacity:.4;pointer-events:none}
`;
  window.TravArt = { NAVY, IVORY, VERM, OCHRE, TEAL, AIRPORTS, gcDist, gcPoint, bearing, tzOffset, code39, stamp, INKF, plane, CSS, C39 };
})();


;

/*@meta
{
  "tag": "tr-pass",
  "name": "Boarding Pass",
  "category": "Device control",
  "summary": "A paper boarding pass with a perforated stub and a scannable Code 39 barcode of the booking reference. Gate, seat and group update in place (a gate change is circled in red pencil). Once boarding opens, drag the stub down along the perforation to tear it off — that is the scan at the gate; the stub drops away and the pass is stamped ‘boarded’.",
  "preview": [460, 300],
  "props": {
    "trip": {"type": "{pnr, flight, from, to, dep, gate, seat, group, name, boarded, cls}", "desc": "Booking"},
    "phase": {"type": "string", "desc": "Trip phase"},
    "rel": {"type": "number", "desc": "Minutes relative to departure"}
  },
  "events": {"board": "{}"},
  "states": ["loading", "error", "disabled"],
  "usage": "<tr-pass></tr-pass>"
}
@meta*/
(function () {
  const A = window.TravArt, AP = A.AIRPORTS;
  const hm = (t) => `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(Math.round(t) % 60).padStart(2, '0')}`;
  class Pass extends BW.Widget {
    static tag = 'tr-pass';
    static defaults = { trip: null, phase: 'home', rel: -100 };
    static styles = A.CSS + `
.bw-surface{padding:0;background:transparent;box-shadow:none;overflow:visible}
.tk{flex:1;min-height:0;display:grid;grid-template-columns:1fr 34%;filter:drop-shadow(0 12px 16px rgba(28,42,74,.25))}
.main,.stub{position:relative;background:var(--ivory);padding:12px 14px;display:flex;flex-direction:column;min-width:0}
.main{border-radius:6px 0 0 6px;-webkit-mask:radial-gradient(circle at 100% 0,transparent 9px,#000 9.5px) top/100% 51% no-repeat,radial-gradient(circle at 100% 100%,transparent 9px,#000 9.5px) bottom/100% 51% no-repeat}
.stub{border-radius:0 6px 6px 0;-webkit-mask:radial-gradient(circle at 0 0,transparent 9px,#000 9.5px) top/100% 51% no-repeat,radial-gradient(circle at 0 100%,transparent 9px,#000 9.5px) bottom/100% 51% no-repeat;cursor:grab;touch-action:none;transition:transform .2s}
.stub::before{content:"";position:absolute;left:0;top:12px;bottom:12px;border-left:2px dotted rgba(28,42,74,.35)}
.band{display:flex;justify-content:space-between;align-items:center;margin:-12px -14px 10px;padding:8px 14px;background:var(--navy);color:var(--ivory);font:400 10px/1 var(--fm);letter-spacing:.16em}
.stub .band{margin-left:-14px}
.od{display:flex;align-items:flex-end;justify-content:space-between;gap:8px}
.od .v{font-size:40px;letter-spacing:.02em}.od small{display:block;font:italic 400 11px/1.2 var(--fb);color:var(--ink2)}
.od svg{width:34px;height:16px;flex:none;margin-bottom:14px}
.g{display:grid;grid-template-columns:repeat(4,auto);gap:6px 12px;margin-top:10px;justify-content:space-between}
.g .v{font-size:19px}.g2{margin-top:8px;padding-top:8px;border-top:1px dashed var(--rule)}
.g .chg{position:relative}.g .chg::after{content:"";position:absolute;inset:-6px -8px;border:1.6px solid var(--verm);border-radius:50%;transform:rotate(-6deg)}
.bc{margin-top:auto;display:flex;align-items:flex-end;gap:10px}
.bc svg{height:34px;flex:1;min-width:0}
.bc span{font:400 10px var(--fm);letter-spacing:.2em}
.stub .v{font-size:18px}.stub .r{display:flex;justify-content:space-between;margin-top:6px}
.boarded{position:absolute;right:10%;top:56%;width:46%;pointer-events:none;opacity:0;transform:scale(1.5) rotate(-12deg)}
.boarded.on{animation:bd .45s cubic-bezier(.3,1.4,.5,1) forwards}
@keyframes bd{to{opacity:.9;transform:scale(1) rotate(-8deg)}}
.hint{position:absolute;left:50%;bottom:6px;transform:translateX(-50%);font:400 9.5px var(--fm);letter-spacing:.08em;color:var(--verm);white-space:nowrap}
.nar .od .v{font-size:30px}.nar .g .v{font-size:15px}.nar .g{gap:4px 8px}
.gone .stub{opacity:0;transform:translateY(60px) rotate(8deg);transition:transform .5s cubic-bezier(.5,0,.8,.4),opacity .5s .1s;pointer-events:none}
`;
    build() {
      this.surface.innerHTML = `<div class="tk"><div class="main"><div class="band"><span>BOARDING PASS</span><span class="cl"></span></div>
        <div class="od"><div><span class="v fr"></span><small class="fc"></small></div><svg viewBox="-14 -8 28 16" aria-hidden="true">${A.plane(12)}</svg><div style="text-align:right"><span class="v to"></span><small class="tc"></small></div></div>
        <div class="g"><div><span class="lab">Flight</span><div class="v fl"></div></div><div><span class="lab">Gate</span><div class="v gt"></div></div><div><span class="lab">Boards</span><div class="v bt"></div></div><div><span class="lab">Seat</span><div class="v se"></div></div></div>
        <div class="g g2"><div><span class="lab">Passenger</span><div class="v nm1" style="font-size:15px"></div></div><div><span class="lab">Zone</span><div class="v zn"></div></div><div><span class="lab">Seq</span><div class="v">087</div></div><div><span class="lab">Bags</span><div class="v">1PC</div></div></div>
        <div class="bc"><svg class="code" preserveAspectRatio="none" role="img"></svg><span class="pn"></span></div><svg class="boarded" viewBox="0 0 120 48" aria-hidden="true"></svg></div>
        <div class="stub" role="button" tabindex="0" aria-label="Tear the stub to board"><div class="band"><span>STUB</span><span class="gp"></span></div><div><span class="lab">Passenger</span><div class="v nm" style="font-size:14px"></div></div><div class="r"><div><span class="lab">Flight</span><div class="v fl2"></div></div><div><span class="lab">Seat</span><div class="v se2"></div></div></div><div class="r"><div><span class="lab">Gate</span><div class="v gt2"></div></div><div><span class="lab">Dep</span><div class="v dp2"></div></div></div><span class="hint"></span></div></div>`;
      const stub = this.$('.stub');
      BW.drag(stub, {
        start: () => (this.canBoard() ? {} : false),
        move: (e, dx, dy) => { dy /= this.parentElement.clientWidth/470 || 1; stub.style.transition = 'none'; stub.style.transform = `translateY(${Math.max(0, dy)}px) rotate(${Math.max(0, dy) / 12}deg)`; },
        end: (e, moved) => { const ty = new DOMMatrix(getComputedStyle(stub).transform).m42; stub.style.transition = ''; stub.style.transform = ''; if (e.type !== 'pointercancel' && ty > 52) this.emit('board', {}); },
      });
      stub.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && this.canBoard()) { e.preventDefault(); this.emit('board', {}); } });
      this.update();
    }
    resized(w) { this.surface.classList.toggle('nar', w < 520); }
    canBoard() { const p = this.props; return p.trip && !p.trip.boarded && p.rel >= -40 && p.rel < 0; }
    update() {
      const p = this.props, t = p.trip; if (!t) return;
      const a = AP[t.from], b = AP[t.to];
      this.$('.cl').textContent = t.cls.toUpperCase(); this.$('.fr').textContent = t.from; this.$('.to').textContent = t.to; this.$('.fc').textContent = a.city; this.$('.tc').textContent = b.city;
      this.$('.fl').textContent = t.flight; this.$('.fl2').textContent = t.flight; this.$('.se').textContent = t.seat; this.$('.se2').textContent = t.seat;
      this.$('.gt').textContent = t.gate; this.$('.gt2').textContent = t.gate; this.$('.gt').classList.toggle('chg', t.gate !== 'B14'); this.$('.bt').textContent = hm(t.dep - 40); this.$('.dp2').textContent = hm(t.dep);
      this.$('.nm').textContent = t.name; this.$('.nm1').textContent = t.name; this.$('.zn').textContent = t.group; this.$('.gp').textContent = `GROUP ${t.group}`; this.$('.pn').textContent = t.pnr;
      if (this._code !== t.pnr) { this._code = t.pnr; const c = A.code39(t.pnr, 40); const s = this.$('.code'); s.setAttribute('viewBox', `0 0 ${c.width.toFixed(1)} 40`); s.innerHTML = `<g fill="var(--navy)">${c.svg}</g>`; s.setAttribute('aria-label', `Barcode, booking reference ${t.pnr}`); }
      this.$('.hint').textContent = t.boarded ? '' : this.canBoard() ? '↓ drag the stub to board' : p.rel < -40 ? `boarding opens ${hm(t.dep - 40)}` : '';
      this.$('.tk').classList.toggle('gone', t.boarded);
      const bd = this.$('.boarded'); if (t.boarded && !bd.classList.contains('on')) { bd.innerHTML = window.ProArt ? '' : ''; bd.innerHTML = `<g transform="rotate(-4 60 24)" fill="none" stroke="var(--verm)"><rect x="4" y="6" width="112" height="36" rx="18" stroke-width="2.5"/><text x="60" y="30" text-anchor="middle" fill="var(--verm)" stroke="none" style="font:700 15px var(--fm);letter-spacing:.14em">BOARDED</text></g>`; bd.classList.add('on'); }
      this.$('.stub').setAttribute('aria-disabled', String(!this.canBoard()));
    }
  }
  BW.define(Pass);
})();


;
// Three working objects extracted from the Widgets volume. The preview and viewer share the same instance.
const localizeStudies = (() => {
  const watch = document.querySelector('cm-watch')
  const home = document.querySelector('hm-home')
  const pass = document.querySelector('tr-pass')
  const reduce = matchMedia('(prefers-reduced-motion:reduce)')
  let en = false
  const text = (zh, english) => en ? english : zh
  function style(el, css) {
    const sheet = document.createElement('style')
    sheet.textContent = '.bw-surface{background:none;border:0;box-shadow:none;padding:0;overflow:visible;border-radius:0}.bw-surface::before,.bw-surface::after{display:none}' + css
    el.root.append(sheet)
  }

  style(watch, `
    .bw-surface{display:block}.side,.fl,.stage::after{display:none}
    .stage{height:100%;overflow:visible;cursor:pointer}.card{inset:0}
    .bk svg,.rot{touch-action:none}.rot:active{cursor:grabbing!important}
    .stage:focus-visible{outline:2px solid #ed4b19}
    @media(prefers-reduced-motion:reduce){.card,.tilt{transition:none}}
  `)
  const face = watch.$('.stage')
  face.setAttribute('role','button')
  face.tabIndex = 0
  const dials = [
    ['midnight','深海蓝','steel'], ['salmon','鲑鱼粉','gold'],
    ['ivory','象牙白','steel'], ['forest','松林绿','gold'], ['onyx','曜石黑','dlc']
  ]
  function labelWatch() {
    const back = watch.props.side === 'back'
    face.setAttribute('aria-label',back ? text('翻回表盘','Show dial') : text('翻看机芯','Show movement'))
    document.querySelectorAll('.dial-picks button').forEach((button,i)=>{
      const [dial,label] = dials[i]
      button.setAttribute('aria-label',text(label,ComArt.DIALS[dial].name))
      button.setAttribute('aria-pressed',String(watch.props.config.dial === dial))
    })
  }
  function flip() {
    watch.set({side:watch.props.side === 'front' ? 'back' : 'front'})
    labelWatch()
  }
  let down
  face.addEventListener('pointerdown',e=>{down = [e.clientX,e.clientY]})
  face.addEventListener('click',e=>{
    if (!down || Math.hypot(e.clientX-down[0],e.clientY-down[1]) < 6) flip()
  })
  face.onkeydown = e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();flip()}
  }
  for(const [dial,,metal] of dials) {
    const b=document.createElement('button')
    b.style.setProperty('--dial',ComArt.DIALS[dial].c[1])
    b.onclick=()=>{
      watch.set({config:{...watch.props.config,dial,case:metal},side:'front'})
      finishStrap()
      labelWatch()
    }
    document.querySelector('.dial-picks').append(b)
  }
  // The source watch was cropped by its product card. Show the strap ends here.
  function finishStrap(){
    for(const side of ['fr','bk']){
      const svg=watch.$('.'+side+' svg')
      svg.setAttribute('viewBox','-122 -266 244 532')
      if(svg.querySelector('.clasp'))continue
      // A transparent grip keeps the rotating half-moon reachable on a small touchscreen.
      if(side==='bk')svg.querySelector('.rot').insertAdjacentHTML('beforeend',
        '<circle r="59" fill="transparent" pointer-events="all"/>')
      const id=side==='fr'?'f':'k'
      svg.insertAdjacentHTML('beforeend',`<g class="clasp">
        <path d="M-28.7 231Q-28 248 0 260Q28 248 28.7 231" fill="url(#${id}lea)"/>
        <path d="M-23 231Q-21 244 0 254Q21 244 23 231" stroke="#cab197" fill="none" stroke-dasharray="3 2"/>
        <path d="M-28 -225H28M-28 -216H28" stroke="#301608" stroke-width="8"/>
        <rect x="-32" y="-257" width="64" height="28" rx="6" stroke="#513f34" fill="none" stroke-width="7"/>
        <rect x="-32" y="-257" width="64" height="28" rx="6" stroke="url(#${id}m)" fill="none" stroke-width="5"/>
        <rect x="-3" y="-259" width="6" height="33" rx="3" fill="url(#${id}m)"/>
        <rect x="-31" y="-203" width="62" height="13" rx="3" fill="url(#${id}lea)" stroke="#331907"/>
      </g>`)
    }
  }
  finishStrap()

  style(home,`
    .hd,.foot,.tags{display:none}.stage{margin:0}
    .hit:is(:hover,:focus-visible){fill:#ffdc6926;stroke:#fffc;stroke-width:1.5}
    .glows,.furn,.over{transition:filter .35s} .night,.bloom{pointer-events:none}
  `)
  const rooms = {bedroom:['卧室','Bedroom',2600],bath:['浴室','Bath',4300],
    kitchen:['厨房','Kitchen',3300],living:['客厅','Living room',2400]}
  // Map a second, diffused light layer to the actual pendant positions above the floor.
  const bulbs={bedroom:[3.7,3.9,3],living:[10.5,11.5,3.85],kitchen:[16.6,3.6,3.85],bath:[10.6,3.2,3.85]}
  for(const [room,coords] of Object.entries(bulbs)){
    const [x,y]=home.iso.pt(...coords)
    const c=HomeArt.kelvin(rooms[room][2])
    home.$('defs').insertAdjacentHTML('beforeend',`<radialGradient id="lit-${room}"><stop stop-color="#fff6ba"/><stop offset=".16" stop-color="${c}" stop-opacity=".88"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`)
    home.$('.hits').insertAdjacentHTML('beforebegin',`<circle class="bloom" id="halo-${room}" cx="${x}" cy="${y}" r="67" fill="url(#lit-${room})" pointer-events="none" style="mix-blend-mode:screen;transition:opacity .38s"/>`)
    home.$('.hits').insertAdjacentHTML('beforeend',`<circle cx="${x}" cy="${y}" r="28" fill="transparent" cursor="pointer" aria-hidden="true"/>`)
    home.$('.hits').lastElementChild.addEventListener('click',()=>home.emit('roomselect',{room}))
  }
  const times = [.12,0,.72,1]
  const timesBar = [...document.querySelectorAll('.daylight button')]
  let time=2
  const lit = new Set(['living','kitchen'])
  function renderHome() {
    const data = {}
    for (const [key,[zh,label,k]] of Object.entries(rooms)) {
      const name = text(zh,label)
      data[key] = {name,light:{k,on:lit.has(key),bri:.96},curtain:[.5,.98,.72,.06][time]}
      const hit=home.$('.hit[data-r="'+key+'"]')
      home.$('#halo-'+key).style.opacity=lit.has(key)? .48+.52*times[time] : 0
      hit.setAttribute('aria-label',name)
      hit.setAttribute('aria-pressed',String(lit.has(key)))
    }
    home.set({rooms:data,night:times[time]})
    home.$('.furn').style.filter='brightness('+(1-.50*times[time])+')'
    home.$('.over').style.filter='brightness('+(1-.45*times[time])+')'
    home.$('svg').setAttribute('role','group')
    home.$('svg').setAttribute('aria-label',text('房间灯光','Room lights'))
    timesBar.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===time)))
    home.parentElement.style.setProperty('--dusk',times[time])
  }
  timesBar.forEach((b,i)=>b.onclick=()=>{time=i;renderHome()})
  home.addEventListener('roomselect',({detail:{room}})=>{
    if(lit.has(room))lit.delete(room)
    else lit.add(room)
    renderHome()
  })
  home.addEventListener('lighttoggle',e=>{
    if(e.detail.on)lit.add(e.detail.room)
    else lit.delete(e.detail.room)
    renderHome()
  })
  home.$('.hits').addEventListener('dblclick',e=>e.stopPropagation(),true)

  style(pass,`
    .tk{filter:drop-shadow(1px 3px 2px #34231129) drop-shadow(4px 17px 12px #30231722)}
    .main,.stub{background-color:#fff6dd}
    .hint{font-weight:bold;font-size:11px;bottom:14px;letter-spacing:0}
    .stub:focus-visible{outline:3px solid #df5725;outline-offset:-4px}
    .stub:active{cursor:grabbing}
    .tk.gone .main{transform:translateX(6%);transition:transform .42s ease-out}
    @media(prefers-reduced-motion:reduce){.gone .stub,.tk.gone .main{transition:none}.boarded.on{animation:none;opacity:1;transform:rotate(-8deg)}}
  `)
  const next = document.querySelector('.next-flight')
  const passport = document.querySelector('.passport')
  const ports = ['LIS','RAK','IST','HND','CPH','LIS']
  const colours = ['#d34026','#20656a','#293b79','#b03950','#34704f']
  let leg = 0
  const stub=pass.$('.stub')
  const box=document.querySelector('.paper-ticket')
  new ResizeObserver(([entry])=>{
    if(entry.contentRect.width) pass.style.transform='scale('+entry.contentRect.width/470+')'
  }).observe(box)
  passport.firstElementChild.innerHTML='<defs>'+TravArt.INKF+'</defs>'
  const stamps = colours.map(()=>{
    const holder=document.createElement('span')
    passport.append(holder)
    return holder
  })
  function labelTicket(){
    stub.setAttribute('aria-label',text('向下撕票根','Tear off the stub'))
    pass.$('.hint').textContent=next.hidden?text('↓ 向下撕开','↓ PULL DOWN'):''
    next.firstElementChild.textContent=leg===4 ? text('再走一圈','Restart') : text('下一程','Next flight')
  }
  function issue() {
    pass.$('.boarded').classList.remove('on')
    // Reset the previous tear before revealing the new ticket.
    pass.$('.tk').classList.remove('gone')
    pass.set({phase:'boarding',rel:-18,trip:{from:ports[leg],to:ports[leg+1],
      name:'DAWN / UI',pnr:'DN0'+(801+leg),flight:'DN '+(801+leg),gate:['B14','C8','A6','D9','B5'][leg],
      seat:['14C','08A','12F','06D','23B'][leg],dep:640+leg*65,group:3,cls:'Economy',boarded:false}})
    next.hidden=true
    stub.tabIndex=0
    labelTicket()
  }
  pass.addEventListener('board',()=>{
    if(!pass.canBoard())return
    const keyboard=stub.matches(':focus-visible')
    const {trip}=pass.props
    pass.set({trip:{...trip,boarded:true}})
    stub.tabIndex=-1
    const city=TravArt.AIRPORTS[trip.to].city
    const stamp=TravArt.stamp(trip.to,city,(10+leg*3)+' OCT',leg+2,colours[leg])
    stamps[leg].innerHTML='<svg viewBox="-55 -50 110 100" role="img" aria-label="'+city+'">'+stamp+'</svg>'
    next.hidden=false
    labelTicket()
    if(keyboard)next.focus({preventScroll:true})
  })
  next.onclick=()=>{
    const keyboard=next.matches(':focus-visible')
    leg=(leg+1)%5
    if(!leg)stamps.forEach(s=>s.replaceChildren())
    issue()
    if(!reduce.matches)box.animate([{opacity:0,translate:'18px -10px'},{opacity:1,translate:'0 0'}],{duration:400})
    if(keyboard)stub.focus({preventScroll:true})
  }
  issue()
  return english=>{en=english;labelWatch();renderHome();labelTicket()}
})()

;
(()=>{
'use strict'
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s))
const gallery=$('#gallery'), index=$('#index'), viewer=$('#viewer'), stage=$('#stage')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const files=window.offlineFiles
const src=(name,type)=>files?'data:'+type+';base64,'+files[name]:name
const decode=name=>new TextDecoder().decode(Uint8Array.from(atob(files[name]),c=>c.charCodeAt(0)))
const items=[
 ['lamp','褶影吊灯','Pendant light','轻点灯罩，滑动调光','Tap to switch, slide to dim'],
 ['alpine','高山观光线','Alpine Line','按下启程，沿湖穿过雪山','Start the train along the lake','12','ride','#train'],
 ['case','周末旅行箱','Weekend bag','轻点箱子，去下一站','Tap the case for the next stop'],
 ['mist','山间气象','Mist at Dawn','换个时辰，看看莫干山的雨','Pick an hour to watch the rain change','04','lake','#lake'],
 ['shot','最后一记三分球','Last Shot','12 秒动效，拖动时间轴回看','A 12-second study. Scrub to replay'],
 ['vinyl','黑胶唱盘','Analogue','轻点唱盘，听一段合成音轨','Start the turntable to hear the synth','06','deck','#record'],
 ['camera','摄影实验室','Camera Lab','调整快门，拍两张照片对比','Change shutter speed and compare two shots'],
 ['watch','机械腕表','Mechanical watch','轻点翻面，拨动自动摆陀','Flip the watch and spin the rotor'],
 ['apartment','一室灯火','Little lights','切换时段，轻点房间开关灯','Choose a time and tap a room to light it'],
 ['boarding','下一程','Next flight','向下撕票根，收集目的地印章','Tear off the stub to collect stamps'],
 ['darkroom','暗房','Darkroom','移动底片，叠印旅途中的光影','Layer light from three travel negatives'],
 ['home','智能家居','Smart Home','调节客厅温度，查看一周用电量','Set the temperature and compare daily energy use'],
 ['bento','Bento 组件集','Bento','15 套交互组件','15 interactive sets'],
 ['atlas','交互图鉴','DawnUI Atlas','15 个主题，61 个组件','15 themes, 61 components'],
 ['widgets','组件看板','Widget Dashboard','13 个主题，135 个组件','13 themes, 135 widgets']
].map(([id,zh,en,hint,tip,theme,key,selector],i)=>({id,zh,en,hint,tip,theme,key,selector,num:String(i+1).padStart(2,'0'),el:$('#piece-'+id)}))
const notes={
 lamp:['把亮度同时交给灯泡和纸面，观察光晕从灯罩下方散开。','The dimmer changes both the bulb and the pool of light on the paper.'],
 alpine:['车厢向前，树影向后。两层移动速度不同，窗外就有了纵深。','The train and trees move in opposite directions at different speeds to suggest depth.'],
 case:['把行程折进一张小票。每点一次，换一个旅途中的落脚点。','A tiny ticket holds the itinerary. Each tap takes you to the next stop.'],
 mist:['以小时为刻度，让雨丝、风向和气温跟着同一条时间线变化。','Rain, wind and temperature share one hourly timeline.'],
 shot:['把终场前的几秒拉长，在出手、压哨和入网之间切换视角。','The last few seconds stretch across the release, the buzzer and the basket.'],
 vinyl:['唱针入槽需要时间。按下播放，留意唱盘从静止到转动的过程。','Watch the record accelerate as the stylus settles into the groove.'],
 camera:['同一台风扇，慢快门留下弧线，快快门定住扇叶。试着把两张照片叠在一起。','Slow shutters trace arcs. Fast shutters freeze the blades. Compare the two exposures.'],
 watch:['表针走的是当地时间。翻到背面，拨一下半圆形摆陀，看它慢慢停下。','It keeps local time. Turn it over, flick the rotor and watch it coast to a stop.'],
 apartment:['拉开清晨的窗帘，或试试深夜只留一盏客厅灯。每个房间都可以单独点亮。','Draw the curtains at dawn or leave just the living room lit at midnight.'],
 boarding:['沿虚线撕下票根，从里斯本出发。五段旅程，五枚不同的印章。','Tear along the perforation. Five flights, five stamps, starting in Lisbon.'],
 home:['调低客厅的温度，再点选不同日期，对比每天的用电量。','Turn down the living room thermostat and compare energy use across the week.'],
 darkroom:['从旅行箱里挑一枚行李签，调灯、移动底片，在同一张纸上叠印三座城市。','Pick a tag, adjust the lamp and move the negative to layer three views on one cyanotype.'],
 bento:['从一张卡片出发，看开关、旋钮和滑块怎样组成 15 套界面。','Switches, dials and sliders come together in 15 interface studies.'],
 atlas:['15 个主题，61 个组件。可以打开整套场景，也可以单独查看一处交互。','Explore 61 interactions in 15 themes, one widget at a time or as a complete scene.'],
 widgets:['在效率工作台勾掉一项任务，看看卡片在看板上移到了哪里。还能切换体育、座舱等 13 个主题。','Complete a task in Work.day and watch it move across the board. Explore 13 themes, from sports to travel.']
}
const find=id=>items.find(p=>p.id===id)
let english=false, active=null, instance=null, focusFrom, rect, closing=false, version=0
try{english=localStorage.getItem('uim-lang')==='en'}catch{}
const t=(zh,en)=>english?en:zh
const icon=id=>'<svg class="icon" aria-hidden="true"><use href="#'+id+'"/></svg>'
function button(p,mode){
 const a=document.createElement('button')
 a.className=mode
 a.dataset.open=p.id
 const [zhNote,enNote]=notes[p.id]
 a.innerHTML='<small>'+p.num+'</small><b data-en="'+p.en+'">'+p.zh+'</b>'+(mode==='entry'?'<span data-en="'+enNote+'">'+zhNote+'</span>':'')+icon('arrow')
 return a
}
for(const p of items){
 p.el.append(button(p,'caption'))
 const hint=document.createElement('div')
 hint.className='hint'
 hint.dataset.en=p.tip
 hint.textContent=p.hint
 p.el.append(hint)
 index.append(button(p,'entry'))
}
// Keep keyboard order, labels and the viewer in sync when the trip shares the first row.
const narrow=matchMedia('(max-width:740px)')
function sequence(){
 const order=narrow.matches?['lamp','case','alpine']:['lamp','alpine','case']
 const row=$('.table')
 for(const id of order)row.append(find(id).el)
 items.sort((a,b)=>a.el.compareDocumentPosition(b.el)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1)
 items.forEach((p,i)=>{
   p.num=String(i+1).padStart(2,'0')
   p.el.querySelector('small').textContent=p.num
   const entry=index.querySelector('[data-open="'+p.id+'"]')
   entry.querySelector('small').textContent=p.num
   index.append(entry)
 })
 if(active)$('#number').textContent=active.num+' / '+items.length
}
sequence()
narrow.addEventListener('change',sequence)
$$('[data-file]').forEach(img=>img.src=src(img.dataset.file,'image/webp'))
$('#rings').innerHTML=Array.from({length:26},(_,i)=>'<ellipse cx="'+(90+i*4.9)+'" cy="100" rx="52" ry="92" transform="rotate('+(i*3-32)+' '+(90+i*4.9)+' 100)"/>').join('')
let light=true, brightness=78, stop=0
function lamp(){
 $('.lamp').style.setProperty('--light',light?brightness/100:0)
 $('#light').setAttribute('aria-pressed',light)
 $('#level').value=light?brightness:0
 $('#level').style.setProperty('--at',$('#level').value+'%')
 $('.slider output').textContent=$('#level').value+'%'
}
$('#level').oninput=e=>{const v=+e.target.value;light=v>0;if(v)brightness=v;lamp()}
$('#light').onclick=()=>{
 light=!light;lamp()
 if(!reduced.matches)$('#light').animate({transform:['rotate(0)','rotate(-5deg)','rotate(3deg)','rotate(-1deg)','rotate(0)']},{duration:820,easing:'ease-out'})
}
function trip(){
 $('.ticket span').textContent=t(['出发 · 杭州东','抵达 · 上海虹桥','入住 · 江景酒店'][stop],['Hangzhou East','Hongqiao','River Hotel'][stop])
}
$('#nextStop').onclick=()=>{
 stop=(stop+1)%3;trip()
 if(!reduced.matches)$('#nextStop img').animate({translate:['0 0','6px -12px','0 0'],rotate:['0deg','-8deg','0deg']},{duration:400})
}
for(let i=0;i<8;i++){
 const b=document.createElement('button')
 b.textContent=String(6+i).padStart(2,'0')+':00'
 b.onclick=()=>{find('mist').ui?.dispatch('at'+i);hours(i)}
 $('.hours').append(b)
}
function hours(i){$$('.hours button').forEach((b,j)=>b.setAttribute('aria-pressed',i===j))}
hours(2)
const scripts=new Map()
function themeFor(n){
 if(!scripts.has(n))scripts.set(n,new Promise((resolve,reject)=>{
   const s=document.createElement('script')
   s.onload=()=>resolve(window.DawnThemes[n])
   s.onerror=reject
   s.src=src(n+'.js','text/javascript')
   document.head.append(s)
 }))
 return scripts.get(n)
}
const visible=p=>p.visible&&!gallery.hidden&&!viewer.open&&!document.hidden
function resume(p){
 if(!p.ui)return
 if(visible(p))p.ui.play()
 else{
   if(p.id==='vinyl'&&p.ui.data.playing)p.ui.dispatch('spin')
   p.ui.pause()
 }
}
async function mount(p){
 if(p.loading||p.ui)return
 p.loading=true
 const theme=await themeFor(p.theme)
 const host=$(p.selector)
 p.ui=theme.mount(host,p.key)
 // The same action is available on the illustration and its original keyboard control.
 host.addEventListener('click',e=>{
   if(e.composedPath().some(el=>el.tagName==='BUTTON'))return
   if(p.id==='mist')open('mist',p.el.querySelector('.caption'))
   else p.ui.dispatch(p.id==='vinyl'?'spin':'ride')
 })
 resume(p)
}
function frameFor(name,title){
 const child=document.createElement('iframe')
 child.title=title
 if(name==='widgets'||name==='darkroom')child.dataset.language=t('zh-CN','en')
 if(files)child.srcdoc=decode(name+'.html')
 else child.src=name+'.html'
 return child
}
let shot, progress=0, playing=!reduced.matches, refresh
function clock(){
 $('.time input').value=progress
 $('.time input').style.setProperty('--at',progress/12*100+'%')
 $('.time output').textContent=String(Math.floor(progress)).padStart(2,'0')+' / 12'
}
function runShot(){
 clearInterval(refresh)
 const text=playing?t('暂停','Pause'):t('播放','Play')
 $('#pause').ariaLabel=text
 $('#pause').innerHTML='<svg class="icon" viewBox="0 0 20 20" style="fill:currentColor;stroke:none"><path d="'+(playing?'M4 3h4v14H4zM12 3h4v14h-4z':'M5 3l12 7L5 17z')+'"/></svg>'
 if(!shot)return
 const play=playing&&visible(find('shot'))
 shot.run(play)
 if(play)refresh=setInterval(()=>{progress=shot.position();clock()},100)
}
function loadShot(){
 if($('.open-art iframe'))return
 const frame=frameFor('shot','Last Shot')
 frame.tabIndex=-1
 frame.setAttribute('aria-hidden','true')
 frame.name='preview'
 frame.onload=async()=>{
   const win=frame.contentWindow
   await win.ready
   if(!frame.isConnected)return
   shot=win.study;shot.seek(progress);runShot()
 }
 $('.open-art').append(frame)
}
$('#pause').onclick=()=>{playing=!playing;runShot()}
$('.time input').oninput=e=>{playing=false;progress=+e.target.value;shot?.seek(progress);clock();runShot()}
function update(){
 for(const p of items){
   if(p.theme&&visible(p))mount(p)
   resume(p)
 }
 if(visible(find('shot')))loadShot()
 runShot()
}
const observer=new IntersectionObserver(entries=>{
 for(const e of entries)find(e.target.id.slice(6)).visible=e.isIntersecting
 update()
})
items.filter(p=>p.theme||p.id==='shot').forEach(p=>observer.observe(p.el))
document.addEventListener('visibilitychange',update)
function localize(){
 document.documentElement.lang=t('zh-CN','en')
 $$('[data-en]').forEach(el=>{el.dataset.zh??=el.textContent;el.textContent=t(el.dataset.zh,el.dataset.en)})
 $$('[data-label]').forEach(el=>{el.dataset.original??=el.ariaLabel;el.ariaLabel=t(el.dataset.original,el.dataset.label)})
 $('#lang').textContent=t('EN','中')
 document.title=t('过程灵感','In Progress')+' · DawnUI'
 $('.home-print img').src=src(t('home.jpg','home-en.jpg'),'image/jpeg')
 $('.film img').src=src(t('camera.jpg','camera-en.jpg'),'image/jpeg')
 trip();runShot();localizeStudies(english)
}
$('#lang').onclick=()=>{english=!english;try{localStorage.setItem('uim-lang',t('zh','en'))}catch{}localize()}
function view(list){
 index.hidden=!list;gallery.hidden=list
 $('#listView').setAttribute('aria-pressed',list)
 $('#wall').setAttribute('aria-pressed',!list)
 update()
}
$('#wall').onclick=()=>view(false)
$('#listView').onclick=()=>view(true)
localize()
function release(){
 stage.removeAttribute('aria-busy')
 const win=stage.querySelector('iframe')?.contentWindow
 if(active?.theme&&instance){
   const data=instance.data
   if(active.id==='vinyl')data.playing=false
   if(active.id==='mist')hours(data.hour)
   active.ui?.update(data)
   instance.destroy()
   instance=null
 }
 if(active?.id==='shot'&&win?.study){
   progress=win.study.position()
   playing=win.study.playing()
   shot?.seek(progress)
   clock()
 }
 if(win?.bentoStudy){
   const {key,data}=win.bentoStudy.read()
   if(key==='home'&&data){light=data.light;brightness=data.level||brightness;lamp()}
   if(key==='travel'&&data){stop=data.leg;trip()}
 }
 const study=stage.querySelector('.study')
 if(study){
   study.querySelector('.hint').remove()
   active.el.style.minHeight=''
   active.el.prepend(study)
 }
 stage.replaceChildren()
 stage.scrollTop=0
}
function motion(reverse){
 if(reduced.matches||!rect||rect.width===0||rect.bottom<0||rect.top>innerHeight)return Promise.resolve()
 const x=rect.left+rect.width/2-innerWidth/2,y=rect.top+rect.height/2-innerHeight/2
 const start={transform:'translate('+x+'px,'+y+'px) scale('+Math.min(rect.width/innerWidth,.76)+')',opacity:.25,borderRadius:'26px'}
 const end={transform:'none',opacity:1,borderRadius:'0'}
 return viewer.animate(reverse?[end,start]:[start,end],{duration:reverse?270:440,easing:'cubic-bezier(.2,.8,.2,1)'}).finished
}
async function present(p){
 const id=++version
 const first=!viewer.open
 if(!first)release()
 active=p
 viewer.classList.toggle('darkroom',p.id==='darkroom')
 document.title=t(p.zh,p.en)+' · DawnUI'
 $('#exhibit').textContent=t(p.zh,p.en)
 $('#number').textContent=p.num+' / '+items.length
 if(first){viewer.showModal();update();motion(false)}
 $('#close').focus({preventScroll:true})
 // Move the live object itself, keeping its controls, time and gestures intact.
 const study=p.el.querySelector('.study')
 if(study){
   stage.style.background=''
   p.el.style.minHeight=p.el.offsetHeight+'px'
   const info=document.createElement('p')
   info.className='hint'
   info.textContent=t(p.hint,p.tip)
   study.append(info)
   stage.append(study)
   return
 }
 if(p.theme){
   const theme=await themeFor(p.theme)
   if(id!==version)return
   const host=document.createElement('div')
   host.className='full'
   stage.style.background=theme.bg
   stage.append(host)
   instance=theme.mount(host,null,{data:p.ui?.data||{}})
   return
 }
 stage.style.background=''
 const file=['lamp','case'].includes(p.id)?'bento':p.id
 const frame=frameFor(file,t(p.zh,p.en))
 stage.setAttribute('aria-busy','true')
 frame.onload=async()=>{
   if(id!==version)return
   stage.removeAttribute('aria-busy')
   const w=frame.contentWindow
   w.addEventListener('keydown',e=>{
     if(e.key==='Escape'&&!w.document.querySelector('dialog[open],body.clean')&&!w.study?.zoomed()){
       e.preventDefault();close()
     }
   },true)
   if(p.id==='lamp')w.bentoStudy.open('home',{light,level:brightness})
   if(p.id==='case')w.bentoStudy.open('travel',{leg:stop})
   if(p.id==='camera'||p.id==='home')w.DawnLocale?.set(t('zh','en'))
   if(p.id==='shot'){
     await w.ready
     if(id===version){w.study.seek(progress);w.study.run(playing)}
   }
 }
 stage.append(frame)
}
function open(id,trigger){
 const p=find(id)
 if(!p)return
 if(!viewer.open){
   rect=(gallery.hidden?trigger:p.el.querySelector('.work'))?.getBoundingClientRect()
   focusFrom=trigger
   history.pushState({fromGallery:true},'','#'+id)
 }else history.replaceState(history.state,'','#'+id)
 present(p)
}
async function dismiss(){
 if(!viewer.open||closing)return
 const id=++version
 closing=true
 await motion(true)
 closing=false
 if(id!==version)return
 release()
 active=null;viewer.close()
 focusFrom?.focus({preventScroll:true})
 document.title=t('过程灵感','In Progress')+' · DawnUI'
 update()
}
function close(){
 if(closing)return
 if(history.state?.fromGallery)history.back()
 else{history.replaceState(null,'',location.pathname+location.search);dismiss()}
}
function route(){
 const p=find(location.hash.slice(1))
 if(p)present(p)
 else dismiss()
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-open]')
 if(b)open(b.dataset.open,b)
})
$('#close').onclick=close
viewer.oncancel=e=>{e.preventDefault();close()}
function step(dir){if(active&&!closing)open(items[(items.indexOf(active)+dir+items.length)%items.length].id)}
$('#prev').onclick=()=>step(-1)
$('#next').onclick=()=>step(1)
viewer.onkeydown=e=>{
 if(e.target.matches('input,select,textarea')||e.composedPath()[0].matches('input,select,textarea'))return
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1)}
}
addEventListener('hashchange',route)
route()
})()
