/* Project work from canonical records; task dispositions never change a deal. */
(function(root){"use strict";
 const ownerKey=x=>{const s=String(x||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();return /\bana\b/.test(s)?"Ana":/\bsergio\b|\bwiz(?:ro)?\b/.test(s)?"Sérgio":s?"Outro":"Sem responsável"};
 // Deadline expiry hides only unsubmitted calls; submitted decisions still need tracking.
 function opportunityBucket(r,today){
  if(["awarded","declined","closed"].includes(r.status))return "history";
  if(r.status==="submitted")return "submitted";
  if(r.availability==="closed_verified"||(r.deadline&&r.deadline<today))return "expired";
  return "active";
 }
 function activeOpportunity(r,today){return ["active","submitted"].includes(opportunityBucket(r,today))}
 function compareOpportunityDeadlines(a,b){
  return (a.deadline||"9999").localeCompare(b.deadline||"9999")||String(a.title||"").localeCompare(String(b.title||""),"pt-PT");
 }
 function agendaReserved(x){return x.kind==="unavailable"&&/reservad|provisóri/i.test(x.r.title)}
 function agendaProfessional(x){return x.kind==="manual"&&x.r.kind!=="deadline"}
 function agendaCommitment(x){return x.kind==="event"||agendaReserved(x)||agendaProfessional(x)}
 function agendaMatchesKind(x,kind){
  return kind==="all"||kind==="commitments"&&agendaCommitment(x)||
   kind==="event"&&(x.kind==="event"||agendaReserved(x))||
   kind==="confirmed"&&(x.kind==="event"&&x.r.stage==="confirmed"||agendaProfessional(x)&&x.r.status==="planned")||
   kind==="provisional"&&(agendaReserved(x)||x.kind==="event"&&x.r.stage!=="confirmed")||kind===x.kind;
 }
 function agendaUpcoming(items,today){
  return items.filter(x=>x.end>=today&&x.r.status!=="completed"&&x.r.status!=="cancelled"&&agendaCommitment(x))
   .sort((a,b)=>a.date.localeCompare(b.date)||String(a.r.title||a.r.contact_name||"").localeCompare(String(b.r.title||b.r.contact_name||""),"pt-PT"));
 }
 // Group only the same named event in the same edition and date. Keep the
 // original proposal IDs, revisions, commercial states and evidence intact.
 const norm=x=>String(x||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 // Financial reviews are not accounting entries. Keep commercial proposals
 // and actual meetings/interviews in their original workspaces.
 const financialTerms=/\b(?:pagament[oa]s?|recebimentos?|faturas?|faturacao|recibos?|transferencias?|reembolsos?|despesas?|receitas?|saldos?|liquidacao|cobranca|contabilidade|comissoes|comissao|dinheiro|tesouraria|financeir[oa]s?)\b/;
 const reviewTerms=/\b(?:rever|verificar|confirmar|acompanhar|regularizar|conciliar|registar|validar|apurar|cobrar|pagar|receber|liquidar)\b/;
 function financialAgenda(r){
  if(r?.kind!=="deadline")return false;
  const title=norm(r.title);
  return financialTerms.test(title)||reviewTerms.test(title)&&financialTerms.test(norm(r.notes));
 }
 function isFinancialWork(r){
  const source=(r.source_ref||"").split(":")[0];
  if(r.kind==="finance"||source==="finance")return true;
  if(r.kind==="agenda"||source==="agenda"){
   if(r.record)return financialAgenda(r.record);
   return financialTerms.test(norm(r.title+" "+(r.next_step||"")));
  }
  if(!["work_items","mail"].includes(r.kind)||source&&!["gmail","mail"].includes(source))return false;
  return financialTerms.test(norm(r.title+" "+(r.next_step||"")));
 }
 function financeBucket(r){
  return ["settled","cancelled","done","completed"].includes(r.status)||r.bucket==="done"?"completed":"pending";
 }
 function financialReviews(data,today){
  const projected=project(data,today).filter(r=>isFinancialWork(r)&&(r.kind!=="finance"||r.overlay));
  const refs=new Set(projected.map(r=>r.source_ref));
  // An agenda deadline completed at its source remains in the financial history,
  // even when it never had a separate task overlay.
  for(const r of data.agenda||[])if(financialAgenda(r)&&["completed","cancelled"].includes(r.status)&&!refs.has("agenda:"+r.id)){
   projected.push({kind:"agenda",record:r,source_ref:"agenda:"+r.id,source_version:String(r.revision??""),title:r.title,artist:r.artist,owner:r.owner,next_step:r.next_step||"Revisão financeira",due_date:r.start_date,status:r.status==="cancelled"?"cancelled":"done",bucket:"done",overdue:false});
  }
  return projected;
 }
 function eventSubject(r){
  return String(r.subject||"").replace(/\s*[—–-]\s*(?:(?:propostas?|alternativa|concerto|inclusão|atuação)\s+(?:individual(?: e conjunta)?|conjunta|double bill|wildchains|devil(?: of a woman)?)|double bill|wildchains|devil of a woman)\s*$/i,"").trim();
 }
 function bookingEventKey(r){
  const entity=norm(r.contact_name),subject=norm(eventSubject(r)),year=String(r.booking_year||r.event_date?.slice(0,4)||"");
  if(!entity||!subject||!year)return "booking:"+r.id;
  return [entity,year,subject,r.event_date||""].join("|");
 }
 function proposalKind(r){
  const a=norm(r.artist);
  if(a==="ambos"||a==="both"||a.includes("double bill")||a.includes("wildchains")&&a.includes("devil"))return "double";
  if(a.includes("wildchains"))return "wildchains";
  if(a.includes("devil"))return "devil";
  return "other";
 }
 function proposalChecks(records){
  const stages={confirmed:"Confirmado",negotiating:"Em negociação",reply_reported:"Resposta recebida",sent_verified:"Enviada",contact_reported:"Contacto registado",draft:"Em preparação",research:"Por avaliar",closed:"Encerrada",declined:"Recusada",paused:"Em pausa"};
  return [["double","Double bill"],["wildchains","WILDCHAINS"],["devil","Devil of a Woman"]].map(([key,label])=>{
   const matches=records.filter(r=>proposalKind(r)===key);
   const sent=matches.some(r=>["sent_verified","reply_reported","negotiating","confirmed"].includes(r.stage)||r.stage==="contact_reported"&&r.evidence_type==="sent_message"&&r.evidence_reference);
   return {key,label,sent,registered:matches.length>0,summary:matches.length?matches.map(r=>r.stage==="contact_reported"&&sent?"Envio documentado":stages[r.stage]||"Registada").filter((x,i,a)=>a.indexOf(x)===i).join(" / "):"Sem proposta individual registada"};
  });
 }
 function plusDays(date,days){const d=new Date(date+"T12:00:00Z");if(!Number.isFinite(d.getTime()))return "";d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)}
 function suggestFollowup(r,today){
  const from=r.last_contact_date||today;
  return r.due_date||plusDays(from,7)||plusDays(today,7);
 }
 function groupBookings(rows,recordOf=x=>x.record||x){
  const groups=new Map();
  for(const row of rows){const r=recordOf(row);const key=bookingEventKey(r);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row)}
  return [...groups.values()];
 }
 function bookingOperational(r,today){
  if(["declined","closed","paused"].includes(r.stage)||(r.event_end_date||r.event_date||"9999")<today||!String(r.next_step||"").trim())return false;
  if(r.stage==="confirmed")return true;
  const reported=r.stage==="reply_reported"&&String(r.notes||"").startsWith("Estado indicado pela fonte: confirmed.");
  const step=String(r.next_step||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const agreement=/\b(?:acordo|contratacao|concerto|atuacao|data|evento|cachet|proposta|participacao|booking|show)(?: conjunt[oa])? (?:ja )?(?:confirmad[oa]|fechad[oa]|aceite|acertad[oa]|garantid[oa])\b/.test(step);
  const uncertain=/\b(?:nao|sem|se|caso|a confirmar|por confirmar|pendente de confirmacao|aguardar confirmacao)\b|\?/.test(step);
  const joint=agreement&&!uncertain;
  // A reported agreement is only operational when a concrete production task is recorded.
  // Commercial verification and proposal-specific evidence remain unchanged.
  const details=/\b(?:logistica|horarios?|riders?|detalhes?|producao|contratos?|alojamento|viagens?|transporte|deslocacao|refeicoes|jantar|backline|soundcheck|passagem de som|material promocional|cartaz|credenciais|bilhetes|fatura|pagamento)\b/.test(step);
  const unresolved=/\b(?:negociar|renegociar|decidir|avaliar|recusar|contraproposta|cancelamento|cancelad[oa]|validar proposta|confirmar disponibilidade)\b/.test(step);
  return details&&!unresolved&&(reported||joint&&["contact_reported","sent_verified","reply_reported","negotiating"].includes(r.stage)&&!!r.evidence_reference);
 }
 function groupWork(rows,data){
  const bookingRows=rows.filter(r=>r.kind==="booking"&&r.record),others=rows.filter(r=>r.kind!=="booking"||!r.record);
  const all=groupBookings(data.booking||[]);
  const byKey=new Map(all.map(rs=>[bookingEventKey(rs[0]),rs]));
  for(const members of groupBookings(bookingRows)){
   const records=byKey.get(bookingEventKey(members[0].record))||members.map(x=>x.record);
   const rank={ongoing:0,decision:1,action:2,waiting:3,upcoming:4,done:5};
   const active=members.filter(r=>r.bucket!=="done");
   const sorted=[...(active.length?active:members)].sort((a,b)=>rank[a.bucket]-rank[b.bucket]||(a.due_date||"9999").localeCompare(b.due_date||"9999"));
   const first=sorted[0],relevant=first.bucket==="ongoing"?sorted.filter(x=>x.bucket==="ongoing"):sorted,artist=records.some(r=>proposalKind(r)==="double")||records.some(r=>proposalKind(r)==="wildchains")&&records.some(r=>proposalKind(r)==="devil")?"WILDCHAINS + Devil of a Woman":first.artist;
   others.push({...first,title:first.record.contact_name+" · "+eventSubject(first.record),artist,members,records,overdue:relevant.some(x=>x.overdue),due_date:relevant.map(x=>x.due_date).filter(Boolean).sort()[0]||"",priority:relevant.some(x=>x.priority==="high")?"high":first.priority});
  }
  return others;
 }
 function project(data,today){
  const rows=[],overlays=new Map((data.work_items||[]).filter(x=>x.source_ref).map(x=>[x.source_ref,x])),seen=new Set();
  const add=(kind,r,fields)=>{
   const ref=kind+":"+r.id,base={source_ref:ref,source_version:String(r.revision??""),title:fields.title||r.title||r.name||r.contact_name||"Assunto",artist:fields.artist||r.artist||"",owner:r.owner||"",next_step:fields.force_step?fields.next_step:r.next_step||fields.next_step||"Definir próximo passo",due_date:fields.due_date??r.due_date??r.review_date??"",priority:r.priority==="high"||r.priority==="alta"?"high":"medium",status:fields.status||"action",channel:"",notes:"",evidence_reference:r.evidence_reference||"",kind,record:r};
   const overlay=overlays.get(ref);
   if(overlay){seen.add(ref);if(overlay.source_version===base.source_version)Object.assign(base,overlay,{kind,record:r,overlay});else if((kind==="booking"&&["contact_reported","sent_verified"].includes(r.stage)&&overlay.status==="waiting")||(kind==="opportunities"&&r.status==="submitted"))Object.assign(base,{owner:overlay.owner||base.owner,overlay,stale:false});else Object.assign(base,{owner:overlay.owner||base.owner,status:"decision",next_step:"Registo alterado: rever próximo passo",overlay,stale:true})}
   if(base.status==="done"&&base.resolution!=="action_only"&&["booking","finance","opportunities","partnerships","campaigns"].includes(kind)){
    if(base.due_date&&base.due_date>today){base.status="waiting";base.next_step="Ação tratada · acompanhar novamente em "+base.due_date}
    else {base.status="decision";base.next_step="Ação tratada; definir o próximo passo ou atualizar o estado na origem"}
   }
   rows.push(base);
  };
  for(const r of data.booking||[]){
   if(["declined","closed","paused"].includes(r.stage))continue;
   if(r.stage==="confirmed"&&!bookingOperational(r,today)&&!overlays.has("booking:"+r.id))continue;
   const operational=bookingOperational(r,today);
   const sent=["sent_verified","contact_reported"].includes(r.stage);
   add("booking",r,{title:r.contact_name+" · "+r.subject,status:operational?"ongoing":sent?"waiting":r.stage==="reply_reported"&&!(r.due_date>today)?"decision":(r.stage==="negotiating"||r.stage==="reply_reported")&&r.due_date>today?"waiting":"action",due_date:operational?r.due_date||"":sent?suggestFollowup(r,today):r.due_date,next_step:sent?"Acompanhar se não houver resposta":"Rever proposta"});
  }
  for(const r of data.agenda||[])if(r.status==="planned"&&r.kind!=="unavailable"&&(r.end_date>=today||r.kind==="deadline"))add("agenda",r,{due_date:r.start_date,next_step:r.kind==="deadline"?"Cumprir ou rever prazo":"Preparar compromisso",status:r.kind==="deadline"?"action":"waiting"});
  for(const r of data.finance||[])if(r.status==="due"||r.status==="planned"&&overlays.has("finance:"+r.id))add("finance",r,{next_step:r.type==="income"?"Confirmar recebimento":"Verificar pagamento",status:"action"});
  for(const r of data.press_plans||[])if(["planned","in_progress"].includes(r.status))add("press_plans",r,{next_step:"Preparar divulgação",due_date:r.review_date||r.event_date||"",status:r.status==="in_progress"?"ongoing":"action"});
  for(const r of data.opportunities||[])if(activeOpportunity(r,today))add("opportunities",r,{due_date:r.status==="submitted"?(r.review_date||""):([r.review_date,r.deadline].filter(Boolean).sort()[0]||""),next_step:"Verificar elegibilidade e prazo",status:r.status==="submitted"?"waiting":"decision"});
  for(const r of data.contacts||[])if(r.review_date&&r.next_step&&!r.suppressed&&r.contact_policy!=="blocked"&&!r.canonical_id)add("contacts",r,{due_date:r.review_date,status:"action"});
  for(const r of data.campaigns||[])if(r.status!=="closed")add("campaigns",r,{title:r.title,due_date:r.review_date||"",status:r.status==="sent_reported"?"waiting":"action",next_step:"Acompanhar campanha"});
  for(const r of data.partnerships||[])if(!["declined","closed","paused"].includes(r.stage)&&r.next_step)add("partnerships",r,{artist:({wildchains:"WILDCHAINS",devil:"Devil of a Woman",ambos:"Ambos",agencia:"Caravela Amarela"})[r.scope]||"",due_date:r.next_review_iso||"",status:r.stage==="sent_verified"?"waiting":"action"});
  for(const r of data.work_items||[]){
   if(!r.source_ref||/^gmail:/.test(r.source_ref))rows.push({...r,kind:"work_items",overlay:r});
   else if(r.source_ref.startsWith("mail:")){
    const stale=r.source_current_version!==undefined&&r.source_current_version!==r.source_version&&!(["done","cancelled"].includes(r.status)&&["reviewed","dismissed"].includes(r.source_current_status));
    rows.push({...r,kind:"mail",overlay:r,...(stale?{source_version:r.source_current_version||r.source_version,status:"decision",stale:true,next_step:"Estado do email alterado: confirmar resultado"}:{})});
   }else if(!seen.has(r.source_ref)){
    const [kind,id]=r.source_ref.split(":"),source=(data[kind]||[]).find(x=>x.id===id);
    // Expired / closed calls and their linked tasks are only shown in Open calls.
    // A genuinely missing source remains visible for human review; no inference.
    if(kind==="opportunities"&&source&&!activeOpportunity(source,today))continue;
    const terminal=source&&(["declined","closed"].includes(source.stage)||["completed","cancelled","settled","awarded","declined","closed"].includes(source.status));
    if(["done","cancelled"].includes(r.status)||terminal)rows.push({...r,status:terminal?"done":r.status,kind,record:source,overlay:r,next_step:terminal?"Origem encerrada · "+r.next_step:r.next_step});
    else rows.push({...r,status:"decision",kind:"work_items",overlay:r,stale:true,next_step:"Rever ligação ao registo original · "+r.next_step});
   }
  }
  return rows.map(r=>{
   const finished=["done","cancelled"].includes(r.status),overdue=!!r.due_date&&r.due_date<today&&!finished,due=!!r.due_date&&r.due_date<=today;
   let bucket=finished?"done":r.status==="ongoing"?"ongoing":r.status==="waiting"?"waiting":r.status==="decision"?"decision":r.due_date>today?"upcoming":"action";
   if(r.status==="waiting"&&!r.due_date&&!(r.kind==="opportunities"&&r.record?.status==="submitted")||r.stale)bucket="decision";
   return {...r,bucket,overdue,owner_label:ownerKey(r.owner)};
  }).sort((a,b)=>Number(b.overdue)-Number(a.overdue)||Number(b.priority==="high")-Number(a.priority==="high")||(a.due_date||"9999").localeCompare(b.due_date||"9999")||String(a.title).localeCompare(String(b.title),"pt-PT"));
 }
 function overview(data,today,mail={},unavailable=[]){
  const missing=new Set(unavailable),get=k=>data[k]||[];
  const items=groupWork(project(data,today).filter(x=>!isFinancialWork(x)),data).filter(x=>x.kind!=="agenda"||x.record?.kind==="deadline"||x.overlay),open=items.filter(x=>x.bucket!=="done");
  const bookings=get("booking"),past=x=>x.event_date&&x.event_date<today,
    active=bookings.filter(x=>["contact_reported","sent_verified","reply_reported","negotiating"].includes(x.stage)&&!past(x)),
    pastOpen=bookings.filter(x=>["research","draft","contact_reported","sent_verified","reply_reported","negotiating"].includes(x.stage)&&past(x)),
    confirmed=bookings.filter(x=>x.stage==="confirmed"&&x.event_date&&x.event_date>=today),
    preparing=bookings.filter(x=>["research","draft"].includes(x.stage)&&!past(x));
  const reportedConfirmations=bookings.filter(x=>x.stage==="reply_reported"&&x.event_date&&x.event_date>=today&&String(x.notes||"").startsWith("Estado indicado pela fonte: confirmed."));
  const planned=get("agenda").filter(x=>!financialAgenda(x)&&x.status==="planned"&&(x.kind!=="unavailable"||/reservad|provisóri/i.test(x.title))&&x.end_date>=today);
  const horizon=new Date(today+"T12:00:00Z");horizon.setUTCDate(horizon.getUTCDate()+30);
  const soon=planned.filter(x=>x.start_date<=horizon.toISOString().slice(0,10));
  const campaigns=get("press_plans").filter(x=>["planned","in_progress"].includes(x.status));
  const opportunities=get("opportunities").filter(x=>activeOpportunity(x,today));
  const partnerships=get("partnerships").filter(x=>!["declined","closed","paused"].includes(x.stage));
  const network=open.filter(x=>x.kind==="contacts").length;
  const counts=mail.counts||{};
  const row=(key,title,summary,detail,tone,dependencies=[key])=>({key,title,summary:dependencies.some(k=>missing.has(k))?"Por consultar":summary,detail:dependencies.some(k=>missing.has(k))?"Informação não confirmada nesta sessão":detail,tone});
  const areas=[
   row("booking","Booking",active.length+" em curso · "+confirmed.length+" confirmados",preparing.length+" em preparação"+(reportedConfirmations.length?" · "+reportedConfirmations.length+" confirmações por validar":"")+(pastOpen.length?" · "+pastOpen.length+" datas passadas por rever":""),"yellow"),
   row("agenda","Agenda",soon.length+" compromissos nos próximos 30 dias",planned.length+" compromissos futuros registados","blue"),
   row("press_plans","Imprensa",campaigns.length+" campanhas ativas","Lançamentos, concertos e comunicação","violet"),
   row("opportunities","Oportunidades",opportunities.length+" candidaturas / apoios a acompanhar","Inclui oportunidades por confirmar","violet"),
   row("partnerships","Parcerias",partnerships.length+" parcerias em acompanhamento","Colaborações e contactos estratégicos","blue"),
   row("contacts","Rede",network+" contactos com revisão registada",get("contacts").length+" fichas operacionais","blue"),
   row("mail","Correspondência",mail.ok?(counts.pending||0)+" respostas recentes a verificar":"Por consultar",mail.ok&&Number(mail.coverage?.unclassified)>0?"Análise ainda incompleta":"Arquivo e exceções disponíveis na Correspondência","neutral")
  ];
  const relevant=open.filter(x=>{
   if(x.kind==="booking"&&x.record){
    if(["research","draft"].includes(x.record.stage)&&!x.overlay&&!x.due_date)return false;
    // Past proposed events remain in the full register but are not routine
    // daily work unless a future or explicit follow-up still exists.
    if(past(x.record)&&!x.overlay&&(!x.due_date||x.due_date<today))return false;
   }
   if(x.kind==="opportunities"&&x.record?.status==="research"&&!x.overlay&&!x.due_date&&!x.record?.next_step)return false;
   return true;
  });
  const upcoming=confirmed.map(x=>({date:x.event_date,title:x.contact_name||x.subject||"Concerto",artist:x.artist||"",record:x,kind:"booking",label:"Confirmado"}))
    .concat(bookings.filter(x=>["negotiating","reply_reported","sent_verified","contact_reported"].includes(x.stage)&&x.event_date&&x.event_date>=today).map(x=>({date:x.event_date,title:x.contact_name||x.subject||"Concerto",artist:x.artist||"",record:x,kind:"booking",label:reportedConfirmations.includes(x)?"Confirmação por validar":"Data em negociação"})))
    .concat(planned.map(x=>({date:x.start_date<today?today:x.start_date,title:x.title,artist:x.artist||"",record:x,kind:"agenda",label:x.kind==="unavailable"?"Reserva provisória":x.kind==="deadline"?"Prazo":x.start_date<today?"Em curso":"Planeado"})))
    .filter(x=>x.date>=today&&x.title).sort((a,b)=>a.date.localeCompare(b.date));
  const focus=relevant.filter(x=>x.bucket==="action"||x.bucket==="decision").sort((a,b)=>Number(b.overdue)-Number(a.overdue)||Number(b.priority==="high")-Number(a.priority==="high")||(a.due_date||"9999").localeCompare(b.due_date||"9999")||String(a.title).localeCompare(String(b.title),"pt-PT"));
  const groupedUpcoming=groupBookings(upcoming.filter(x=>x.kind==="booking"),x=>x.record).map(g=>({...g[0],artist:g.some(x=>proposalKind(x.record)==="double")||g.some(x=>proposalKind(x.record)==="wildchains")&&g.some(x=>proposalKind(x.record)==="devil")?"WILDCHAINS + Devil of a Woman":g[0].artist,records:g.map(x=>x.record),label:g.some(x=>x.record.stage==="confirmed")?"Confirmado":g[0].label}));
  const order=(a,b)=>Number(b.overdue)-Number(a.overdue)||(a.due_date||"9999").localeCompare(b.due_date||"9999")||String(a.title).localeCompare(String(b.title),"pt-PT");
  return {areas,focus,ongoing:relevant.filter(x=>x.bucket==="ongoing").sort(order),waiting:relevant.filter(x=>x.bucket==="waiting").sort(order),planned:relevant.filter(x=>x.bucket==="upcoming"),upcoming:[...groupedUpcoming,...upcoming.filter(x=>x.kind!=="booking")].sort((a,b)=>a.date.localeCompare(b.date)),all:items.sort(order)};
 }
 // Compare versions, not last-seen timestamps. No persistent browser storage.
 function changes(previous,next,now=Date.now(),missing=[]){
  const excluded=new Set(missing),rows=[];
  for(const [kind,items] of Object.entries(next||{})){
   if(excluded.has(kind)||!Array.isArray(items))continue;
   const old=new Map((previous?.[kind]||[]).map(x=>[x.id,x]));
   for(const r of items){
    if(!r.id||!r.revision||!Number.isFinite(r.updated_ms)||r.updated_ms<=0)continue;
    const before=old.get(r.id);
    if(previous?before?.revision===r.revision:r.updated_ms<now-7*86400000)continue;
    rows.push({kind,record:r,artist:r.artist||"",title:r.title||r.contact_name||r.name||"Registo",updated_ms:r.updated_ms,change:previous?(before?"Atualizado":"Novo"):"Atualização recente"});
   }
  }
  return rows.sort((a,b)=>b.updated_ms-a.updated_ms);
 }
 const api={project,ownerKey,overview,isFinancialWork,financialAgenda,financialReviews,financeBucket,activeOpportunity,opportunityBucket,compareOpportunityDeadlines,agendaMatchesKind,agendaUpcoming,changes,bookingEventKey,eventSubject,proposalKind,proposalChecks,groupBookings,bookingOperational,suggestFollowup,plusDays};if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.CaravelaWorkModel=api;
})(typeof globalThis!=="undefined"?globalThis:this);

