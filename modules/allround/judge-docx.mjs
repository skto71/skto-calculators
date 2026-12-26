// Editable, offline Word report generation. ZIP stored (method 0) per PKWARE APPNOTE.
const encoder = new TextEncoder();
const utf8 = s => encoder.encode(s);
const TYPES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
const RELS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
const CRC_TABLE = Uint32Array.from({length:256},(_,i)=>{let c=i; for(let j=0;j<8;j++) c=(c&1)?0xedb88320^(c>>>1):c>>>1; return c>>>0;});
function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=CRC_TABLE[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
function zip(entries){
  let offset=0, centralSize=0; const contents=[],central=[];
  for(const [name,text] of entries){
    const n=utf8(name),b=utf8(text),crc=crc32(b);
    const local=new Uint8Array(30+n.length),v=new DataView(local.buffer);
    v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,33,true);
    v.setUint32(14,crc,true);v.setUint32(18,b.length,true);v.setUint32(22,b.length,true);v.setUint16(26,n.length,true);local.set(n,30);
    const ce=new Uint8Array(46+n.length),w=new DataView(ce.buffer);
    w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(8,0x800,true);w.setUint16(14,33,true);w.setUint32(16,crc,true);w.setUint32(20,b.length,true);w.setUint32(24,b.length,true);w.setUint16(28,n.length,true);w.setUint32(42,offset,true);ce.set(n,46);
    contents.push(local,b);central.push(ce);offset+=local.length+b.length;centralSize+=ce.length;
  }
  const end=new Uint8Array(22),d=new DataView(end.buffer);d.setUint32(0,0x06054b50,true);d.setUint16(8,entries.length,true);d.setUint16(10,entries.length,true);d.setUint32(12,centralSize,true);d.setUint32(16,offset,true);
  return new Blob([...contents,...central,end],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
const esc = value => String(value??'').replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function paragraph(value,{bold=false,size=20,center=false,keep=false,before=0,after=80,color='202020',pageBreak=false}={}){
  const txt=String(value??'').split(/\r?\n/).map(x=>'<w:t xml:space="preserve">'+esc(x)+'</w:t>').join('<w:br/>');
  return '<w:p><w:pPr>'+(keep?'<w:keepNext/>':'')+(pageBreak?'<w:pageBreakBefore/>':'')+'<w:spacing w:before="'+before+'" w:after="'+after+'" w:line="240" w:lineRule="auto"/><w:jc w:val="'+(center?'center':'left')+'"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>'+(bold?'<w:b/>':'')+'<w:color w:val="'+color+'"/><w:sz w:val="'+size+'"/><w:szCs w:val="'+size+'"/></w:rPr>'+txt+'</w:r></w:p>';
}
function widths(columns,total){
  const weights=columns.map((col,i)=>/фамили|спортсмен|фио|имя|участник/i.test(col)?3.0:/регион|организац|команд/i.test(col)?2.0:/место|номер|№|^ст\.?/i.test(col)?0.8:/итог|сумма|очки/i.test(col)?1.2:1.0);
  const sum=weights.reduce((a,b)=>a+b,0);let rem=total;
  return weights.map((v,i)=>{const w=i===weights.length-1?rem:Math.round(total*v/sum);rem-=w;return w;});
}
function table(group,totalWidth){
  const cols=group.columns??[];
  if(!cols.length)return '';
  const ws=widths(cols,totalWidth),size=cols.length>10?16:cols.length>7?18:20;
  const borders=['top','left','bottom','right','insideH','insideV'].map(k=>'<w:'+k+' w:val="single" w:sz="4" w:color="929292"/>').join('');
  const row=(values,heading=false)=>'<w:tr><w:trPr><w:cantSplit/>'+(heading?'<w:tblHeader/>':'')+'</w:trPr>'+cols.map((_,i)=>'<w:tc><w:tcPr><w:tcW w:w="'+ws[i]+'" w:type="dxa"/>'+(heading?'<w:shd w:val="clear" w:color="auto" w:fill="E5E5E5"/>':'')+'<w:vAlign w:val="center"/></w:tcPr>'+paragraph(values?.[i],{bold:heading,size,center:heading||!/фамили|спортсмен|фио|имя|участник|регион|организац|команд/i.test(cols[i]),after:30})+'</w:tc>').join('')+'</w:tr>';
  return '<w:tbl><w:tblPr><w:tblW w:w="'+totalWidth+'" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>'+borders+'</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>'+ws.map(w=>'<w:gridCol w:w="'+w+'"/>').join('')+'</w:tblGrid>'+row(cols,true)+(group.rows??[]).map(r=>row(r)).join('')+'</w:tbl>';
}
/** report={title,subtitle,notes:string[],groups:[{title,columns:string[],rows:string[][],note?:string}]}. All data stays local. */
export function createJudgeDocx(report){
  const groups=Array.isArray(report.groups)?report.groups:[];
  const wide=groups.some(g=>(g.columns?.length??0)>7), pw=wide?16838:11906, ph=wide?11906:16838, margin=720, tw=pw-margin*2;
  const parts=[paragraph(report.title||'ПРОТОКОЛ РЕЗУЛЬТАТОВ',{bold:true,size:30,center:true,keep:true,after:100}),paragraph(report.subtitle||'',{size:22,center:true,keep:true,after:120}),...(report.notes??[]).map(n=>paragraph(n,{size:18,color:'404040',after:100,keep:true}))];
  for(let i=0;i<groups.length;i++){
    const g=groups[i];
    parts.push(paragraph(g.title,{bold:true,size:24,center:true,keep:true,before:100,pageBreak:i>0,after:120}));
    if(g.note)parts.push(paragraph(g.note,{size:18,keep:true}));
    parts.push(table(g,tw));
  }
  parts.push(paragraph('Расчёт сформирован в приложении «Расчёты СКТО».',{size:16,before:150,color:'606060'}));
  const document='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+parts.join('')+'<w:sectPr><w:pgSz w:w="'+pw+'" w:h="'+ph+'"'+(wide?' w:orient="landscape"':'')+'/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720" w:header="360" w:footer="360" w:gutter="0"/></w:sectPr></w:body></w:document>';
  return zip([['[Content_Types].xml',TYPES],['_rels/.rels',RELS],['word/document.xml',document]]);
}

