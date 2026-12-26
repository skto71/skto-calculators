import {clean,group,sex,distance,stageKey,athleteKey,analyze,status,timeMs,parsePlace,awardMilli} from './engine.mjs';

const slot=(day,distance)=>({day,distance:String(distance)});
const plan=(first,second)=>[...first.map(d=>slot(1,d)),...second.map(d=>slot(2,d))];
export const JUDGE_PRESETS={
 sprint:{label:'Спринтерское · 500 + 1000 / 500 + 1000 м',method:'official',slots:plan([500,1000],[500,1000])},
 short:{label:'Мини-многоборье · 500 + 1500 / 1000 + 3000 м',method:'official',slots:plan([500,1500],[1000,3000])},
 small:{label:'Малое многоборье (те же дистанции, что классическое жен.) · 500 + 3000 / 1500 + 5000 м',method:'official',slots:plan([500,3000],[1500,5000])},
 classicWomen:{label:'Классическое (жен.) · 500 + 3000 / 1500 + 5000 м',method:'official',slots:plan([500,3000],[1500,5000])},
 classicMen:{label:'Классическое (муж.) · 500 + 5000 / 1500 + 10000 м',method:'official',slots:plan([500,5000],[1500,10000])},
 official:{label:'Официальные очки по выбранным дистанциям',method:'official',slots:[]},
 custom:{label:'Произвольное многоборье по времени',method:'custom',slots:[]},
 award:{label:'Очки из протоколов',method:'award',slots:[]},
 cup:{label:'Кубковые очки по местам',method:'cup',slots:[]}
};
const cmp=(a,b)=>clean(a).localeCompare(clean(b),'ru',{numeric:true});
const distLabel=d=>d==='mass'?'Масс-старт':d==='allround-bonus'?'Бонус многоборья':d+' м';
const fmt=(n,high=false)=>n==null?'—':high?String(n/1000).replace('.',','):(n/1000).toFixed(3).replace('.',',');
const warnLabel='Предварительный расчёт, возможны неточности; официальные результаты определяют судьи.';
const officialD=new Set(['100','300','500','1000','1500','3000','5000','10000']);
function eligible(s,method,mass,bonus){
 const d=distance(s.distance);
 return d&&!d.startsWith('module-')&&(d!=='mass'||(mass&&(method==='award'||method==='cup')))&&(d!=='allround-bonus'||(method==='cup'&&bonus))&&(method!=='official'||officialD.has(d));
}
const makeLabel=(d,day,start)=>'День '+day+' · '+distLabel(d)+(start?' · старт '+start:'');
export function judgeReport(stages,options={}){
 const {method='official',mass=false,bonus=false,period='all',through='all',dayMap={},presetLabel='',title='Итоговый протокол'}=options;
 const high=method==='award'||method==='cup';
 const warnings=[],notes=[warnLabel],groups=[];
 const all=stages.filter(s=>s.use!==false);
 const eligibleStages=all.filter(s=>eligible(s,method,mass,bonus));
 const bad=all.filter(s=>!clean(s.day)||clean(s.day)==='Уточнить'||!group(s.group)||!sex(s.sex)||!distance(s.distance)).length;
 const declared=(options.slots||[]).map((s,i)=>({day:Number(s.day),d:distance(s.distance),start:clean(s.start),index:i}));
 const badPlan=declared.filter(s=>!Number.isInteger(s.day)||s.day<1||s.day>365||!eligible({distance:s.d},method,mass,bonus)).length;
 let invalid=bad+badPlan,timeOnly=0,partial=false;
 if(bad)warnings.push('У '+bad+' этапов не определены дата, дистанция, пол или возрастная группа. Исправьте данные в просмотре.');
 if(badPlan)warnings.push('Проверьте программу зачёта: день должен быть целым положительным числом, дистанция должна подходить выбранному методу.');
 const plan=declared.filter(s=>Number.isInteger(s.day)&&s.day>0&&s.day<=365&&eligible({distance:s.d},method,mass,bonus));
 if(!plan.length)notes.push('Учтены только загруженные выбранные этапы; полнота программы не проверена.');
 let maxDay=plan.length?Math.max(...plan.map(s=>s.day)):Infinity;
 let periodEnd=period==='all'?Infinity:Number(period);
 if(!Number.isInteger(periodEnd)||periodEnd<1)periodEnd=Infinity;
 const active=plan.filter(s=>s.day<=periodEnd);
 if(plan.length&&!active.length){warnings.push('Нет запланированных этапов в выбранном периоде.');invalid++;}
 const days=[...new Set(eligibleStages.map(s=>clean(s.day)).filter(d=>d&&d!=='Уточнить'))].sort(cmp);
 const numeric=days.length>0&&days.every(d=>/^\d+$/.test(d));
 const dateFor=day=>Object.hasOwn(dayMap,day)?clean(dayMap[day]):numeric?String(day):days[day-1]||'';
 const dayFor=d=>{const key=Object.keys(dayMap).find(k=>clean(dayMap[k])===d);return key?Number(key):numeric?Number(d):days.indexOf(d)+1};
 if(plan.length&&days.length&&!numeric)notes.push('Соответствие дней и дат: '+[...new Set(plan.map(s=>s.day))].sort((a,b)=>a-b).map(d=>d+' — '+(dateFor(d)||'нет даты')).join('; ')+'. Проверьте соответствие программе.');
 const dayMapInvalid=new Set(Object.values(dayMap).map(clean).filter(Boolean)).size!==Object.values(dayMap).map(clean).filter(Boolean).length;
 if(dayMapInvalid){warnings.push('Одна дата назначена нескольким дням программы. Исправьте соответствие.');invalid++;}
 let isIntermediate=Number.isFinite(periodEnd)&&periodEnd<maxDay;
 if(!plan.length&&through!=='all'&&days.some(d=>cmp(d,through)>0))isIntermediate=true;
 if(isIntermediate){partial=true;notes.push('Промежуточный зачёт: только дистанции выбранного периода.');}
 if(method==='cup')notes.push('Сумма кубковых очков выбранных этапов данного соревнования. Не является зачётом отбора по серии, лучшим этапам или специальным критериям равенства.');
 const sourceGroups=new Map();
 for(const st of eligibleStages){
  const sx=sex(st.sex),g=group(st.group),day=clean(st.day);
  if(!sx||!g||!day||day==='Уточнить')continue;
  const key=sx+'|'+g;
  if(!sourceGroups.has(key))sourceGroups.set(key,{sx,g,stages:[]});
  sourceGroups.get(key).stages.push(st);
 }
 for(const {sx,g,stages:source} of [...sourceGroups.values()].sort((a,b)=>cmp(a.sx,b.sx)||cmp(a.g,b.g))){
  const groupTitle=(sx==='Ж'?'Девочки / девушки / женщины':'Мальчики / юноши / мужчины')+' · '+g;
  let normalized=[],columns=[],missing=[],ambiguous=[],extra=0;
  if(plan.length){
   // Match a specific stage identity once; repeated imports of the same identity remain together for engine conflict/duplicate handling.
   const byKey=new Map();
   for(const st of source){const k=stageKey(st);if(!byKey.has(k))byKey.set(k,[]);byKey.get(k).push(st);}
   const claimed=new Set(), ambiguousBuckets=new Set();
   for(const target of active.filter(t=>!t.start)){
    const bucket=target.day+'|'+target.d;
    const expected=active.filter(t=>!t.start&&t.day===target.day&&t.d===target.d).length;
    if(expected<=1)continue;
    const found=[...byKey.values()].filter(arr=>clean(arr[0].day)===dateFor(target.day)&&distance(arr[0].distance)===target.d&&!active.some(t=>t.start&&t.day===target.day&&t.d===target.d&&clean(arr[0].start)===t.start)).length;
    if(found>0&&found!==expected)ambiguousBuckets.add(bucket);
   }
   for(const target of active){
    let targetDate=dateFor(target.day);
    let matches=[...byKey.entries()].filter(([k,arr])=>!claimed.has(k)&&clean(arr[0].day)===targetDate&&distance(arr[0].distance)===target.d&&(!target.start||clean(arr[0].start)===target.start))
      .sort((a,b)=>cmp(a[1][0].start,b[1][0].start));
    // If the program expects multiple indistinguishable slots, allow ordinal mapping only when source has exactly that many starts.
    const expectedSame=active.filter(s=>s.day===target.day&&s.d===target.d&&!s.start&&s.index>=target.index).length;
    // Keep source starts needed by explicitly mapped later slots separate.
    if(!target.start)matches=matches.filter(([k,arr])=>!active.some(s=>s.index!==target.index&&s.day===target.day&&s.d===target.d&&s.start&&s.start===clean(arr[0].start)));
    let chosen;
    const label=makeLabel(target.d,target.day,target.start||((active.filter(s=>s.day===target.day&&s.d===target.d).length>1)?String(active.filter(s=>s.day===target.day&&s.d===target.d&&s.index<=target.index).length):''));
    if(!target.start&&ambiguousBuckets.has(target.day+'|'+target.d)){ambiguous.push(label);}
    else if(matches.length>1&&(target.start||matches.length!==expectedSame)){ambiguous.push(label);}
    else if(matches.length){if(matches.length<expectedSame&&!target.start&&expectedSame>1){ambiguous.push(label);}else chosen=matches[0];}
    if(chosen)claimed.add(chosen[0]);
    const d=target.d, day=String(target.day), start=String(target.index+1);
    const template={sex:sx,group:g,day,distance:d,start,rows:[]};
    const hasRows=chosen&&chosen[1].some(s=>s.rows?.length);
    if(!hasRows){missing.push(label);normalized.push(template);}
    else for(const st of chosen[1])normalized.push({...st,...template,rows:st.rows});
    columns.push({key:stageKey(template),label,missing:!hasRows});
   }
   // Add future slots as empty placeholders for custom base (not counted in through).
   for(const target of plan.filter(s=>s.day>periodEnd))normalized.push({sex:sx,group:g,day:String(target.day),distance:target.d,start:String(target.index+1),rows:[]});
   extra=[...byKey.entries()].filter(([k,a])=>!claimed.has(k)&&dayFor(clean(a[0].day))<=periodEnd).length;
  }else{
   const ordered=source.slice().sort((a,b)=>cmp(a.day,b.day)||cmp(a.start,b.start)||cmp(distance(a.distance),distance(b.distance)));
   const seen=new Set();
   for(const st of ordered){
    const d=distance(st.distance),day=clean(st.day),ord=dayFor(day);
    if(through!=='all'&&cmp(day,through)>0||ord>periodEnd)continue;
    normalized.push(st);
    const k=stageKey(st);
    if(!seen.has(k)){seen.add(k);columns.push({key:k,label:day+' · '+distLabel(d)+(st.start?' · старт '+st.start:''),missing:!st.rows?.length});if(!st.rows?.length)missing.push(columns.at(-1).label);}
   }
   // Use later stages for custom base, but ensure they do not enter result.
   if(method==='custom')for(const st of ordered.filter(s=>dayFor(clean(s.day))>periodEnd||(through!=='all'&&cmp(s.day,through)>0))){normalized.push({...st,day:'999999',rows:[]});}
  }
  if(!columns.length)continue;
  const rowMaps=new Map();
  let detailConflict=false;
  const signature=r=>JSON.stringify([timeMs(method==='custom'&&r.preciseTime?r.preciseTime:r.time)??clean(r.time).toUpperCase(),parsePlace(r.place)??clean(r.place).toUpperCase(),awardMilli(r.points)??clean(r.points)]);
  for(const st of normalized)for(const r of st.rows||[]){
   const k=stageKey(st)+'|'+athleteKey({...r,sex:sx,group:g});
   if(!rowMaps.has(k))rowMaps.set(k,r);
   else if(signature(rowMaps.get(k))!==signature(r))detailConflict=true;
  }
  let cutoff=plan.length&&Number.isFinite(periodEnd)?String(periodEnd):!plan.length&&Number.isFinite(periodEnd)?(days.filter(d=>dayFor(d)<=periodEnd).at(-1)||'0'):through;
  if(plan.length&&!Number.isFinite(periodEnd))cutoff='all';
  const analysis=analyze(normalized,{...options,method,through:cutoff,mass,bonus});
  timeOnly+=analysis.timeOnly;invalid+=analysis.invalid;
  const groupBad=missing.length>0||ambiguous.length>0||analysis.invalid>0||analysis.timeOnly>0||analysis.conflicts>0||badPlan>0||bad>0||dayMapInvalid||detailConflict;
  if(groupBad)partial=true;
  const localNotes=[];
  if(missing.length)localNotes.push('Нет протокола этапа: '+missing.join('; ')+'. Места не присвоены.');
  if(ambiguous.length)localNotes.push('Неоднозначное соответствие стартов: '+ambiguous.join('; ')+'. Укажите номер старта в программе.');
  if(extra)localNotes.push('Дополнительные этапы вне выбранной программы не учтены: '+extra+'.');
  if(detailConflict){const w=groupTitle+': у повторных строк различаются видимое время, место или очки. Проверьте исходные протоколы.';warnings.push(w);localNotes.push(w);}
  if(analysis.invalid||analysis.timeOnly||analysis.conflicts||detailConflict)localNotes.push('Есть непроверенные или конфликтующие данные. Места не присвоены.');
  for(const w of analysis.warnings)if(!warnings.includes(w))warnings.push(w);
  if(missing.length||ambiguous.length)warnings.push(groupTitle+': '+localNotes.filter(n=>/^Нет|^Неоднозначное/.test(n)).join(' '));
  const rendered=analysis.list.map(a=>{
    const cells=columns.map(c=>{
     const r=rowMaps.get(c.key+'|'+a.id);
     if(!r)return c.missing?'Нет протокола':'Нет строки';
     let i=a.legs.findIndex(l=>stageKey({day:l.day,start:l.start,sex:sx,group:g,distance:l.d})===c.key);
     const value=i<0?null:a.vals[i],raw=clean(method==='custom'&&r.preciseTime?r.preciseTime:r.time)||(status(r.place)?clean(r.place):'');
     let shown=raw||'—';
     if(high&&clean(r.place)&&!status(r.place))shown+=' (место '+clean(r.place)+')';
     return shown+' / '+fmt(value,high);
    });
    let total=a.sum;
    if(total==null&&a.vals.some(v=>v!=null))total=a.vals.reduce((x,v)=>x+(v??0),0);
    const incomplete=groupBad||!a.complete;
    return [groupBad||!a.place?'—':String(a.place),a.name,...cells,total==null?'—':fmt(total,high)+(incomplete?'*':'')];
  });
  if(groupBad||analysis.list.some(a=>!a.complete))localNotes.push('* — сумма по имеющимся результатам; не полный зачёт. «Нет строки» — спортсмен отсутствует в таблице этапа, причина неизвестна (в том числе возможен недопуск на заключительную дистанцию). Не присваивается DNS/DNF/DQ или недопуск без явной отметки источника.');
  if(high)localNotes.push('«Нет строки» не является результатом; очки за отсутствующую строку не начислены.');
  groups.push({title:groupTitle,columns:['Место','Спортсмен',...columns.map(c=>c.label+'\nВремя / очки'),'Сумма очков'],rows:rendered,note:localNotes.join(' '),partial:groupBad});
 }
 if(!groups.length)warnings.push('Нет подходящих групп и этапов для выбранного расчёта.');
 if(partial&&!isIntermediate)notes.push('Есть неполные группы: места не присваиваются при отсутствии протокола целого этапа.');
 let displayTitle=isIntermediate?'Предварительный промежуточный протокол':'Предварительный итоговый протокол';
 return {title:displayTitle,subtitle:[clean(title)&&title!=='Итоговый протокол'?clean(title):'',presetLabel||JUDGE_PRESETS[method]?.label||method,isIntermediate?'Промежуточный расчёт':partial?'Неполные результаты':'Все выбранные этапы'].filter(Boolean).join(' · '),notes,groups,warnings,invalid,timeOnly,partial};
}
