/* Booking by season, festival contact windows and venue route suggestions.
 * Read-only projections; all mutations go through the native editor. */
(()=>{"use strict";
 const view=document.getElementById("cc-view-booking");
 if(!view)return;
 const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n};
 const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Lisbon",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const section=el("section",undefined,"cc-booking-board");
 const head=el("div",undefined,"cc-booking-board-top"),intro=el("div"),controls=el("div",undefined,"cc-booking-board-controls");
 intro.append(el("h2","Temporada 2027","cc-booking-board-title"));
 const yearLabel=el("label","Ano");
 const years=el("select");years.setAttribute("aria-label","Ano de programação");
 for(const y of [2026,2027,2028,2029,2030,2031]){const opt=el("option",y);opt.value=String(y);years.append(opt)}
 years.value="2027";yearLabel.append(years);
 const artistLabel=el("label","Artista"),artist=el("select");
 for(const [v,label] of [["all","Todos"],["wildchains","WILDCHAINS"],["devil","Devil"],["both","Ambas"]]){
  const opt=el("option",label);opt.value=v;artist.append(opt)
 }
 artistLabel.append(artist);
 const refresh=el("button","Recarregar dados","cc-neutral");refresh.type="button";
 refresh.hidden=true;
 const modeBar=el("div",undefined,"cc-phase-tabs");modeBar.setAttribute("role","group");modeBar.setAttribute("aria-label","Fase do booking");
 const modes=[["contact","Por contactar"],["followup","Follow-up"],["ongoing","On going"],["confirmed","Confirmados"],["campaigns","Campanhas"],["planning","Histórico"],["search","Pesquisar festivais"]];
 let mode="ongoing",operationalByKey=new Map();
 const modeButtons=new Map();
 for(const [key,label] of modes){const button=el("button",label,"cc-neutral");button.type="button";
  button.onclick=()=>{mode=key;render()};modeButtons.set(key,button);modeBar.append(button)}
 const query=el("input");query.type="search";query.placeholder="Pesquisar nesta fase…";query.setAttribute("aria-label","Pesquisar nesta fase do booking");
 const typeLabel=el("label","Tipo"),typeFilter=el("select");
 for(const [key,label] of [["all","Todos"],["festival","Festivais"],["venue","Salas"],["other","Outros"]]){const opt=el("option",label);opt.value=key;typeFilter.append(opt)}
 typeLabel.append(typeFilter);
 const searchRow=el("div",undefined,"cc-phase-search");searchRow.append(query,typeLabel);
 const create=el("button","+ Proposta","cc-primary");create.type="button";
 const body=el("div",undefined,"cc-booking-board-body"),status=el("p","","cc-lead");
 const publishedInfo=el("details",undefined,"cc-booking-public-source");
 const radar=el("section",undefined,"cc-booking-fit-radar");
 status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 controls.append(yearLabel,artistLabel,refresh,create);
 head.append(intro,controls);section.append(head,status,publishedInfo,body,radar);
 head.after(modeBar,searchRow);
 view.querySelector(".cc-panel-head")?.after(section);
 let allBookings=[],allContacts=[],allActions=[],allReviews=[],allWorkItems=[],published=[],loaded=false,busy=false,failed="",archiveReady=false,workLoaded=false;
 let publicAgendaStatus="A confirmar leitura da agenda pública…";
 let externalResults=[],remoteSearchStatus="Pesquisa externa ainda não executada.",searching=false;
 let radarArtist="WILDCHAINS",radarTerritory="PT",externalKey="";
 let remoteEnabled=null,remoteStatusChecked=false;
 let saving=false;
 const names={festival:{ongoing:"On going / Follow-up",late:"A contactar · em atraso",
  now:"A contactar agora",soon:"A contactar brevemente",planning:"Por calendarizar",
  archive:"Histórico a validar",declined:"Recusados",confirmed:"Fechados"},
  venue:{ongoing:"On going / Follow-up",suggestions:"Sugestões",archive:"Histórico a validar",
    declined:"Recusados",confirmed:"Fechados"}};
 function emit(name,detail){window.dispatchEvent(new CustomEvent(name,{detail}))}
 function rowArtists(item){
  if(!item.artists?.length)return "Projeto por definir";
  return item.artists.length===2?"Ambas as bandas":item.artists[0]==="WILDCHAINS"?"WILDCHAINS":"Devil of a Woman";
 }
 function visible(item,ignoreArtist=false){
  const q=query.value.trim().toLocaleLowerCase("pt-PT");
  if(q&&![item.record?.contact_name,item.record?.subject,item.record?.artist,item.record?.next_step,item.contact?.name,item.contact?.city,item.announcement?.title,item.locality].filter(Boolean).join(" ").toLocaleLowerCase("pt-PT").includes(q))return false;
  if(ignoreArtist||artist.value==="all")return true;
  const n=item.artists||[];
  if(artist.value==="both")return n.length===2;
  if(!n.length)return false;
  return n.some(x=>artist.value==="wildchains"?x==="WILDCHAINS":x==="Devil of a Woman");
 }
 function effective(r){
  const task=allWorkItems.find(w=>w.source_ref==="booking:"+r.id&&w.source_version===r.revision);
  const sent=["contact_reported","sent_verified"].includes(r.stage);
  return {due:task?task.due_date:sent?window.CaravelaWorkModel?.suggestFollowup(r,today())||r.due_date:r.due_date,step:task?task.next_step:r.next_step,waiting:task?.status==="waiting",finished:["done","cancelled"].includes(task?.status)};
 }
 function returnToFocus(work){
  const b=el("button","Mover para «A fazer»","cc-neutral");
  b.type="button";
  b.onclick=e=>{e.stopPropagation();window.dispatchEvent(new CustomEvent("caravela-return-to-focus",{detail:work}))};
  return b;
 }
 function groupedCard(entries){
  const first=entries[0],model=window.CaravelaWorkModel,records=entries.map(e=>e.item.record);
  const card=el("article",undefined,"cc-board-item cc-board-real");
  card.append(el("strong",records[0].contact_name,"cc-board-item-title"),el("small",model.eventSubject(records[0])));
  for(const p of model.proposalChecks(records))card.append(el("small",(p.sent?"✓ ":"○ ")+p.label+" · "+p.summary));
  const date=records[0].event_date;if(date)card.append(el("small","Evento: "+date));
  const operational=first.key==="logistics"&&operationalByKey.get(model.bookingEventKey(records[0]));
  if(operational){
   card.append(returnToFocus(operational));
   card.append(el("span","Acompanhamento operacional","cc-ongoing-label"),el("p","Próximo passo: "+operational.next_step,"cc-board-action-label"));
   if(operational.due_date)card.append(el("small","Rever em: "+operational.due_date+(operational.overdue?" · em atraso":"")));
  }else{
   const dates=records.map(r=>effective(r)).filter(a=>!a.finished&&a.due).map(a=>a.due).sort();
   if(dates.length)card.append(el("small","Follow-up: "+dates[0]+(dates[0]<today()?" · em atraso":"")));
  }
  const details=el("details",undefined,"cc-board-card-meta");details.append(el("summary","Ver propostas e condições"));
  for(const entry of entries)details.append(rowCard(entry.item,entry.key));
  card.append(details);return card;
 }
 function rowCard(item,key){
  const r=item.record,c=item.contact;
  const card=el("article",undefined,"cc-board-item "+(r?"cc-board-real":"cc-board-candidate")+
   (item.past&&key==="confirmed"?" cc-board-past":""));
  const title=el("strong",item.announcement?.title||c?.name||r?.contact_name||"Entidade por confirmar","cc-board-item-title");
  const linked=c||allContacts.find(x=>r?.contact_id&&x.id===r.contact_id);
  if(linked?.id&&window.CaravelaContactSelection)card.append(window.CaravelaContactSelection.checkbox(linked));
  card.append(title,el("span",rowArtists(item),"cc-board-artist"));
  const event=r?.subject||"",location=item.locality||"Local por confirmar";
  if(event)card.append(el("small",event));
  if(r&&window.CaravelaWorkModel)for(const p of window.CaravelaWorkModel.proposalChecks([r]))card.append(el("small",(p.sent?"✓ ":"○ ")+p.label+" · "+p.summary));
  if(item.locality)card.append(el("small",location));
  if(r)card.dataset.bookingStage=r.stage;
  if(r)card.append(el("span",({research:"Por avaliar",draft:"Em preparação",contact_reported:"Envio por validar",sent_verified:"À espera de resposta",reply_reported:"Resposta por validar",negotiating:"Em negociação",confirmed:"Confirmado",declined:"Recusado",paused:"Em pausa",closed:"Encerrado"})[r.stage]||r.stage,"cc-record-state"));
  if(item.provisional||item.source_key&&!item.reviewed)
   card.append(el("span","Por validar","cc-board-inferred"));
  if(item.reviewed)card.append(el("span","Triagem validada pela equipa","cc-board-verified"));
  if(item.announcement){
   const e=item.announcement;
   card.append(el("small",(item.past?"Já realizado: ":"Data anunciada: ")+e.date),
    el("small","Local: "+(e.venue||"a confirmar")));
   card.append(el("small","Agenda pública · confirmação comercial e pagamentos não registados"));
   return card;
  }
  if(r){
   const date=r.event_date||"";
   if(date)card.append(el("small",(item.past&&key==="confirmed"?"Já realizado: ":"Concerto: ")+date+(r.event_end_date&&r.event_end_date!==date?" a "+r.event_end_date:"")));
   const operational=key==="logistics"&&operationalByKey.get(window.CaravelaWorkModel?.bookingEventKey(r));
   const action=operational?{step:operational.next_step,due:operational.due_date,finished:false}:effective(r);
   if(operational)card.append(el("span","Acompanhamento operacional","cc-ongoing-label"),returnToFocus(operational));
   if(["ongoing","logistics","planning","suggestions"].includes(key)&&action.step&&!action.finished)
    card.append(el("p","Próximo passo: "+action.step,"cc-board-action-label"));
   if(action.finished)card.append(el("small","Última ação tratada · negociação mantém o seu estado."));
   else if(action.due&&["ongoing","logistics","planning","suggestions"].includes(key))
    card.append(el("small","Acompanhar em: "+action.due));
   const b=el("button","Info","cc-neutral");b.type="button";
   b.onclick=()=>window.CaravelaFriendly?window.CaravelaFriendly.open("booking",r,{edit:()=>emit("caravela-board-open-booking",{record:r})}):emit("caravela-board-open-booking",{record:r});card.append(b);
  }else{
   if(item.archive){
    card.append(el("small","Estado registado em AÇÕES: "+(item.archive.status||"desconhecido")));
    if(item.action_date)card.append(el("small","Data da ação no arquivo: "+item.action_date));
    if(item.archive.next_step)card.append(el("p",item.archive.next_step,"cc-board-action-label"));
    card.append(el("small","É uma sugestão para rever; ano do concerto, envio e negociação por confirmar"));
   }
   if(item.window&&item.window.from){
    card.append(el("small","Janela: "+item.window.from+" — "+item.window.to));
    if(item.window.reason)card.append(el("p",item.window.reason,"cc-board-action-label"));
   }
   if(item.reason)card.append(el("p",item.reason,"cc-board-action-label"));
   if(item.nearbyGig?.event_date)card.append(el("small","Data próxima: "+item.nearbyGig.event_date));
   card.append(el("small",item.archive?"Informação histórica · sem contacto autorizado automaticamente":
      "Contacto do arquivo · sem envio autorizado"));
   const acts=el("div",undefined,"cc-board-item-actions");
   const b=el("button",item.archive?"Retomar como proposta":"Preparar proposta","cc-neutral");b.type="button";
   b.onclick=()=>emit("caravela-board-create-booking",{
    contact_name:c.name,contact_id:c.id,booking_category:c.kind,
    booking_year:item.archive?"":years.value,
    season_hint:years.value,
    artist:item.artists?.length===1?item.artists[0]:"",
    origin_label:item.archive?"AÇÕES · linha "+(item.archive.origin?.row||"?"):"Contacto de arquivo",
    notes:item.archive?
      "Classificação sugerida para planeamento de "+years.value+
       ". Ano real do evento e histórico por verificar. Estado de origem: "+item.archive.status+
       "; data de ação registada: "+(item.action_date||"não indicada"):"",
    next_step:item.archive?.next_step||"Verificar oportunidade, condições e destinatário",
    subject:item.archive?"Rever proposta "+years.value+" · "+c.name:
      (c.kind==="festival"?"Proposta festival ":"Proposta sala ")+years.value
   });
   acts.append(b);
   if(c.kind==="festival"){
    const w=el("button","Editar janela","cc-neutral");w.type="button";
    w.onclick=()=>emit("caravela-board-open-window",{contact_id:c.id});acts.append(w);
   }
   if(item.source_key){
    const row=el("div",undefined,"cc-board-validation-actions");
    const confirm=el("button","✓ Confirmar triagem","cc-neutral");confirm.type="button";
    confirm.onclick=()=>void reviewItem(item,key,"confirmed");
    row.append(confirm);
    const move=el("select");move.setAttribute("aria-label","Mudar coluna");
    const allowed=c?.kind==="festival"?
      [["ongoing","Follow-up"],["late","Em atraso"],["now","Agora"],["soon","Brevemente"],
       ["planning","Por calendarizar"],["archive","Por validar"],
       ["declined","Recusados"],["confirmed","Fechados"]]:
      [["ongoing","Follow-up"],["suggestions","Sugestões"],["archive","Por validar"],
       ["declined","Recusados"],["confirmed","Fechados"]];
    for(const [v,label] of allowed){const o=el("option",label);o.value=v;move.append(o)}
    move.value=key;
    const moveButton=el("button","Mover","cc-neutral");moveButton.type="button";
    moveButton.onclick=()=>void reviewItem(item,move.value,"moved");
    row.append(move,moveButton);acts.append(row);
   }
   card.append(acts);
   // High-density cards: expose name, locality, status and human action.
   // Source details and explanatory paragraphs remain one click away.
   const meta=[...card.children].filter(x=>x.tagName==="SMALL"||
    x.classList?.contains("cc-board-action-label"));
   if(meta.length>2){
    const detail=el("details",undefined,"cc-board-card-meta");
    detail.append(el("summary","Ver contexto e origem"));
    for(const node of meta.slice(2))detail.append(node);
    card.insertBefore(detail,acts);
   }
  }
  return card;
 }
 async function reviewItem(item,lane,decision){
  const c=item.contact;
  if(!c||!item.source_key||saving)return;
  if(["confirmed","declined"].includes(lane)){
   // A public booking confirmation or rejection is a commercial decision.
   // The existing editor requires explicit evidence for a confirmed concert.
   emit("caravela-board-create-booking",{
    contact_name:c.name,contact_id:c.id,booking_category:c.kind,
    booking_year:"",season_hint:years.value,artist:item.artists?.length===1?item.artists[0]:"",
    subject:"Rever proposta "+years.value+" · "+c.name,
    next_step:"Validar decisão comercial e evidência antes de guardar",
    requested_stage:lane==="confirmed"?"confirmed":"declined"
   });return;
  }
  const source_type=item.archive?"action":"contact";
  const source_id=String(item.archive?.id||c.id);
  const year=years.value;
  const artistName=item.archive?String(item.archive.artist||""):"";
  const source_key=source_type+":"+source_id+"|"+year+"|"+artistName.toLowerCase();
  const bytes=new TextEncoder().encode("caravela-booking-review-v1:"+source_key);
  const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
  digest[6]=(digest[6]&15)|64;digest[8]=(digest[8]&63)|128;
  const raw=Array.from(digest.slice(0,16),v=>v.toString(16).padStart(2,"0")).join("");
  const id=[raw.slice(0,8),raw.slice(8,12),raw.slice(12,16),raw.slice(16,20),raw.slice(20,32)].join("-");
  const previous=allReviews.find(x=>x.source_key===source_key);
  if(previous?.lane===lane&&previous?.decision===decision){return}
  const record={id,source_key,source_type,source_id,contact_id:c.id,
   artist:artistName,year,lane,decision,
   notes:decision==="moved"?"Triagem alterada manualmente para "+lane:""};
  if(previous){record.id=previous.id;record.revision=previous.revision}
  saving=true;
  status.textContent="A guardar triagem validada, sem alterar o estado comercial…";
  try{
   const res=await window.CaravelaNativeTransport.request("booking_reviews",
    previous?"PATCH":"POST",record);
   const data=await res.json();
   if(!res.ok||!data.ok)throw Error(data.error||"Não foi possível guardar triagem");
   await load();
  }catch(e){status.textContent="Não foi possível guardar: "+e.message+" · recarrega e tenta novamente"}
  finally{saving=false}
 }
 function render(){
  const api=window.CaravelaBookingBoard;
  body.replaceChildren();publishedInfo.replaceChildren();radar.replaceChildren();
  for(const [key,button] of modeButtons)button.setAttribute("aria-pressed",String(key===mode));
  body.hidden=mode==="search";radar.hidden=mode!=="search";searchRow.hidden=mode==="search";publishedInfo.hidden=mode!=="confirmed";
  if(!loaded){
   status.textContent=failed||"A carregar o Booking e as fichas de contacto…";return
  }
  const year=Number(years.value);intro.querySelector("h2").textContent="Temporada "+year;
  publishedInfo.append(el("summary","Fontes de concertos consultadas"));
  publishedInfo.append(el("p",publicAgendaStatus,"cc-lead"));
  if(!api){status.textContent="A organização anual ainda não foi carregada.";return}
  let result;
  try{result=api.classify({bookings:allBookings,contacts:allContacts,actions:allActions,
     reviews:allReviews,published,year,today:today()})}
  catch(e){status.textContent="Não foi possível organizar as oportunidades: "+e.message;return}
  // Phase navigation shows a single relevant list, never eight parallel rails.
  const realStages=new Set(["contact_reported","sent_verified","reply_reported","negotiating","draft","research"]);
  const allGroups=[["festival","Festivais",result.festival],["venue","Salas",result.venue]];
  const other=[...result.other,...result.undated.map(record=>({record,artists:api.artists(record.artist),type:"booking",locality:"",past:false}))];
  const matchesType=kind=>typeFilter.value==="all"||typeFilter.value===kind;
  const eligible=x=>visible(x);
  const itemsIn=(group,keys)=>keys.flatMap(k=>(group[k]||[]).map(item=>({item,key:k})));
  const nativeActive=x=>x.item.record&&realStages.has(x.item.record.stage);
  const nativeOrder=(a,b)=>{
    const x=a.item.record,y=b.item.record;
    const urgency=r=>r.stage==="reply_reported"||r.stage==="negotiating"?0:r.stage==="draft"||r.stage==="research"?1:2;
    return (x.due_date||"9999").localeCompare(y.due_date||"9999")||urgency(x)-urgency(y)||x.contact_name.localeCompare(y.contact_name,"pt-PT");
  };
  let visibleTotal=0;
  function showRows(holder,label,entries,{fold=false}={}){
    const model=window.CaravelaWorkModel;
    const native=entries.filter(x=>x.item.record),others=entries.filter(x=>!x.item.record).map(x=>[x]);
    const grouped=model?model.groupBookings(native,x=>x.item.record):native.map(x=>[x]);
    const items=[...grouped,...others].filter(g=>artist.value==="both"&&g.length>1?g.some(x=>visible(x.item,true))&&new Set(g.flatMap(x=>x.item.artists||[])).size===2:g.some(x=>eligible(x.item)));
    visibleTotal+=items.length;
    if(!items.length)return;
    const section=el(fold?"details":"section",undefined,fold?"cc-board-secondary cc-phase-section":"cc-phase-section");
    section.append(el(fold?"summary":"h3",label+" · "+items.length));
    const rail=el("div",undefined,"cc-board-rail cc-board-focus-rail cc-phase-rows");
    section.append(rail);holder.append(section);
    let shown=0;
    const draw=()=>{
      if(shown)return;
      const key=items[0]?.[0]?.key;
      const cap=key==="confirmed"?12:6;
      const add=(count)=>{
        let pastHeading=rail.querySelector(".cc-board-past-heading");
        for(const group of items.slice(shown,shown+count)){
          const entry=group[0];if(entry.key==="confirmed"&&entry.item.past&&!pastHeading){pastHeading=el("p","Concertos já realizados","cc-board-past-heading");rail.append(pastHeading)}
          rail.append(group.length>1?groupedCard(group):rowCard(entry.item,entry.key));
        }
        shown=Math.min(items.length,shown+count);
        if(more){more.hidden=shown>=items.length;more.textContent="Ver mais ("+(items.length-shown)+")"}
      };
      const more=el("button","Ver mais","cc-neutral cc-phase-more");more.type="button";
      more.onclick=()=>{more.remove();add(12);rail.append(more)};
      add(cap);rail.append(more);
    };
    if(fold)section.addEventListener("toggle",()=>{if(section.open)draw()});
    else draw();
  }
  if(["ongoing","followup"].includes(mode)){
    // Native records are genuine work, including motoclubes and uncategorized
    // events. Historical leads remain separately available for verification.
    const model=window.CaravelaWorkModel,stamp=today();
    operationalByKey=new Map((model?.overview({booking:allBookings,work_items:allWorkItems},stamp).ongoing||[])
      .filter(x=>x.kind==="booking"&&x.record).map(x=>[model.bookingEventKey(x.record),x]));
    const allNative=[...allGroups.flatMap(([, ,g])=>itemsIn(g,Object.keys(g))),...other.map(item=>({item,key:"ongoing"}))];
    const byId=new Map(allNative.filter(x=>x.item.record).map(x=>[x.item.record.id,x.item]));
    const logistical=[];
    for(const [key,work] of operationalByKey){
      if((work.record.booking_year||work.record.event_date?.slice(0,4))!==String(year))continue;
      const records=work.records||[work.record];
      for(const r of records){
       if(["declined","closed","paused"].includes(r.stage)||!matchesType(["festival","venue"].includes(r.booking_category)?r.booking_category:"other"))continue;
       const item=byId.get(r.id)||{record:r,artists:api.artists(r.artist),type:r.booking_category,locality:"",past:false};
       logistical.push({item,key:"logistics"});
      }
    }
    const real=[];
    for(const [kind,label,group] of allGroups)if(matchesType(kind)){
      real.push(...itemsIn(group,Object.keys(group)).filter(nativeActive));
    }
    if(matchesType("other"))real.push(...other.filter(item=>item.record&&realStages.has(item.record.stage)).map(item=>({item,key:"ongoing"})));
    const distinct=[...new Map(real.map(x=>[x.item.record.id,x])).values()].filter(x=>!operationalByKey.has(model?.bookingEventKey(x.item.record))).sort(nativeOrder).map(x=>({...x,key:"ongoing"}));
    const due=x=>{const a=effective(x.item.record);return !a.finished&&!!a.due&&a.due<=stamp};
    const sent=x=>["contact_reported","sent_verified"].includes(x.item.record.stage);
    const negotiation=x=>["reply_reported","negotiating"].includes(x.item.record.stage);
    const groups=model?model.groupBookings(distinct,x=>x.item.record):distinct.map(x=>[x]);
    const follow=g=>g.some(x=>!effective(x.item.record).finished&&(sent(x)||effective(x.item.record).waiting||negotiation(x)&&due(x)));
    const urgent=g=>g.some(due);
    const scheduled=g=>g.some(x=>!effective(x.item.record).finished&&!!effective(x.item.record).due);
    const negotiating=g=>g.some(x=>negotiation(x)&&!effective(x.item.record).finished&&!effective(x.item.record).waiting);
    const negotiations=groups.filter(g=>negotiating(g)&&!follow(g));
    const followups=groups.filter(follow);
    if(mode==="ongoing"){showRows(body,"Logística e detalhes pendentes",logistical);showRows(body,"Negociações em curso",negotiations.flat());}
    if(mode==="followup"){
      showRows(body,"Contactos a acompanhar agora",followups.filter(urgent).flat());
      showRows(body,"Follow-up planeado",followups.filter(g=>!urgent(g)&&scheduled(g)).flat());
      showRows(body,"Contactos sem data de seguimento",followups.filter(g=>!scheduled(g)).flat());
      for(const [kind,label,group] of allGroups)if(matchesType(kind))showRows(body,label+" · histórico a rever",itemsIn(group,["ongoing"]).filter(x=>!x.item.record),{fold:true});
    }
  }
  if(mode==="contact"){
    showRows(body,"Sítios com propostas por preparar",allBookings.filter(r=>["draft","research"].includes(r.stage)&&(r.booking_year||r.event_date?.slice(0,4))===String(year)).map(record=>({item:{record,artists:api.artists(record.artist),type:record.booking_category,locality:"",past:false},key:"ongoing"})).filter(x=>matchesType(x.item.record.booking_category==="unknown"?"other":x.item.record.booking_category)));
    for(const [kind,label,group] of allGroups)if(matchesType(kind)){
      if(kind==="festival"){
        showRows(body,"Festivais · janela atual",itemsIn(group,["now"]));
        showRows(body,"Festivais · janela ultrapassada",itemsIn(group,["late"]),{fold:true});
        showRows(body,"Festivais · próximos períodos",itemsIn(group,["soon"]),{fold:true});
        showRows(body,"Festivais · datas de contacto por investigar",itemsIn(group,["planning"]),{fold:true});
      }else showRows(body,"Salas a avaliar",itemsIn(group,["suggestions"]).filter(x=>!x.item.record||x.item.record.stage==="draft"||x.item.record.stage==="research"));
    }
  }
  if(mode==="contact"){
    const promoterCandidates=result.promoter.filter(x=>{
      const c=x.contact;
      if(!c||c.contact_policy==="blocked"||c.source_suppressed||c.source_shared_email||c.canonical_id)return false;
      if(allActions.some(a=>(a.matched_entity_id===c.id||(c.emails||[]).some(e=>String(e).toLowerCase()===String(a.email||"").toLowerCase()))&&(a.no_outreach||a.contact_policy==="blocked")))return false;
      return !allBookings.some(r=>(r.contact_id===c.id||(c.emails||[]).some(e=>String(e).toLowerCase()===String(r.contact_email||"").toLowerCase()))&&(r.booking_year||r.event_date?.slice(0,4)||String(year))===String(year)&&!["research","draft"].includes(r.stage));
    });
    if(matchesType("other"))showRows(body,"Promotores a avaliar",promoterCandidates.map(item=>({item:{...item,artists:item.artists?.length?item.artists:["WILDCHAINS","Devil of a Woman"]},key:"suggestions"})),{fold:true});
  }
  if(mode==="confirmed"){
    const closed=[];
    for(const [kind,label,group] of allGroups)if(matchesType(kind))closed.push(...itemsIn(group,["confirmed"]));
    if(matchesType("other"))closed.push(...other.filter(x=>x.record?.stage==="confirmed").map(item=>({item,key:"confirmed"})));
    const date=x=>x.item.announcement?.date||x.item.record?.event_date||"";
    closed.sort((a,b)=>Number(!!a.item.past)-Number(!!b.item.past)||(a.item.past?date(b).localeCompare(date(a)):date(a).localeCompare(date(b))));
    showRows(body,"Concertos confirmados",closed.filter(x=>x.item.record?.stage==="confirmed"&&!x.item.past));
    showRows(body,"Anúncios públicos · condições por validar",closed.filter(x=>x.item.announcement&&!x.item.past));
    showRows(body,"Concertos já realizados",closed.filter(x=>x.item.past),{fold:true});
    showRows(body,"Outros estados por validar",closed.filter(x=>!x.item.announcement&&x.item.record?.stage!=="confirmed"&&!x.item.past),{fold:true});
  }
  if(mode==="planning"){
    for(const [kind,label,group] of allGroups)if(matchesType(kind)){
      for(const [key,title] of Object.entries(names[kind])){
        if(key==="confirmed"||key==="ongoing"||key==="now"||key==="late")continue;
        showRows(body,label+" · "+title,itemsIn(group,[key]),{fold:true});
      }
    }
    if(matchesType("other")){
      showRows(body,"Outros registos",other.filter(item=>!realStages.has(item.record?.stage)&&item.record?.stage!=="confirmed").map(item=>({item,key:"other"})),{fold:true});
    }
    const promoters=el("details",undefined,"cc-board-promoters cc-board-secondary");
    promoters.append(el("summary","Promotores · "+result.promoter.length+" contactos"));
    const promoterSearch=el("input");promoterSearch.type="search";
    promoterSearch.placeholder="Pesquisar promotores…";promoterSearch.setAttribute("aria-label","Pesquisar promotores");
    const promoterCount=el("p","","cc-lead"),promoterList=el("div",undefined,"cc-board-promoter-grid");
    const drawPromoters=()=>{
      const q=promoterSearch.value.trim().toLowerCase();
      const matches=result.promoter.filter(x=>!q||[x.contact.name,x.contact.city,x.contact.region,x.contact.country].join(" ").toLowerCase().includes(q));
      promoterCount.textContent=matches.length+" contactos"+(matches.length>40?" · refina a pesquisa para ver outros":"");
      promoterList.replaceChildren();
      for(const item of matches.slice(0,40)){
        const c=item.contact,card=el("article",undefined,"cc-board-item cc-board-candidate");
        if(window.CaravelaContactSelection)card.append(window.CaravelaContactSelection.checkbox(c));
        card.append(el("strong",c.name),el("small",item.locality||"Local por confirmar"));
        if(c.contact_policy==="blocked"||c.source_suppressed||c.source_shared_email)card.append(el("small","Contacto condicionado"));
        const open=el("button","Abrir ficha","cc-neutral");open.type="button";
        open.onclick=()=>emit("caravela-board-open-contact",{id:c.id});card.append(open);promoterList.append(card);
      }
    };
    promoterSearch.oninput=drawPromoters;promoters.addEventListener("toggle",()=>{if(promoters.open)drawPromoters()});
    promoters.append(promoterSearch,promoterCount,promoterList);body.append(promoters);
  }
  if(mode==="campaigns"){window.CaravelaCampaignUI?.render(body,{year,bookings:allBookings,contacts:allContacts,actions:allActions,archiveReady});status.textContent="Preparar, exportar e acompanhar campanhas; não envia emails.";return}
  if(mode==="search"){renderExternalRadar(year);void checkRadarConnection();status.textContent="";return}
  if(!visibleTotal){
    body.prepend(el("p",mode==="ongoing"?"Sem propostas ou negociações registadas neste filtro.": "Sem registos nesta fase e neste filtro.","cc-phase-empty"));
  }
  status.textContent=visibleTotal+" registo"+(visibleTotal===1?"":"s")+" nesta fase";
 }
 function renderExternalRadar(year){
  radar.replaceChildren();
  const h=el("h3","Radar externo de festivais · "+year);
  const subtitle=el("p","Pesquisa de festivais que não constam do arquivo nem dos contactos operacionais. "+
   "A edição, as condições, a programação e a possibilidade de propor uma banda exigem confirmação.","cc-lead");
  radar.append(h,subtitle);
  const tools=el("div",undefined,"cc-booking-radar-tools");
  const choose=el("select");choose.setAttribute("aria-label","Artista para descoberta externa");
  for(const [v,n] of [["WILDCHAINS","WILDCHAINS"],["Devil of a Woman","Devil of a Woman"]]){
   const option=el("option",n);option.value=v;choose.append(option);
  }
  choose.value=radarArtist;
  const location=el("select");location.setAttribute("aria-label","Território da pesquisa");
  for(const [v,n] of [["PT","Portugal"],["ES","Espanha"],["FR","França"]]){
   const option=el("option",n);option.value=v;location.append(option);
  }
  location.value=radarTerritory;
  const run=el("button",searching?"A pesquisar…":"Pesquisar festivais novos","cc-primary");
  run.type="button";run.disabled=searching;
  const feedback=el("p",remoteSearchStatus,"cc-lead");
  const runSearch=async()=>{
   if(searching)return;
   const api=window.CaravelaFestivalSearch;
   if(!api){remoteSearchStatus="Pesquisa externa indisponível. Verificar serviço de pesquisa no Preview.";renderExternalRadar(year);return}
   searching=true;remoteSearchStatus="A pesquisar fontes externas…";renderExternalRadar(year);
   try{
    const response=await api.search(year,radarArtist,radarTerritory);
    const result=await response.json();
    if(!response.ok||!result.ok){
     const message=result.error==="search_provider_not_configured"?
      "Pesquisa ao vivo ainda não configurada. É necessária uma chave de API de pesquisa no Cloudflare Preview.":
      "A pesquisa externa falhou ("+(result.error||response.status)+").";
     throw Error(message);
    }
    externalResults=result.items||[];
    externalKey=year+"|"+radarArtist+"|"+radarTerritory;
    remoteSearchStatus=externalResults.length+" resultados externos, sujeitos a verificação. "+
     "Consulta sempre a fonte antes de guardar um festival.";
   }catch(e){
    externalResults=[];externalKey="";
    remoteSearchStatus=e.message||"Não foi possível pesquisar.";
   }finally{searching=false;renderExternalRadar(year)}
  };
  run.onclick=()=>void runSearch();
  choose.onchange=()=>{radarArtist=choose.value;remoteSearchStatus="Pesquisa deste artista ainda não executada.";renderExternalRadar(year)};
  location.onchange=()=>{radarTerritory=location.value;remoteSearchStatus="Pesquisa deste território ainda não executada.";renderExternalRadar(year)};
  const config=el("p",remoteEnabled===false?
   "Pesquisa ao vivo por ativar: configurar CONTROL_BRAVE_SEARCH_API_KEY como Secret no Cloudflare Preview. Sem chave, apenas as fontes já verificadas aparecem.":
   remoteEnabled===true?"Pesquisa externa configurada · 3 consultas por pesquisa, com revisão humana.":
   "A verificar a ligação de pesquisa externa…","cc-lead cc-radar-config");
  tools.append(el("label","Artista"),choose,el("label","Território"),location,run);
  radar.append(tools,config,feedback);
  const engine=window.CaravelaBookingRadar;
  if(!engine){radar.append(el("p","Radar indisponível.","cc-lead"));return}
  const discovery=engine.discover({contacts:allContacts,actions:allActions,bookings:allBookings,
   external:externalKey===year+"|"+radarArtist+"|"+radarTerritory?externalResults:[],year,artist:radarArtist});
  const groups=el("div",undefined,"cc-booking-radar-results");
  for(const [label,items] of [
   ["Festivais externos com edição identificada",discovery.curated||[]],
   ["Novas pistas de pesquisa · identificação por confirmar",discovery.leads||[]]
  ]){
   const panel=el("details",undefined,"cc-booking-radar-section");panel.open=true;
   panel.append(el("summary",label+" · "+items.length));
   const cards=el("div",undefined,"cc-booking-radar-grid");
   for(const candidate of items){
    const card=el("article",undefined,"cc-booking-radar-card");
    card.append(el("strong",candidate.name),
     el("small",candidate.city||candidate.source||"Festival por verificar"),
     el("p",candidate.basis),el("small",candidate.status==="application_closed"?
       "Candidaturas encerradas para esta edição":"Não há vaga nem proposta confirmada"));
    const actions=el("div",undefined,"cc-booking-radar-card-actions");
    if(/^https:\/\//.test(candidate.page||"")){
     const link=el("a","Consultar fonte");link.href=candidate.page;
     link.target="_blank";link.rel="noopener noreferrer";actions.append(link);
    }
    const create=el("button","Rever e criar contacto","cc-neutral");
    create.type="button";
    create.title="Abre uma ficha por confirmar; nada será guardado antes de validação humana.";
    create.onclick=()=>emit("caravela-board-research-contact",{
     name:candidate.name,source_url:candidate.page||"",
     source_kind:candidate.status==="unverified_lead"?"Página encontrada em pesquisa":"Edição identificada",
     artist:radarArtist,territory:radarTerritory
    });
    actions.append(create);
    card.append(actions);cards.append(card);
   }
   if(!items.length)cards.append(el("p",label.startsWith("Novas")?
     "Executa a pesquisa para procurar novas fontes; a pesquisa não está automaticamente ativa.":
     "Nenhum festival externo pré-verificado ficou fora da base para esta banda e ano.","cc-lead"));
   panel.append(cards);groups.append(panel);
  }
  radar.append(groups);
 }
 async function checkRadarConnection(){
  if(remoteStatusChecked)return;
  remoteStatusChecked=true;
  try{
   const transport=window.CaravelaFestivalSearch;
   if(!transport)throw Error("provider_transport_missing");
   const response=await transport.status(),body=await response.json();
   remoteEnabled=response.ok&&body.ok?!!body.configured:false;
  }catch(error){remoteEnabled=false}
  if(loaded&&mode==="search")renderExternalRadar(Number(years.value));
 }
 async function load(){
  const t=window.CaravelaNativeTransport;if(!t){failed="Inicia sessão para consultar o Booking.";render();return}
  if(busy)return;busy=true;status.textContent="A sincronizar dados operacionais…";
  try{
   const [b,c,a,v,agenda,w]=await Promise.all([
    t.request("booking","GET"),t.request("contacts","GET"),t.request("archive","GET"),
    t.request("booking_reviews","GET"),
    fetch("/assets/data/agenda.json",{cache:"no-store"}).catch(()=>null),
    t.request("work_items","GET").catch(()=>null)
   ]);
   if(!b.ok||!c.ok||!v.ok)throw Error("Sem acesso aos registos operacionais.");
   const [bookings,contacts]=await Promise.all([b.json(),c.json()]);
   let archive=[],archiveActions=[];archiveReady=false;
   if(a.ok){const data=await a.json();archive=data.contacts||[];archiveActions=data.actions||[];archiveReady=data.ok===true&&data.active===true}
   const byId=new Map(archive.map(x=>[x.id,{...x,contact_policy:"review",source_suppressed:!!(x.suppressed||x.control_blocked||x.control_blocked_possible),
    source_shared_email:!!(x.shared_email||x.review_required),contact_window_target:"unknown"}]));
   for(const row of contacts.records||[])byId.set(row.id,{...byId.get(row.id),...row});
   allBookings=bookings.records||[];allContacts=[...byId.values()];allActions=archiveActions;
   const reviews=await v.json();allReviews=reviews.records||[];
   workLoaded=false;allWorkItems=[];if(w?.ok){const tasks=await w.json();workLoaded=tasks.ok===true;allWorkItems=tasks.records||[]}
   if(agenda?.ok){
    const data=await agenda.json();
    if(!Array.isArray(data.events))throw Error("agenda_publica_invalida");
    published=data.events;
    const yearsFound=[...new Set(published.map(x=>x.date?.slice(0,4)).filter(Boolean))].sort();
    publicAgendaStatus="Foram lidos "+published.length+" anúncios do website Caravela"+
      (data.updated?" (agenda atualizada em "+data.updated+")":"")+
      ". Anos disponíveis: "+(yearsFound.join(", ")||"nenhum")+
      ". Isto não confirma o cachet, a faturação ou a existência de outros concertos.";
   }else{
    published=[];
    publicAgendaStatus="Não foi possível ler a agenda pública"+
      (agenda?" (HTTP "+agenda.status+")":" (erro de rede)")+
      ". Os concertos já registados no Booking continuam visíveis.";
   }
   loaded=true;failed="";render();
   if(mode==="search")void checkRadarConnection();
  }catch(e){failed="Não foi possível carregar. "+e.message;render()}
  finally{busy=false}
 }
 years.onchange=render;artist.onchange=render;typeFilter.onchange=render;query.oninput=render;refresh.onclick=()=>void load();
 create.onclick=()=>emit("caravela-board-create-booking",{booking_year:years.value});
 window.addEventListener("caravela-booking-phase",e=>{
  const phase=e.detail?.phase==="waiting"?"followup":e.detail?.phase;
  if(!modeButtons.has(phase))return;
  mode=phase;query.value="";typeFilter.value="all";render();
 });
 window.addEventListener("caravela-control-view-opened",e=>{if(e.detail?.view==="booking")void load()});
 window.addEventListener("caravela-control-token-ready",()=>{if(!view.hidden)void load()});
 window.addEventListener("caravela-control-authenticated",()=>{if(!view.hidden)void load()});
 for(const ev of ["caravela-control-booking-updated","caravela-control-contacts-updated","caravela-control-contact-action","caravela-control-work-updated","caravela-control-manual-refresh"])window.addEventListener(ev,()=>{if(!view.hidden)void load();else loaded=false});
 window.addEventListener("caravela-control-signed-out",()=>{allBookings=[];allContacts=[];allActions=[];allReviews=[];allWorkItems=[];workLoaded=false;published=[];archiveReady=false;loaded=false;render()});
})();

