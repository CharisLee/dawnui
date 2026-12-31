/* DawnUI — the catalogue the website filters on.
   The library registers its components by set (lib/core.js, UIM.sets); this file adds what the site needs
   on top: a type for every component, and the per-file layout of set 07 for the embed snippet.
   TYPE lists one type key per component, in each set's own order (1 → 36). */
const CATALOG = (() => {
  const TYPES = [
    { key: 'buttons', en: 'Buttons & actions', zh: '按钮与操作' },
    { key: 'toggles', en: 'Toggles & checks', zh: '开关与勾选' },
    { key: 'sliders', en: 'Sliders & dials', zh: '滑块与旋钮' },
    { key: 'inputs', en: 'Inputs & forms', zh: '输入与表单' },
    { key: 'menus', en: 'Menus & navigation', zh: '菜单与导航' },
    { key: 'lists', en: 'Cards & lists', zh: '卡片与列表' },
    { key: 'loaders', en: 'Loaders & progress', zh: '加载与进度' },
    { key: 'status', en: 'Status & feedback', zh: '状态与反馈' },
    { key: 'text', en: 'Text & numbers', zh: '文字与数字' },
    { key: 'charts', en: 'Charts & data', zh: '图表与数据' },
    { key: 'models', en: '3D models', zh: '3D 模型' },
  ];

  const TYPE = {
    // 12 Miniature
    miniature: `charts charts charts text sliders charts loaders toggles sliders sliders sliders charts
                sliders sliders charts sliders toggles sliders sliders sliders sliders sliders sliders sliders
                status charts status loaders toggles loaders charts charts charts charts charts charts`,
    // 13 Scale · the handover's interleaved order
    scale: `sliders charts charts charts charts sliders loaders charts charts sliders sliders charts
            charts charts sliders charts sliders sliders sliders charts sliders charts charts loaders
            sliders sliders text sliders charts status sliders charts text sliders sliders charts`,
    // 14 Light
    light: `loaders menus menus sliders toggles toggles buttons text toggles sliders sliders menus
            toggles lists menus toggles loaders buttons buttons sliders sliders toggles sliders sliders
            inputs inputs inputs buttons buttons status loaders status status charts charts buttons`,
    // 10 Rapport
    '16': `inputs inputs inputs inputs lists inputs status inputs inputs inputs menus inputs
           status status inputs status status status status status lists lists inputs inputs
           menus text inputs inputs inputs inputs inputs menus charts text lists status`,
    // 11 Intuition
    '17': `sliders sliders inputs status sliders inputs text sliders inputs sliders lists lists
           charts charts charts charts charts charts charts inputs charts inputs charts charts
           sliders text text menus sliders sliders lists menus text toggles sliders menus`,
    // 09 AI · Ask, Work, Answer
    '15': `inputs menus inputs inputs buttons menus lists charts toggles inputs menus inputs
           loaders lists status buttons loaders lists loaders inputs status charts status buttons
           text text status text menus inputs lists text charts buttons lists lists`,
    // 08 Tactile
    '14': `lists sliders inputs buttons buttons lists sliders inputs buttons loaders toggles buttons
           menus buttons sliders buttons buttons text text text text lists status inputs
           charts inputs inputs inputs inputs toggles toggles menus menus status loaders menus`,
    '12': 'lists',
    '13': 'models models',
    // 01 Elastic
    '04': `loaders inputs toggles menus loaders buttons loaders loaders menus toggles loaders toggles
           lists loaders buttons buttons buttons toggles sliders inputs menus lists sliders lists
           menus loaders buttons loaders menus toggles toggles sliders toggles text lists buttons`,
    // 02 Instant
    '05': `loaders buttons loaders status loaders loaders sliders status inputs menus buttons loaders
           menus status status status status text buttons toggles toggles toggles status loaders
           buttons buttons loaders status lists loaders text status lists inputs loaders loaders`,
    // 03 Mechanisms
    '06': `status inputs buttons menus toggles loaders menus lists buttons lists status inputs
           inputs menus status buttons lists inputs inputs toggles lists lists status lists
           sliders inputs buttons toggles buttons sliders buttons buttons buttons buttons status status`,
    // 04 Instruments
    '07': `sliders sliders sliders sliders sliders sliders menus menus buttons toggles toggles lists
           inputs inputs inputs inputs inputs inputs status lists inputs menus menus menus
           sliders inputs toggles inputs toggles toggles menus status lists buttons status menus`,
    // 05 Essentials
    '08': `buttons loaders inputs status menus toggles status loaders buttons loaders inputs status
           loaders toggles status buttons buttons sliders buttons inputs sliders loaders inputs loaders
           status buttons inputs status loaders buttons sliders menus buttons lists buttons inputs`,
    // 06 Blocks · source 11
    '11': `sliders charts charts lists charts loaders toggles
           text menus charts status charts charts inputs lists inputs lists`,
    // 06 Blocks · source 09
    '09': `status charts charts charts lists charts text`,
    // 07 Dimensions · depth, height, breadth (12 each)
    '10': `lists lists lists lists lists menus lists menus buttons lists menus lists
           menus lists buttons loaders lists sliders status charts inputs menus buttons status
           lists menus lists buttons sliders toggles inputs sliders inputs sliders inputs buttons`,
  };
  for (const k in TYPE) TYPE[k] = TYPE[k].trim().split(/\s+/);

  /* What each set is, in a line (from the set notes). */
  const ABOUT = {
    miniature: ['Follow a sorting line, assemble with a robot arm and model the moon’s phases.', '拨动分拣线、操纵机械臂装配，沿月球外圈观察月相。'],
    scale: ['Read a tape measure, watch an hourglass flip and follow the sun over the horizon.', '读卷尺上的刻度，看沙漏翻转，沿地平线观察日出日落。'],
    light: ['Turn a volume knob, flip through pages and press to confirm.', '转动音量旋钮，拨动翻牌翻页，长按确认。'],
    '16': ['Paste an address, type a date in words or preview a change before committing.', '粘贴整段地址，用一句话填日期，提交前先看改动影响。'],
    '17': ['Shape easing curves, explore data and scrub through media.', '拖出缓动曲线，沿图表探索数据，逐帧预览画面。'],
    '15': ['Compose a prompt, review an agent’s plan and compare answers.', '写下提问，审阅智能体的执行计划，并排比较回答。'],
    '14': ['Tear a ticket, fan out color swatches and flick a ruler to set letter spacing.', '撕开票根，展开扇形色卡，拨动滚尺调整字距。'],
    '10': ['Explore depth, height and breadth through stacks, lifts and stretches.', '用叠层、提拉和拉伸，感受深度、高度与广度。'],
    '04': ['Springy loops: toggles, tab bars, dials and loaders with a little overshoot.', '带回弹的循环动效：开关、标签栏、旋钮与加载动画。'],
    '05': ['Timed micro-interactions: loaders, reactions, toggles, status and text.', '按节奏循环的微交互：加载、点赞、开关、状态与文字。'],
    '06': ['Operated, not watched: mechanisms borrowed from gears, latches, cameras and records.', '可以亲手操作：从齿轮、卡扣、相机和唱片里借来的机械原理。'],
    '07': ['Atomic web controls done precisely: sliders, pickers, menus, inputs and switches.', '精确的原子级网页控件：滑块、选择器、菜单、输入框与开关。'],
    '09': ['Glass cards, 3D models, data charts and interactive controls.', '流体玻璃、亚克力卡片、3D 模型、数据图表与交互控件。'],
    '08': ['Everyday components real products ship: buttons, badges, sheets, uploads and status.', '真实产品里天天用到的组件：按钮、徽标、面板、上传与状态。'],
  };

  /* Set 07 is one file per component, in this order; the other sets are one file each. */
  const SET07 = `vernier-slider number-scrub push-range log-duration tape-picker ring-range fisheye-list
    safe-triangle-menu split-button tristate-check swipe-check sort-header format-mask ghost-complete
    token-search hotkey-recorder count-ring inline-edit intent-tooltip tree-branch find-bar index-scrubber
    ellipsis-pager sibling-crumbs detent-stepper aspect-lock unit-toggle reset-dot optimistic-switch
    guarded-switch priority-toolbar shortcut-reveal peek-link dismiss-chip spotlight-hint snooze-picker`
    .trim().split(/\s+/).map((n, i) => `set-07/${String(i + 1).padStart(2, '0')}-${n}.js`);

  /* Files a page needs to show one component. */
  const reactSets = new Set(['10', '16', '17']);
  const files = (setId, index) => reactSets.has(setId)
    ? { css: ['set-07/kit.css'], js: ['core.js', 'set-07/kit.js', `set-${setId}-cards.js`] }
    : setId === '07'
    ? { css: ['set-07/kit.css'], js: ['core.js', 'set-07/kit.js', SET07[index]] }
    : { css: [`set-${setId}.css`], js: ['core.js', `set-${setId}.js`] };

  return { TYPES, TYPE, ABOUT, files, reactSets };
})();
