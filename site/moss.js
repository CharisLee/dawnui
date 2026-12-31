/*
 DawnUI / on-page guide; no network inference, no microphone, no model replacement.
 Runs the original local document in a same-origin iframe, on first open on mobile.
*/
(()=>{
'use strict';
if(typeof Gallery==='undefined'||document.getElementById('mg'))return;
const G=Gallery,home=document.querySelector('.hp-hero');
const navEl=document.querySelector('.hp-nav');
if(!navEl)return;
const GALLERY_URL=new URL('../components/',document.currentScript.src).href;
const VIEWER=new URL('moss/viewer.html',document.currentScript.src).href;
const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^a-z0-9\u3400-\u9fff.]+/g,' ').trim();
const compact=s=>norm(s).replaceAll(' ','');
const dict=[
 ['Professor Codex',/codex|教授/],
 ['MOSS',/moss|550w|机械臂|悬臂|爆炸图/],
 ['Glass Metrics',/流体玻璃|液态玻璃|fluid ?glass/],
 ['Thermostat',/温控|空调|thermostat/],
 ['Energy Bars',/用电|能耗|energy bars/],
 ['Dot Revenue',/点阵收入|收入点阵|dot revenue/],
 ['Plan Picker',/套餐|plan picker/],
 ['Spending Donut',/环形图|支出分布|donut chart/],
 ['Savings Goals',/储蓄|存钱|savings goals/],
 ['Private Balance',/隐私账户|隐藏余额|private balance/],
 ['Matrix Digits',/点阵数字|matrix digits/],
 ['Day Timeline',/日程|时间轴|day timeline/],
 ['Paired Ranges',/区间图|双序列|paired ranges/],
 ['Scan Pulse',/扫描状态|扫描环|scan pulse/],
 ['Signal Monitor',/多通道|信号监测|signal monitor/],
 ['Forecast Band',/预测|forecast/],
 ['Command Search',/命令搜索|命令面板|command (search|palette)/],
 ['Approval Queue',/审批|approval queue/],
 ['Export Panel',/导出|export panel/],
 ['Detent Dial',/旋钮|拨盘|dial|knob/],
 ['Download Ring',/下载.*进度|download progress/],
 ['Vernier Slider',/游标|精度|精密|精确|微调|精细|精调|细调|小数|卡尺|0\.1|精準|精准|precision|precise|fine.?tun|fine.?control|vernier|accurat|tenths/],
 ['Push Range',/双滑|双向|双端|区间|上下限|range slider|between|two handles/],
 ['Ring Range',/环形区间|环形滑|环形范围|ring range|circular range/],
 ['Log Duration',/对数|时间跨度|时长|logarithmic|duration/],
 ['Hotkey Recorder',/录制快捷键|快捷键录|按键录|热键|record.*key|hotkey|keybind|keyboard shortcut/],
 ['Aspect Lock',/比例锁|锁.*[宽高比]|等比|长宽比|宽高比|aspect ratio|lock ratio/],
 ['Guarded Switch',/保险|防误|误触|误操作|安全开关|二次确认|accident|safety|safe switch|guarded/],
 ['Day Night',/日夜|暗色|深色|黑夜|夜间|昼夜|明暗|主题切换|dark|light mode|night|theme/],
 ['Heart Burst',/爱心|喜欢|点赞|小红心|heart|like button|favorite/],
 ['Jelly Pad',/果冻|弹性按钮|回弹按钮|弹一下|软弹|jelly|squish|bouncy button/],
 ['Vinyl Scrub',/黑胶|唱片|搓碟|打碟|vinyl|turntable/],
 ['Drop Zone',/拖放|拖拽上传|拖动上传|文件上传|传文件|文件投放|拖.*文件|drop zone|file drop|drag.*upload/],
 ['Bottom Sheet',/底部|向上弹|抽屉|bottom sheet|bottom drawer/],
 ['Peel Reveal',/贴纸|揭开|撕开|sticker|peel/],
 ['Token Search',/搜索条件|多条件|范围搜索|token|scoped/],
 ['PIN Entry',/验证码|密码输入|短信|六位|输入码|one.time|otp|pin code/],
 ['Password Strength',/密码强度|密码等级|strength/],
 ['Eye Reveal',/显示密码|看密码|密码可见|明文|show password|reveal password/],
 ['Mic Mute',/麦克风|静音|mute|microphone/],
 ['Tape Picker',/尺子|卷尺|标尺|ruler/],
 ['Copy Done',/复制成功|复制反馈|复制完成|copy feedback/],
 ['Skeleton Load',/占位|骨架|skeleton|placeholder/],
 ['Swipe Confirm',/滑动确认|滑动解锁|slide to|swipe.*confirm/],
 ['Progress Bar',/进度条|线性进度|progress bar/],
 ['Signature',/手写|签字|签名|sign here|handwriting/],
 ['Face ID',/人脸|面部|刷脸|面容|face ?id/],
 ['Brightness',/亮度|brightness/],
 ['Rubber Stamp',/盖章|印章|审核|stamp/],
 ['Inline Edit',/原地编|行内编|双击编辑|inline edit/],
 ['Tree Branch',/树状|树形|文件夹|tree view/],
 ['Eyedropper',/吸色|取色|颜色选|color pick/],
 ['Liquid Dates',/日期选|选日期|date picker/],
 ['Voice Pulse',/声波|波纹音|voice wave/],
 ['Optimistic Switch',/乐观更新|optimistic/],
 ['Number Scrub',/数字拖动|拖.*数字|拖.*数值|scrub.*number/]
];
const types={models:/3d *模型|三维模型|3d *models?|\b(glb|gltf)\b|机器人/,charts:/charts?|图表|柱状图|环形图/,buttons:/button|action|按钮|按键/,sliders:/slider|slide bar|滑块|滑条|旋钮|拨盘|调节器|dial/,toggles:/toggle|switch|check box|checkbox|开关|勾选|复选/,menus:/menu|navigation|菜单|侧栏|导航/,loaders:/loading|loader|waiting|spinner|加载|等待|进度|转圈/,lists:/card|list|卡片|列表/,inputs:/input|form field|输入|表单|文本框/,status:/status|feedback|状态|反馈/,text:/numbers|typography|数字|文字/};
const index=G.entries.map(e=>{const it=e.it,ty=G.typeOf[e.type];
return {e,title:[compact(it.en),compact(it.zh)],set:[compact(e.set.name.en),compact(e.set.name.zh)],manual:e.hands,
 lab:norm([it.en,it.zh].join(' ')),body:norm([it.searchAliases || "", e.sourceName.en, e.sourceName.zh, it.dEn,it.dZh,...(it.how||[]),ty.en,ty.zh].join(' '))}});
function rank(raw){
 const q=norm(raw),k=compact(q);if(!k)return[];
 const names=new Set(dict.filter(x=>x[1].test(q)).map(x=>x[0])),cats=Object.keys(types).filter(z=>types[z].test(q));
 const hands=/可上手|可操作|能操作|可以拖|可交互|可拖动|hands.?on|interactive/.test(q),auto=/自动播放|自动循环|自动动|auto.?play|loops? by itself/.test(q);
 const useful=q.replace(/有没有|有没|有没有什么|我想要|能不能|帮我|给我|推荐|需要|一个|一些|一点|哪种|什么|找找|请问|用来|怎么|可以|比较|组件|能够|哪些|我想|来个|能否|的|吗|么|呢/g,' ');
 const words=new Set((useful.match(/[a-z]{2,}[0-9]*|[0-9]+\.[0-9]+/g)||[]).filter(w=>!/^((a|the|there|i|we|me|is|an|for|with|more|show|you|like|to|have|any|do|want|can|it|what|that|give|could|please|need|something|find|are|this|look|of|or|and|in|component|components|some|make|one|how|would|which|feel))$/.test(w)));
 for(const v of useful.match(/[\u3400-\u9fff]+/g)||[]){if(v.length>=2)words.add(v);for(let j=0;j<v.length-1;j++)words.add(v.slice(j,j+2))}
 return index.map(o=>{
  let points=o.title.includes(k)?10000:0;
  if(o.set.some(z=>k.includes(z)))points+=43;
  if(o.title.some(z=>z.length>1&&k.includes(z)))points+=135;
  if(names.has(o.e.it.en))points+=o.e.it.en==='Vernier Slider'&&names.size>1?95:230;
  if(cats.includes(o.e.type))points+=29;
  if((/滑块|slider/.test(q))&&o.e.sid==='07'&&o.e.type==='sliders')points+=22;
  if(/滑块|slider/.test(q)&&/旋钮|dial|knob/.test(o.lab))points-=20;
  if((hands&&o.manual)||(auto&&!o.manual))points+=!names.size&&!cats.length?22:8;
  for(const w of words){if(o.lab.includes(w))points+=w.length>2?37:21;else if(o.body.includes(w))points+=w.length>2?9:5}
  return {e:o.e,points}
 }).filter(x=>x.points>=14||x.points>=5&&words.size<=1).sort((a,b)=>b.points-a.points).map(x=>x.e)
}

const $=id=>document.getElementById(id), L=(en,zh)=>LANG==='zh'?zh:en;
const node=(tag,cls,str)=>{let x=document.createElement(tag);if(cls)x.className=cls;if(str!=null)x.textContent=str;return x};
const button=(cls,name,fn)=>{let b=node('button',cls,name);b.type='button';b.onclick=fn;return b};

const arrow='<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16M13 5l7 7-7 7"/></svg>';
const rack=node('div','mg-rack');rack.id='mgRack';
const box=node('div');box.id='mgUnit';box.setAttribute('aria-hidden','true');box.innerHTML='<div class="mg-backup"></div>';
const openBtn=button('mg-open',null,()=>{if(!pane.hidden)close();else{open(true);restore=openBtn}});openBtn.id='mgOpen';
openBtn.innerHTML='<span class="mg-invite">'+T('Ask MOSS','问 MOSS')+arrow+'</span>';
openBtn.setAttribute('aria-expanded','false');openBtn.setAttribute('aria-controls','mg');openBtn.setAttribute('aria-haspopup','dialog');openBtn.setAttribute('aria-keyshortcuts','Control+K Meta+K');
rack.append(box,openBtn);
const pane=node('section','mg');pane.id='mg';pane.hidden=true;pane.setAttribute('role','dialog');pane.setAttribute('aria-modal','false');pane.tabIndex=-1;
pane.innerHTML='<header class="mg-top"><div><strong>MOSS</strong><span class="mg-by">'+T('Local guide','本地检索')+'</span></div><div class="mg-menu">'+
 '<button type="button" id="mgTrail" hidden>'+T('History','对话记录')+'</button><button type="button" id="mgNew" hidden>'+T('Start over','重新开始')+'</button>'+
 '<button type="button" id="mgClose"><svg viewBox="0 0 24 24" height="17" width="17" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><path d="m5 5 14 14M19 5 5 19"/></svg></button></div></header>'+
 '<div class="mg-sheet"><section class="mg-chat"><div id="mgBody"><div id="mgStream" aria-live="polite" aria-atomic="false"></div>'+
 '<div id="mgHistory" hidden></div>'+
 '<section id="mgPick" hidden><div id="duLive"></div><div class="mg-meta"><span id="mgLabel"></span><h3 id="mgName"></h3><div class="mg-controls">'+
 '<button type="button" id="mgTry">'+icon('expand',14)+T('Try it','放大试用')+'</button><button id="mgCopy" type="button">'+icon('copy',14)+T('Copy HTML','复制 HTML')+'</button></div>'+
 '<div class="mg-more"><button type="button" id="mgNext">'+T('Another option','换一个')+arrow+'</button><a id="mgLink" target="_blank" rel="noopener noreferrer">'+T('In gallery','组件库')+' ↗</a></div></div></section>'+
 '</div><div id="mgNote" role="status"></div><form id="mgForm"><input type="text" id="mgQuestion" maxlength="175" autocomplete="off" spellcheck="false"><button id="mgSend" type="submit">'+arrow+'</button></form></section>'+
 '</div><footer class="mg-foot"><span id="mgState"><b></b><span></span></span><button type="button" id="mgFold">'+T('Hide launcher','收起入口')+'</button><a id="mgOrigin" target="_blank" rel="noopener">'+T('View original','查看原机')+' ↗</a></footer>';
navEl.after(rack,pane);
const q=$('mgQuestion'),stream=$('mgStream'),slot=$('duLive'),unit=$('mgUnit'),history=$('mgHistory'),pick=$('mgPick'),trail=$('mgTrail'),next=$('mgNext');
let frame,viewer,asset,latest='home',ready=false,selected=null,rows=[],cursor=0,stored=[],active=null,source=null,job=0,prev=null,now='base',ticket=0;
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const stateCopy={
 base:['Ready','等待提问'],input:['Receiving text','接收文字'],search:['Searching DawnUI','检索组件'],pick:['Preview ready','已打开示例'],copy:['Copied','已复制'],help:['Guide','使用说明'],miss:['Try another term','等待补充'],try:['Preview open','试用中']
};
function state(k){
 now=k;pane.dataset.state=k;
 $('mgState').lastElementChild.textContent=unit.dataset.ready==='fallback'?L('Still preview','静态预览'):L(...stateCopy[k])
}
// The public range inputs of the original exhibit provide calibrated limits and easing.
// Use the existing preset samples as control values; no duplicate model or render loop.
const headlight=node('i');headlight.id='mgOptical';headlight.hidden=true;unit.append(headlight);
const originalControls=['yaw','pitch','swing','focus','iris','energy'];
let cueNo=0,settle=0,projection=0,replyClock=0;
function interrupt(){
 ++cueNo;clearTimeout(settle);cancelAnimationFrame(projection);
 headlight.hidden=true;delete rack.dataset.ack;
}
function nextTurn(){++ticket;++job;clearTimeout(replyClock);interrupt()}
function calibrate(p){
 for(const key of originalControls){
  if(!(key in p))continue;
  const el=frame.contentDocument.getElementById(key),factor=['focus','iris','energy'].includes(key)?100:1;
  const n=Math.max(+el.min,Math.min(+el.max,Math.round(p[key]*factor)));
  if(+el.value===n)continue;
  el.value=String(n);el.dispatchEvent(new frame.contentWindow.Event('input',{bubbles:true}))
 }
}
// Real preview and example centers, not the pointer's last position.
function target(e){
 const a=unit.getBoundingClientRect(),b=e?.getBoundingClientRect();
 if(!b?.width)return {yaw:-22,pitch:phone.matches?-13:11};
 const dx=b.x+.5*b.width-(a.x+.40*a.width),dy=b.y+.5*b.height-(a.y+.51*a.height);
 const yaw=Math.atan2(dx,Math.max(innerWidth*.53,350))*180/Math.PI;
 const pitch=Math.atan2(dy,Math.max(innerHeight*.84,475))*180/Math.PI;
 return {yaw:Math.max(-37,Math.min(37,yaw)),pitch:Math.max(-20,Math.min(26,pitch))}
}
function confirmLight(ms,returnKey){
 if(!ready||reduce.matches)return;
 const id=cueNo,begin=performance.now();let frames=0;
 const focus=viewer.rig.carriage,p=new frame.contentWindow.THREE.Vector3();
 // Status lamp follows the original optical peak in screen space. It is only a UI
 // highlight: the actual intensity command goes through the device's energy slider.
 rack.dataset.ack='true';
 const project=()=>{
  if(id!==cueNo||!ready)return;
  if(frames++>2 && performance.now()-begin>=ms){relay(returnKey);return}
  focus.localToWorld(p.set(0,0,9.92));p.project(viewer.camera);
  headlight.style.left=(50+50*p.x)+'%';headlight.style.top=(50-50*p.y)+'%';
  headlight.hidden=false;projection=requestAnimationFrame(project)
 };
 project()
}
function relay(k){
 interrupt();latest=k;rack.dataset.cue=k;
 if(!ready||!viewer)return;
 if(reduce.matches){viewer.setMode('base');return}
 const sample=(id,t)=>viewer.motion.sample(id,t).pose;
 const attend=sample('look',1.29),sweep=sample('scan',2.73),locked=sample('scan',1.86),cold=sample('cold',1.65);
 const id=cueNo,after=(delay,key)=>{settle=setTimeout(()=>{if(id===cueNo)relay(key)},delay)};
 const side=phone.matches?-1:1;
 // Every command supersedes the previous one. Manual controls are already damped;
 // the parent never writes to meshes, cameras, geometry, or original animation data.
 if(k==='home'){viewer.setMode('awake');return}
 if(k==='base'||k==='open'){
  viewer.setMode('awake');calibrate({...cold,yaw:locked.yaw*.72,swing:locked.swing,pitch:side*15,energy:1.3});
  if(active?.e&&k==='open')after(700,'pick');
  return
 }
 if(k==='input'){calibrate({...attend,yaw:-5,pitch:side*21,focus:.81});return}
 if(k==='search'){calibrate({...sweep,pitch:side*5});return}
 if(k==='another'){calibrate({...sample('scan',3.18),pitch:side*4});return}
 if(k==='pick'||k==='try'){
  const aim=target(k==='try'?$('zoom').querySelector('.z-stage'):slot);
  calibrate({...locked,...aim,swing:k==='try'?13:-11,iris:k==='try'?.87:.53,
      energy:1.2,focus:k==='try'?.32:.88});return
 }
 if(k==='touch'){
  const aim=target(slot);
  calibrate({...attend,...aim,pitch:aim.pitch+7*side,iris:.89,energy:1.36,focus:.30,swing:.5});
  after(510,'pick');return
 }
 if(k==='miss'){calibrate(sample('reject',2.71));after(970,'help');return}
 if(k==='copy'){
  calibrate({...cold,energy:1.5,focus:.92,iris:.98});confirmLight(720,Z.open?'try':active?.e?'pick':'help');return
 }
 if(k==='history'){calibrate({...sweep,yaw:-27,pitch:-8,focus:.75,energy:.87});return}
 if(k==='help'){calibrate(attend);return}
 viewer.setMode('awake')
}
reduce.addEventListener('change',()=>relay(pane.hidden?'home':latest));

function fallback(){
 interrupt();ready=false;unit.dataset.ready='fallback';state(now)
}
function mount(){
 if(frame)return;
 $('mgOrigin').href=VIEWER;
 frame=node('iframe');frame.id='mgOriginal';frame.tabIndex=-1;
 frame.setAttribute('aria-hidden','true');frame.setAttribute('allow','microphone \'none\'; camera \'none\'; autoplay \'none\'');
 frame.title='550W';
 frame.onload=()=>{
  try{
   viewer=frame.contentWindow.MOSS;
   if(!viewer)return fallback();
   const doc=frame.contentDocument;doc.getElementById('hud').hidden=true;doc.getElementById('viewport').tabIndex=-1;
   // Host presentation only. Same stage, same light, same model. Hide the
   // exhibition's backdrop so the actual ceiling plate attaches to DawnUI.
   const sky=viewer.world.children.find(m=>m.geometry?.type==='SphereGeometry'&&m.material?.uniforms?.viewSize);
   if(!sky||!viewer.renderer.getContext().getContextAttributes()?.alpha)return fallback();
   doc.documentElement.style.colorScheme='light';frame.style.colorScheme='light';
   for(const el of [doc.documentElement,doc.body,doc.getElementById('workspace')]) el.style.background='transparent';
   sky.visible=false;viewer.renderer.setClearColor(0,0);
   frame.setAttribute('inert','');
   viewer.selectView(1,true);viewer.setMode('awake');
   // First show the resting rig; this is especially important on a cold mobile
   // open. Only the latest requested control state is allowed to take over.
   frame.contentWindow.requestAnimationFrame(()=>frame.contentWindow.requestAnimationFrame(()=>{
     if(unit.dataset.ready==='fallback')return;
     ready=true;unit.dataset.ready='true';relay(latest);state(now)
   }));
   unit.dataset.parts=String(viewer.state().parts.parts);
   doc.getElementById('viewport').addEventListener('webglcontextlost',fallback)
  }catch{fallback()}
 };
 frame.onerror=fallback;
 frame.src=VIEWER;
 frame.style.colorScheme='light';unit.append(frame);sizeMount()
}
const reopen=button('mg-reopen',null,()=>{fold(false);openBtn.focus({preventScroll:true})});reopen.id='mgUnfold';reopen.hidden=true;
reopen.innerHTML='<svg aria-hidden="true" width="15" height="15" viewBox="0 0 16 16" fill="none"><path d="M11 3 6 8l5 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
rack.append(reopen);
function fold(hide){
 if(hide)close(false);
 openBtn.hidden=hide;reopen.hidden=!hide;rack.toggleAttribute('data-folded',hide);
 if(hide)reopen.focus({preventScroll:true});
}
$('mgFold').onclick=()=>fold(true);
let press=null;
openBtn.addEventListener('touchstart',e=>{press=e.touches[0]?.clientX},{passive:true});
openBtn.addEventListener('touchend',e=>{if(press!==null&&e.changedTouches[0]?.clientX-press>22){if(e.cancelable)e.preventDefault();fold(true)}press=null},{passive:false});
const phone=matchMedia('(max-width: 900px)');
const wideItem=document.querySelector('.hp-main .hp-wide-item');
// Mobile: a fixed safe-area launcher; do not scan hundreds of links on every scroll.
let parkJob=0;
function park(){
 parkJob=0;if(!phone.matches||!pane.hidden||openBtn.hidden||Z.open)return;
 const rect=rack.getBoundingClientRect();
 const wide=wideItem?.getBoundingClientRect();
 const dock=wide && wide.height>0 && wide.bottom>rect.top-5 && wide.top<rect.bottom+5;
 rack.toggleAttribute('data-glass-edge',!!dock);
}
function queuePark(){if(phone.matches&&!parkJob)parkJob=requestAnimationFrame(park)}
// Only the special full-width glass editor needs to change docking style.
if(wideItem){
 window.addEventListener('scroll',queuePark,{passive:true});
 new ResizeObserver(queuePark).observe(wideItem);
}
const nav=navEl;
function sizeMount(){
 if(!frame)return;
 const scale=unit.getBoundingClientRect().height/606;
 if(scale>0)frame.style.transform='scale('+scale+')'
}
function adjust(){
 const visual=window.visualViewport;
 const room=visual?.height||innerHeight;
 const offset=Math.max(0,innerHeight-room-(visual?.offsetTop||0));
 const navHeight=Math.round(nav.getBoundingClientRect().bottom);
 document.documentElement.style.setProperty('--mg-nav',navHeight+'px');
 document.documentElement.style.setProperty('--mg-height',Math.round(room)+'px');
 document.documentElement.style.setProperty('--mg-bottom',Math.round(offset)+'px');
 if(!phone.matches){
  if(openBtn.hidden)fold(false);
  const spans=home?Array.from(home.querySelectorAll('h1 .hp-l span')):[];
  if(spans.length){
   const end=Math.max(...spans.map(el=>el.getBoundingClientRect().right));
   const width=Math.min(158,innerWidth-end-22,innerWidth*.093);
   document.documentElement.style.setProperty('--mg-width',Math.max(92,Math.floor(width))+'px')
  }
 }
 sizeMount();queuePark();
}
new ResizeObserver(adjust).observe(nav);
new ResizeObserver(sizeMount).observe(unit);
window.addEventListener('resize',adjust,{passive:true});
window.visualViewport?.addEventListener('resize',adjust,{passive:true});
window.visualViewport?.addEventListener('scroll',adjust,{passive:true});
phone.addEventListener('change',adjust);
document.fonts?.ready.then(adjust);
let restore=null;
function open(focus=true){
 if(Z.open)return;
 if(openBtn.hidden)fold(false);
 if(pane.hidden){
  restore=document.activeElement===document.body?openBtn:document.activeElement;
  pane.hidden=false;rack.dataset.open='true';openBtn.setAttribute('aria-expanded','true');
  if(!active)welcome();else{selected=active.e;rows=active.rows;cursor=active.cursor;paint(active)}
  mount();state(active?.k||'base');relay('open');adjust()
 }
 if(focus)(phone.matches?pane:q).focus({preventScroll:true})
}
function close(refocus=true){
 if(pane.hidden)return;
 nextTurn();pane.hidden=true;$('mgNote').textContent='';delete rack.dataset.open;openBtn.setAttribute('aria-expanded','false');
 relay('home');
 queuePark();
 if(refocus)(restore?.isConnected?restore:openBtn).focus({preventScroll:true})
}
document.addEventListener('pointerdown',ev=>{
 if(!pane.hidden&&!Z.open&&!rack.contains(ev.target)&&!pane.contains(ev.target)&&!$('zoom').contains(ev.target))close(false)
},true);
function limit(){
 const z=!$('zoom').hidden;rack.toggleAttribute('inert',z);pane.toggleAttribute('inert',z);
 const guided=z&&!pane.hidden&&now==='try';
 rack.classList.toggle('mg-below',z&&!guided);pane.classList.toggle('mg-below',z);
 rack.toggleAttribute('data-guided',guided);$('zoom').toggleAttribute('data-guided',guided);
 if(guided){if(typeof fitZoom==='function')fitZoom();relay('try')}

}
new MutationObserver(limit).observe($('zoom'),{attributes:true,attributeFilter:['hidden']});

const title=e=>L(e.it.en,e.it.zh);
const cardCache=new Map();
function duplicate(e){
 if(cardCache.has(e))return cardCache.get(e);
 const item={...e,el:null,built:false,it:{...e.it,card:null,stage:null,previewOnly:e.sid === '15' ? false : e.it.previewOnly}};item.it._e=item;
 G.makeItem(item,{compact:true,onOpen:()=>show()});
 const tile=item.it.card;tile.classList.add('z-inner');tile.tabIndex=-1;tile.removeAttribute('role');
 tile.addEventListener('click',ev=>ev.stopPropagation());
 cardCache.set(e,item);return item
}
function scale(){
 const t=slot.querySelector('.hp-tile');if(!t||pick.hidden)return;
 const r=slot.getBoundingClientRect();const zoom=Math.min((r.width-7)/164,(r.height-6)/136,1.4);
 t.style.setProperty('--mg-fit',Math.max(.41,zoom).toFixed(3))
}
new ResizeObserver(scale).observe(slot);
let lastTouch=-Infinity;
const tryInline=e=>{
 if(!selected||pane.hidden||Z.open||e.isComposing||e.key==='Tab'||e.key==='Escape')return;
 const ts=performance.now();
 if(ts-lastTouch<400)return;
 lastTouch=ts;relay('touch')
};
slot.addEventListener('pointerdown',tryInline,{passive:true,capture:true});
slot.addEventListener('keydown',tryInline,true);

function show(){
 if(!selected)return;
 nextTurn();state('try');const e=duplicate(selected);
 $('zoom').setAttribute('data-guided','');G.open([e],e)
}
new MutationObserver(()=>{if($('zoom').hidden&&now==='try'){nextTurn();state('pick');relay('pick');queueMicrotask(()=>$('mgTry').focus({preventScroll:true}))}}).observe($('zoom'),{attributes:true,attributeFilter:['hidden']});
function renderCard(e){
 if(!e){pick.hidden=true;slot.replaceChildren();return}
 pick.hidden=false;
 $('mgName').textContent=title(e);
 const disambiguate=G.entries.some(x=>x!==e&&x.it.en===e.it.en&&x.set.id!==e.set.id);
 $('mgLink').href=(window.DawnOffline?'https://dawnui.csuyincs.dpdns.org/components/':GALLERY_URL)+'?q='+encodeURIComponent(e.it.en)+(disambiguate?'&set='+e.set.id:'');
 $('mgLabel').textContent=G.setNo(e.set)+' · '+String(e.number).padStart(2,'0')+'   /   '+L(e.set.name.en,e.set.name.zh);
 const current=duplicate(e);
 if(slot.firstElementChild!==current.el)slot.replaceChildren(current.el);
 scale();source=G.fullSnippet(e).catch(()=>null);
 next.hidden=rows.length<2
}
async function copy(){
 if(!selected||!source)return;
 const e=selected,num=++ticket;
 try{
  const text=await source;if(!text?.startsWith('<!DOCTYPE html>'))throw Error();
  if(num!==ticket||selected!==e||pane.hidden)return;
  const b=node('button');await G.copy(b,text,'');
  if(!/copied|已复制/i.test(b.textContent))throw Error();
  if(num!==ticket||selected!==e||pane.hidden)return;
  state('copy');relay('copy');
  $('mgNote').textContent=L('Copied the complete HTML file. Save it with an .html extension.','完整源码已复制。保存为 .html 文件即可独立打开。')
 }catch{if(num!==ticket||selected!==e||pane.hidden)return;$('mgNote').textContent=L('Open the preview to copy the code manually.','剪贴板不可用，请点「放大试用」后手动复制。')}
}
// Use the native clipboard helper in a guide-initiated detail view too.
let detailNotice=0;
const detailCopy=$('zCopyFull');
detailCopy.addEventListener('click',async e=>{
 if(!Z.open||pane.hidden||now!=='try'||detailCopy.disabled)return;
 e.stopImmediatePropagation();
 const n=++ticket,el=node('button');clearTimeout(detailNotice);
 await G.copy(el,$('zCode').textContent,'');
 if(n!==ticket||!Z.open||pane.hidden||now!=='try')return;
 detailCopy.innerHTML=el.innerHTML;
 if(/copied|已复制/i.test(el.textContent))relay('copy');
 detailNotice=setTimeout(()=>{detailCopy.innerHTML=T('Copy full file','复制完整文件')},1500)
},true);
new MutationObserver(()=>{if($('zoom').hidden){clearTimeout(detailNotice);detailCopy.innerHTML=T('Copy full file','复制完整文件')}}).observe($('zoom'),{attributes:true,attributeFilter:['hidden']});
const samples=[
 ['I need a really precise slider.','有没有精密一点的滑块？'],
 ['How can I prevent accidental toggles?','有没有能防误触的开关？'],
 ['Let visitors drag in a file.','想让访客直接拖放上传文件。']
];
function welcome(){
 stream.replaceChildren();
 pane.dataset.screen='hello';pick.hidden=history.hidden=true;stream.hidden=false;
 stream.append(node('h2','mg-greet',L('What are you building?','你想做什么交互？')),
  node('p','mg-intro',L(`Tell me what should happen. I’ll search DawnUI’s ${G.entries.length} components on your device and bring an example here.`,`不用记名字。说说你想要的效果，我从本地的 ${G.entries.length} 个组件里找给你试。`)));
 const prompts=node('div','mg-prompts');
 for(const pair of samples){
  const b=button('mg-prompt',L(...pair),()=>ask(L(...pair)));b.insertAdjacentHTML('beforeend',arrow);prompts.append(b)
 }
 stream.append(prompts);decorate();state('base')
}
function decorate(){
 const exists=stored.length>0;
 reopen.setAttribute('aria-label',L('Restore the MOSS launcher','恢复 MOSS 入口'));
 openBtn.setAttribute('aria-label',L('Ask MOSS about a DawnUI component','问 MOSS，找一个 DawnUI 组件'));
 openBtn.title=L('Ask MOSS','问 MOSS')+' · '+(/Mac|iPhone|iPad/.test(navigator.platform)?'⌘ K':'Ctrl K');
 $('mgNew').hidden=trail.hidden=!exists;
 q.placeholder=exists?L('Ask a follow-up, or try another idea…','继续问，或说“换一个” …'):L('Tell me what you have in mind…','告诉我你想实现的效果…');
 q.setAttribute('aria-label',q.placeholder);
 $('mgClose').setAttribute('aria-label',L('Close guide','收起站内向导'));
 $('mgSend').setAttribute('aria-label',L('Ask MOSS','向 MOSS 提问'));
 pane.setAttribute('aria-label',L('DawnUI guide','DawnUI 站内向导'));
 trail.textContent=!history.hidden?L('Back','返回'):L('History','对话记录')
}
function response(e,kind='pick'){
 const name=title(e),en=e.it.en;
 if(kind==='usage')return L('Try '+name+' like this: ','试试这样操作「'+name+'」：')+((e.it.how||[])[LANG==='zh'?1:0]||L(e.it.dEn,e.it.dZh));
 if(kind==='next')return (prev?L('Instead of '+title(prev)+', try '+name+'. ','换成「'+name+'」试试。'):L('Try '+name+'. ','试试「'+name+'」。'))+L(e.it.dEn,e.it.dZh);
 if(en==='Vernier Slider')return L('Try the Vernier Slider. Drag across to get close, then pull down and move sideways to adjust by tenths.','我会选「游标滑块」。先横向拖到大概的位置，再往下拉开，左右微调。最后一档可以精确到 0.1。');
 if(en==='Guarded Switch')return L('Try the Guarded Switch. Lifting the cover and flipping the switch are two separate gestures. Tap the lid first.','我会把开关藏在翻盖下面。先掀盖，才能拨动「保险开关」。试着只点一次，看看它会不会误开。');
 if(en==='Drop Zone')return L('Use Drop Zone for a visible landing area. This is the library’s interaction demo, not an upload service.','给文件一个明确的落点。试试「拖放上传」的接收反馈。这里是交互示例，不会把文件传到服务器。');
 return L('I’d try '+name+'. ','我会选「'+name+'」。')+L(e.it.dEn,e.it.dZh)
}
function transcript(){
 history.replaceChildren();
 for(const item of [...stored].reverse()){
  const b=button('mg-history-item',null,()=>{nextTurn();$('mgNote').textContent='';active=item;selected=item.e;rows=item.rows;cursor=item.cursor;paint(item);relay(item.k)});
  b.append(node('span','',item.question),node('p','',item.answer));history.append(b)
 }
}
function paint(a){
 stream.hidden=false;history.hidden=true;pane.dataset.screen='reply';stream.replaceChildren();$('mgBody').scrollTop=0;
 stream.append(node('div','mg-user',a.question),node('p','mg-answer',a.answer));
 renderCard(a.e);decorate();state(a.k)
}
function showAnswer(question,answer,e,k='pick'){
 const a={question,answer,e,cursor,rows:[...rows],k};
 active=a;stored.push(a);if(stored.length>10)stored.shift();
 paint(a);relay(k)
}
function ask(text){
 const question=text.trim().slice(0,175);if(!question)return;
 nextTurn();const token=job;
 q.value='';$('mgNote').textContent='';history.hidden=true;stream.hidden=false;
 if(matchMedia('(pointer:coarse)').matches)q.blur();
 let qn=norm(question);
 if(selected&&/^(复制(完整)?(它的)?(代码|源码|html)?|copy( full)?( html| code)?|复制它)$/.test(qn)){copy();return}
 if(selected&&/^(放大试用|试试|试用|打开|试一下|看源码|open|try it|preview)$/.test(qn)){show();return}
 state('search');relay(/^(换|上一个|再来|another|next|previous)/.test(qn)?'another':'search');
 const nextUp=/^(换个|换一个|再来一个|下一个|还有呢|还有别的吗|有没有别的|another|another one|next|show another)($|\s)/;
 const lastOne=/^(上一个|刚才那个|前一个|previous|go back)$/;
 const usage=/这个怎么|怎么用|怎么使用|怎么操作|如何操作|怎么调|怎么试|如何使用|how do i use|how to use|how does it work/;
 let answer='',e=null,k='pick';
 if(/你是谁|你能做什么|你会做什么|who are you|what can you do/.test(qn)){
  k='help';answer=L('I’m the DawnUI guide. Describe an interaction, then try a working component and take its HTML. I search this site, not the web.','我是 MOSS，在 DawnUI 帮你找组件。你说用途，我把可操作的例子放在这里。我的检索范围只有本站。')
 }else if(/怎么接入|怎么引入|集成|怎么放进|怎么安装|安装依赖|install|integrate|copy into|dependencies/.test(qn)){
  k='help';e=selected;answer=L('Copy HTML gives you a complete file. Save it as demo.html and open it. Start with the isolated example before moving its style and script into your page.','点「复制 HTML」，粘贴到空白文档，保存为 demo.html 就能打开。先单独试，再把样式和脚本合进你的页面。')
 }else if(/商用|收费|授权|许可|commercial|license/.test(qn)){
  k='help';answer=L('DawnUI Free’s original code uses the MIT License, including commercial use. Keep the copyright and license notices. Third-party material follows its own license.','DawnUI Free 的原创代码采用 MIT 协议，允许商用。请保留版权和许可声明。第三方素材遵循各自的许可。')
 }else if(selected&&prev&&prev!==selected&&/比较|区别|对比|哪个好|compare|difference/.test(qn)){
  e=selected;
  const one=prev,two=selected;
  answer=L(title(one)+': '+one.it.dEn+' '+title(two)+': '+two.it.dEn,'「'+title(one)+'」：'+one.it.dZh+'「'+title(two)+'」：'+two.it.dZh);
  if([title(one),title(two)].includes('游标滑块')&&[title(one),title(two)].includes('拖拽数值'))answer='看重手感和微调，我选「游标滑块」。如果已经知道确切数值，选「拖拽数值」：它还能直接输入数字或算式。';
 }else if(selected&&usage.test(qn)&&!/(滑块|开关|switch|slider)/.test(qn)){
  e=selected;answer=response(e,'usage')
 }else if(selected&&(nextUp.test(qn)||lastOne.test(qn))){
  if(rows.length>1){prev=selected;cursor=(cursor+(lastOne.test(qn)?-1:1)+rows.length)%rows.length;e=selected=rows[cursor];answer=response(e,'next')}
  else{e=selected;answer=L('That was the only exact match. Try describing the gesture or what you want to change.','这次只找到一个匹配项。告诉我你想怎么操作，或者想调整什么，我再换个方向找。')}
 }else{
  let list=rank(question);
  if(/accidental.*(toggle|turn|click)/.test(qn))list=rank('Guarded Switch');
  if(/drag.*(in a file|file)|file.*drop/.test(qn))list=rank('Drop Zone');
  if(!list.length){k='miss';answer=L('I couldn’t match that to a DawnUI component. Try describing a gesture, such as “drag to adjust volume”.','没在 DawnUI 里找到。换个说法试试，比如「拖动调音量」或「防误触开关」。')}
  else{prev=selected;rows=list;cursor=0;e=selected=rows[0];answer=response(e)}
 }
 if(!e){selected=null;rows=[];cursor=0}
 pane.dataset.screen='pending';pick.hidden=true;stream.replaceChildren(node('div','mg-user',question),node('p','mg-progress',L('Checking the catalog…','正在查找组件…')));
 const reply=()=>{if(token===job&&!pane.hidden)showAnswer(question,answer,e,k)};
 replyClock=setTimeout(reply,reduce.matches||!ready?10:355)
}
const clear=()=>{
 nextTurn();active=selected=null;prev=null;cursor=0;rows=[];stored=[];q.value='';slot.replaceChildren();$('mgNote').textContent='';
 welcome();relay('base');q.focus({preventScroll:true})
};
q.oninput=()=>{
 if(!q.value.trim())return;
 if(now!=='input'&&now!=='search'){++ticket;state('input');relay('input')}
};

$('mgForm').onsubmit=e=>{e.preventDefault();ask(q.value)};
$('mgClose').onclick=()=>close();$('mgNew').onclick=clear;
$('mgTry').onclick=show;$('mgCopy').onclick=copy;next.onclick=()=>ask(L('Another one','换一个'));
trail.onclick=()=>{nextTurn();if(history.hidden){relay('history');transcript();$('mgNote').textContent='';stream.hidden=pick.hidden=true;history.hidden=false;decorate()}else if(active){paint(active);relay(active.k)}};
document.addEventListener('langchange',()=>{requestAnimationFrame(adjust);
 if(active&&active.e&&active.k==='pick')active.answer=response(active.e);
 if(!pane.hidden){
  if(active){paint(active)}
  else welcome()
 }else decorate()
});
document.addEventListener('keydown',e=>{
 if(e.isComposing||Z.open||e.__fromGallery)return;
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();open();q.select()}
 else if(e.key==='Escape'&&!pane.hidden&&!e.defaultPrevented){close()}
});
window.addEventListener('keydown',ev=>{if(Z.open)ev.__fromGallery=true},true);
document.addEventListener('focusin',e=>{
 if(!pane.hidden&&!Z.open&&!pane.contains(e.target)&&!rack.contains(e.target)&&!$('zoom').contains(e.target)&&!e.target.matches('textarea[readonly]'))close(false)
});
decorate();adjust();
if(!phone.matches)requestAnimationFrame(mount);
phone.addEventListener('change',()=>{if(!phone.matches)mount()})
})();
