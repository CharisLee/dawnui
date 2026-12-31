/* DawnUI — what both pages of the website share: the component items, the detail dialog, the
   animation clock, and the nav (language, theme, source link).
   Everything is built on the library as published: lib/core.js registers the sets and drives the zoom
   viewer (openZoom / closeZoom move the live component into the dialog and back), and the set files
   build the components. Load order: lib/core.js, the set files, site/catalog.js, site/nav.js, this file, the page. */
const Gallery = (() => {
  const SITE = Nav.SITE;

  const setNo = s => s.no || s.id;
  const sources = [...UIM.sets].sort((a, b) => setNo(a).localeCompare(setNo(b)));
  const types = CATALOG.TYPES;
  const typeOf = Object.fromEntries(types.map(t => [t.key, t]));

  /* One entry per component, in set order: the library's item plus what the site filters on. */
  const entries = [];
  // A collection can span source files. Keep sid/i local for animation and code export.
  const sets = [];
  const axes = [['Depth', '深度'], ['Height', '高度'], ['Breadth', '广度']];
  const families = {
    '10': axes,
    '16': [['Understand', '懂你'], ['Preview', '预见'], ['Keep going', '不卡壳']],
    '17': [['Making', '造物'], ['Data', '数据'], ['Media', '媒体']],
  };
  const publicId = sid => ['11', '12', '13'].includes(sid) ? '09' : sid;
  sources.forEach(source => {
    const sid = source.id, id = publicId(sid);
    let set = sets.find(s => s.id === id);
    if (!set) {
      const name = id === '09' ? { en: 'Blocks', zh: '构件' } : source.name;
      set = { id, no: setNo(source), name, items: [] };
      sets.push(set);
    }
    source.items.forEach((it, i) => {
      if (families[sid]) {
        it.axis = families[sid][Math.floor(i / 12)];
        it.searchAliases = it.axis.join(' ');
      }
      const number = set.items.push(it);
      const e = { it, set, sid, i, number, sourceName: source.name, type: CATALOG.TYPE[sid][i], hands: !!it.how, built: false, el: null };
      it._e = e;
      entries.push(e);
    });
  });

  // ---------- the animation clock ----------
  /* core.js runs a set's rAF callbacks only while that set is UIM.active (one set is active at a
     time). The site shows many sets at once, so it runs the callbacks of every set that has a component
     on screen or in the dialog, and leaves UIM.active empty so nothing runs twice. Callbacks are filed by
     set because sets 06 and 07 drive all their components from one shared engine tick. */
  UIM.active = null;
  const onScreen = new Set();
  requestAnimationFrame(function frame(now) {
    const t = now / 1000, live = new Set();
    for (const e of onScreen) live.add(e.sid);
    if (Z.open) live.add(Z.set.items[Z.i]._e.sid);
    if(!document.hidden)for(const k of ticks)if(live.has(k.set)&&(!k.galleryEntry||onScreen.has(k.galleryEntry)||(Z.open&&Z.set.items[Z.i]._e===k.galleryEntry)))k.fn(t);
    requestAnimationFrame(frame);
  });

  /* Near tiles prepare the preview. Only visible tiles drive animation.
     Far-off previews are parked outside the document; the stage itself is retained
     so returning to a card or lending it to the viewer preserves input state. */
  function ensureStage(e){
    if(!e.el)e.ensureCard?.();
    const {it}=e;
    if(it.card&&!it.card.classList.contains('lent')&&it.stage.parentNode!==it.card)it.card.insertBefore(it.stage,it.card.querySelector('.label'));
  }
  function build(e){
    ensureStage(e);
    if(e.built)return;
    e.built=true;UIM.building=e.sid;
    const start=ticks.length;
    try{e.it.build(e.it.stage)}catch(err){console.error('['+e.sid+'] '+e.it.en,err)}
    finally{
      // Mechanisms and precise controls use one shared clock per set.
      if(!['06','07','15'].includes(e.sid))for(let n=start;n<ticks.length;n++)ticks[n].galleryEntry=e;
      UIM.building=null;
    }
  }
  const visibleIO=new IntersectionObserver(list=>{
    for(const x of list){const e=x.target._e;if(x.isIntersecting)onScreen.add(e);else onScreen.delete(e)}
  });
  const io=new IntersectionObserver(list=>{
    for(const x of list)if(x.isIntersecting)build(x.target._e);
  },{rootMargin:'200px 0px'});
  const farIO=new IntersectionObserver(list=>{
    for(const x of list){
      if(x.isIntersecting)continue;
      const {it}=x.target._e;
      if(!it.wide&&!it.card.classList.contains('lent')&&it.stage.parentNode===it.card&&!it.stage.contains(document.activeElement))it.stage.remove();
    }
  },{rootMargin:'800px 0px'});

  /* Tiles draw the 160 × 136 component stage scaled to the tile's width. */
  const ro = new ResizeObserver(list => {
    for (const x of list) {
      const tile = x.target.querySelector('.hp-item:not([hidden]) .hp-tile');
      if (tile) {
        x.target.style.setProperty('--z', (tile.clientWidth / 176).toFixed(3));
        // Keep the full-height demos below their collection and family labels.
        x.target.style.setProperty('--demo-z', Math.max(.4, (tile.clientHeight - 30) / 136).toFixed(3));
      }
    }
  });
  const fitGrid = grid => ro.observe(grid);

  // ---------- items ----------
  const tagsHTML = e => {
    const ty = typeOf[e.type];
    return `<span class="hp-tag">${setNo(e.set)} ${T(e.set.name.en, e.set.name.zh)}</span>`
      + `<span class="hp-tag">${T(ty.en, ty.zh)}</span>`
      + (e.hands ? `<span class="hp-tag hp-hand">${T('Hands-on', '可上手')}</span>` : '');
  };

  /* A component item: the dark tile with the live component, then its name and description.
     The tile is the library's "card" (core.js lends its .stage to the dialog and puts it back before .label). */
  function makeItem(e, { compact = false, onOpen } = {}) {
    const { it } = e;
    const item = $('article', 'hp-item');
    const wide = it.wide && !compact;
    const tile = $('div', wide ? 'hp-feature' : 'hp-tile');
    tile.tabIndex = 0;
    tile.setAttribute('role', 'button');
    tile.setAttribute('aria-label', it.en);
    const stage = $('div', 'stage');
    if (e.sid === '16' || e.sid === '17' || it.round) stage.classList.add('hp-full-demo');
    if (it.round) {
      tile.classList.add('round-tile');
      stage.classList.add('round-stage');
    }
    // Grid previews open the viewer. Keep their controls out of the tab order until then.
    it.previewOnly = it.previewOnly || (!!e.set.previewOnly && !compact);
    if (it.previewOnly) stage.inert = true;
    item.append(tile);
    if (wide) {
      item.classList.add('hp-wide-item');
      const heading = $('div', 'hp-feature-heading',
        icon('star', 15, { fill:'currentColor', sw:1.4 }) + T('Featured','精选作品')
        + `<span class="hp-feature-open">${icon('expand', 14)}</span>`);
      tile.append(heading, stage, $('span','label'));
    } else {
      tile.append(
        $('span', 'hp-tile-no', `${setNo(e.set)} · ${pad2(e.number)}` + (it.axis ? '　' + T(...it.axis) : '')),
        stage,
        $('span', 'label'),
        $('span', 'hp-tile-open', icon('expand', 12, { sw: 2.2 })),
      );
      item.append($('div', 'hp-item-txt',
        `<h3 class="hp-item-name">${T(it.en, it.zh)}<small>${T(it.zh, it.en)}</small></h3>`
        + (compact ? '' : `<p class="hp-item-desc">${it.axis ? T(...it.how) : T(it.dEn, it.dZh)}</p><div class="hp-tags">${tagsHTML(e)}</div>`)));
    }
    item.addEventListener('click', () => onOpen(e));
    tile.addEventListener('keydown', ev => {
      if (ev.target !== tile) return;
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onOpen(e); }
    });
    Object.assign(it, { card: tile, stage });
    tile._e = e;
    e.el = item;
    io.observe(tile);visibleIO.observe(tile);farIO.observe(tile);
    return item;
  }

  // ---------- detail dialog ----------
  const zTags = document.getElementById('zTags');
  const zCode = document.getElementById('zCode');
  const zDownload = document.getElementById('zDownload');
  // A reset operates on the stage lent to the viewer, including MOSS previews.
  const reset = $('button', 'tactile-reset', '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4v6h6M3 10a9 9 0 1 1 1 7"/></svg>');
  reset.type = 'button';
  reset.hidden = true;
  Z.box.append(reset);
  reset.addEventListener('click', () => {
    const it = Z.set.items[Z.i];
    it.reset?.(it.stage);
    reset.firstChild.animate([{ transform: 'rotate(-360deg)' }, { transform: 'none' }], { duration: 380, easing: 'ease-out' });
  });

  /* The code panel and the copy button both use one self-contained HTML document: the selected
     component's own CSS and JS inlined next to the trimmed core, so the file runs with nothing else
     on disk. Sets 04/05/06/08 ship as one file per set and are cut down to the one def(...) call;
     set 07 is one file per component already. */
  const libRoot = new URL(document.querySelector('link[href$="lib/base.css"]')
    ? document.querySelector('link[href$="lib/base.css"]').href
    : new URL('lib/base.css', location.href).href);
  const fileCache = new Map();
  const libText = p => {
    if (!fileCache.has(p)) {
      fileCache.set(p, fetch(new URL(p, libRoot), {cache:'no-cache'}).then(r => {
        if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`);
        return r.text();
      }));
    }
    return fileCache.get(p);
  };
  const noTag = (s, tag) => s.replace(new RegExp(`</${tag}`, 'gi'), `<\\/${tag}`);
  /* core.js goes on with the zoom dialog and the page-level language switch, which a standalone copy
     does not need: it only needs the helpers, the bilingual text helpers, the set registry and the
     tick loop. So the copy keeps the file up to the zoom viewer. A missing marker is an error, not a
     reason to ship the whole file. */
  const CORE_CUT = '// ---------- zoom viewer ----------';
  const trimCore = s => {
    const i = s.indexOf(CORE_CUT);
    if (i <= 0) throw new Error(`core.js: "${CORE_CUT}" not found`);
    return s.slice(0, i);
  };
  /* A standalone file may be opened straight from disk, where Safari refuses localStorage. Reads then
     have to answer null instead of throwing at load. */
  const safeStorage = s => s.replace(
    /localStorage\.getItem\(([^)]*)\)/g,
    '(() => { try { return localStorage.getItem($1); } catch { return null; } })()',
  );
  const standaloneCore = s => safeStorage(trimCore(s));

  /* Sets 04/05/06/08/09/11 keep their components in one file. Pull out just the selected def(...) call
     (plus the set's shared prelude: registration, helpers, the set-06 engine) so the standalone copy
     carries one component, not the whole set. */
  function componentJs(text, index) {
    const starts = [...text.matchAll(/^[ \t]*def\('/gm)].map(m => m.index);
    if (starts.length <= index) throw new Error(`component ${index} not found`);
    const from = starts[index];
    const to = index + 1 < starts.length ? starts[index + 1] : text.lastIndexOf('}');
    if (to <= from) throw new Error('could not read the component');
    return text.slice(0, starts[0]) + text.slice(from, to).trimEnd() + '\n}\n';
  }

  /* The set CSS files are a flat list of rules and at-rules, each section behind a «/* NN Name(s) *\/»
     header saying which components the rules below are for. A copied file keeps, in the file's own
     order (so the cascade is the same as on the site): the part before the first header (shared),
     the sections named for this component, any rule elsewhere that can only match elements carrying
     this component's own class names (sets share a few class names across sections), and the key
     frames and @property rules the kept rules use. */
  const cssBlocks = (text) => {
    const blocks = [];
    let start = 0, depth = 0, i = 0;
    while (i < text.length) {
      const c = text[i];
      if (c === '/' && text[i + 1] === '*') { const e = text.indexOf('*/', i + 2); i = e < 0 ? text.length : e + 2; continue; }
      if (c === '"' || c === "'") { let j = i + 1; while (j < text.length && text[j] !== c) j += text[j] === '\\' ? 2 : 1; i = j + 1; continue; }
      if (c === '{') depth++;
      else if (c === '}' && --depth === 0) { blocks.push(text.slice(start, i + 1)); start = i + 1; }
      i++;
    }
    if (text.slice(start).trim()) blocks.push(text.slice(start));
    return blocks;
  };
  /* "05 Gooey Tab Bar / 20 Worm Dots / 22 Leaf Tabs share the stretch() helper" → its three names */
  const headNames = label => label.split('/').map(s => s.replace(/^\s*\d+\s+/, '').replace(/\s+share\s.*$/i, '').trim()).filter(Boolean);
  const topSplit = (sel) => {
    const out = [];
    let depth = 0, from = 0;
    for (let i = 0; i < sel.length; i++) {
      const c = sel[i];
      if (c === '(') depth++;
      else if (c === ')') depth--;
      else if (c === ',' && !depth) { out.push(sel.slice(from, i)); from = i + 1; }
    }
    out.push(sel.slice(from));
    return out;
  };
  const needsOnly = (alt, used) => {
    const classes = alt.replace(/:not\(([^()]*)\)/g, '').match(/\.[A-Za-z_][\w-]*/g) || [];
    return classes.length > 0 && classes.every(c => used.has(c.slice(1)));
  };
  function componentCss(text, en, js) {
    const used = new Set(js.match(/[A-Za-z_][\w-]*/g));
    const blocks = cssBlocks(text).map(raw => {
      const lead = raw.slice(0, raw.indexOf('{') + 1);
      const heads = [...lead.matchAll(/\/\*\s*(\d+)\s+([^*]*?)\s*\*\//g)];
      return { raw, head: heads[heads.length - 1], sel: lead.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\{$/, '').trim() };
    });
    let names = [], first = true;
    const keep = blocks.map(b => {
      if (b.head) { names = headNames(b.head[2]); first = false; }
      if (b.sel.startsWith('@')) return null; // decided below, once the rules are known
      return first || names.includes(en) || topSplit(b.sel).some(alt => needsOnly(alt, used));
    });
    const kept = blocks.filter((b, i) => keep[i]).map(b => b.raw).join('');
    blocks.forEach((b, i) => {
      if (keep[i] !== null) return;
      const name = b.sel.match(/^@(?:keyframes|property)\s+([\w-]+)/);
      keep[i] = !name || new RegExp(`\\b${name[1]}\\b`).test(kept) || used.has(name[1]);
    });
    return blocks.filter((b, i) => keep[i]).map(b => b.raw).join('').trim() + '\n';
  }

  // Each React build marks independent card blocks after a shared runtime.
  // Keep the selected block and omit the module export for file:// use.
  function reactCardJs(text, key) {
    const first = text.indexOf('// @card ');
    const from = text.indexOf('// @card ' + key + '\n');
    const to = text.indexOf('// @card ', from + 1);
    if (first <= 0 || from < first || to <= from) throw Error('Missing React card: ' + key);
    return text.slice(0, first) + text.slice(from, to);
  }

  const fullCache = new Map();
  let licenseText;
  async function fullSnippet(e) {
    licenseText ??= fetch(SITE.licenseUrl).then(response => {
      if (!response.ok) throw new Error('Unable to read the DawnUI license');
      return response.text();
    }).catch(error => {
      licenseText = undefined;
      throw error;
    });
    const [html, license] = await Promise.all([componentSnippet(e), licenseText]);
    return html.replace(/^(<!doctype html>)/i, '$1\n<!--\n' + license.trim() + '\n-->');
  }

  async function componentSnippet(e) {
    if (e.it.standalone) return e.it.standalone(e.it.stage, libText);
    const key = `${e.sid}:${e.i}`;
    if (!fullCache.has(key)) {
      const f = CATALOG.files(e.sid, e.i);
      let css, js;
      if (e.sid === '07' || CATALOG.reactSets.has(e.sid)) {
        css = await Promise.all(['base.css', ...f.css].map(libText));
        const rest = await Promise.all(f.js.filter(j => j !== 'core.js').map(libText));
        if (CATALOG.reactSets.has(e.sid)) rest[1] = reactCardJs(rest[1], e.it.build.key);
        js = [standaloneCore(await libText('core.js')), ...rest.map(safeStorage)];
      } else {
        const [base, setCss, setJs] = await Promise.all([
          libText('base.css'), libText(f.css[0]), libText(f.js[1]),
        ]);
        const one = componentJs(setJs, e.i);
        css = [base, componentCss(setCss, e.it.en, one)];
        js = [standaloneCore(await libText('core.js')), safeStorage(one)];
      }
      const mount = CATALOG.reactSets.has(e.sid)
        ? `builders[${JSON.stringify(e.it.build.key)}]`
        : `UIM.sets.find(s => s.id === ${JSON.stringify(e.sid)}).items.find(i => i.en === ${JSON.stringify(e.it.en)}).build`;
      const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>DawnUI — ${esc(e.it.en)}</title>
<style>
${css.map(c => noTag(c, 'style')).join('\n')}
html, body { margin: 0; }
body { display: grid; place-items: center; background: #0a0a0a; min-height: 100vh; }
#slot { width: 160px; height: 136px; display: grid; place-items: center; }
</style>
</head>
<body>
<!-- DawnUI · ${esc(setNo(e.set))} ${esc(e.set.name.en)} · ${esc(e.it.en)} — standalone, no external files. -->
<div id="slot" data-standalone></div>
<script>
(function () {
${js.map(j => noTag(j, 'script')).join('\n')}
UIM.building = UIM.active = ${JSON.stringify(e.sid)};
${mount}(document.getElementById('slot'));
UIM.building = null;
})();
</script>
</body>
</html>
`;
      fullCache.set(key, html);
    }
    return fullCache.get(key);
  }

  let fillSeq = 0;
  async function fill() {
    if (!Z.open) return;
    const e = Z.set.items[Z.i]._e, seq = ++fillSeq;
    Z.el.querySelector('.z-num').textContent = `${setNo(e.set)} · ${pad2(e.number)}   ${Z.i + 1} / ${Z.set.items.length}`;
    reset.hidden = !e.it.reset;
    reset.title = L('Reset component', '重置组件');
    reset.setAttribute('aria-label', reset.title);
    zTags.innerHTML = tagsHTML(e);
    zCode.textContent = L('Building the full file…', '正在生成完整文件…');
    if (zCopyFull) zCopyFull.disabled = true;
    if (zDownload) {
      zDownload.hidden = !e.it.round;
      zDownload.disabled = true;
    }
    try {
      const text = await fullSnippet(e);
      if (seq !== fillSeq || !Z.open) return;
      zCode.textContent = text;
      if (zCopyFull) zCopyFull.disabled = false;
      if (zDownload && e.it.round) zDownload.disabled = false;
    } catch (err) {
      if (seq !== fillSeq) return;
      console.error('standalone snippet', err);
      zCode.textContent = L('Could not build the file: ', '无法生成文件：') + err.message;
    }
  }
  /* list: the entries the page is showing, in order; ← → move through them. */
  function open(list, e) {
    const i = Math.max(0, list.indexOf(e));
    build(list[i]);
    openZoom({ id: 'site', no: '', items: list.map(x => x.it) }, i);
    fill();
  }
  function go(d) {
    if (!Z.open) return;
    const n = Z.set.items.length, j = (Z.i + d + n) % n;
    build(Z.set.items[j]._e);
    openZoom(Z.set, j);
    fill();
  }
  document.addEventListener('langchange', fill); // core.js refills the title and text first
  Z.el.addEventListener('click', ev => { if (ev.target === Z.el) closeZoom(); });
  Z.el.querySelector('.z-close').addEventListener('click', closeZoom);
  Z.el.querySelector('.z-prev').addEventListener('click', () => go(-1));
  Z.el.querySelector('.z-next').addEventListener('click', () => go(1));
  addEventListener('keydown', ev => {
    if (!Z.open || ev.defaultPrevented) return; // a component handled the key itself
    const it = Z.set.items[Z.i];
    it.onShortcut?.(ev, it.stage);
    if (ev.defaultPrevented || (ev.key !== 'Escape' && ev.composedPath()[0].closest?.('input, textarea, [contenteditable]'))) return;
    if (ev.key === 'Escape') closeZoom();
    else if (ev.key === 'ArrowLeft') go(-1);
    else if (ev.key === 'ArrowRight') go(1);
  });
  new MutationObserver(() => document.documentElement.classList.toggle('zoom-open', !Z.el.hidden))
    .observe(Z.el, { attributes: true, attributeFilter: ['hidden'] });
  addEventListener('resize', () => Z.open && fitZoom());

  /* navigator.clipboard needs a secure page (https, or localhost). On plain http, or when it refuses,
     put the text in a selected textarea and let the browser copy that selection. */
  async function writeClipboard(text) {
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return; }
    } catch { /* the selection way below */ }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position: fixed; top: 0; left: 0; width: 1px; height: 1px; opacity: 0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    if (!ok) throw new Error('the browser refused to copy');
  }
  async function copy(btn, text, reset = T('Copy', '复制')) {
    try { await writeClipboard(text); btn.innerHTML = T('Copied', '已复制'); }
    catch { btn.innerHTML = T('Select and copy', '请手动复制'); }
    setTimeout(() => (btn.innerHTML = reset), 1600);
  }
  const zCopyFull = document.getElementById('zCopyFull');
  const zCopyReset = T('Copy full file', '复制完整文件');
  if (zCopyFull) {
    zCopyFull.innerHTML = zCopyReset;
    zCopyFull.disabled = true;
    zCopyFull.addEventListener('click', () => {
      if (!Z.open || zCopyFull.disabled) return;
      copy(zCopyFull, zCode.textContent, zCopyReset);
    });
  }

  zDownload?.addEventListener('click', () => {
    if (!Z.open || zDownload.disabled) return;
    const e = Z.set.items[Z.i]._e;
    const slug = e.it.en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const url = URL.createObjectURL(new Blob([zCode.textContent], { type: 'text/html;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `dawnui-${e.sid}-${pad2(e.number)}-${slug}.html`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  });

  /* Call once the page has built its own content. */
  const boot = () => applyLang(LANG);

  return { SITE, sets, axes, publicId, types, typeOf, entries, setNo, makeItem, fitGrid, open, copy, writeClipboard, fullSnippet, boot };
})();
