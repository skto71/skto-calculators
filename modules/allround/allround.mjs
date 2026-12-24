import {clean,group,sex,distance,stageKey,athleteKey,analyze,parsePages,linesFromItems,parseScale,DEFAULT_CUP,DEFAULT_MASS_CUP,DEFAULT_BONUS_CUP} from './engine.mjs';
import {unzipSync,strFromU8} from './vendor/fflate.mjs';
const $=id=>document.getElementById(id),el=(tag,txt,cls)=>{let n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n};
let stages=[],selected=new Set(),busy=false,unread=0;
const dayCmp=(a,b)=>a.localeCompare(b,'ru',{numeric:true});
const distLabel=d=>d==='mass'?'Масс-старт':d==='allround-bonus'?'Бонус многоборья':d.startsWith('module-')?d.slice(7)+' м — модуль':d?d+' м':'—';
const format=n=>n==null?'—':(n/1000).toFixed(3).replace(/\.000$/,'').replace('.',',');
function opt(value,label){let o=el('option',label);o.value=value;return o}
function field(name,value,fn,opts){
 let lab=el('label',name),inp=opts?el('select'):el('input');if(opts)opts.forEach(([v,t])=>inp.append(opt(v,t)));inp.value=value??'';inp.onchange=()=>{fn(inp.value);dirty();refresh(false)};lab.append(inp);return lab
}
function dirty(){ $('confirmed').checked=false; }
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
     let tr=el('tr');for(let [key,cl] of [['place',''],['bib',''],['name','name'],['time',''],['points','']]){let td=el('td');td.append(rowField(r[key],v=>r[key]=clean(v),cl));tr.append(td)}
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
 renderResults()
}
function renderResults(){
 let method=$('method').value,mass=$('mass').checked,bonus=$('bonus').checked,through=$('through').value;
 $('mass').disabled=method!=='award'&&method!=='cup';$('cupFields').hidden=method!=='cup';$('massScaleLabel').hidden=!mass;$('bonusScaleLabel').hidden=!bonus;$('caution').hidden=!stages.length;$('methodNote').textContent=method==='award'?'Складываются именно очки из колонки PDF/Word; если очков нет, 0. Масс-старт по умолчанию исключён.':method==='cup'?'Кубковый зачёт: очки начисляются по занятому месту каждой дистанции по выбранной шкале (больше — лучше). Масс-старт выключен по умолчанию.':method==='official'?'100, 300, 500 м — секунды, 1000 / 2, 1500 / 3, 3000 / 6, 5000 / 10, 10000 / 20. Усечение каждой дистанции до тысячных. Учитываются только все завершённые выбранные дистанции; модули, командные забеги и масс-старт исключаются.':'Очки = время × кратчайшая дистанция всех включённых этапов группы / дистанция. Усечение каждой дистанции до тысячных; без полного результата место не присваивается.';
 let cup=parseScale($('cupScale').value),massCup=parseScale($('massScale').value),bonusCup=parseScale($('bonusScale').value);if(method==='cup'&&(!cup||mass&&!massCup||bonus&&!bonusCup)){$('warnings').textContent='Проверьте шкалу: нужны неотрицательные числа, разделённые пробелом или точкой с запятой.';$('results').replaceChildren();return}
 let a=analyze(stages,{method,through,mass,cup,massCup,bonusCup,bonus}),q=clean($('search').value).toLowerCase(),ath=$('athletes');ath.replaceChildren();
 let list=a.list.filter(r=>!q||[r.name,r.bib,r.sex,r.group].join(' ').toLowerCase().includes(q));
 for(let r of list){let line=el('label',null,'row'),ck=el('input');ck.type='checkbox';ck.checked=selected.has(r.id);ck.onchange=()=>{if(ck.checked)selected.add(r.id);else selected.delete(r.id);renderResults()};line.append(ck,el('b',r.name),el('span',r.sex+' · '+r.group+(r.bib?' · №'+r.bib:''),'pill'));ath.append(line)}
 if(!list.length)ath.append(el('p','Нет спортсменов по выбранным данным. Проверьте разделы или поиск.','note'));
 let warn=$('warnings');warn.replaceChildren();a.warnings.forEach(w=>warn.append(el('p',w,'warn note')));
 let out=$('results');out.replaceChildren();
 if(!stages.length)return;
 if(a.invalid){out.append(el('p','Места пока не рассчитаны: исправьте неполные сведения о группе/этапе и ошибочные значения (очки или места).','warn note'));return}
 if(!$('confirmed').checked){out.append(el('p','Для вывода места подтвердите проверку импортированных данных.','warn note'));return}
 let targets=a.list.filter(r=>selected.has(r.id));if(!targets.length){out.append(el('p','Отметьте одного или нескольких спортсменов.','note'));return}
 for(let r of targets){
   let card=el('section',null,'card result');card.append(el('p',r.sex+' · '+r.group+' · '+(through==='all'?'Все дни':'По '+through),'note'),el('h2',r.name),el('div',r.place?'Место '+r.place+' из '+r.count:r.conflict?'Есть конфликт':'Без места','hero'),el('p','Сумма: '+format(r.sum)+' очков'));
   let sc=el('div',null,'scroll'),tb=el('table');r.legs.forEach((l,i)=>{let tr=el('tr');tr.append(el('td',l.day+' · '+distLabel(l.d)+(l.start?' · '+l.start:'')),el('td',format(r.vals[i])));tb.append(tr)});sc.append(tb);card.append(sc);out.append(card)
 }
}
$('cupScale').value=DEFAULT_CUP.join(' ');$('massScale').value=DEFAULT_MASS_CUP.join(' ');$('bonusScale').value=DEFAULT_BONUS_CUP.join(' ');$('cupReset').onclick=()=>{$('cupScale').value=DEFAULT_CUP.join(' ');$('massScale').value=DEFAULT_MASS_CUP.join(' ');$('bonusScale').value=DEFAULT_BONUS_CUP.join(' ');renderResults()};
$('cupScale').oninput=$('massScale').oninput=$('bonusScale').oninput=renderResults;
$('confirmed').onchange=renderResults;for(let id of ['method','through','mass','bonus'])$(id).onchange=renderResults;$('search').oninput=renderResults;
$('addBlank').onclick=()=>{addStage({sex:'',group:'',day:'1',distance:'500',start:'',rows:[{name:'',time:'',points:'',bib:''}]});dirty();refresh()};
$('pasteBtn').onclick=()=>{let rows=$('paste').value.split(/\r?\n/).filter(s=>s.trim()),map=new Map(),bad=0;for(let l of rows){let a=l.split(';').map(clean);if(a.length<7||!a[0]){bad++;continue}let st={sex:sex(a[1]),group:group(a[2]),day:a[3]||'1',distance:distance(a[4]),start:a[8]||'',source:'Ручной ввод',rows:[]},k=stageKey(st);if(!map.has(k))map.set(k,st);map.get(k).rows.push({name:a[0],time:a[5],points:a[6],bib:a[7]||'',place:a[9]||''})}map.forEach(addStage);$('loadStatus').textContent=bad?'Пропущено строк с недостающими колонками: '+bad:'Строки добавлены';dirty();refresh()};
$('demo').onclick=()=>{if(stages.length&&!confirm('Заменить текущие данные учебным примером?'))return;stages=[];selected.clear();unread=0;for(let [s,g,names] of [['Ж','14–15',['Иванова Анна','Смирнова Мария']],['М','14–15',['Петров Иван','Сидоров Олег']],['Ж','16–17',['Орлова Вера','Волкова Ева']]])for(let [day,d,t,p] of [['1','500','43.25','100'],['2','1000','90.00','80']])addStage({sex:s,group:g,day,distance:d,start:'',source:'Учебный пример',rows:names.map((name,i)=>({name,bib:String(i+1),place:String(day==='1'?i+1:2-i),time:i?(d==='500'?'44.80':'89.00'):t,points:i?(day==='1'?'80':'100'):p}))});dirty();refresh()};
$('clear').onclick=()=>{if(!confirm('Стереть текущие импортированные результаты?'))return;stages=[];selected.clear();unread=0;dirty();refresh();$('loadStatus').textContent='Данные очищены.'};
let pdfModule;
async function readPDF(file){
 if(!pdfModule){pdfModule=await import('./vendor/pdf.min.mjs');pdfModule.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs',import.meta.url).href}
 let pdf=await pdfModule.getDocument({data:new Uint8Array(await file.arrayBuffer()),disableFontFace:true,isEvalSupported:false,useSystemFonts:false,disableAutoFetch:true,disableStream:true,disableRange:true}).promise;
 try{let pages=[],texts=0;for(let i=1;i<=pdf.numPages;i++){let p=await pdf.getPage(i),t=await p.getTextContent();texts+=t.items.length;pages.push(linesFromItems(t.items));$('loadStatus').textContent=file.name+' · страница '+i+'/'+pdf.numPages;p.cleanup()}if(!texts)throw Error('Нет текстового слоя. Нужен PDF с распознанным текстом или Word.');return parsePages(pages,file.name)}finally{await pdf.destroy()}
}
function readDocxXml(bytes){
 let zip=unzipSync(bytes,{filter:f=>f.name==='word/document.xml'}),xml=zip['word/document.xml'];if(!xml)throw Error('Нет таблиц или текста DOCX: проверьте формат документа.');
 let doc=new DOMParser().parseFromString(strFromU8(xml),'application/xml');if(doc.querySelector('parsererror'))throw Error('Повреждён документ Word.');
 let W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',body=doc.getElementsByTagNameNS(W,'body')[0],txt=n=>clean([...n.getElementsByTagNameNS(W,'t')].map(t=>t.textContent).join(' ')),lines=[];
 for(let n of body.children){if(n.localName==='p'){let t=txt(n);if(t)lines.push({text:t,parts:[{t,x:0,end:t.length*6}]});continue}if(n.localName==='tbl'){for(let tr of [...n.children].filter(x=>x.localName==='tr')){let cells=[...tr.children].filter(x=>x.localName==='tc').map(txt),parts=cells.map((t,i)=>({t,x:i*120,end:i*120+t.length*6})).filter(p=>p.t);lines.push({text:clean(cells.join(' ')),parts})}}}
 return [lines];
}
$('files').accept='.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
$('files').onchange=async e=>{
 if(busy)return;let files=[...e.target.files];e.target.value='';if(!files.length)return;
 busy=true;$('files').disabled=true;let messages=[];
 try{for(let file of files){try{
   if(file.size>80*1024*1024)throw Error('Файл больше 80 МБ. Разделите документ.');
   let r=/\.docx$/i.test(file.name)?parsePages(readDocxXml(new Uint8Array(await file.arrayBuffer())),file.name):/\.pdf$/i.test(file.name)?await readPDF(file):(()=>{throw Error('Поддерживаются только PDF и DOCX (не старый .doc).')})();
   if(!r.stages.length)throw Error('Не найдены таблицы результатов по дистанциям. Вставьте строки вручную или преобразуйте в структурированный Word.');
   r.stages.forEach(addStage);unread+=r.unread;messages.push(file.name+': '+r.stages.reduce((n,s)=>n+s.rows.length,0)+' строк.');
 }catch(err){messages.push(file.name+': '+String(err.message||err))}}}
 finally{busy=false;$('files').disabled=false;$('loadStatus').textContent=messages.join(' • ');dirty();refresh()}
};
