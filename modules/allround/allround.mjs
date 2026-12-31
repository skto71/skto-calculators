import {renderLaps} from './lap-ui.mjs';
import {clean,group,sex,distance,stageKey,athleteKey,analyze,parseScale,DEFAULT_CUP,DEFAULT_MASS_CUP,DEFAULT_BONUS_CUP} from './engine.mjs';
import {judgeReport,JUDGE_PRESETS} from './judge.mjs';
import {createJudgeDocx} from './judge-docx.mjs';
import {readProtocol} from './protocol-loader.mjs';
const $=id=>document.getElementById(id),el=(tag,txt,cls)=>{let n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n};
let stages=[],selected=new Set(),busy=false,unread=0,lastReport=null;
let view='scores';
function setView(next){
 view=next==='graphs'?'graphs':'scores';document.body.dataset.view=view;
 const graph=view==='graphs';
 $('viewTitle').textContent=graph?'Сравнить графики':'Многоборье из протоколов';
 $('viewDescription').textContent=graph?'Сравнение времени кругов и отсечек · без отправки данных':'Сумма очков, место в группе и судейская ведомость · данные остаются на устройстве';
 $('uploadTitle').textContent=graph?'Загрузить протокол':'1. Загрузить результаты';
 $('switchView').textContent=graph?'Перейти к расчёту очков':'Сравнить графики';
 document.title='СКТО | '+$('viewTitle').textContent;
}
function initialView(){if(location.hash==='#graphs')return 'graphs';if(location.hash==='#scores')return 'scores';return new URLSearchParams(location.search).get('view')==='graphs'?'graphs':'scores'}
setView(initialView());
$('switchView').onclick=()=>{
 const next=view==='graphs'?'scores':'graphs';
 if(window.parent!==window)window.parent.postMessage({type:'skto-protocol-switch',view:next},location.origin);
 else {location.hash=next==='graphs'?'graphs':'scores';setView(next);window.scrollTo(0,0)}
};
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==window.parent||e.data?.type!=='skto-protocol-view'||!['graphs','scores'].includes(e.data.view))return;
 const prev=view;setView(e.data.view);if(prev!==view)window.scrollTo(0,0);
});
window.addEventListener('hashchange',()=>{if(window.parent===window)setView(location.hash==='#graphs'?'graphs':'scores')});

const dayCmp=(a,b)=>a.localeCompare(b,'ru',{numeric:true});
const distLabel=d=>d==='mass'?'Масс-старт':d==='allround-bonus'?'Бонус многоборья':d.startsWith('module-')?d.slice(7)+' м — модуль':d?d+' м':'—';
const format=n=>n==null?'—':(n/1000).toFixed(3).replace(/\.000$/,'').replace('.',',');
function opt(value,label){let o=el('option',label);o.value=value;return o}
function field(name,value,fn,opts){
 let lab=el('label',name),inp=opts?el('select'):el('input');if(opts)opts.forEach(([v,t])=>inp.append(opt(v,t)));inp.value=value??'';inp.onchange=()=>{fn(inp.value);dirty();refresh(false)};lab.append(inp);return lab
}
function dirty(){ $('confirmed').checked=false;lastReport=null; }
function rowField(value,fn,cl){let i=el('input');i.className=cl||'';i.value=value??'';i.onchange=()=>{fn(i.value);dirty();refresh(false)};return i}
function addStage(st){stages.push({...st,use:st.use!==false,rows:st.rows||[]})}
function stageUI(st,idx){
 let box=el('details',null,'stage'),sum=el('summary',(st.use?'':'(исключён) ')+[st.sex||'Пол?',st.group||'Группа?',distLabel(distance(st.distance)),'день '+st.day,st.start?'старт '+st.start:'',st.rows.length+' строк'].filter(Boolean).join(' · '));box.append(sum,el('p',(st.source||'Ручной ввод')+([...new Set(st.rows.map(r=>r.page).filter(Boolean))].length?' · Страницы '+[...new Set(st.rows.map(r=>r.page).filter(Boolean))].join(', '):''),'note'));
 let ck=el('input');ck.type='checkbox';ck.checked=st.use;ck.onchange=()=>{st.use=ck.checked;dirty();refresh(false);sum.textContent=(st.use?'':'(исключён) ')+sum.textContent.replace(/^\(исключён\) /,'')};
 let lb=el('label','Учитывать этот этап');lb.prepend(ck);box.append(lb);
 let grid=el('div',null,'grid');grid.append(field('Пол',st.sex,v=>st.sex=v,[['','Уточнить'],['Ж','Девочки / девушки / женщины'],['М','Мальчики / юноши / мужчины']]),field('Возрастная группа',st.group,v=>st.group=group(v)),field('День / дата',st.day,v=>st.day=clean(v)),field('Дистанция (метры, масс-старт, модуль, бонус)',st.distance,v=>st.distance=distance(v)),field('Номер отдельного старта',st.start,v=>st.start=clean(v)),field('Кубковый коэффициент этапа',String(st.factor??1),v=>st.factor=Number(v),[['1','100%'],['0.5','50%'],['0.25','25%']]),field('Кубковый финал',st.final?'yes':'no',v=>st.final=v==='yes',[['no','Обычный этап ×1'],['yes','Финал ×2']]));box.append(grid);
 let filter=el('input');filter.placeholder='Поиск строки в этом этапе';let sc=el('div',null,'scroll'),table=el('table');sc.append(table);box.append(filter,sc);
 function paint(){
   table.replaceChildren();let top=el('tr');['Место','Ст. №','Фамилия и имя','Время / статус','Очки',''].forEach(x=>top.append(el('th',x)));table.append(top);
   let q=clean(filter.value).toLowerCase();for(let [n,r] of st.rows.entries()){if(q&&!([r.name,r.bib,r.time,r.points].join(' ').toLowerCase().includes(q)))continue;
     let tr=el('tr');for(let [key,cl] of [['place',''],['bib',''],['name','name'],['time',''],['points','']]){let td=el('td');td.append(rowField(r[key],v=>{r[key]=clean(v);if(key==='time')delete r.preciseTime},cl));tr.append(td)}
     let td=el('td'),rm=el('button','×');rm.title='Удалить строку';rm.onclick=()=>{st.rows.splice(n,1);dirty();paint();refresh(false)};td.append(rm);tr.append(td);table.append(tr);
   }
 }
 filter.oninput=paint;paint();
 let btn=el('button','+ Спортсмен');btn.onclick=()=>{st.rows.push({name:'',bib:'',time:'',points:''});dirty();paint();refresh(false)};
 let rm=el('button','Удалить этап');rm.onclick=()=>{if(confirm('Удалить '+st.rows.length+' строк этого этапа?')){stages.splice(idx,1);dirty();refresh(true)}};
 let act=el('div',null,'actions');act.append(btn,rm);box.append(act);return box
}
function refresh(rebuild=true){
 if(!rebuild){[...$('stages').querySelectorAll('summary')].forEach((sum,i)=>{let st=stages[i];if(st)sum.textContent=(st.use?'':'(исключён) ')+[st.sex||'Пол?',st.group||'Группа?',distLabel(distance(st.distance)),'день '+st.day,st.start?'старт '+st.start:'',st.rows.length+' строк'].filter(Boolean).join(' · ')})}
 let used=stages.length>0;$('review').hidden=!used;$('calc').hidden=!used;$('clear').hidden=!used;
 $('reviewState').textContent=stages.length+' разделов, '+stages.reduce((n,s)=>n+s.rows.length,0)+' строк. '+(unread?'Строки, похожие на результат, но не распознанные: '+unread+'. ':'')+'Разверните нужный раздел для правок.';
 if(rebuild){$('stages').replaceChildren();stages.forEach((s,i)=>$('stages').append(stageUI(s,i)))}
 let old=$('through').value,days=[...new Set(stages.map(s=>s.day).filter(Boolean))].sort(dayCmp);$('through').replaceChildren(opt('all','Все загруженные дни'));days.forEach(d=>$('through').append(opt(d,'По '+d+' включительно')));if(days.includes(old)||old==='all')$('through').value=old;
 renderLaps(stages);renderResults()
}
function renderResults(){
 lastReport=null;$('judgeExport').hidden=true;
 let judge=$('judgeMode').checked;$('judgeControls').hidden=!judge;$('searchLabel').hidden=judge;$('athleteHint').hidden=judge;$('athletes').hidden=judge;
 $('through').closest('label').hidden=judge;$('method').closest('label').hidden=judge;
 let method=$('method').value,mass=$('mass').checked,bonus=$('bonus').checked,through=$('through').value;
 $('mass').disabled=method!=='award'&&method!=='cup';$('cupFields').hidden=method!=='cup';$('massScaleLabel').hidden=!mass;$('bonusScaleLabel').hidden=!bonus;$('caution').hidden=!stages.length;$('methodNote').textContent=method==='award'?'Складываются именно очки из колонки PDF/Word; если очков нет, 0. Масс-старт по умолчанию исключён.':method==='cup'?'Кубковый зачёт: очки начисляются по занятому месту каждой дистанции по выбранной шкале (больше — лучше). Масс-старт выключен по умолчанию.':method==='official'?'100, 300, 500 м — секунды, 1000 / 2, 1500 / 3, 3000 / 6, 5000 / 10, 10000 / 20. Усечение каждой дистанции до тысячных. Учитываются только все завершённые выбранные дистанции; модули, командные забеги и масс-старт исключаются.':'Очки = время × кратчайшая дистанция всех включённых этапов группы / дистанция. Усечение каждой дистанции до тысячных; без полного результата место не присваивается.';
 let cup=parseScale($('cupScale').value),massCup=parseScale($('massScale').value),bonusCup=parseScale($('bonusScale').value);if(method==='cup'&&(!cup||mass&&!massCup||bonus&&!bonusCup)){$('warnings').textContent='Проверьте шкалу: нужны неотрицательные числа, разделённые пробелом или точкой с запятой.';$('results').replaceChildren();return}
 if(judge){renderJudge({method,mass,cup,massCup,bonusCup,bonus});return}
 let a=analyze(stages,{method,through,mass,cup,massCup,bonusCup,bonus}),q=clean($('search').value).toLowerCase(),ath=$('athletes');ath.replaceChildren();
 let list=a.list.filter(r=>!q||[r.name,r.bib,r.sex,r.group].join(' ').toLowerCase().includes(q));
 for(let r of list){let line=el('label',null,'row'),ck=el('input');ck.type='checkbox';ck.checked=selected.has(r.id);ck.onchange=()=>{if(ck.checked)selected.add(r.id);else selected.delete(r.id);renderResults()};line.append(ck,el('b',r.name),el('span',r.sex+' · '+r.group+(r.bib?' · №'+r.bib:''),'pill'));ath.append(line)}
 if(!list.length)ath.append(el('p','Нет спортсменов по выбранным данным. Проверьте разделы или поиск.','note'));
 let warn=$('warnings');warn.replaceChildren();a.warnings.forEach(w=>warn.append(el('p',w,'warn note')));
 let out=$('results');out.replaceChildren();
 if(!stages.length)return;
 if(a.timeOnly){out.append(el('p','Эти таблицы содержат только результаты по времени. Выберите расчёт по времени или исключите такие этапы.','warn note'));return}
 if(a.invalid){out.append(el('p','Места пока не рассчитаны: исправьте неполные сведения о группе/этапе и ошибочные значения (очки или места).','warn note'));return}
 if(!$('confirmed').checked){out.append(el('p','Для вывода места подтвердите проверку импортированных данных.','warn note'));return}
 let targets=a.list.filter(r=>selected.has(r.id));if(!targets.length){out.append(el('p','Отметьте одного или нескольких спортсменов.','note'));return}
 for(let r of targets){
   let card=el('section',null,'card result');card.append(el('p',r.sex+' · '+r.group+' · '+(through==='all'?'Все дни':'По '+through),'note'),el('h2',r.name),el('div',r.place?'Место '+r.place+' из '+r.count:r.conflict?'Есть конфликт':'Без места','hero'),el('p','Сумма: '+format(r.sum)+' очков'));
   let sc=el('div',null,'scroll'),tb=el('table');r.legs.forEach((l,i)=>{let tr=el('tr');tr.append(el('td',l.day+' · '+distLabel(l.d)+(l.start?' · '+l.start:'')),el('td',format(r.vals[i])));tb.append(tr)});sc.append(tb);card.append(sc);out.append(card)
 }
}

for(let n=5;n<=31;n++)$('judgePeriod').append(opt(String(n),'После '+n+'-го дня'));
function pickJudgePreset(resetSlots=true){
 const p=JUDGE_PRESETS[$('judgePreset').value];
 if(!p)return;
 $('method').value=p.method;
 if(resetSlots)$('judgeSlots').value=(p.slots||[]).map(s=>[s.day,s.distance,s.start||''].join(';').replace(/;$/,'')).join('\n');
 $('judgePresetNote').textContent=p.note||(['cup','award'].includes(p.method)?'Можно оставить программу пустой, чтобы считать загруженные этапы; проверьте, все ли они присутствуют.':'Укажите все дистанции, включая повторные старты. Шаблон можно исправить по положению соревнований.');
 $('judgeSeriesNote').hidden=p.method!=='cup';
}
function readPlan(){
 let raw=$('judgeSlots').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),slots=[];
 for(let line of raw){let [d,dist,start,...extra]=line.split(';').map(clean);let n=Number(d),dd=distance(dist);
   if(!Number.isInteger(n)||n<1||n>31||!dd||extra.length)throw Error('Проверьте программу: одна строка в виде 1;500 (день; дистанция).');
   if(['official','custom'].includes($('method').value)&&(!/^\d+$/.test(dd)))throw Error('В многоборье по времени указывайте только реальные дистанции в метрах.');
   slots.push({day:n,distance:dd,...(start?{start}:{})});
 }
 if(['official','custom'].includes($('method').value)&&!slots.length)throw Error('Укажите ожидаемую программу: день и дистанция каждого старта.');
 if(slots.length>64)throw Error('Не более 64 этапов в одной ведомости.');
 let dayMap={},dates=clean($('judgeDayMap').value).split(/[;\s]+/).filter(Boolean);
 dates.forEach((v,i)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v)throw Error('Укажите даты в формате YYYY-MM-DD.');dayMap[i+1]=v});
 if(new Set(dates).size!==dates.length)throw Error('Одна и та же дата указана для разных дней.');
 if(dates.some((d,i)=>i>0&&d<=dates[i-1]))throw Error('Даты должны идти по порядку от первого дня.');
 return {slots,dayMap};
}
function docxReport(report){
 return {...report,groups:report.groups.flatMap(g=>{
   if(g.columns.length<=10)return [g];
   const legs=g.columns.length-3,parts=Math.ceil(legs/7);
   return Array.from({length:parts},(_,p)=>{
     let a=2+p*7,b=Math.min(g.columns.length-1,a+7),pick=row=>[...row.slice(0,2),...row.slice(a,b),row.at(-1)];
     return {...g,title:g.title+' · часть '+(p+1)+'/'+parts,columns:pick(g.columns),rows:g.rows.map(pick),note:[g.note,'Места и суммы относятся ко всей программе; таблица разделена для удобной печати.'].filter(Boolean).join(' ')};
   })
 })};
}
function renderJudge(opts){
 const out=$('results'),warn=$('warnings');out.replaceChildren();warn.replaceChildren();
 if(!stages.length)return;
 let plan;
 try{plan=readPlan()}catch(e){warn.append(el('p',e.message,'warn note'));return}
 let period=$('judgePeriod').value,report;
 try{report=judgeReport(stages,{...opts,...plan,through:'all',period:period==='all'?'all':Number(period),title:clean($('judgeTitle').value),presetLabel:JUDGE_PRESETS[$('judgePreset').value]?.label||''})}catch(e){warn.append(el('p','Не удалось рассчитать ведомость: '+e.message,'warn note'));return}
 for(let w of report.warnings||[])warn.append(el('p',w,'warn note'));
 if(report.invalid||report.timeOnly){out.append(el('p','Исправьте сведения в протоколе или выберите подходящий вид расчёта.','warn note'));return}
 if(!$('confirmed').checked){out.append(el('p','Для формирования ведомости подтвердите проверку импортированных данных.','warn note'));return}
 if(!report.groups?.length){out.append(el('p','Нет подходящих групп и участников. Проверьте программу, период и выбранные этапы.','warn note'));return}
 out.append(el('h2',report.title||'Предварительная ведомость'),el('p',report.subtitle||'','note'));
 for(let note of report.notes||[])out.append(el('p',note,'note'));
 for(let g of report.groups){let card=el('section',null,'card result');card.append(el('h2',g.title));if(g.note)card.append(el('p',g.note,'warn note'));let sc=el('div',null,'scroll'),tb=el('table'),head=el('tr');g.columns.forEach(x=>head.append(el('th',x)));tb.append(head);g.rows.forEach(row=>{let tr=el('tr');row.forEach(x=>tr.append(el('td',String(x??''))));tb.append(tr)});sc.append(tb);card.append(sc);out.append(card)}
 lastReport=report;$('judgeExport').hidden=false;
}
for(let [id,p] of Object.entries(JUDGE_PRESETS))$('judgePreset').append(opt(id,p.label));
$('judgePreset').value='sprint';pickJudgePreset();
$('method').value='award';
$('judgeMode').onchange=()=>{if($('judgeMode').checked){pickJudgePreset(false)}else{$('method').value='award'}dirty();renderResults()};
$('judgePreset').onchange=()=>{pickJudgePreset();dirty();renderResults()};
for(let id of ['judgeSlots','judgeDayMap','judgePeriod','judgeTitle'])$(id).onchange=()=>{dirty();renderResults()};
$('judgeDownload').onclick=()=>{
 if(!lastReport||!$('confirmed').checked)return;
 try{let blob=createJudgeDocx(docxReport(lastReport)),a=el('a'),url=URL.createObjectURL(blob);a.href=url;a.download='СКТО-предварительная-ведомость.docx';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);$('judgeExportStatus').textContent='Документ сформирован. Откройте скачанный DOCX в Word.'}catch(e){$('judgeExportStatus').textContent='Ошибка формирования: '+e.message}
};

$('cupScale').value=DEFAULT_CUP.join(' ');$('massScale').value=DEFAULT_MASS_CUP.join(' ');$('bonusScale').value=DEFAULT_BONUS_CUP.join(' ');$('cupReset').onclick=()=>{$('cupScale').value=DEFAULT_CUP.join(' ');$('massScale').value=DEFAULT_MASS_CUP.join(' ');$('bonusScale').value=DEFAULT_BONUS_CUP.join(' ');if($('judgeMode').checked)dirty();renderResults()};
$('cupScale').oninput=$('massScale').oninput=$('bonusScale').oninput=()=>{if($('judgeMode').checked)dirty();renderResults()};
$('confirmed').onchange=renderResults;for(let id of ['method','through','mass','bonus'])$(id).onchange=()=>{if($('judgeMode').checked)dirty();renderResults()};$('search').oninput=renderResults;
$('addBlank').onclick=()=>{addStage({sex:'',group:'',day:'1',distance:'500',start:'',rows:[{name:'',time:'',points:'',bib:''}]});dirty();refresh()};
$('pasteBtn').onclick=()=>{let rows=$('paste').value.split(/\r?\n/).filter(s=>s.trim()),map=new Map(),bad=0;for(let l of rows){let a=l.split(';').map(clean);if(a.length<7||!a[0]){bad++;continue}let st={sex:sex(a[1]),group:group(a[2]),day:a[3]||'1',distance:distance(a[4]),start:a[8]||'',source:'Ручной ввод',rows:[]},k=stageKey(st);if(!map.has(k))map.set(k,st);map.get(k).rows.push({name:a[0],time:a[5],points:a[6],bib:a[7]||'',place:a[9]||''})}map.forEach(addStage);$('loadStatus').textContent=bad?'Пропущено строк с недостающими колонками: '+bad:'Строки добавлены';dirty();refresh()};
$('demo').onclick=()=>{
 if(stages.length&&!confirm('Заменить текущие данные учебным примером?'))return;
 stages=[];selected.clear();unread=0;
 for(let [s,g,names] of [['Ж','14–15',['Иванова Анна','Смирнова Мария']],['М','14–15',['Петров Иван','Сидоров Олег']],['Ж','16–17',['Орлова Вера','Волкова Ева']]])for(let [day,d,t,p] of [['1','500','43.25','100'],['2','1000','90.00','80']]){
   const lapStage={distance:d,distanceMeters:Number(d),day,competition:'Учебный пример · вымышленные времена',training:true,trackLengthMeters:400,sex:s==='Ж'?'F':'M',group:g,start:''};
   const rows=names.map((name,i)=>{
     let row={name,bib:String(i+1),place:String(day==='1'?i+1:2-i),time:i?(d==='500'?'44.80':'89.00'):t,points:i?(day==='1'?'80':'100'):p};
     if(d==='1000'){
       const times=i?[2100,3300,3500]:[2000,3500,3500];let total=0;
       row.lap={name,number:i+1,resultCentiseconds:i?8900:9000,resultText:row.time,status:null,plan:{runup:true,laps:2},trackLengthMeters:400,graphIncomplete:false,manualCorrection:false,splits:times.map((time,j)=>({label:['Разгон','Круг 1','Круг 2 · финиш'][j],distanceMeters:200+400*j,lapCentiseconds:time,totalCentiseconds:total+=time}))};
     }return row
   });addStage({sex:s,group:g,day,distance:d,start:'',source:'Учебный пример',lapStage,rows})
 }
 $('loadStatus').textContent='Учебный пример: вымышленные спортсмены и времена.';
 dirty();refresh()
};
$('clear').onclick=()=>{if(!confirm('Стереть текущие импортированные результаты?'))return;stages=[];selected.clear();unread=0;dirty();refresh();$('loadStatus').textContent='Данные очищены.'};
// Opt-out stays adjacent to the file picker, without changing the existing HTML shell.
{let lab=el('label',null,'row score-only'),ck=el('input');ck.type='checkbox';ck.id='visibleOnly';lab.append(ck,el('span','Прочитать только видимый текст (например, если файл редактировали после экспорта)'));$('files').closest('label').after(lab)}
$('files').accept='.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
$('files').onchange=async e=>{
 if(busy)return;let files=[...e.target.files];e.target.value='';if(!files.length)return;
 busy=true;$('files').disabled=true;let messages=[];
 try{for(let file of files){try{
   let r=await readProtocol(file,{visibleOnly:view==='scores'&&$('visibleOnly').checked,onProgress:t=>$('loadStatus').textContent=t});
   if(!r.stages.length)throw Error(r.summaryOnlyUnsupported?'Это итоговая ведомость многоборья; отдельные времена и даты не удалось однозначно извлечь. Выгрузите итоговый сборник или отдельные протоколы результатов.':('Не найдены таблицы результатов по дистанциям. Вставьте строки вручную или выгрузите полные протоколы.'+(r.notice?' '+r.notice:'')));
   r.stages.forEach(addStage);unread+=r.unread;if(r.timeOnly&&!$('judgeMode').checked&&['award','cup'].includes($('method').value))$('method').value='custom';
   let notes=[r.notice,r.timeOnly?'Итоговая таблица: импорт только времени отдельных дистанций; места и очки по дистанциям не указаны.':r.summarySkipped?'Готовые сводные суммы не прибавлялись к результатам дистанций.':'',r.enriched?'Для произвольного зачёта использованы совпадающие более точные времена из итоговой таблицы.':'',r.ignored?'Неподдерживаемые командные/итоговые специальные расчёты исключены.':'',r.stages.length===1?'Загружен один этап; для полного многоборья загрузите остальные этапы.':''].filter(Boolean).join(' ');
   if(view==='graphs'){
     let usable=r.stages.reduce((n,s)=>n+s.rows.filter(x=>x.lap?.splits).length,0);
     messages.push(file.name+': '+usable+' записей с измеренными отсечками.'+(r.notice?' '+r.notice:'')+(usable?'':' Графики в файле отсутствуют; итоговые результаты сохранены для расчёта очков.'));
   }else messages.push(file.name+': '+r.stages.reduce((n,s)=>n+s.rows.length,0)+' строк.'+(notes?' '+notes:''));
 }catch(err){messages.push(file.name+': '+String(err.message||err))}}}
 finally{busy=false;$('files').disabled=false;$('loadStatus').textContent=messages.join(' • ');dirty();refresh()}
};
