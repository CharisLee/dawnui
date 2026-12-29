(()=>{
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s)),root=document.documentElement
const pages=window.DawnInterfaces.filter(p=>p.kind==='apps')
const brands=window.DawnInterfaces.filter(p=>p.kind==='creative')
for(const brand of brands){
 const card=document.createElement('a')
 card.href='/creative/#'+brand.key
 card.innerHTML='<img alt="" width="1280" height="896"><div><b>'+brand.en+'</b><span></span><i aria-hidden="true">↗</i></div>'
 $('.c-brands').append(card)
}
const seg=$('.c-switch'),deck=$('.c-deck'),reduce=matchMedia('(prefers-reduced-motion: reduce)')
let current=2
const path=i=>'/apps/#'+pages[i].key
const name=i=>L(pages[i].en,pages[i].zh)+(pages[i].detailZh ? " · "+L(pages[i].detailEn,pages[i].detailZh) : "")
function position(){
 const chosen=seg.querySelector('[aria-pressed=true]')
 seg.style.setProperty('--pill-x',(chosen.offsetLeft-4)+'px');seg.style.setProperty('--pill-width',chosen.offsetWidth+'px')
}
function display(){
 $$('.c-deck button').forEach((b,i)=>{
  const n=(i-current+pages.length+2)%pages.length-2
  b.dataset.slot=n;b.tabIndex=Math.abs(n)>1?-1:0;b.inert=Math.abs(n)>1
  b.ariaLabel=(n?L('Show ','切换至'):L('Open ','打开'))+name(i)
 })
 $('.c-label').href=path(current);$('.c-label').innerHTML='<small>'+pad2(current+1)+' / '+pad2(pages.length)+'</small>'+name(current)+' ↗'
}
function move(i){current=(i+pages.length)%pages.length;display()}
pages.forEach((page,i)=>{
 const card=document.createElement('button');card.innerHTML='<img alt="" draggable="false">';deck.append(card)
 card.onclick=()=>{if(i===current)location.href=path(i);else move(i)}
 const link=document.createElement('a');link.href=path(i);link.innerHTML='<img alt="" loading="lazy"><b>↗</b><span></span>';$('.c-catalog').append(link)
})
let start=null
deck.addEventListener('touchstart',e=>start=e.touches[0].clientX,{passive:true})
deck.addEventListener('touchend',e=>{let dx=e.changedTouches[0].clientX-start;if(Math.abs(dx)>36){move(current+(dx<0?1:-1));if(e.cancelable)e.preventDefault()}},{passive:false})
$('#backWeb').onclick=()=>move(current-1);$('#nextWeb').onclick=()=>move(current+1)
$('.c-stage').onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();move(current+(e.key==='ArrowLeft'?-1:1));deck.children[current].focus({preventScroll:true})}}
function locale(){
 $('#backWeb').ariaLabel=L('Previous app','上一个应用')
 $('#nextWeb').ariaLabel=L('Next app','下一个应用')
 if(root.dataset.mode==='apps')pages.forEach((page,i)=>{
  const img='web/'+(LANG==='en'&&page.coverEn||page.cover)
  deck.children[i].firstChild.src=img
  const link=$('.c-catalog').children[i];link.querySelector('img').src=img;link.querySelector('span').textContent=name(i)
 })
 if(root.dataset.mode==='creative')brands.forEach((brand,i)=>{
  const card=$('.c-brands').children[i]
  card.firstChild.src='web/'+brand.cover
  card.querySelector('span').textContent=L(brand.detailEn,brand.detailZh)
 })
 document.title=L('DawnUI · Library','DawnUI · 设计库')
 display();position()
}
document.addEventListener('langchange',locale)
function show(mode,animate){
 root.dataset.mode=mode
 for(const b of seg.children)b.setAttribute('aria-pressed',b.dataset.view===mode)
 locale()
 if(animate&&!reduce.matches){
  const [content,preview]={
   parts:['.c-parts','.hp-window'],apps:['.c-web','.c-stage'],creative:['.c-creative','.c-brands']
  }[mode]
  const els=[...$$(content+'.c-copy > *'),$(preview)]
  els.forEach((e,i)=>{e.getAnimations().forEach(a=>a.cancel());e.animate([{opacity:0,transform:'translateY(13px)'},{opacity:1,transform:'none'}],{duration:430,delay:i*42,fill:'backwards',easing:'cubic-bezier(.2,.7,.25,1)'})})
 }
}
for(const b of seg.children)b.onclick=()=>{if(b.dataset.view===root.dataset.mode)return;history.replaceState(null,'','#'+b.dataset.view);show(b.dataset.view,true)}
seg.onkeydown=e=>{
 if(!['ArrowLeft','ArrowRight'].includes(e.key))return
 e.preventDefault()
 const buttons=[...seg.children],index=buttons.indexOf(e.target.closest('button'))
 const next=buttons[(index+(e.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length]
 next.focus();next.click()
}
addEventListener('hashchange',()=>{
 const mode=location.hash==='#web'?'apps':location.hash.slice(1)
 if(mode==='use'&&root.dataset.mode==='creative'){
  show('parts',false)
  $('#use').scrollIntoView()
 }else if(['apps','creative','parts'].includes(mode))show(mode,true)
})
// One continuous background across all three library sections.
const canvas=$('#motion'),ctx=canvas.getContext('2d')
let w,h,last=0,active=true
function size(){const d=Math.min(devicePixelRatio||1,matchMedia('(max-width:680px)').matches?1.25:2);w=canvas.offsetWidth;h=canvas.offsetHeight;canvas.width=w*d;canvas.height=h*d;ctx.setTransform(d,0,0,d,0,0);position();paint(performance.now())}
function paint(ms){
 const t=reduce.matches?0:ms*.00038
 const small=w<680
 ctx.clearRect(0,0,w,h)
 for(let side=0;side<2;side++){
  ctx.save();if(side){ctx.translate(w,0);ctx.scale(-1,1)}
  const span=w*(small?.32:.385)
  const alpha=ctx.createLinearGradient(0,0,span,0)
  alpha.addColorStop(0,'#ff6c20');alpha.addColorStop(.45,'#ff7524bd');alpha.addColorStop(1,'#ff8b4200')
  ctx.strokeStyle=alpha;ctx.globalAlpha=small ? .22 : .32;ctx.lineWidth=.85
  for(let row=0,rows=small?24:36;row<rows;row++){
   let u=row/(rows-1)
   const y=v=>h*(.44+(side?-.065:.03)+(.22+.05*Math.cos(t+side))*(u-.5)+.132*Math.sin(v*5.8+u*2.7+side*2.7+.7*Math.sin(t+side))+.08*Math.sin(2.8*v+u*1.8+t))
   ctx.beginPath()
   for(let j=0,n=small?48:78;j<=n;j++)ctx.lineTo(span*j/n,y(j/n))
   ctx.stroke()
  }
  ctx.restore()
 }
}
function loop(ms){if(active&&!document.hidden&&!reduce.matches&&ms-last>(w<680?66:40)){last=ms;paint(ms)}requestAnimationFrame(loop)}
new IntersectionObserver(([e])=>active=e.isIntersecting).observe(canvas)
new ResizeObserver(position).observe(seg)
addEventListener('resize',size);size();show(root.dataset.mode,false);requestAnimationFrame(loop)
})()
