(() => {
  const strip = document.getElementById('traffic'), root = strip || document.getElementById('insights');
  const src = new URL('traffic.json',document.currentScript.src);
  const fmt = n => n.toLocaleString('en-US');
  const local = t => new Date(Date.parse(t)+28800000).toISOString();
  const day = t => local(t).slice(5,10).replace('-','/');
  const total = (a,m) => a.reduce((s,r)=>s+r[m],0);
  const T = (zh,en) => document.documentElement.lang.startsWith('zh') ? zh : en;
  const arrow = '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 10h14m-6-6 6 6-6 6"/></svg>';
  let data, metric=1, short=false, pending=false, timer, offline=false;
  function status(){
    const el=root.querySelector('.du-sync');
    if(!el)return;
    const stamp=local(data.end).slice(0,16).replace('T',' ');
    const synced=data.syncedAt && local(data.syncedAt).slice(0,16).replace('T',' ');
    const stale=offline || data.syncState==='failed' || (synced && Date.now()-Date.parse(data.syncedAt)>4500000);
    const loading=data.syncState==='refreshing'&&!offline;
    const state=loading?T('正在更新','Refreshing'):stale?T('同步延迟，显示缓存','Delayed · cached'):!synced?T('数据快照','Snapshot'):T('已同步','Synced');
    el.classList.toggle('delayed',!!stale);
    el.title=T('统计截止 ','Through ')+stamp+' UTC+8'+(synced?' · '+T('上次成功同步 ','Last sync ')+synced+' UTC+8':'');
    el.textContent=strip?state+' · '+stamp.slice(5):'Cloudflare · '+T('每小时更新 · 截至 ','Hourly · Through ')+stamp+' UTC+8 · '+state+(synced?' '+synced.slice(11):'');
  }
  const expanded=new Set();
  function series(report,week=false) {
    const values=new Map(report.datetimeHour.map(r=>[Date.parse(r[0]),r]));
    const start=short ? Date.parse(data.end)-86400000 : !week ? Date.parse(data.from) : Math.max(Date.parse(data.from),Date.parse(data.end)-6*86400000-((Date.parse(data.end)+28800000)%86400000));
    const rows=[];
    for(let i=Math.floor(start/3600000)*3600000;i<Date.parse(data.end);i+=3600000)
      rows.push(values.get(i)||[new Date(i).toISOString(),0,0]);
    return rows;
  }
  function home(){
    const rows=series(data,true), peak=Math.max(1,...rows.map(r=>r[1]));
    const bar=rows.map((r,i)=>'<i style="--h:'+100*r[1]/peak+'%;--i:'+i+'"></i>').join('');
    const first=day(rows[0][0]),last=day(data.end);
    root.hidden=false;
    root.innerHTML=`
      <div class="du-count"><span>${T('累计访问次数','Total visits')}</span><b>${fmt(total(data.datetimeHour,1))}</b></div>
      <div class="du-wave"><div><span>${T('近七日访问趋势','Visits · last 7 days')}</span><small>${first} – ${last}</small></div>
      <div class="du-pulse" aria-hidden="true">${bar}</div></div>
      <div class="du-count"><span>${T('累计浏览次数','Total page views')}</span><b>${fmt(total(data.datetimeHour,2))}</b></div>
      <div class="du-go"><strong>${T('访问数据','View traffic')}${arrow}</strong><small>${T('统计始于 ','Since ')}${local(data.from).slice(0,10)}</small><small class="du-sync"></small></div>`;
    status();
    const graph=root.querySelector('.du-pulse'), label=root.querySelector('.du-wave small');
    graph.onpointermove=e=>{
      const r=graph.getBoundingClientRect(),i=Math.min(rows.length-1,Math.max(0,Math.floor((e.clientX-r.left)/r.width*rows.length)));
      const [time,n]=rows[i];
      label.textContent=day(time)+' '+local(time).slice(11,16)+' · '+n;
      graph.querySelector('.hot')?.classList.remove('hot');graph.children[i].classList.add('hot');
    };
    graph.onpointerleave=()=>{label.textContent=first+' – '+last;graph.querySelector('.hot')?.classList.remove('hot')};
  }
  function chart(rows){
    const plot=root.querySelector('.du-plot'),tip=root.querySelector('.du-tip');
    const peak=Math.max(1,...rows.map(r=>r[metric])),max=Math.ceil(peak/(metric===1?10:100))*(metric===1?10:100);
    const bars=rows.map((r,i)=>`<i style="--h:${r[metric]/max*100}%;--i:${i}"></i>`).join('');
    const step=Math.max(1,Math.ceil(rows.length/168));
    const labels=short?[0,6,12,18,rows.length-1]:rows.map((r,i)=>i).filter(i=>i%(24*step)===0);
    plot.innerHTML=`<div class="du-axis">${[1,.75,.5,.25,0].map(v=>'<span>'+fmt(v*max)+'</span>').join('')}</div><div class="du-bars">${bars}</div>
      <div class="du-dates">${labels.map(i=>'<span style="left:'+100*i/rows.length+'%">'+(short?local(rows[i][0]).slice(11,16):day(rows[i][0]))+'</span>').join('')}</div>`;
    const zone=plot.querySelector('.du-bars');
    let active=rows.findIndex(r=>r[metric]===peak);
    function show(i){
      active=Math.max(0,Math.min(i,rows.length-1));
      const [time,v,p]=rows[active],stamp=local(time);
      const lo=short&&active===0?local(data.end).slice(14,16):'00';
      const hi=active===rows.length-1?local(data.end).slice(11,16):local(new Date(Date.parse(time)+3600000).toISOString()).slice(11,16);
      const hour=day(time)+' '+stamp.slice(11,14)+lo+'–'+hi;
      zone.querySelector('.hot')?.classList.remove('hot');
      zone.children[active].classList.add('hot');
      tip.innerHTML=`<span>${hour}</span> <b>${fmt(v)}</b> ${T('访问','visits')} <b>${fmt(p)}</b> ${T('浏览','views')}`;
      plot.setAttribute('aria-valuenow',active);plot.setAttribute('aria-valuetext',tip.textContent);
    }
    plot.setAttribute('aria-valuemax',rows.length-1);
    zone.onpointermove=zone.onpointerdown=e=>{const r=zone.getBoundingClientRect();show(Math.floor((e.clientX-r.left)/r.width*rows.length))};
    plot.onkeydown=e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();show(e.key==='Home'?0:e.key==='End'?rows.length-1:active+(e.key==='ArrowRight'?1:-1))}};
    show(active);
  }
  function detail(){
    document.title=T('访问数据','Site traffic')+' — DawnUI';
    const report=short?data.lastDay:data,rows=series(report), visits=total(report.datetimeHour,1),views=total(report.datetimeHour,2);
    const label=T('访问次数','Visits'),pv=T('浏览次数','Page views');
    const option=(key,text,active)=>`<button data-select="${key}" aria-pressed="${active}">${text}</button>`;
    root.innerHTML=`
      <div class="du-top"><a href="../#traffic">${arrow} DawnUI</a><small class="du-sync"></small></div>
      <div class="du-row"><h1>${T('访问数据','Site traffic')}</h1><div class="du-switch">${option('all',T('累计','All time'),!short)}${option('day',T('近 24 小时','Last 24h'),short)}</div></div>
      <div class="du-metrics">
      ${option('visits',label+'<b>'+fmt(visits)+'</b>',metric===1)}
      ${option('views',pv+'<b>'+fmt(views)+'</b>',metric===2)}
      <div>${T('每次访问浏览页数','Views per visit')}<b>${visits?(views/visits).toFixed(2):'—'}</b></div>
      <div>${T('国家和地区','Countries & regions')}<b>${report.countryName.filter(r=>r[1]>0).length}</b></div></div>
      <div class="du-row du-plothead"><strong>${metric===1?label:pv} <small>/ ${T('小时','hour')}</small></strong><div class="du-tip"></div></div>
      <div class="du-plot" role="slider" tabindex="0" aria-label="${T('逐小时访问数据','Hourly traffic')}" aria-valuemin="0"></div>
      <p class="du-note">${short?T('首尾两列为不足一小时的数据。','First and last bars are partial hours.'):T('自 '+local(data.from).slice(0,10)+' 起统计，首日与今天为部分时段。','Tracking since '+local(data.from).slice(0,10)+'. First and current days are partial.')}</p>
      <div class="du-lists"></div>
      <footer>${T('数据来自 Cloudflare Web Analytics，仅含 DawnUI 官网，已过滤已识别的机器人。直接打开或从其他网站进入记为一次访问，同一人可多次访问。浏览次数包含站内预览页面。每小时汇总一次，统计可能有延迟，并受采样和拦截脚本影响。','Cloudflare Web Analytics for DawnUI only. Hourly totals can lag behind activity. Known bots are excluded. Direct and external entries count as visits, including repeat visits. Views may include embedded previews. Sampling and blocked scripts can affect totals.')}</footer>`;
    status();
    chart(rows);
    if(!short){
      const daily=new Map();
      for(const row of report.datetimeHour){
        const d=local(row[0]).slice(0,10);
        const a=daily.get(d)||[0,0];
        daily.set(d,[a[0]+row[1],a[1]+row[2]]);
      }
      root.querySelector('.du-note').insertAdjacentHTML('afterend',`<details class="du-daily"><summary>${T('每日明细','Daily breakdown')}</summary>
      <table><thead><tr><th>${T('日期','Date')}</th><th>${label}</th><th>${pv}</th></tr></thead>
      <tbody>${[...daily].reverse().map(([d,[v,n]])=>'<tr><td>'+d+'</td><td>'+fmt(v)+'</td><td>'+fmt(n)+'</td></tr>').join('')}</tbody></table></details>`);
    }
    const names={'':T('直接访问 / 未知','Direct / unknown'),'127.0.0.1':T('本地预览','Local preview'),other:T('其他','Other'),desktop:T('桌面','Desktop'),mobile:T('手机','Mobile'),tablet:T('平板','Tablet'),'/':T('首页','Home'),'/components/':T('组件','Components'),'/apps/':T('应用','Apps'),'/creative/':T('创意','Creative'),'/author/':T('作者','Author'),'/works/':T('作品','Works'),'/process/':T('过程灵感','In progress')};
    const regions=new Intl.DisplayNames([document.documentElement.lang],{type:'region'});
    for(const [key,title,m] of [['requestPath',T('热门页面','Top pages'),2],['refererHost',T('访问来源','Referrers'),1],['countryName',T('国家和地区','Countries & regions'),1],['deviceType',T('设备','Devices'),1]]){
      const list=report[key].filter(r=>r[m]>0).sort((a,b)=>b[m]-a[m]);
      const section=document.createElement('section');
      section.innerHTML=`<div class="du-row"><h2>${title}</h2><small>${m===1?label:pv}</small></div>`;
      for(const r of list.slice(0,expanded.has(key)?list.length:5)){
        const item=document.createElement('div'),share=100*r[m]/(m===1?visits:views);
        item.className='du-rank';item.style.setProperty('--share',share+'%');
        item.innerHTML='<span></span><b>'+fmt(r[m])+'</b><small>'+ (share<.1?'&lt;0.1':share.toFixed(1))+'%</small>';
        item.firstChild.textContent=key==='countryName'?regions.of(r[0]):names[r[0]]||r[0];
        section.append(item);
      }
      if(list.length>5){
        const more=document.createElement('button');
        more.textContent=expanded.has(key)?T('收起 −','Less −'):T('查看全部','Show all')+' ('+list.length+') +';
        more.onclick=()=>{expanded.has(key)?expanded.delete(key):expanded.add(key);detail()};
        section.append(more);
      }
      root.querySelector('.du-lists').append(section);
    }
    root.querySelectorAll('[data-select]').forEach(btn=>btn.onclick=()=>{
      const k=btn.dataset.select;
      if(k==='all'||k==='day')short=k==='day';else metric=k==='visits'?1:2;
      detail();root.querySelector('[data-select="'+k+'"]').focus({preventScroll:true});
    });
  }
  function render(){
    if(!data)return;
    const daily=root.querySelector('.du-daily')?.open;
    const focus=document.activeElement?.dataset?.select;
    const plot=document.activeElement?.classList.contains('du-plot');
    strip?home():detail();
    if(daily)root.querySelector('.du-daily')?.setAttribute('open','');
    if(focus)root.querySelector('[data-select="'+focus+'"]')?.focus({preventScroll:true});
    if(plot)root.querySelector('.du-plot')?.focus({preventScroll:true});
  }
  async function refresh(){
    if(pending || document.hidden)return;
    clearTimeout(timer);
    pending=true;
    let wait=300000;
    try{
      const r=await fetch(src,{cache:'no-store',signal:AbortSignal.timeout(12000)});
      if(!r.ok)throw Error('Traffic unavailable');
      const next=await r.json();
      if(!next.datetimeHour?.length||!next.lastDay?.datetimeHour||!Number.isFinite(Date.parse(next.end)))throw Error('Missing totals');
      // Refresh after the next hourly job and KV propagation. Retry if the result is late.
      const hour=3600000, now=Date.now(), boundary=Math.floor(now/hour)*hour;
      if(Date.parse(next.end)>=boundary)wait=boundary+hour+90000-now;
      else if(now-boundary<90000)wait=boundary+90000-now;
      wait=Math.max(15000,wait);
      const first=!data,changed=first||next.end!==data.end||next.syncedAt!==data.syncedAt;
      offline=false;
      data=next;
      if(changed)render();else status();
      if(first&&strip&&location.hash==='#traffic')requestAnimationFrame(()=>root.scrollIntoView({behavior:'instant',block:'center'}));
    }catch(err){
      offline=true;
      if(data)status();
      else if(!strip)root.textContent=T('暂时无法加载访问数据，稍后自动重试','Traffic unavailable. Retrying shortly.');
    }finally{
      pending=false;
      timer=setTimeout(refresh,wait);
    }
  }
  document.addEventListener('langchange',render);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
  window.addEventListener('online',refresh);
  window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
  refresh();
})();
