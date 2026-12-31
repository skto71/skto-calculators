// Judge-exported, measured checkpoints only. All calculations use integer hundredths.
const cs=v=>Number.isSafeInteger(v)&&v>0&&v<8640000;
const metres=v=>Number.isSafeInteger(v)&&v>0&&v<=1000000;
const text=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[\x00-\x1f]/.test(v);
export const lapDistanceName=d=>d==='mass'?'Масс-старт':d.startsWith('module-')?d.slice(7)+' м — модуль':d+' м';
export function readLapStage(s,payload,d){
 return {distance:d,distanceMeters:/^\d+$/.test(d)?Number(d):null,day:s.day,competition:payload.event.name,training:!!payload.training,trackLengthMeters:metres(s.trackLengthMeters)?s.trackLengthMeters:null,sex:s.sex,group:s.group,start:s.start||''};
}
export function readLapRow(r,stage,result,time){
 if(!Object.hasOwn(r,'splits'))return null;
 const split=r.splits;
 if(!Array.isArray(split)||split.length>1001)return {issue:'Некорректный блок отсечек'};
 const plan=r.plan&&typeof r.plan.runup==='boolean'&&Number.isInteger(r.plan.laps)&&r.plan.laps>=0&&r.plan.laps<=1000&&!r.plan.free?{runup:r.plan.runup,laps:r.plan.laps}:null;
 let lastT=0,lastD=0,lastPoint=null,missing=false;
 const splits=[];
 for(const point of split){
  if(!point||(Object.hasOwn(point,'checkpoint')&&point.checkpoint!==splits.length+1)||!text(point.label,120)||!(point.distanceMeters===null||metres(point.distanceMeters))||!(point.lapCentiseconds===null||cs(point.lapCentiseconds))||!(point.totalCentiseconds===null||cs(point.totalCentiseconds)))return {issue:'Некорректный блок отсечек'};
  const {label,distanceMeters,lapCentiseconds,totalCentiseconds}=point;
  if((distanceMeters!=null&&distanceMeters<=lastD)||(totalCentiseconds!=null&&totalCentiseconds<=lastT)||(lapCentiseconds!=null&&(totalCentiseconds==null||lapCentiseconds>totalCentiseconds+1)))return {issue:'Несогласованные отсечки'};
  if(stage.distanceMeters!=null&&distanceMeters!=null&&distanceMeters>stage.distanceMeters)return {issue:'Отсечка за пределами дистанции'};
  if(lastPoint?.totalCentiseconds!=null&&lapCentiseconds!=null&&Math.abs(totalCentiseconds-lastPoint.totalCentiseconds-lapCentiseconds)>1)return {issue:'Несогласованные времена круга'};
  if(!splits.length&&lapCentiseconds!=null&&Math.abs(totalCentiseconds-lapCentiseconds)>1)return {issue:'Несогласованное время первой отсечки'};
  if(totalCentiseconds!=null)lastT=totalCentiseconds;
  if(distanceMeters!=null)lastD=distanceMeters;
  if(totalCentiseconds==null||lapCentiseconds==null)missing=true;
  lastPoint={label:label.trim(),distanceMeters,lapCentiseconds,totalCentiseconds};splits.push(lastPoint);
 }
 if(!splits.some(s=>s.totalCentiseconds!=null))return null;
 let status=r.status||null;
 let trackLengthMeters=Object.hasOwn(r,'trackLengthMeters')?(metres(r.trackLengthMeters)?r.trackLengthMeters:null):stage.trackLengthMeters;
 let resultDiffers=result!=null&&splits.at(-1)?.totalCentiseconds!=null&&splits.at(-1).totalCentiseconds!==result;
 let graphIncomplete=!!r.graphIncomplete||!!r.manualCorrection||missing||!!status||result==null||splits.at(-1)?.totalCentiseconds==null;
 return {name:r.name.trim(),number:r.number,resultCentiseconds:result,resultText:time,status,plan,trackLengthMeters,graphIncomplete,resultDiffers,manualCorrection:!!r.manualCorrection,splits};
}
function verifiedPlan(p,pts){
 if(!p||(!p.laps&&p.runup)||pts.length>p.laps+(p.runup?1:0)||p.laps===0)return false;
 return pts.every((q,i)=>{
   const n=i+(p.runup?0:1);
   return p.runup&&i===0?/^разгон$/i.test(q.label):new RegExp('^Круг '+n+'(?: · финиш)?$','i').test(q.label);
 });
}
// Same logical stage only. Known distances must match. Unknown positions may be
// compared only when both saved, named planned checkpoint sequences agree.
export function compatible(a,b){
 if(!a?.splits||!b?.splits)return false;
 if(a===b)return true;
 if(a.trackLengthMeters!=null&&b.trackLengthMeters!=null&&a.trackLengthMeters!==b.trackLengthMeters)return false;
 const n=Math.min(a.splits.length,b.splits.length);
 if(!n)return false;
 let planOk=a.trackLengthMeters===b.trackLengthMeters&&verifiedPlan(a.plan,a.splits)&&verifiedPlan(b.plan,b.splits)&&a.plan.runup===b.plan.runup&&a.plan.laps===b.plan.laps;
 for(let i=0;i<n;i++){
   let x=a.splits[i],y=b.splits[i];
   if(x.distanceMeters!=null&&y.distanceMeters!=null){if(x.distanceMeters!==y.distanceMeters)return false;}
   else if(!planOk||x.distanceMeters!==y.distanceMeters||x.label.replace(/ · финиш$/,'')!==y.label.replace(/ · финиш$/,''))return false;
 }
 return true;
}
export function deltas(a,b,i){
 if(!compatible(a,b))return {lap:null,total:null};
 let x=a.splits[i],y=b.splits[i];
 const cmp=k=>x?.[k]!=null&&y?.[k]!=null?x[k]-y[k]:null;
 return {lap:cmp('lapCentiseconds'),total:cmp('totalCentiseconds')};
}
export function formatCs(v){
 if(v==null)return '—';
 let neg=v<0?'−':'',n=Math.abs(v),min=Math.floor(n/6000),sec=Math.floor(n/100)%60,hun=n%100;
 return neg+(min?min+':'+String(sec).padStart(2,'0'):sec)+','+String(hun).padStart(2,'0');
}
export const formatDelta=v=>v==null?'—':(v>0?'+':'')+formatCs(v);
export const deltaClass=v=>v==null?'lap-unknown':v>0?'lap-behind':v<0?'lap-ahead':'lap-even';
export function raceTransfer(stage,row){
 return {format:'skto-race',version:1,athlete:{name:row.name},distance:lapDistanceName(stage.distance),distanceMeters:stage.distanceMeters,date:/^\d{4}-\d{2}-\d{2}$/.test(stage.day)?stage.day:null,competition:stage.competition||null,resultCentiseconds:row.resultCentiseconds,splits:row.splits.map(x=>({...x})),status:row.status,trackLengthMeters:row.trackLengthMeters,graphIncomplete:row.graphIncomplete,resultDiffers:!!row.resultDiffers,manualCorrection:row.manualCorrection,training:stage.training};
}
