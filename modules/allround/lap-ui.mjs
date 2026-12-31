import {lapDistanceName,compatible,deltas,formatCs,formatDelta,deltaClass,raceTransfer} from './lap-data.mjs';
const $=id=>document.getElementById(id);
const el=(tag,text,cl)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cl)e.className=cl;return e};
const opt=(v,t)=>{let o=el('option',t);o.value=v;return o};
const svgEl=(tag,attrs,text)=>{let e=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,String(v)));if(text!=null)e.textContent=text;return e};
const colors=['#5dd2ff','#ffbf69','#d2a4ff','#f6e58d','#88c9dd','#eb9da9','#fff','#acb9ff','#bbb3a2','#f7aef8','#aaccff','#e7d4a9'];
const pageSize=25;
let current=null,ref=null,selected=new Set(),offset=0,stages=[],rowStage=new WeakMap();
const available=st=>st?.rows.filter(r=>r.lap?.splits)||[];
function label(st){
 return [lapDistanceName(st.lapStage.distance),st.lapStage.sex==='F'?'Ж':st.lapStage.sex==='M'?'М':'',st.lapStage.group,st.lapStage.day,st.lapStage.start?'старт '+st.lapStage.start:'',st.lapStage.competition,st.lapStage.training?'учебный':'',available(st).length+' с отсечками'].filter(Boolean).join(' · ');
}
function athleteLabel(r){
 let t=r.lap?.splits?r.lap.name+(r.bib?' · №'+r.bib:''):(r.name||'Участник')+(r.bib?' · №'+r.bib:'');
 const st=rowStage.get(r);
 if(st&&current&&st!==current){const x=st.lapStage;t+=' · '+[x.sex==='F'?'Ж':x.sex==='M'?'М':'',x.group,x.day,x.start?'старт '+x.start:'',x.competition].filter(Boolean).join(' · ')}
 return t;
}
function candidateRows(){
 return current?($('lapsCross').checked?stages.filter(s=>s.lapStage?.distance===current.lapStage.distance&&s.lapStage.training===current.lapStage.training).flatMap(s=>s.rows):current.rows):[];
}
function canCompare(a,b){
 if(!a?.lap?.splits||!b?.lap?.splits||!compatible(a.lap,b.lap))return false;
 if(rowStage.get(a)===rowStage.get(b))return true;
 const sa=rowStage.get(a)?.lapStage,sb=rowStage.get(b)?.lapStage;
 // Across starts we only compare known physical distances on matching lap lengths.
 return !!(sa&&sb&&sa.distance===sb.distance&&sa.training===sb.training&&a.lap.trackLengthMeters!=null&&a.lap.trackLengthMeters===b.lap.trackLengthMeters&&a.lap.splits.every(x=>x.distanceMeters!=null)&&b.lap.splits.every(x=>x.distanceMeters!=null));
}
function chooseStage(st){
 $('lapsSearch').value='';current=st;ref=available(st)[0]||null;selected=new Set(ref?[ref,...available(st).filter(r=>r!==ref&&compatible(ref.lap,r.lap)).slice(0,2)]:[]);offset=0;
}
export function renderLaps(all){
 stages=all;
 rowStage=new WeakMap();for(const st of stages)for(const r of st.rows)rowStage.set(r,st);
 const box=$('lapsCard');box.hidden=!stages.length;
 if(box.hidden){current=null;ref=null;selected.clear();return}
 let detailed=stages.filter(s=>s.lapStage&&available(s).length);
 $('lapsLegacy').hidden=!!detailed.length;
 $('lapsControls').hidden=!detailed.length;
 const ordinary=stages.reduce((n,s)=>n+s.rows.filter(r=>!r.lap?.splits).length,0);
 $('lapsLegacy').textContent='В этих файлах нет фактически записанных отсечек. Старые версии судейской программы включали только итоговое время. Для графиков нужен свежий Word или PDF, сохранённый из обновлённой «СКТО | Протоколы» кнопкой «Скачать Word» или «Сохранить PDF», после проведения засечки встроенным секундомером. Обычная печать в PDF и введённое вручную итоговое время не содержат отсечек. Расчёт очков по загруженному файлу по-прежнему доступен.';
 if(!detailed.length){current=null;ref=null;selected.clear();return}
 if(!detailed.includes(current))chooseStage(detailed[0]);
 if(!available(current).includes(ref))chooseStage(current);
 selected=new Set([...selected].filter(r=>candidateRows().includes(r)&&canCompare(ref,r)));selected.add(ref);
 let pick=$('lapsStage');pick.replaceChildren(...detailed.map((s,i)=>opt(String(i),label(s))));
 pick.value=String(detailed.indexOf(current));pick.onchange=()=>{chooseStage(detailed[+pick.value]);paint()};
 $('lapsImportNote').textContent=ordinary?'Без графика / некорректные отсечки: '+ordinary+' строк. Для них доступно только исходное итоговое время.':'';
 paint();
}
function paint(){
 if(!current||!ref)return;
 const athletes=available(current),candidates=candidateRows(),allAthletes=candidates.filter(r=>r.lap?.splits),refSelect=$('lapsReference');
 selected=new Set([...selected].filter(r=>candidates.includes(r)&&canCompare(ref,r)));selected.add(ref);
 refSelect.replaceChildren(...athletes.map((r,i)=>opt(i,athleteLabel(r))));refSelect.value=String(athletes.indexOf(ref));
 refSelect.onchange=()=>{ref=athletes[+refSelect.value];selected=new Set([...selected].filter(r=>canCompare(ref,r)));selected.add(ref);offset=0;paint()};
 const query=$('lapsSearch').value.toLocaleLowerCase('ru').trim(),list=$('lapsAthletes');list.replaceChildren();
 const selectedRows=[ref,...allAthletes.filter(r=>r!==ref&&selected.has(r))];
 let count=0;
 for(const row of candidates){
  if(query&&!athleteLabel(row).toLocaleLowerCase('ru').includes(query))continue;
  count++;
  let line=el('label',null,'row lap-person'),ck=el('input');ck.type='checkbox';ck.checked=selected.has(row);let r=row.lap,valid=!!r?.splits,match=valid&&canCompare(ref,row);
  ck.disabled=row===ref||!match||!ck.checked&&selected.size>=12;
  ck.onchange=()=>{if(ck.checked)selected.add(row);else selected.delete(row);paint()};
  let title=el('span',null,'lap-person-name'),note=el('small',!valid?(r?.issue||'Нет записанных отсечек'):!match?'Несопоставимые или неизвестные дистанции отсечек':row===ref?'Эталон сравнения':r.status?'Статус: '+r.status:r.graphIncomplete?'График неполный':r.splits.length+' отсечек');
  title.append(el('b',athleteLabel(row)),note);if(valid&&r.resultText)title.append(el('small','Результат протокола: '+r.resultText,'note'));
  let sw=el('span',null,'lap-color');
  if(ck.checked){sw.style.backgroundColor=colors[selectedRows.indexOf(row)%colors.length];sw.setAttribute('aria-label','Цвет линии')}
  line.append(ck,title,sw);list.append(line);
 }
 if(!count)list.append(el('p','Не найдено спортсменов','note'));
 $('lapsCross').onchange=()=>{offset=0;paint()};
 $('lapsSelected').textContent='Выбрано '+selectedRows.length+' (до 12 линий одновременно). Чтобы посмотреть другую схему отсечек, выберите её спортсмена как эталон.';
 let courseUnknown=selectedRows.some(r=>r.lap.splits.some(p=>p.distanceMeters==null));
 $('lapsStageInfo').textContent=(current.lapStage.distance.startsWith('module-')?'Тренировочный модуль, а не официальная дистанция. ':'')+(courseUnknown?'Метраж отдельных отсечек неизвестен: совпадение проверяется по сохранённой схеме этого же старта. ':'')+(current.lapStage.trackLengthMeters?'Круг катка: '+current.lapStage.trackLengthMeters+' м. ':'')+(selectedRows.some(r=>r.lap.resultDiffers||r.lap.manualCorrection)?'Итог из протокола указан отдельно: он может отличаться от замера секундомера (например, поправка ручного хронометража). Отсечки не изменены. ':'')+(selectedRows.some(r=>r.lap.graphIncomplete)?'Неполные графики: отсутствующие значения не восстанавливаются.':'');
 const longest=selectedRows.reduce((a,b)=>a.lap.splits.length>=b.lap.splits.length?a:b).lap.splits,total=longest.length;
 offset=Math.min(offset,Math.floor((total-1)/pageSize)*pageSize);
 let end=Math.min(total,offset+pageSize),labels=longest.slice(offset,end);
 $('lapsPrev').disabled=offset===0;$('lapsNext').disabled=end===total;
 $('lapsRange').textContent='Отсечки '+(offset+1)+'–'+end+' из '+total;
 $('lapsPage').hidden=total<=pageSize;
 $('lapsPrev').onclick=()=>{offset=Math.max(0,offset-pageSize);paint()};$('lapsNext').onclick=()=>{offset+=pageSize;paint()};
 const charts=$('lapsCharts');charts.replaceChildren();
 charts.append(drawChart('Время участка / круга','лап.',selectedRows,labels,(r,i)=>r.lap.splits[i]?.lapCentiseconds??null),drawChart('Общее время от старта','от старта',selectedRows,labels,(r,i)=>r.lap.splits[i]?.totalCentiseconds??null),drawChart('Отставание / опережение от старта','Δ',selectedRows,labels,(r,i)=>deltas(r.lap,ref.lap,i).total,true));
 drawTable(selectedRows,labels);drawExport(selectedRows);
}
function marker(p){let t=p.label;if(p.distanceMeters!=null)t+=' · '+p.distanceMeters+' м';return t}
function drawChart(title,short,rows,labels,get,zero=false){
 const wrap=el('section',null,'lap-chart');wrap.append(el('h3',title));
 let series=rows.map((r,k)=>({r,k,values:labels.map((_,j)=>get(r,j+offset))}));
 let values=series.flatMap(s=>s.values.filter(v=>v!=null));
 if(!values.length){wrap.append(el('p','Нет записанных значений для этого графика.','note'));return wrap}
 let min=Math.min(...values,...(zero?[0]:[])),max=Math.max(...values,...(zero?[0]:[]));
 if(min===max){min-=50;max+=50;}else {const pad=Math.max(5,Math.round((max-min)*.09));min-=pad;max+=pad}
 if(!zero)min=Math.max(0,min);
 const W=Math.max(320,92+labels.length*75),H=202,L=68,R=16,T=12,B=54,plotH=H-T-B,
   X=i=>L+(W-L-R)*(labels.length===1?.5:i/(labels.length-1)),Y=v=>T+(max-v)*plotH/(max-min);
 const svg=svgEl('svg',{viewBox:'0 0 '+W+' '+H,width:W,height:H,role:'img','aria-label':title+'; значения также доступны в таблице'});
 for(let i=0;i<5;i++){
  const v=Math.round(max-(max-min)*i/4),y=Y(v);svg.append(svgEl('line',{x1:L,x2:W-R,y1:y,y2:y,stroke:'#42474f','stroke-width':.8}),svgEl('text',{x:L-6,y:y+4,'text-anchor':'end',fill:'#bbc5d0','font-size':11},zero?formatDelta(v):formatCs(v)));
 }
 if(zero)svg.append(svgEl('line',{x1:L,x2:W-R,y1:Y(0),y2:Y(0),stroke:'#d6dde5','stroke-dasharray':'4 4'}));
 labels.forEach((p,i)=>{
   let a=p.label.replace(' · финиш',''),x=X(i),nearStart=i===0&&labels.length>1,nearEnd=i===labels.length-1&&labels.length>1,
       align=nearStart?'start':nearEnd?'end':'middle';
   svg.append(svgEl('text',{x,y:H-B+17,'text-anchor':align,fill:'#c6ced8','font-size':11},a.length>20?a.slice(0,18)+'…':a));
   if(p.distanceMeters!=null)svg.append(svgEl('text',{x,y:H-B+31,'text-anchor':align,fill:'#adb5c2','font-size':10},p.distanceMeters+' м'));
   if(p.label.includes('финиш'))svg.append(svgEl('text',{x,y:H-B+44,'text-anchor':align,fill:'#aabcc9','font-size':10},'финиш'));
 });
 for(let s of series){
  let color=colors[s.k%colors.length],path='',running=false;
  s.values.forEach((v,i)=>{if(v==null){running=false;return}path+=(running?'L':'M')+X(i)+' '+Y(v)+' ';running=true});
  svg.append(svgEl('path',{d:path,stroke:color,fill:'none','stroke-width':s.k===0?2.8:2.1,'stroke-linejoin':'round','stroke-linecap':'round'}));
  s.values.forEach((v,i)=>{if(v==null)return;let point=svgEl('circle',{cx:X(i),cy:Y(v),r:3.6,fill:color,stroke:'#111','stroke-width':.7});point.append(svgEl('title',{},athleteLabel(s.r)+' · '+marker(labels[i])+' · '+(zero?formatDelta(v):formatCs(v))));svg.append(point)});
 }
 let sc=el('div',null,'scroll lap-chart-scroll');sc.append(svg);wrap.append(sc);return wrap;
}
function drawTable(rows,labels){
 let sc=$('lapsTable');sc.replaceChildren();let tab=el('table',null,'lap-times'),head=el('thead'),tr=el('tr');tr.append(el('th','Отсечка'));
 for(let [i,r] of rows.entries()){
  let th=el('th',athleteLabel(r));th.style.borderTop='3px solid '+colors[i];th.append(el('small',i===0?'Эталон':r.lap.status||'','note'));tr.append(th)
 }
 head.append(tr);tab.append(head);let body=el('tbody');
 for(let [j,p] of labels.entries()){
  let idx=j+offset,line=el('tr'),th=el('th',p.label);
  th.scope='row';if(p.distanceMeters!=null)th.append(el('small',p.distanceMeters+' м','note'));line.append(th);
  for(let r of rows){
   let td=el('td'),v=r.lap.splits[idx],g=deltas(r.lap,ref.lap,idx);
   td.append(el('div','Круг: '+formatCs(v?.lapCentiseconds)),el('div','Всего: '+formatCs(v?.totalCentiseconds)));
   if(r!==ref){let d=el('div','Δ круг: '+formatDelta(g.lap),deltaClass(g.lap)),t=el('div','Δ всего: '+formatDelta(g.total),deltaClass(g.total));td.append(d,t)}
   else {let source=el('div',v?.totalCentiseconds!=null?'Эталон':'Нет замера','note');td.append(source)}
   line.append(td);
  }body.append(line);
 }tab.append(body);sc.append(tab);
}
function drawExport(rows){
 let pick=$('lapsExportAthlete'),old=pick.dataset.bib+'|'+pick.dataset.name;
 pick.replaceChildren(...rows.map((r,i)=>opt(i,athleteLabel(r))));
 let k=rows.findIndex(r=>r.bib+'|'+r.lap.name===old);
 pick.value=String(k<0?0:k);
 const refresh=()=>{
  const r=rows[+pick.value];if(!r)return;
  pick.dataset.bib=r.bib;pick.dataset.name=r.lap.name;
  let payload=raceTransfer(rowStage.get(r).lapStage,r.lap),json=JSON.stringify(payload),uri='https://skto71.github.io/skto-dnevnik-/#skto-race='+encodeURIComponent(json);
  let link=$('lapsDiary');link.hidden=uri.length>16000;link.href=uri;
  $('lapsDownload').onclick=()=>{
   let blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='SKTO-race-'+(payload.date||'graph')+'.skto-race.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),120000);
  };
  $('lapsExportNote').textContent='Передаётся только '+r.lap.name+' · '+payload.distance+'. '+(link.hidden?'Длинный график: сохраните файл и импортируйте его из дневника.':'Новая вкладка дневника предложит проверить и сохранить данные. Если установленное приложение не открылось, скачайте файл и импортируйте его там.')+' Файл и ссылка содержат имя спортсмена и его результаты: храните их у себя.';
 };
 pick.onchange=refresh;refresh();
}
$('lapsSearch').oninput=paint;
