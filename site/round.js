/* Connect the round collection cards to the library and the single-file viewer. */
(() => {
  const sets = [
    { id: 'miniature', no: '12', name: { en: 'Miniature', zh: '微缩' }, variable: 'DawnMiniature', cards: DawnMiniature },
    { id: 'scale', no: '13', name: { en: 'Scale', zh: '刻度' }, variable: 'DawnScale', cards: DawnScale },
    { id: 'light', no: '14', name: { en: 'Light', zh: '轻巧' }, variable: 'DawnLight', cards: DawnLight },
  ];

  function selectCard(source, index) {
    const marker = /^\/\/ @round-(?:card \d+|end)$/gm;
    const sections = [...source.matchAll(marker)].map(match => match.index);
    if (sections.length !== 37) throw new Error('Missing round card sections');
    return source.slice(0, sections[0]) + source.slice(sections[index], sections[index + 1]) + source.slice(sections[36]);
  }

  async function standalone(item, set, index, read) {
    const [font, license, runtime, gestures, source, orbit] = await Promise.all([
      read('round/outfit.css'), read('round/outfit-LICENSE.txt'), read('round/runtime.js'),
      read('round/gestures.js'), read(`round/${set.id}.js`),
      set.id === 'miniature' ? '' : read('round/orbit.js'),
    ]);
    const title = L(item.en, item.zh);
    const hint = L(...item.how);
    const lang = LANG === 'zh' ? 'zh-CN' : 'en';
    const code = [runtime, gestures, orbit, selectCard(source, index)].join('\n').replace(/<\/script/gi, '<\\/script');
    return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · DawnUI</title>
<!--
Required Notice: Copyright 2026 清晨方白晓 (Fang Baixiao in the morning)
https://polyformproject.org/licenses/noncommercial/1.0.0
${license.trimEnd()}
-->
<style>
${font.trimEnd()}
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; min-height: 100svh; color-scheme: light; display: grid; place-items: center;
  padding: 52px 16px 24px; background: #c2c2bf; color: #131415; font-family: Outfit, system-ui, sans-serif; }
main { display: grid; justify-items: center; text-align: center; gap: 14px; }
h1, p { margin: 0; }
h1 { font-size: clamp(23px, 5vw, 36px); font-weight: 550; }
p { color: #474846; }
#language { position: absolute; top: 14px; right: 16px; border: 0; border-radius: 99px;
  padding: 7px 12px; color: inherit; background: #ffffff66; cursor: pointer; font: inherit; }
.dawn-round { display: block; width: min(73vw, 52svh, 440px); height: auto; aspect-ratio: 1;
  border-radius: 50%; touch-action: none; cursor: grab; }
.dawn-round:active { cursor: grabbing; }
.dawn-round:focus-visible { outline: 2px solid #131415; outline-offset: 4px; }
</style>
</head>
<body>
<button id="language" type="button">${lang === 'en' ? '中文' : 'EN'}</button>
<main>
  <h1 id="title">${esc(title)}</h1>
  <div id="stage"></div>
  <p id="hint">${esc(hint)}</p>
</main>
<script>
${code}
const dial = ${set.variable}[0];
const stage = document.getElementById('stage');
const canvas = dial.build(stage, {
  interactive: () => true,
  tick: draw => requestAnimationFrame(function frame(time) {
    draw(time / 1000);
    requestAnimationFrame(frame);
  }),
});
const language = document.getElementById('language');
const heading = document.getElementById('title');
const hint = document.getElementById('hint');
const syncLanguage = () => {
  const chinese = document.documentElement.lang === 'zh-CN';
  heading.textContent = chinese ? dial.zh : dial.en;
  hint.textContent = dial.how[chinese ? 1 : 0];
  canvas.setAttribute('aria-label', heading.textContent);
  document.title = heading.textContent + ' · DawnUI';
  language.textContent = chinese ? 'EN' : '中文';
};
language.addEventListener('click', () => {
  document.documentElement.lang = document.documentElement.lang === 'zh-CN' ? 'en' : 'zh-CN';
  syncLanguage();
});
syncLanguage();
</script>
</body>
</html>
`;
  }

  for (const set of sets) {
    const register = UIM.addSet({ id: set.id, no: set.no, name: set.name });
    const source = UIM.sets.at(-1);
    set.cards.forEach((card, index) => {
      const build = stage => {
        const canvas = card.build(stage, {
          interactive: () => stage.parentNode === Z.inner,
          tick: draw => tick(t => {
            if (!Z.open || stage.parentNode === Z.inner) draw(t);
          }),
        });
        const language = () => canvas.setAttribute('aria-label', L(card.en, card.zh));
        document.addEventListener('langchange', language);
        language();
      };
      register(card.en, card.zh, card.dEn, card.dZh, build, card.how);
      Object.assign(source.items.at(-1), {
        round: true, previewOnly: true, searchAliases: card.searchAliases,
        standalone: (_, read) => standalone(card, set, index, read),
      });
    });
  }
})();
