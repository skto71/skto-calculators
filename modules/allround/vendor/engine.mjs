export const clean=s=>String(s??'').normalize('NFC').replace(/[\u00a0\u202f]/g,' ').replace(/\s+/g,' ').trim();
const fold=s=>clean(s).toLowerCase().replace(/ё/g,'е');
export function group(s){s=clean(s);let m=s.match(/(\d{1,2})\s*[-–—]\s*(\d{1,2})/);if(m)return +m[1]+'–'+ +m[2]+(/прост(?:ые|ых)\s*(?:коньки)?/i.test(s)?' · простые коньки':'');if(/детск/i.test(s))return '9–11';if(/младш/i.test(s))return '12–13';if(/средн/i.test(s))return '14–15';if(/старш/i.test(s))return '16–17';if(/юниор/i.test(s))return '18–19';if(/20\s*(?:\+|и старше)/.test(s))return '20+';return s}
export function sex(s){s=fold(s);return /^(ж|f|женский)$/.test(s)||/дев|жен|юниор(?:к|ок)/i.test(s)?'Ж':/^(м|m|мужской)$/.test(s)||/маль|юно|муж|юниор/i.test(s)?'М':''}
export function distance(s){s=fold(s);if(/масс.?старт|^mass$/.test(s))return 'mass';if(/бонус|allround-bonus/.test(s))return 'allround-bonus';let n=s.match(/\d+/);return n&&+n[0]>0?(/модул|module/.test(s)?'module-':'')+String(+n[0]):''}
export const stageKey=s=>[clean(s.day),clean(s.start),sex(s.sex),group(s.group),distance(s.distance)].join('|');
export const athleteKey=r=>[sex(r.sex),group(r.group),fold(r.name).replace(/[^\p{L}\p{N}]+/gu,' ')].join('|');
const numOCR=s=>clean(s).replace(/[оОoO]/g,'0').replace(/[зЗ]/g,'3').replace(/[бБ]/g,'6').replace(/[lIіІ]/g,'1').replace(/[,]/g,'.').replace(/\s/g,'');
export function timeMs(s){let v=numOCR(s).replace(/^(\d+)\.(\d{2})\./,'$1:$2.');let m=v.match(/^(?:(\d{1,3}):)?(\d{1,5})(?:\.(\d{1,3}))?$/);if(!m||m[1]&&+m[2]>=60)return null;let n=((+m[1]||0)*60 + +m[2])*1000+ +(m[3]||'').padEnd(3,'0');return n>0&&n<86400000?n:null}
export const status=s=>/^(DNS|DNF|DQ|DSQ|WDR|НC|НС|НФ|ДСК|Н\/и|снят)/i.test(clean(s));
export function awardMilli(s){let t=numOCR(s);return /^\d{1,6}(?:\.\d{1,3})?$/.test(t)?Math.round(Number(t)*1000):null}
export const DEFAULT_CUP=[100,80,70,60,50,45,40,36,32,28,24,21,18,16,14,12,10,8,6,5,4,3,2,1];
export const DEFAULT_MASS_CUP=[120,114,110,106,102,98,94,90,86,82,78,74,70,68,66,64,62,60,58,56,54,52,50,48,46,44,42,40,38,36,34,32,30,28,26,24,22,20,18,16,14,12,10,8,6,4,2,1];
export const DEFAULT_BONUS_CUP=[150,120,105,90,75,68,60,54,48,42,36,32,27,24,21,18,15,12,9,8,6,5,3,2];
export function parsePlace(s){let p=numOCR(s);return /^\d{1,4}$/.test(p)&&+p>=1?+p:null}
export function parseScale(s){let vals=clean(s).split(/[;\s]+/).filter(Boolean).map(awardMilli);return vals.length>=1&&vals.length<=250&&vals.every(v=>v!=null)?vals:null}
const official={100:1,300:1,500:1,1000:2,1500:3,3000:6,5000:10,10000:20};
export function points(ms,d,method,base){return method==='official'?(official[d]?Math.floor(ms/official[d]):null):Math.floor(ms*base/+d)}
const dayOrder=(a,b)=>a.localeCompare(b,'ru',{numeric:true});
export function analyze(stages,{method='award',through='all',mass=false,cup=DEFAULT_CUP.map(x=>x*1000),massCup=DEFAULT_MASS_CUP.map(x=>x*1000),bonusCup=DEFAULT_BONUS_CUP.map(x=>x*1000),bonus=false}={}){
 let high=method==='award'||method==='cup';
 let warnings=[],groups=new Map(),seen=new Map(),conflicts=new Set(),bibs=new Map(),duplicates=0,invalid=0;
 const visible=stages.filter(s=>s.use!==false&&(through==='all'||dayOrder(s.day,through)<=0));
 for(const st of visible){
   const d=distance(st.distance),g=group(st.group),sx=sex(st.sex);
   if(!d||!g||!sx||!clean(st.day)||st.day==='Уточнить'){invalid++;continue}
   if(d.startsWith('module-')||d==='allround-bonus'&&!(method==='cup'&&bonus)||d==='mass'&&!(high&&mass)||!high&&(d==='mass'||method==='official'&&!official[d]))continue;
   let key=stageKey(st),gk=sx+'|'+g;
   if(!groups.has(gk))groups.set(gk,{sex:sx,group:g,legs:new Map(),ath:new Map()});
   let cur=groups.get(gk);if(!cur.legs.has(key))cur.legs.set(key,{...st,d});
   for(const row of st.rows){
     if(!clean(row.name)){invalid++;continue}
     let r={...row,sex:sx,group:g},id=athleteKey(r),entry=id+'|'+key;
     let bib=numOCR(r.bib);if(/^\d{1,5}$/.test(bib)){let bk=gk+'|'+String(+bib);if(bibs.has(bk)&&bibs.get(bk)!==id)conflicts.add(gk);else bibs.set(bk,id)}
     let p=parsePlace(r.place);
     let factor=[.25,.5,1].includes(+st.factor)?+st.factor:1,final=st.final===true?2:1,scale=d==='mass'?massCup:d==='allround-bonus'?bonusCup:cup;
     let cupValue=p!=null?Math.floor((scale?.[p-1]??0)*factor*(d==='allround-bonus'?1:final)):null;
     let value=method==='award'?(r.points===''||r.points==null||status(r.time)?0:awardMilli(r.points)):method==='cup'?(status(r.time)||status(r.place)?0:cupValue):status(r.time)?null:timeMs(r.time);
     if(high&&value==null){invalid++;continue}
     if(seen.has(entry)){
       let old=seen.get(entry);if(old.value===value){duplicates++;continue}
       conflicts.add(gk);continue;
     }
     seen.set(entry,{value});
     if(!cur.ath.has(id))cur.ath.set(id,{id,name:clean(r.name),bib:clean(r.bib),sex:sx,group:g,legs:new Map()});
     cur.ath.get(id).legs.set(key,{value,row:r});
   }
 }
 let list=[];
 for(const [gk,cur] of groups){
   let legs=[...cur.legs.entries()],base=Math.min(...stages.filter(s=>s.use!==false&&sex(s.sex)===cur.sex&&group(s.group)===cur.group).map(s=>+distance(s.distance)).filter(n=>Number.isFinite(n)&&n>0));
   let rows=[...cur.ath.values()].map(a=>{
     let vals=legs.map(([k,s])=>{let v=a.legs.get(k);return high?(v?.value??0):v?.value!=null?points(v.value,s.d,method,base):null});
     let complete=high||vals.every(v=>v!=null);
     return {...a,vals,complete,sum:complete?vals.reduce((x,y)=>x+y,0):null,legs:legs.map(([k,s])=>({day:s.day,d:s.d,start:s.start})),count:cur.ath.size,conflict:conflicts.has(gk)};
   }).sort((a,b)=>(b.complete-a.complete)||(high?(b.sum??0)-(a.sum??0):(a.sum??Infinity)-(b.sum??Infinity))||a.name.localeCompare(b.name,'ru'));
   let prev=null;rows.forEach((r,i)=>{r.place=!r.complete||r.conflict?null:prev?.sum===r.sum?prev.place:i+1;if(r.complete)prev=r;list.push(r)});
 }
 if(method==='cup'&&list.some((r,i)=>i>0&&r.place!=null&&list[i-1].sex===r.sex&&list[i-1].group===r.group&&list[i-1].place===r.place))warnings.push('Равные суммы: показано общее предварительное место. Дополнительные критерии конкретного регламента (например, победы и этапы) проверяют судьи.');
 if(duplicates)warnings.push('Повторяющиеся строки зачтены один раз: '+duplicates+'.');
 if(conflicts.size)warnings.push('Есть конфликт результатов или одинаковых стартовых номеров с разными именами. Сверьте написание фамилий и номера, уточните дубли. Места этих групп пока не рассчитываются.');
 if(invalid)warnings.push('Неполные сведения о группе/этапе или ошибочные очки, места или имена: '+invalid+'. Проверьте.');
 return {list,warnings,invalid,duplicates,conflicts:conflicts.size}
}
const fixText=s=>fold(s).replace(/[lI|]/g,'1');
function header(text){
 let t=fixText(text);return /фам[иіlм]|фамл|фамtl|фамп|фамш/.test(t)&&(/имя|мест|результ|резчльт|очк/.test(t))
}
const months=['январ','феврал','март','апрел','ма[йя]','июн','июл','август','сентябр','октябр','ноябр','декабр'];
function dateFrom(t){
 let x=t.match(/\b(\d{1,2})[./](\d{1,2})[./](20\d\d)\b/);if(x)return x[3]+'-'+x[2].padStart(2,'0')+'-'+x[1].padStart(2,'0');
 for(let i=0;i<months.length;i++){x=t.match(new RegExp('(\\d{1,2})\\s+'+months[i]+'[а-яё]*\\s+(20\\d\\d)','i'));if(x)return x[2]+'-'+String(i+1).padStart(2,'0')+'-'+x[1].padStart(2,'0')}
 return '';
}
export function linesFromItems(items){
 let lines=[];for(const it of items){if(!clean(it.str))continue;let x=it.transform[4],y=it.transform[5],h=Math.abs(it.height)||8,w=Math.abs(it.width)||0;let ln=lines.find(q=>Math.abs(q.y-y)<Math.min(4,Math.max(1.7,h*.32)));if(!ln){ln={y,parts:[]};lines.push(ln)}
 // split OCR text items at whitespace, estimating horizontal positions for multi-word blocks only
 let str=it.str;let words=[...str.matchAll(/\S+/g)];for(const m of words){ln.parts.push({t:m[0],x:x+w*m.index/str.length,end:x+w*(m.index+m[0].length)/str.length})}
 }
 return lines.sort((a,b)=>b.y-a.y).map(l=>({...l,parts:l.parts.sort((a,b)=>a.x-b.x),text:clean(l.parts.sort((a,b)=>a.x-b.x).map(p=>p.t).join(' '))}));
}
export function parsePages(pages,source='PDF'){
 let stages=[],current=null,ctx={distance:'',sex:'',group:'',day:'1',start:''},head=null,unread=0;
 function stage(){let k=stageKey(ctx);if(!current||stageKey(current)!==k){current={...ctx,rows:[],source,use:true};stages.push(current)}return current}
 for(const [pi,lines] of pages.entries()){
   head=null;
   let date=lines.slice(0,20).map(l=>dateFrom(l.text)).find(Boolean);if(date)ctx.day=date;else if(source.toLowerCase().endsWith('.pdf'))ctx.day='Уточнить';
   let sawTitle=false;
   for(const l of lines){
     let t=fold(l.text);
     let standaloneDate=dateFrom(t);if(standaloneDate&&t.length<100&&(!source.toLowerCase().endsWith('.pdf')||!sawTitle)&&(!head||/^(?:\d{1,2})[./]/.test(t)))ctx.day=standaloneDate;
     if(/ди[ссcsgг]\s*[тtг]анц|ди.{2,10}ц[ия]|масс.?старт/i.test(t)){
       let dm=t.match(/(?:ди.{2,14}?я\s*)?(['lIтt]?[0-9][0-9oоlI'\s]{1,6})\s*м(?:етр[а-я]*)?(?:\s|[-–—]|$)/i);
       let val=dm?numOCR(dm[1].replace(/['тt]/g,'1')).replace(/\D/g,''):'';
       if(/^1{2}\d{3}$/.test(val))val=val.slice(1);
       if(/масс.?старт/.test(t))val='mass';
       if(!val)continue;
       if(/^0+/.test(val))val='1'+val;
       ctx.distance=/модул/.test(t)?'module-'+val:val;
       let g=t.match(/([0-9lI'тt]{1,3})\s*[-–—]\s*([0-9lI'тt]{1,3})\s*лет/i);
       if(g){let digits=v=>numOCR(v.replace(/['тt]/g,'1')).replace(/\D/g,'').slice(-2);let gg=digits(g[1])+'-'+digits(g[2]);if(/^\d{1,2}-\d{1,2}$/.test(gg))ctx.group=group(gg+(/прост/.test(t)?' простые коньки':''))}
       let sx=sex(t.replace(/дев[уy]?[щш]ки/g,'девушки').replace(/юно[ltшщ][лuи]?и/g,'юноши'));
       if(sx)ctx.sex=sx;
       head=null;sawTitle=true;continue;
     }
     if(header(t)){
       const p=l.parts,loc=(r)=>p.find(x=>r.test(fold(x.t)))?.x;
       let name=loc(/фам/),reg=loc(/суб|счб|gф|сфъ|счбъ|регион|команд/),time=loc(/рез[уyч]|результ|резчльт|результа/),pts=loc(/^[о0]чк|^очх|^очки/),gap=loc(/^о[тr0]ст|^отст/);
       if(name!=null&&ctx.distance){head={name,reg:reg??(time??name+220)-75,time,pts,gap,rank:p[0]?.x??0};stage()}
       continue;
     }
     if(!head&&sawTitle){
       // Common printed protocols lack a repeated column header. Accept only numeric-place rows,
       // with a name block separated from the region by a physical column gap and a decimal result.
       let ps=l.parts,first=ps[0];if(!first||!/^\d{1,3}$/.test(numOCR(first.t)))continue;
       let ti=ps.findIndex((p,i)=>i>2&&/[.,:]/.test(p.t)&&timeMs(p.t)!=null);
       if(ti<3)continue;
       let nps=ps.slice(1,ti),sep=nps.findIndex((p,i)=>i>=2&&p.x-nps[i-1].end>12);
       if(sep<2)continue;
       let name=clean(nps.slice(0,sep).map(p=>p.t).join(' '));
       if(!/[а-яё]{2}/i.test(name))continue;
       let tail=ps.at(-1),pt=tail!==ps[ti]&&awardMilli(tail.t)!=null&&!/[.,:]/.test(tail.t)?tail.t:'';
       stage().rows.push({name,bib:'',place:first.t,time:ps[ti].t,points:pt,page:pi+1});continue;
     }
     if(!head)continue;
     let pp=l.parts,front=pp.filter(p=>p.x<head.name-3),nameParts=pp.filter(p=>p.x>=head.name-3&&p.x<head.reg-3),name=clean(nameParts.map(p=>p.t).join(' '));
     if(!/[а-яё]{2}/i.test(name)||name.split(' ').length<2||!front.length||/главный|секретарь|судья|подпись|субъект|фамилия/i.test(name)){continue}
     let bib=front.length>1?front.at(-1)?.t||'':'',numb=front.some(p=>/^[\dJjlIоОзЗ,.'|]+$/.test(p.t));if(!numb)continue;
     let time='',pt='',end=head.gap??(head.time!=null?head.time+55:Infinity);
     let times=pp.filter(p=>p.x>head.reg+10&&p.x<end+3&&/^(?:\d|[lIоОзЗ]).*[.,:]|^(DNS|DNF|DQ|DSQ|WDR|НС|НФ)/i.test(p.t));
     if(head.time!=null){let tc=pp.filter(p=>p.x>=head.time-12&&p.x<end+2);let match=tc.find(p=>timeMs(p.t)!=null&&/[.,:]/.test(p.t)||status(p.t));if(match)time=match.t}
     if(!time){let match=times.find(p=>timeMs(p.t)!=null||status(p.t));if(match)time=match.t}
     if(head.pts!=null){let pcs=pp.filter(p=>p.x>=head.pts-18);let match=pcs.findLast(p=>awardMilli(p.t)!=null);pt=match?.t??''}
     // When OCR misses the points label, preserve candidate tail as editable rather than silently assuming.
     if(!pt&&head.pts==null){let last=pp.at(-1);if(last&&last.x>(head.gap??head.time??head.reg)+35&&awardMilli(last.t)!=null&&!/[.,:]/.test(last.t))pt=last.t}
     if(!time&&!pt){unread++;continue}
     stage().rows.push({name,bib,place:front[0]?.t||'',time,points:pt,page:pi+1});
   }
 }
 stages=stages.filter(s=>s.rows.length);
 return {stages,unread};
}
