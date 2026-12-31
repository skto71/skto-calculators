import {readLapStage,readLapRow} from './lap-data.mjs';
export const clean=s=>String(s??'').normalize('NFC').replace(/[\u00a0\u202f]/g,' ').replace(/\s+/g,' ').trim();
const fold=s=>clean(s).toLowerCase().replace(/ё/g,'е');
export function group(s){s=clean(s);if(/(?:^|\s)до\s*9(?:\s*лет)?$/i.test(s))return 'до 9';let m=s.match(/(\d{1,2})\s*[-–—]\s*(\d{1,2})/);if(m)return +m[1]+'–'+ +m[2]+(/прост(?:ые|ых)\s*(?:коньки)?/i.test(s)?' · простые коньки':'');if(/детск/i.test(s))return '9–11';if(/младш/i.test(s))return '12–13';if(/средн/i.test(s))return '14–15';if(/старш/i.test(s))return '16–17';if(/юниор/i.test(s))return '18–19';if(/20\s*(?:\+|и старше)/.test(s))return '20+';return s}
export function sex(s){s=fold(s);return /^(ж|f|женский)$/.test(s)||/дев|жен|юниор(?:к|ок)/i.test(s)?'Ж':/^(м|m|мужской)$/.test(s)||/маль|юно|муж|юниор/i.test(s)?'М':''}
export function distance(s){s=fold(s);if(/масс.?старт|^mass$/.test(s))return 'mass';if(/бонус|allround-bonus/.test(s))return 'allround-bonus';let n=s.match(/\d+/);return n&&+n[0]>0?(/модул|module/.test(s)?'module-':'')+String(+n[0]):''}
export const stageKey=s=>[clean(s.day),clean(s.start),sex(s.sex),group(s.group),distance(s.distance)].join('|');
export const athleteKey=r=>[sex(r.sex),group(r.group),fold(r.name).replace(/[^\p{L}\p{N}]+/gu,' ')].join('|');
const numOCR=s=>clean(s).replace(/[оОoO]/g,'0').replace(/[зЗ]/g,'3').replace(/[бБ]/g,'6').replace(/[lIіІ]/g,'1').replace(/[,]/g,'.').replace(/\s/g,'');
export function timeMs(s){let v=numOCR(clean(s).replace(/\s+(?:MT|МТ)$/i,'')).replace(/^(\d+)\.(\d{2})\./,'$1:$2.');let m=v.match(/^(?:(\d{1,3}):)?(\d{1,5})(?:\.(\d{1,3}))?$/);if(!m||m[1]&&+m[2]>=60)return null;let n=((+m[1]||0)*60 + +m[2])*1000+ +(m[3]||'').padEnd(3,'0');return n>0&&n<86400000?n:null}
export const status=s=>/^(DNS|DNF|DQ|DSQ|WDR|EL(?=$|\s)|НC|НС|НФ|ДСК|Н\/и|снят)/i.test(clean(s));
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
 let warnings=[],timeOnly=0,groups=new Map(),seen=new Map(),conflicts=new Set(),bibs=new Map(),duplicates=0,invalid=0;
 const visible=stages.filter(s=>s.use!==false&&(through==='all'||dayOrder(s.day,through)<=0));
 for(const st of visible){
   const d=distance(st.distance),g=group(st.group),sx=sex(st.sex);
   if(st.timeOnly&&high){timeOnly++;continue}
   if(!d||!g||!sx||!clean(st.day)||st.day==='Уточнить'){invalid++;continue}
   if(d.startsWith('module-')||d==='allround-bonus'&&!(method==='cup'&&bonus)||d==='mass'&&!(high&&mass)||!high&&(d==='mass'||method==='official'&&!official[d]))continue;
   let key=stageKey(st),gk=sx+'|'+g;
   if(!groups.has(gk))groups.set(gk,{sex:sx,group:g,legs:new Map(),ath:new Map()});
   let cur=groups.get(gk);if(!cur.legs.has(key))cur.legs.set(key,{...st,d});
   for(const row of st.rows){
     if(!clean(row.name)){invalid++;continue}
     let r={...row,sex:sx,group:g},id=athleteKey(r),entry=id+'|'+key;
     let bib=numOCR(r.bib);if(/^\d{1,5}$/.test(bib)){let bk=JSON.stringify([key,String(+bib)]);if(bibs.has(bk)&&bibs.get(bk)!==id)conflicts.add(gk);else bibs.set(bk,id)}
     let p=parsePlace(r.place);
     let factor=[.25,.5,1].includes(+st.factor)?+st.factor:1,final=st.final===true?2:1,scale=d==='mass'?massCup:d==='allround-bonus'?bonusCup:cup;
     let cupValue=p!=null?Math.floor((scale?.[p-1]??0)*factor*(d==='allround-bonus'?1:final)):null;
     let value=method==='award'?(r.points===''||r.points==null||status(r.time)?0:awardMilli(r.points)):method==='cup'?(status(r.time)||status(r.place)?0:cupValue):status(r.time)?null:timeMs(method==='custom'&&r.preciseTime?r.preciseTime:r.time);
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
 if(timeOnly)warnings.push('Итоговая таблица содержит только время отдельных дистанций; индивидуальные места и очки отсутствуют. Для этих этапов выберите расчёт по времени, не кубковый зачёт.');
 if(invalid)warnings.push('Неполные сведения о группе/этапе или ошибочные очки, места или имена: '+invalid+'. Проверьте.');
 return {list,warnings,invalid,duplicates,conflicts:conflicts.size,timeOnly}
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
function parseLegacyPages(pages,source='PDF'){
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

// Native «СКТО | Протоколы» result-book grammar. Read only result sections;
// participant lists, starting orders, schedules and already calculated summaries
// are deliberately not treated as races. Text is still the printed document,
// never an invented missing numeric value.
const ownResultHeading=t=>/^(?:предварительные\s+)?результаты(?:\s*[·:–—-].*)?$/i.test(clean(t));
const ownSummaryHeading=t=>/^(?:(?:итоговая|предварительная)\s+)?сумма\s+многоборья(?:\s*[·:–—-].*)?$/i.test(clean(t));
const ownOtherHeading=t=>/^(?:(?:стартовый|итоговый|предварительный)\s+протокол|список участников|график соревнований|судейская коллегия|статистика участников|кубковый зач[её]т|(?:главный судья|главный секретарь|стартер)\b)/i.test(clean(t));
function ownDate(t){
 let x=clean(t);
 // A competition-wide interval deliberately has no per-race date.
 if(/(?:^|\s)\d{1,2}\s*[-–—]\s*\d{1,2}\s+[а-яё]{3,}/i.test(x))return '';
 if(/\b\d{1,2}\s+[а-яё]{3,}\s+20\d\d\b/i.test(x))return dateFrom(x);
 if(/^\d{1,2}[./]\d{1,2}[./]20\d\d(?:\s|$)/.test(x))return dateFrom(x);
 return '';
}
function ownTitle(t){
 let a=clean(t).split(/\s+[—–-]\s+/);if(a.length<2)return null;
 let left=a.shift(),right=a.join(' — '),sx=sex(right);
 if(!sx||!/^\s*(?:девочки|девушки|женщины|юниорки|мальчики|юноши|мужчины|юниоры)\b/iu.test(right+' ')){
   // JS word boundary is ASCII; use an explicit whitespace/end alternative.
   if(!sx||!/^\s*(?:девочки|девушки|женщины|юниорки|мальчики|юноши|мужчины|юниоры)(?:\s|$)/i.test(right))return null;
 }
 if(!/^(?:\d+(?:\s+\d{3})*\s*м(?:\s*[·(].*)?|модуль\s*[«"“]?\d+[»"”]?(?:\s*\([^)]*\))?|масс.?старт(?:\s*[·(].*)?|групповой забег\s+\d+(?:\s+\d{3})*\s*м)$/i.test(left))return null;
 let d=distance(left),g=right.match(/(?:^|\s)(до\s+9|\d{1,2}\s*[-–—]\s*\d{1,2}|\d{1,2}\s*\+)(?=\s|$)/i);
 if(!d||!g)return null;
 return {distance:d,sex:sx,group:group(g[1])};
}
const center=p=>(p.x+p.end)/2;
function ownColumns(l){
 let p=l.parts,t=fold(l.text);
 if(!/место/.test(t)||!/фамилия/.test(t)||!/(?:результат|финиш)/.test(t)||!/очки/.test(t)||!/регион/.test(t))return null;
 const at=r=>p.find(x=>r.test(fold(x.t))),name=at(/^фамилия/),region=at(/^регион/),place=at(/^место$/),time=at(/^(?:результат|финиш)$/),award=p.findLast(x=>/^очки$/.test(fold(x.t))),gap=at(/^отст/);
 if(!name||!region||!place||!time||!award)return null;
 const mid=p.filter(x=>x.x>place.x&&x.x<name.x),bib0=mid.find(x=>/^ст\.?/.test(fold(x.t)))||mid.find(x=>/^№$/.test(x.t));
 if(!bib0)return null;
 let bib={...bib0};if(/^ст\.?$/.test(fold(bib.t))){let mark=mid.find(x=>x.x>bib.x&&/^№$/.test(x.t));if(mark)bib.end=mark.end}
 if(!Number.isFinite(l.y)){
   return {doc:true,name:name.x,region:region.x,place:place.x,bib:bib0.x,time:time.x,award:award.x};
 }
 return {doc:false,name:name.x,region:region.x,placeLimit:(center(place)+center(bib))/2,bibLimit:name.x-2,timeCenter:center(time),timeMin:time.x-17,timeMax:gap?(center(time)+center(gap))/2:time.end+13,awardMin:award.x-13};
}
const exactNum=s=>/^\d{1,5}$/.test(clean(s));
const knownTime=s=>status(s)||/^—$|^–$|^-$/.test(clean(s))||(/\d/.test(s)&&timeMs(s)!=null);
function ownDocRow(l,c){
 let cell=x=>clean(l.parts.find(p=>p.x===x)?.t);
 let b=cell(c.bib),n=cell(c.name),p=cell(c.place),t=cell(c.time),a=cell(c.award);
 if(!exactNum(b)||!n)return null;
 if(!knownTime(t)||p&&!exactNum(p)||a&&awardMilli(a)==null)return {bad:true};
 return {bib:b,name:n,place:p,time:clean(t.replace(/\s+(?:MT|МТ)$/i,'')),points:a};
}
function ownPDFAnchor(l,c){
 let parts=l.parts,place=parts.find(p=>center(p)<c.placeLimit&&exactNum(p.t)),bib=parts.find(p=>center(p)>=c.placeLimit&&p.x<c.bibLimit&&exactNum(p.t));
 if(!bib)return null;
 let tt=parts.filter(p=>center(p)>=c.timeMin&&center(p)<c.timeMax&&knownTime(p.t));
 // Lane/position in another column is not a time. Printed stopwatch values
 // always contain decimal punctuation; accept an integer only in the actual result cell for safety.
 let time=tt.find(p=>status(p.t)||/[.,:]/.test(p.t)||/^[-–—]$/.test(p.t))||tt.find(p=>Math.abs(center(p)-c.timeCenter)<12);
 if(!time)return null;
 let pts=parts.findLast(p=>center(p)>=c.awardMin&&awardMilli(p.t)!=null);
 return {y:l.y,bib:bib.t,place:place?.t||'',time:time.t,points:pts?.t||'',line:l};
}
function ownPdfRows(lines,c){
 let anchors=lines.map(l=>ownPDFAnchor(l,c)).filter(Boolean),out=[],bad=0;
 for(let [i,a] of anchors.entries()){
   let upper=i?((anchors[i-1].y+a.y)/2):a.y+13,lower=i+1<anchors.length?((a.y+anchors[i+1].y)/2):a.y-13;
   let selected=lines.filter(l=>l.y<=upper&&l.y>lower&&Math.abs(l.y-a.y)<=15);
   let nameParts=selected.flatMap(l=>l.parts.filter(p=>p.x>=c.name-2&&p.x<c.region-4).map(p=>({...p,y:l.y})));
   let name=clean(nameParts.sort((a,b)=>b.y-a.y||a.x-b.x).map(p=>p.t).join(' ')).replace(/(\p{L})-\s+(?=\p{L})/gu,'$1-');
   if(!name||!/[а-яёa-z]{2}/i.test(name)){bad++;continue}
   out.push({name,bib:a.bib,place:a.place,time:a.time,points:a.points});
 }
 // Detect any bib-bearing athlete row that could not yield a time/status, rather than silently dropping it.
 for(let l of lines){if(anchors.some(a=>a.line===l))continue;let hasBib=l.parts.some(p=>center(p)>=c.placeLimit&&p.x<c.bibLimit&&exactNum(p.t)),hasName=l.parts.some(p=>p.x>=c.name-2&&p.x<c.region-4&&/[а-яёa-z]{2}/i.test(p.t));if(hasBib&&hasName)bad++}
 return {rows:out,bad};
}
function parseOwnPages(pages,source){
 let seenOwn=false,stages=[],current=null,ctx=null,columns=null,buffer=[],pageNo=0,unread=0,summaries=0,day='',section='';
 const flush=()=>{if(!columns||!ctx){buffer=[];return}let rows=[],bad=0;
   if(columns.doc){for(let l of buffer){let r=ownDocRow(l,columns);if(r?.bad)bad++;else if(r)rows.push(r)}}
   else{let r=ownPdfRows(buffer,columns);rows=r.rows;bad=r.bad}
   unread+=bad;
   if(rows.length){
     let key=stageKey(ctx);
     if(!current||stageKey(current)!==key){current={...ctx,rows:[],source,use:true};stages.push(current)}
     current.rows.push(...rows.map(r=>({...r,page:pageNo})));
   }
   columns=null;buffer=[];
 };
 for(let [pi,lines] of pages.entries()){
   flush();pageNo=pi+1;
   // For PDFs, result captions repeat per page. For Word, they occur before each section.
   // Preserve the previous stage only across a page continuation with a repeated result header.
   if(lines.some(l=>ownResultHeading(l.text)&&lines.some(x=>ownTitle(x.text))))seenOwn=true;
   for(let l of lines){
     let t=clean(l.text),date=ownDate(t);
     if(date){flush();day=date;continue}
     if(ownSummaryHeading(t)){flush();seenOwn=true;if(section!=='summary')summaries++;section='summary';ctx=null;current=null;continue}
     if(ownResultHeading(t)){flush();seenOwn=true;section='result';ctx=null;continue}
     if(ownOtherHeading(t)){flush();section='other';ctx=null;current=null;continue}
     let title=ownTitle(t);
     if(title&&section==='result'){flush();ctx={...title,day:day||'Уточнить',start:''};continue}
     let c=ownColumns(l);
     if(c&&ctx&&section==='result'){flush();columns=c;continue}
     if(columns){
       // Page footer / signatures or a non-result table terminate this race.
       if(/^(?:скто\s*\/|разряды\s*:|без\s+dns|м\s*—\s*малая|хронометраж\s*—|результаты\s+не\s+претендуют|нет\s+стартовавших)/i.test(t)){flush();continue}
       if(/фамилия/i.test(t)&&/(?:дата\s+рожд|организация|сумма)/i.test(t)){flush();ctx=null;section='other';continue}
       buffer.push(l)
     }
   }
   flush();
 }
 if(!seenOwn)return null;
 return {stages,unread,summaries,own:true};
}

const ownYears=t=>[...String(t).matchAll(/\b(20\d\d)\b/g)].map(x=>x[1]);
function summaryCategory(t){
 let x=clean(t).split('·').map(clean),mid=x.find(x=>sex(x)&&/(?:до\s+9|\d{1,2}\s*[-–—]\s*\d{1,2}|\d{1,2}\s*\+)/i.test(x));
 if(!mid)return null;let g=mid.match(/(?:^|\s)(до\s+9|\d{1,2}\s*[-–—]\s*\d{1,2}|\d{1,2}\s*\+)(?=\s|$)/i);
 return g?{sex:sex(mid),group:group(g[1])}:null
}
const shortMonths=['янв','фев','мар','апр','ма[йя]','июн','июл','авг','сен','окт','ноя','дек'];
function shortLeg(t,year){
 let m=clean(t).match(/^(\d+)\.\s*(\d+)\s*м\s*(\d{1,2})\s*([а-яё]+)\.?$/i);
 if(!m||!year)return null;let mi=shortMonths.findIndex(x=>new RegExp('^'+x,'i').test(m[4]));if(mi<0)return null;
 let day=year+'-'+String(mi+1).padStart(2,'0')+'-'+String(+m[3]).padStart(2,'0');
 if(!validDay(day))return null;
 return {ordinal:+m[1],distance:String(+m[2]),day,start:''};
}
function summaryColumns(l,headerLines,year){
 let p=l.parts,t=fold(l.text);
 if(!/место/.test(t)||!/фамилия/.test(t)||!/сумма/.test(t)||!/статус/.test(t))return null;
 const at=r=>p.find(x=>r.test(fold(x.t))),name=at(/^фамилия/),region=at(/^регион/),sum=at(/^сумма$/),place=at(/^место$/),bib=at(/^№$/);
 if(!name||!region||!sum||!place||!bib)return null;
 if(!Number.isFinite(l.y)){
   let legs=p.filter(x=>x.x>region.x&&x.x<sum.x).map(x=>({...shortLeg(x.t,year),x:x.x}));
   if(!legs.length||legs.some(x=>!x.day))return null;
   return {doc:true,name:name.x,bib:bib.x,legs}
 }
 let ps=headerLines.flatMap(q=>q.parts.map(a=>({...a,y:q.y}))).filter(a=>a.x>region.x+16&&a.x<sum.x-5);
 let markers=ps.filter(a=>/^\d+\.$/.test(a.t)).sort((a,b)=>a.x-b.x);
 if(!markers.length)return null;
 let legs=markers.map((a,i)=>{
   let right=i+1<markers.length?markers[i+1].x-2:sum.x-4;
   let bits=ps.filter(b=>b.x>=a.x-2&&b.x<right).sort((a,b)=>b.y-a.y||a.x-b.x);
   let text=clean(bits.map(b=>b.t).join(' '));return {...shortLeg(text,year),left:a.x-10,right,center:(a.x+right)/2}
 });
 if(legs.some(x=>!x.day))return null;
 // Header markers are left-justified around the centres of their columns. 
 // Midpoint between centres confines each leg; last edge is before the total.
 for(let i=0;i<legs.length;i++){legs[i].left=i?(legs[i-1].center+legs[i].center)/2:legs[0].center-(legs.length>1?(legs[1].center-legs[0].center)/2:25);legs[i].right=i+1<legs.length?(legs[i].center+legs[i+1].center)/2:sum.x-4}
 return {doc:false,name:name.x,region:region.x,placeLimit:(center(place)+center(bib))/2,bibLimit:name.x-2,legs}
}
function validDay(s){return /^20\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s}
function summaryTime(s){
 let t=clean(s).split('·')[0].trim();
 if(!t||/^[-–—]$/.test(t))return '—';
 return status(t)||timeMs(t)!=null?t:null;
}
function parseSummaryPages(pages,source){
 let groupCtx=null,section=false,years=new Set(),cols=null,lines=[],stages=[],currentKey='',unread=0;
 const flush=()=>{if(!cols||!groupCtx){lines=[];cols=null;return}
   let rows=[];
   if(cols.doc){
     for(let l of lines){let cell=x=>clean(l.parts.find(p=>p.x===x)?.t),b=cell(cols.bib),name=cell(cols.name);if(!exactNum(b)||!name)continue;let times=cols.legs.map(z=>summaryTime(cell(z.x)));if(times.some(x=>x==null)){unread++;continue}rows.push({bib:b,name,times})}
   }else{
     let anchors=lines.map(l=>({l,bib:l.parts.find(p=>center(p)>=cols.placeLimit&&p.x<cols.bibLimit&&exactNum(p.t))})).filter(x=>x.bib);
     for(let [i,a] of anchors.entries()){
       let y=a.l.y,upper=i?(anchors[i-1].l.y+y)/2:y+16,lower=i+1<anchors.length?(y+anchors[i+1].l.y)/2:y-16;
       let rr=lines.filter(l=>l.y<=upper&&l.y>lower&&Math.abs(l.y-y)<=17);
       let name=clean(rr.flatMap(l=>l.parts.filter(p=>p.x>=cols.name-2&&p.x<cols.region-4).map(p=>({...p,y:l.y}))).sort((a,b)=>b.y-a.y||a.x-b.x).map(p=>p.t).join(' ')).replace(/(\p{L})-\s+(?=\p{L})/gu,'$1-');
       if(!name||!/[а-яёa-z]{2}/i.test(name)){unread++;continue}
       let times=cols.legs.map(z=>{
         let pp=rr.flatMap(l=>l.parts.filter(p=>center(p)>=z.left&&center(p)<z.right).map(p=>({...p,y:l.y}))).sort((a,b)=>b.y-a.y||a.x-b.x);
         let first=pp.find(v=>/[-–—]/.test(v.t)&&/^[-–—]$/.test(v.t)||status(v.t)||/[.,:]/.test(v.t)&&timeMs(v.t)!=null);
         return first?summaryTime(first.t):null;
       });
       if(times.some(v=>v==null)){unread++;continue}rows.push({bib:a.bib.t,name,times})
     }
   }
   if(rows.length){
     let legs=cols.legs.map(z=>({...z})),counts={};for(let z of legs)counts[z.day+'|'+z.distance]=(counts[z.day+'|'+z.distance]||0)+1;
     let seq={};for(let z of legs){let k=z.day+'|'+z.distance;if(counts[k]>1){seq[k]=(seq[k]||0)+1;z.start=String(seq[k])}}
     for(let [i,z] of legs.entries()){let ctx={...groupCtx,day:z.day,distance:z.distance,start:z.start||'',source,use:true,timeOnly:true};let key=stageKey(ctx);let dest=stages.find(s=>stageKey(s)===key);if(!dest){dest={...ctx,rows:[]};stages.push(dest)}dest.rows.push(...rows.map(r=>({name:r.name,bib:r.bib,place:'',time:r.times[i],points:''})))}
   }
   lines=[];cols=null;
 };
 for(let pg of pages){
   flush();
   for(let [i,l] of pg.entries()){let t=clean(l.text);
     if(!cols&&/(?:январ|феврал|март|апрел|мая|май|июн|июл|август|сентябр|октябр|ноябр|декабр)/i.test(t))for(let y of ownYears(t))years.add(y);
     if(ownSummaryHeading(t)){flush();section=true;groupCtx=summaryCategory(t);continue}
     if(ownResultHeading(t)||ownOtherHeading(t)){flush();section=false;groupCtx=null;continue}
     if(!section)continue;
     let cat=summaryCategory(t);if(cat){flush();groupCtx=cat;continue}
     if(!groupCtx)continue;
     let hc=summaryColumns(l,Number.isFinite(l.y)?pg.slice(Math.max(0,i-2),i+3).filter(q=>Math.abs(q.y-l.y)<=12):[l],years.size===1?[...years][0]:null);
     if(hc){flush();cols=hc;continue}
     if(cols){if(/^(?:скто\s*\/|произвольный зач[её]т|официальный зач[её]т|сумма рассчитывается|хронометраж)/i.test(t)){flush();continue}lines.push(l)}
   }
   flush();
 }
 return {stages,unread};
}
function enrichSummary(stages,sums){
 let n=0;for(let s of sums){let targets=stages.filter(t=>stageKey(t)===stageKey(s));if(targets.length!==1)continue;let a=targets[0];
   for(let r of s.rows){let row=a.rows.find(q=>q.bib===r.bib&&athleteKey({...q,sex:a.sex,group:a.group})===athleteKey({...r,sex:s.sex,group:s.group}));
     if(!row||status(row.time)||status(r.time))continue;let pub=timeMs(row.time),hi=timeMs(r.time);
     if(pub!=null&&hi!=null&&hi!==pub&&Math.floor(hi/10)*10===pub){row.preciseTime=r.time;n++}
   }
 }
 return n;
}
export function parsePages(pages,source='PDF'){
 let own=parseOwnPages(pages,source);
 if(!own)return parseLegacyPages(pages,source);
 if(own.summaries){
   let summary=parseSummaryPages(pages,source);
   if(own.stages.length){own.enriched=enrichSummary(own.stages,summary.stages);own.summarySkipped=own.summaries;return own}
   if(summary.stages.length&&summary.unread===0)return {...own,stages:summary.stages,timeOnly:true,unread:0};
 }
 if(own.stages.length)return own;
 // Some external protocols contain a generic «Результаты» or «Сумма
 // многоборья» heading, but their detailed tables use the older grammar.
 // Do not suppress the existing importer when no native table was found.
 let legacy=parseLegacyPages(pages,source);
 if(legacy.stages.length)return legacy;
 return own.summaries?{...own,summaryOnlyUnsupported:true}:own;
}

// Versioned exchange payload from a native SKTO export. Binding verification
// is performed by the file loader before this parser is used. It is not a
// digital signature or claim that the official results are authentic.
const exchangeKinds=new Set(['individual','mass','module','allround-summary','cup-summary','team','mass-summary','team-summary']);
const exchangeDocKinds=new Set(['result','book','full','allround','cup','specialResult']);
const exchangeStatus=new Set(['','DNS','DNF','DQ','DSQ','WDR','EL']);
const finiteText=(v,max=240)=>typeof v==='string'&&v.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v);
function readExchangeTime(time,st){
 if(!finiteText(time,50)||!finiteText(st,20)||!exchangeStatus.has(st))throw Error('Неверное время или статус во встроенных данных');
 if(st)return st;
 let t=clean(time);if(!t||/^[-–—]$/.test(t))return '—';
 if(timeMs(t)==null)throw Error('Неверное время во встроенных данных');
 return t;
}
function stageDistance(d){if(!finiteText(d,40)||!(/^(?:[1-9]\d{0,6}|mass|module-?\d+)$/i.test(d)))throw Error('Неверная дистанция во встроенных данных');return distance(d)}
export function parseExchange(payload,source='СКТО'){
 if(!payload||payload.format!=='SKTO-Protocol-Exchange'||payload.version!==1)throw Error('Формат или версия встроенных данных не поддерживается');
 if(!exchangeDocKinds.has(payload.documentKind)||!payload.event||!finiteText(payload.event.name,500)||!validDay(payload.event.start)||!validDay(payload.event.end)||payload.event.end<payload.event.start||!Array.isArray(payload.stages)||payload.stages.length>3000)throw Error('Повреждены сведения о соревновании во встроенных данных');
 let stages=[],summaries=[],ignored=0,total=0;
 const stageIds=new Set(),names=new Set();
 const readRowCommon=r=>{
   if(!r||!finiteText(r.name,500)||!clean(r.name)||!finiteText(r.region??'',500)||!(r.number==null||/^[0-9]{1,7}$/.test(String(r.number)))||!(r.place==null||Number.isInteger(r.place)&&r.place>=1&&r.place<=9999999)||!(r.points==null||typeof r.points==='number'&&Number.isFinite(r.points)&&r.points>=0&&r.points<=9999999))throw Error('Неверная строка встроенного результата');
   return {name:clean(r.name),bib:r.number==null?'':String(r.number),place:r.place==null?'':String(r.place),points:r.points==null?'':String(r.points)};
 };
 for(let st of payload.stages){
   if(!st||!exchangeKinds.has(st.kind)||!finiteText(st.id,160)||!clean(st.id)||!finiteText(st.group,100)||!clean(st.group)||!['F','M','X'].includes(st.sex)||!finiteText(st.start??'',100)||!Array.isArray(st.rows)||st.rows.length>15000)throw Error('Неверный этап встроенных данных');
   total+=st.rows.length;if(total>120000)throw Error('Слишком много строк встроенных данных');
   if(['team','team-summary','mass-summary','cup-summary'].includes(st.kind)||st.sex==='X'){ignored++;continue}
   let ctx={sex:st.sex==='F'?'Ж':'М',group:group(st.group),source:source+' · встроенные данные СКТО',use:true};
   if(st.kind==='allround-summary'){
     if(!Array.isArray(st.legs)||st.legs.length<1||st.legs.length>50||st.legs.some(l=>!l?.day)){ignored++;continue}
     let legs=st.legs.map(l=>{if(!l||!validDay(l.day)||!finiteText(l.id,160)||!finiteText(l.start??'',100))throw Error('Неверный этап итоговой таблицы');return {...ctx,day:l.day,distance:stageDistance(l.distance),id:l.id,start:clean(l.start??''),timeOnly:true,rows:[]}});
     for(let r of st.rows){let row=readRowCommon(r);if(!Array.isArray(r.legs)||r.legs.length!==legs.length)throw Error('В строке итоговой таблицы отсутствует дистанция');
       for(let [i,l] of legs.entries()){let q=r.legs[i];if(!q)throw Error('Пустой результат этапа');let t=readExchangeTime(q.time??'',q.status??'');l.rows.push({...row,place:'',points:'',time:t})}
     }
     summaries.push(...legs);continue;
   }
   if(!validDay(st.day)||st.day<payload.event.start||st.day>payload.event.end||stageIds.has(st.id))throw Error('Неверная дата или повторяющийся идентификатор этапа');
   stageIds.add(st.id);
   let d=stageDistance(st.distance);
   if(st.kind==='module'&&!d.startsWith('module-')||st.kind==='mass'&&d!=='mass'||st.kind==='individual'&&(d==='mass'||d.startsWith('module-')))throw Error('Тип этапа не соответствует дистанции');
   let lapStage=readLapStage(st,payload,d);
   let dest={...ctx,day:st.day,distance:d,start:clean(st.start??''),exchangeID:st.id,use:!st.phase||st.phase==='final',lapStage,rows:[]};
   for(let r of st.rows){let row=readRowCommon(r),time=readExchangeTime(r.time??'',r.status??'');if(!row.bib)throw Error('Нет стартового номера строки встроенных данных');let ms=timeMs(time),lap=readLapRow(r,lapStage,ms!=null?Math.floor(ms/10):null,time);dest.rows.push({...row,time,lap})}
   let k=stageKey(dest);if(names.has(k))throw Error('Несколько этапов имеют одинаковое обозначение: требуется номер отдельного старта');names.add(k);stages.push(dest);
 }
 if(stages.length){let enriched=enrichSummary(stages,summaries);return {stages,unread:0,embedded:true,summarySkipped:summaries.length,enriched,ignored,training:!!payload.training}}
 if(summaries.length)return {stages:summaries,unread:0,embedded:true,timeOnly:true,ignored,training:!!payload.training};
 return {stages:[],unread:0,embedded:true,ignored,training:!!payload.training};
}
