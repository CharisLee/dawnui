// Resolve links issued before the Tactile title migration. Never list retired IDs.
export const retiredIds = new Map([["genie-save", "pocket-print"],
  ["thinking-sphere", "dawn-signal"],
  ["pull-cord", "after-hours"],
  ["keycap-press", "on-set"],
  ["liquid-glass", "prism-dock"],
  ["crumple-draft", "outtake"],
  ["glass-lens", "close-up"],
  ["shred-to-delete", "cut-room"],
  ["dust-delete", "fade-to-dust"],
  ["gravity-type", "free-fall"],
  ["liquid-type", "ink-tide"],
  ["text-helix", "sea-scroll"],
  ["copy-stream", "voiceover"],
  ["squash-zip", "rushes"],
  ["qr-scan", "viewfinder"],
  ["file-drop", "ingest"],
  ["storage-meter", "cut-cache"],
  ["date-range", "shoot-days"],
  ["mention-picker", "crew-call"],
  ["invite-people", "call-sheet"],
  ["letter-limit", "end-credits"],
  ["focus-mode", "quiet-on-set"],
  ["plan-switch", "darkroom-pass"],
  ["morph-tooltip", "tool-peek"],
  ["spring-dropdown", "shot-status"],
  ["morph-island", "live-monitor"],
  ["goo-thinking", "cue-dots"],
  ["command-palette", "quick-cut"]]);
// Same ranking for the CLI, MCP and GPT Actions. No embedding service or API keys.
const fold = s => String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const aliases={
 'cut-room':'碎纸机 删除文件 文件粉碎 shredder delete file',
 'pocket-print':'吸入 收藏图片 收起照片 favorite bookmark',
 'glass-metrics':'流体玻璃卡片 流动玻璃 fluid glass cards',
 'approval-gate':'审批确认 高风险操作 二次确认 human approval',
 'agent-timeline':'智能体执行过程 任务进度 agent steps',
 'prompt-composer':'聊天输入框 提示词输入 AI chat prompt',
 'dawn-signal':'思考粒子球 particle thinking orb',
 'outtake':'分镜草稿 废纸篓 揉纸团',
};
const groups=[
 [/对话|聊天|chatbot|chat ui|ai 助手|ai assistant/,['prompt-composer','agent-timeline','streaming-answer','citation-chips','compare-answers']],
 [/文件管理|file manager/,['ingest','cut-room','cut-cache']],
 [/智能家居|smart home/,['thermostat','energy-bars','after-hours']],
 [/个人财务|personal finance/,['private-balance','spending-donut','savings-goals']],
 [/作品集|portfolio/,['glass-metrics','pocket-print','swatch-fan']],
];
export function catalog(data, base=''){
 const url=p=>base+p;
 const license={id:data.license,notice:data.notice,terms:url('/LICENSE.md'),commercial:'Requires permission from the author'};
 const rows=data.components.map(c=>{
   const set=data.collections.find(x=>x.set===c.set);
   const name=fold([c.zh,c.en,c.id,aliases[c.id]].join(' '));
   const tags=fold([set.zh,set.en,c.keywords,c.type,c.typeName,...(c.group||[])].join(' '));
   const body=fold([c.description.zh,c.description.en,...(c.how||[])].join(' '));
   return {c,name,tags,body};
 });
 const brief=c=>({id:c.id,zh:c.zh,en:c.en,collection:c.collection,type:c.type,interaction:c.interaction,preview:url(c.preview)});
 const find=id=>data.components.find(c=>c.id===id) || data.components.find(c=>c.id===retiredIds.get(id));
 function search({query='',collection,type,limit=6}={}){
   const q=fold(query);
   const terms=new Set(q.split(' ').filter(Boolean));
   for(const m of q.matchAll(/[\p{Script=Han}]{3,}/gu)){
     terms.delete(m[0]);
     for(let i=0;i<m[0].length-1;i++)terms.add(m[0].slice(i,i+2));
   }
   const wanted=groups.filter(([re])=>re.test(q)).flatMap(([,ids])=>ids);
   const hits=[];
   for(const {c,name,tags,body} of rows){
     if(collection && c.collection!==collection || type && c.type!==type)continue;
     let score=q ? 0 : 1;
     if(q && [c.id,c.en,c.zh].some(x=>fold(x)===q)) score+=500;
     if(q && name.includes(q))score+=55;
     if(wanted.includes(c.id))score+=65-wanted.indexOf(c.id);
     for(const t of terms)score+=name.includes(t)?12:tags.includes(t)?4:body.includes(t)?1:0;
     if(score)hits.push({c,score});
   }
   hits.sort((a,b)=>b.score-a.score);
   return {total:hits.length,results:hits.slice(0,limit).map(({c})=>({...brief(c),description:c.description}))};
 }
 function get(id){
   const c=find(id);
   if(!c)throw Error('Unknown component id. Search first.');
   return {...brief(c),group:c.group,description:c.description,how:c.how,source:url(c.source),bytes:c.bytes,sha256:c.sha256,license};
 }
 function examples(kind,id){
   return {license,results:data.examples.filter(x=>(!kind||x.kind===kind)&&(!id||x.id===id)).map(x=>({...x,source:url(x.source),cover:url(x.cover),preview:url(x.preview)}))};
 }
 return {search,get,examples,collections:()=>({total:rows.length,collections:data.collections,types:[...new Set(rows.map(x=>x.c.type))],license})};
}
