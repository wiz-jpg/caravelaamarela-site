/* Project work from canonical records; task dispositions never change a deal. */
(function(root){"use strict";
 const ownerKey=x=>{const s=String(x||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();return /\bana\b/.test(s)?"Ana":/\bsergio\b|\bwiz(?:ro)?\b/.test(s)?"Sérgio":s?"Outro":"Sem responsável"};
 function project(data,today){
  const rows=[],overlays=new Map((data.work_items||[]).filter(x=>x.source_ref).map(x=>[x.source_ref,x])),seen=new Set();
  const add=(kind,r,fields)=>{
   const ref=kind+":"+r.id,base={source_ref:ref,source_version:String(r.revision??""),title:fields.title||r.title||r.name||r.contact_name||"Assunto",artist:fields.artist||r.artist||"",owner:r.owner||"",next_step:r.next_step||fields.next_step||"Definir próximo passo",due_date:fields.due_date??r.due_date??r.review_date??"",priority:r.priority==="high"||r.priority==="alta"?"high":"medium",status:fields.status||"action",channel:"",notes:"",evidence_reference:r.evidence_reference||"",kind,record:r};
   const overlay=overlays.get(ref);
   if(overlay){seen.add(ref);if(overlay.source_version===base.source_version)Object.assign(base,overlay,{kind,record:r,overlay});else Object.assign(base,{owner:overlay.owner||base.owner,status:"decision",next_step:"Registo alterado: rever próximo passo",overlay,stale:true})}
   if(base.status==="done"&&["booking","finance","opportunities","partnerships"].includes(kind)){
    if(base.due_date&&base.due_date>today){base.status="waiting";base.next_step="Ação tratada · acompanhar novamente em "+base.due_date}
    else {base.status="decision";base.next_step="Ação tratada; definir o próximo passo ou atualizar o estado na origem"}
   }
   rows.push(base);
  };
  for(const r of data.booking||[]){
   if(["declined","closed","paused"].includes(r.stage))continue;
   if(r.stage==="confirmed"&&((r.event_date&&r.event_date<today)||!r.due_date||!r.next_step))continue;
   const sent=["sent_verified","contact_reported"].includes(r.stage);
   add("booking",r,{title:r.contact_name+" · "+r.subject,status:r.stage==="reply_reported"?"decision":sent&&(!r.due_date||r.due_date>today)?"waiting":"action",next_step:sent?"Definir data de seguimento":"Rever proposta"});
  }
  for(const r of data.agenda||[])if(r.status==="planned"&&r.kind!=="unavailable"&&(r.end_date>=today||r.kind==="deadline"))add("agenda",r,{due_date:r.start_date,next_step:r.kind==="deadline"?"Cumprir ou rever prazo":"Preparar compromisso",status:r.kind==="deadline"?"action":"waiting"});
  for(const r of data.finance||[])if(r.status==="due")add("finance",r,{next_step:r.type==="income"?"Confirmar recebimento":"Verificar pagamento",status:"action"});
  for(const r of data.press_plans||[])if(["planned","in_progress"].includes(r.status))add("press_plans",r,{next_step:"Preparar divulgação",due_date:r.review_date||r.event_date||"",status:"action"});
  for(const r of data.opportunities||[])if(!["awarded","declined","closed"].includes(r.status)&&r.availability!=="closed_verified")add("opportunities",r,{due_date:r.deadline||r.review_date||"",next_step:"Verificar elegibilidade e prazo",status:r.status==="submitted"?"waiting":"decision"});
  for(const r of data.contacts||[])if(r.review_date&&r.next_step&&!r.suppressed&&r.contact_policy!=="blocked"&&!r.canonical_id)add("contacts",r,{due_date:r.review_date,status:"action"});
  for(const r of data.partnerships||[])if(!["declined","closed","paused"].includes(r.stage)&&r.next_step)add("partnerships",r,{artist:({wildchains:"WILDCHAINS",devil:"Devil of a Woman",ambos:"Ambos",agencia:"Caravela Amarela"})[r.scope]||"",due_date:r.next_review_iso||"",status:r.stage==="sent_verified"?"waiting":"action"});
  for(const r of data.work_items||[]){
   if(!r.source_ref||/^gmail:/.test(r.source_ref))rows.push({...r,kind:"work_items",overlay:r});
   else if(r.source_ref.startsWith("mail:")){
    const stale=r.source_current_version!==undefined&&r.source_current_version!==r.source_version&&!(r.status==="done"&&["reviewed","dismissed"].includes(r.source_current_status));
    rows.push({...r,kind:"mail",overlay:r,...(stale?{source_version:r.source_current_version||r.source_version,status:"decision",stale:true,next_step:"Estado do email alterado: confirmar resultado"}:{})});
   }else if(!seen.has(r.source_ref)){
    const [kind,id]=r.source_ref.split(":"),source=(data[kind]||[]).find(x=>x.id===id);
    const terminal=source&&(["declined","closed"].includes(source.stage)||["completed","cancelled","settled","awarded","declined","closed"].includes(source.status));
    if(r.status==="done"||terminal)rows.push({...r,status:"done",kind,record:source,overlay:r,next_step:terminal?"Origem encerrada · "+r.next_step:r.next_step});
    else rows.push({...r,status:"decision",kind:"work_items",overlay:r,stale:true,next_step:"Rever ligação ao registo original · "+r.next_step});
   }
  }
  return rows.map(r=>{
   const overdue=!!r.due_date&&r.due_date<today&&r.status!=="done",due=!!r.due_date&&r.due_date<=today;
   let bucket=r.status==="done"?"done":r.status==="waiting"?(due?"action":"waiting"):r.status==="decision"?"decision":r.due_date>today?"upcoming":"action";
   if(r.status==="waiting"&&!r.due_date||r.stale)bucket="decision";
   return {...r,bucket,overdue,owner_label:ownerKey(r.owner)};
  }).sort((a,b)=>Number(b.overdue)-Number(a.overdue)||Number(b.priority==="high")-Number(a.priority==="high")||(a.due_date||"9999").localeCompare(b.due_date||"9999")||String(a.title).localeCompare(String(b.title),"pt-PT"));
 }
 const api={project,ownerKey};if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.CaravelaWorkModel=api;
})(typeof globalThis!=="undefined"?globalThis:this);
