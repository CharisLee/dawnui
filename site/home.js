/* DawnUI — the homepage: a live window of picked components, then ways into the components page. */
(() => {
  const G = Gallery;

  const FEATURED = [
    ['14', 'Pocket Print'], ['06', 'Vinyl Scrub'], ['miniature', 'Pick and place'], ['14', 'Swatch Fan'],
    ['scale', 'Daylight'], ['14', 'Cut Room'], ['05', 'Day Night'], ['14', 'Outtake'],
  ];
  const picked = FEATURED.map(([sid, en]) => G.entries.find(e => e.sid === sid && e.it.en === en)).filter(Boolean);
  const heroGrid = document.getElementById('heroGrid');
  picked.forEach(e => heroGrid.append(G.makeItem(e, { compact: true, onOpen: x => G.open(picked, x) })));
  G.fitGrid(heroGrid);

  // ---------- ways in: by type, by set ----------
  const arrow = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  document.getElementById('typeLinks').innerHTML = G.types.map(t =>
    `<a class="hp-type" href="components/?type=${t.key}"><b>${T(t.en, t.zh)}</b>`
    + `<span class="hp-type-r"><span>${G.entries.filter(e => e.type === t.key).length}</span>${arrow}</span></a>`).join('');
  document.getElementById('setLinks').innerHTML = G.sets.map(s => {
    const [en, zh] = CATALOG.ABOUT[s.id] || ['', ''];
    return `<a class="hp-set-row" href="components/?set=${s.id}"><span class="hp-pn">${G.setNo(s)}</span>`
      + `<b>${T(s.name.en, s.name.zh)}</b><p>${T(en, zh)}</p><span>${T(s.items.length === 1 ? '1 component' : `${s.items.length} components`, `${s.items.length} 个组件`)}</span></a>`;
  }).join('');

  const { licenseUrl } = G.SITE;
  document.getElementById('licenseText').innerHTML =
    T('Yes. DawnUI Free’s original code is available under the MIT License, including commercial use. Keep the copyright and license notices. Third-party material follows its own license.',
      '可以。DawnUI Free 的原创代码采用 MIT 协议，允许商用。请保留版权和许可声明。第三方素材遵循各自的许可。')
    + `<br><br><a class="hp-text-link" href="${licenseUrl}">${T('Read the license', '阅读协议')}</a>`;

  // ---------- the code block: one real full file, the same text a component's copy button gives ----------
  const pre = document.querySelector('.hp-code pre');
  const copyBtn = document.getElementById('copyCode');
  const sample = G.entries.find(e => e.sid === '05' && e.it.en === 'Heart Burst');
  const prepareExample=()=>G.fullSnippet(sample)
    .then(text => { pre.textContent = text; copyBtn.disabled = false; })
    .catch(err => {
      console.error('homepage full file', err);
      pre.textContent = L('The file could not be built here. Open any component and use its copy button.',
        '这里未能生成文件。请打开任意组件，使用详情里的复制按钮。');
      copyBtn.hidden = true;
    });
  const codeIO=new IntersectionObserver(([e])=>{if(e.isIntersecting){codeIO.disconnect();prepareExample()}},{rootMargin:'240px'});
  codeIO.observe(pre);
  copyBtn.addEventListener('click', () => {
    if (!copyBtn.disabled) G.copy(copyBtn, pre.textContent, T('Copy full file', '复制完整文件'));
  });

  const support = document.getElementById('agent-support');
  const supportKey = 'dawnui.star.invited';
  function inviteOnce() {
    try {
      if (localStorage.getItem(supportKey)) return;
      localStorage.setItem(supportKey, '1');
      support.hidden = false;
    } catch { /* Skip when we cannot remember the invitation. */ }
  }
  support.addEventListener('click', event => {
    if (event.target.closest('button, a')) support.hidden = true;
  });

  // Keep the feedback local to the button and use the currently displayed language.
  document.querySelectorAll('.hp-agent [data-copy-id]').forEach(button => {
    const target = document.getElementById(button.dataset.copyId);
    const label = button.querySelector('span');
    let timer;
    button.setAttribute('aria-live', 'polite');
    function reset() {
      clearTimeout(timer);
      delete button.dataset.result;
      label.textContent = label.dataset[LANG];
    }
    document.addEventListener('langchange', reset);
    button.addEventListener('click', async () => {
      reset();
      try {
        await G.writeClipboard(target.textContent);
        button.dataset.result = 'ok';
        if (target.id !== 'agent-prompt') inviteOnce();
        label.textContent = LANG === 'zh' ? '已复制' : 'Copied';
      } catch {
        window.getSelection()?.selectAllChildren(target);
        button.dataset.result = 'error';
        label.textContent = LANG === 'zh' ? '请手动复制' : 'Copy manually';
      }
      timer = setTimeout(reset, 1900);
    });
  });

  G.boot();
})();
