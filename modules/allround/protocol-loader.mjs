import {clean,parsePages,parseExchange,linesFromItems} from './engine.mjs';
import {unzipSync,strFromU8} from './vendor/fflate.mjs';
let pdfModule;
const MAX_EMBED=20*1024*1024;
function notice(r,t){r.notice=[r.notice,t].filter(Boolean).join(' ');return r}
async function sha256(bytes){
 if(!globalThis.crypto?.subtle)throw Error('Проверка контрольной суммы недоступна');
 let d=await crypto.subtle.digest('SHA-256',bytes);return [...new Uint8Array(d)].map(n=>n.toString(16).padStart(2,'0')).join('')
}
function packetJSON(bytes){
 if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>MAX_EMBED)throw Error('Неверный размер встроенных данных');
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
async function checkedPacket(packet,kind,raw,source){
 if(!packet||packet.format!=='SKTO-Protocol-Exchange'||packet.version!==1)throw Error('Неподдерживаемая версия обмена СКТО');
 let b=packet.binding;if(!b||b.kind!==kind||!(/^[a-f0-9]{64}$/.test(b.sha256)))throw Error('Нет контрольной суммы экспорта');
 let data=raw;
 if(kind==='pdf-prefix-sha256'){
   if(!Number.isSafeInteger(b.bytes)||b.bytes<1||b.bytes>=raw.byteLength||b.finalBytes!==raw.byteLength)throw Error('PDF изменён после экспорта');
   data=raw.subarray(0,b.bytes)
 }
 if(await sha256(data)!==b.sha256)throw Error('Документ изменён после экспорта');
 let r=parseExchange(packet,source);return notice(r,'СКТО: проверены встроенные данные исходного экспорта (не цифровая подпись); сверяйте результаты с видимым документом.'+(r.training?' Учебный протокол.':''))
}
function xmlPacket(bytes){
 let doc=new DOMParser().parseFromString(strFromU8(bytes),'application/xml'),root=doc.documentElement;
 if(doc.querySelector('parsererror')||root.localName!=='exchange'||root.namespaceURI!=='urn:skto:protocol-exchange:1'||root.getAttribute('encoding')!=='base64')throw Error('Повреждён блок обмена Word');
 let b64=String(root.textContent||'').replace(/\s/g,'');if(b64.length>MAX_EMBED*1.4)throw Error('Слишком большой блок обмена Word');
 let ascii=atob(b64),arr=new Uint8Array(ascii.length);for(let i=0;i<ascii.length;i++)arr[i]=ascii.charCodeAt(i);return packetJSON(arr);
}
async function readPDF(file,{visibleOnly,onProgress}){

 if(!pdfModule){pdfModule=await import('./vendor/pdf.min.mjs');pdfModule.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs',import.meta.url).href}
 let bytes=new Uint8Array(await file.arrayBuffer());let input=bytes.slice(),pdf=await pdfModule.getDocument({data:input,disableFontFace:true,isEvalSupported:false,useSystemFonts:false,disableAutoFetch:true,disableStream:true,disableRange:true}).promise;
 try{
   let warn='';
   if(!visibleOnly){
     try{let a=await pdf.getAttachments(),entry=a&&Object.entries(a).find(([k,v])=>k==='SKTO-Protocol-Exchange.json'||v?.filename==='SKTO-Protocol-Exchange.json');
       if(entry){try{return await checkedPacket(packetJSON(entry[1].content),'pdf-prefix-sha256',bytes,file.name)}catch(e){warn='Встроенные данные не использованы: '+String(e.message||e)+'. Прочитан видимый текст.'}}
     }catch(e){warn='Встроенный блок PDF не прочитан; использован видимый текст.'}
   }
   let pages=[],texts=0;for(let i=1;i<=pdf.numPages;i++){let p=await pdf.getPage(i),t=await p.getTextContent();texts+=t.items.length;pages.push(linesFromItems(t.items));onProgress(file.name+' · страница '+i+'/'+pdf.numPages);p.cleanup()}
   if(!texts)throw Error('Нет текстового слоя. Нужен PDF с распознанным текстом или Word.'+(warn?' '+warn:''));
   let result=parsePages(pages,file.name);return notice(result,warn);
 }finally{await pdf.destroy()}
}
function readDocxXml(xml){if(!xml)throw Error('Нет таблиц или текста DOCX: проверьте формат документа.');
 let doc=new DOMParser().parseFromString(strFromU8(xml),'application/xml');if(doc.querySelector('parsererror'))throw Error('Повреждён документ Word.');
 let W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',body=doc.getElementsByTagNameNS(W,'body')[0],txt=n=>clean([...n.getElementsByTagNameNS(W,'t')].map(t=>t.textContent).join(' ')),lines=[];
 for(let n of body.children){if(n.localName==='p'){let t=txt(n);if(t)lines.push({text:t,parts:[{t,x:0,end:t.length*6}]});continue}if(n.localName==='tbl'){for(let tr of [...n.children].filter(x=>x.localName==='tr')){let cells=[...tr.children].filter(x=>x.localName==='tc').map(txt),parts=cells.map((t,i)=>({t,x:i*120,end:i*120+t.length*6})).filter(p=>p.t);lines.push({text:clean(cells.join(' ')),parts})}}}
 return [lines];
}

async function readDOCX(file,{visibleOnly}){
 let bytes=new Uint8Array(await file.arrayBuffer()),zip=unzipSync(bytes,{filter:f=>f.name==='word/document.xml'||f.name==='customXml/itemSKTO.xml'}),xml=zip['word/document.xml'];
 if(!xml)throw Error('Нет таблиц или текста DOCX: проверьте формат документа.');
 let embedded=zip['customXml/itemSKTO.xml'],warn='';
 if(embedded&&!visibleOnly){try{return await checkedPacket(xmlPacket(embedded),'docx-document-xml-sha256',xml,file.name)}catch(e){warn='Встроенные данные не использованы: '+String(e.message||e)+'. Прочитан видимый текст.'}}
 return notice(parsePages(readDocxXml(xml),file.name),warn)
}

// Shared, local-only reader. No UI state or application storage access.
export async function readProtocol(file,{visibleOnly=false,onProgress=()=>{}}={}){
 if(!file||typeof file.arrayBuffer!=='function')throw Error('Выберите файл протокола.');
 if(file.size>80*1024*1024)throw Error('Файл больше 80 МБ. Разделите документ.');
 if(/\.docx$/i.test(file.name))return readDOCX(file,{visibleOnly});
 if(/\.pdf$/i.test(file.name))return readPDF(file,{visibleOnly,onProgress});
 throw Error('Поддерживаются только PDF и DOCX (не старый .doc).');
}
