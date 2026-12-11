/* Essential daily dashboard: actionable and evidence-aware; old queues stay accessible.
 * No automatic sending, state changes or inferred deadlines. */
(()=>{"use strict";
 const view=document.getElementById("cc-view-dashboard");
 if(!view)return;
 const mk=(tag,t,cls)=>{const x=document.createElement(tag);if(t!==undefined)x.textContent=String(t);if(cls)x.className=cls;return x};
 const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Lisbon",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const panel=mk("section",undefined,"cc-essential-home");
 const columns=mk("div",undefined,"cc-essential-grid cc-daily-list");
 const heading=mk("h2","A fazer");
 const emptyToday=mk("p","A consultar prioridades…","cc-daily-empty");
 emptyToday.setAttribute("role","status");
 const later=mk("details",undefined,"cc-daily-later");
 const laterLabel=mk("summary","Acompanhar e planear");
 const laterList=mk("div",undefined,"cc-daily-list");
 later.append(laterLabel,laterList);
 panel.append(heading,columns,emptyToday,later);
 let presses=[];
 function linkTo(viewId,title,section=""){const b=mk("button",title,"cc-neutral");b.type="button";
  b.onclick=()=>{window.CaravelaControlApp?.openView(viewId);
   if(viewId==="booking")window.dispatchEvent(
     new CustomEvent("caravela-booking-phase",{detail:{phase:section||"ongoing"}}));
   if(viewId==="press"&&section)window.dispatchEvent(
     new CustomEvent("caravela-press-focus-region",{detail:{key:section}}));
  };return b}
 const slots={};
 for(const [id,title,viewId,button] of [
  ["follow","Booking · próximas ações","booking","Ver Booking"],
  ["calendar","Agenda · próximos 7 dias","agenda","Ver agenda"],
  ["finance","Pagamentos pendentes","finance","Ver finanças"],
  ["opps","Candidaturas abertas","opportunities","Ver candidaturas"],
  ["press","Imprensa a preparar","press","Ver imprensa"],
  ["waiting","À espera de resposta","booking","Ver Booking"],
  ["now","A contactar","booking","Ver contactos"],
  ["network","Rede estratégica","other-contacts","Ver rede"]
 ]){
  const card=mk("section",undefined,"cc-essential-card");
  const heading=mk("div",undefined,"cc-essential-card-head");
  heading.append(mk("h3",title),linkTo(viewId,button,id==="now"?"contact":""));
  const count=mk("span","","cc-essential-count"),list=mk("div",undefined,"cc-essential-items");
  card.dataset.taskGroup=id;
  card.hidden=true;
  card.append(heading,count,list);
  (["follow","calendar","finance","opps","press"].includes(id)?columns:laterList).append(card);
  slots[id]={count,list,card,size:0};
 }
 view.querySelector(".cc-panel-head")?.after(panel);
 // Incoming Zoho messages are genuine fresh signals and must not be hidden
 // behind the archive. Preserve the existing queue component and callbacks.
 const zohoQueue=view.querySelector(".cc-review-tasks-home");
 if(zohoQueue)columns.prepend(zohoQueue);
 const technical=zohoQueue?.querySelector(".cc-zoho-health-drawer");
 if(technical)document.getElementById("cc-view-sources")?.append(technical);
 const archiveDrawer=mk("details",undefined,"cc-home-everything");
 archiveDrawer.append(mk("summary","Histórico e ferramentas de revisão"));
 // Existing modules are rearranged after scripts have initialised; their
 // asynchronous status updates continue to target the very same DOM nodes.
 for(const selector of [".cc-native-dashboard",".cc-dashboard-attention"]){
  const node=view.querySelector(selector);if(node)archiveDrawer.append(node);
 }
 panel.after(archiveDrawer);
 const statusLine=mk("p","","cc-daily-status");statusLine.setAttribute("role","status");panel.append(statusLine);
 function updateSummary(){
  const primary=["follow","calendar","finance","opps","press"];
  const actionable=primary.reduce((sum,key)=>sum+slots[key].size,0);
  emptyToday.hidden=actionable>0;
  emptyToday.textContent="Sem outras tarefas registadas nestas áreas para já.";
  const upcoming=["waiting","now","network"].reduce((sum,key)=>sum+slots[key].size,0);
  laterLabel.textContent="Acompanhar e planear"+(upcoming?" · "+upcoming:"");
 }
 function item(label,note,viewId,targets=null,record=null,phase=""){
  const card=mk("div",undefined,"cc-essential-item");
  card.append(mk("strong",label),mk("small",note));
  if(Array.isArray(targets)&&targets.length){
   const links=mk("div",undefined,"cc-home-press-links");
   for(const area of targets)links.append(linkTo(viewId,area.label,area.key));
   card.append(links);
  }else if(record?.id&&viewId==="booking"){
   const open=mk("button","Abrir negociação","cc-neutral");open.type="button";open.onclick=()=>window.dispatchEvent(new CustomEvent("caravela-board-open-booking",{detail:{record}}));card.append(open);
  }else card.append(linkTo(viewId,"Ver detalhes",phase));
  return card;
 }
 function fill(id,values,empty){const slot=slots[id];slot.list.replaceChildren();slot.count.textContent=values.length?String(values.length):"";
  slot.size=values.length;
  slot.card.hidden=values.length===0;
  const max=2;
  for(const v of values.slice(0,max))slot.list.append(item(v[0],v[1],v[2],v[3],v[4],id==="now"?"contact":""));
  if(values.length>max){
   const more=linkTo(id==="follow"||id==="waiting"||id==="now"?"booking":id==="press"?"press":id==="finance"?"finance":id==="calendar"?"agenda":id==="network"?"other-contacts":"opportunities",
    "Ver todos ("+(values.length-max)+" restantes)",id==="now"?"contact":"");
   more.classList.add("cc-essential-more");slot.list.append(more);
  }
  if(!values.length)slot.list.append(mk("p",empty,"cc-lead"));
  updateSummary();
 }
 function pressSection(){
  const items=[];
  for(const suggestion of presses?.suggestions||[]){
   const targets=(suggestion.targets||[]).filter(x=>!x.unavailable);
   items.push([suggestion.title+" · "+suggestion.artist,
    "Secções de imprensa: "+(targets.map(x=>x.label).join(" + ")||"Distrito por confirmar")+
    (suggestion.city?" · "+suggestion.city:""),
    "press",targets]);
  }
  for(const campaign of presses?.campaigns||[]){
   if(campaign.kind==="release")items.push([campaign.title+" · "+campaign.artist,
    "Lançamento "+campaign.event_date+" · "+campaign.next_step,"press"]);
  }
  // The first two are actionable upcoming gigs; the rest remain in Imprensa.
  fill("press",items,"Sem ações de imprensa registadas para já.");
 }
 async function load(){
  const drawer=view.querySelector(".cc-work-details");if(drawer&&!drawer.open)return;
  const t=window.CaravelaNativeTransport;if(!t)return;
  statusLine.textContent="A consultar prioridades…";
  emptyToday.hidden=true;
  const unavailable=[];
  try{
   const [book,contacts,archive,opps,finance,agenda]=await Promise.all([
    t.request("booking"),t.request("contacts"),t.request("archive"),t.request("opportunities"),t.request("finance").catch(()=>null),t.request("agenda").catch(()=>null)
   ]);
   if(!book.ok||!contacts.ok||!opps.ok)throw Error("Dados operacionais indisponíveis");
   const [b,c,o]=await Promise.all([book.json(),contacts.json(),opps.json()]);
   const arc=archive.ok?await archive.json():{contacts:[],actions:[]};
   const live=b.records||[],merged=new Map((arc.contacts||[]).map(x=>[x.id,{
    ...x,contact_policy:"review",source_shared_email:!!x.shared_email,
    source_suppressed:!!(x.suppressed||x.control_blocked||x.control_blocked_possible),
    contact_window_target:"unknown"
   }]));
   for(const c0 of c.records||[])merged.set(c0.id,{...merged.get(c0.id),...c0});
   const contactsAll=[...merged.values()],stamp=today();
   const follow=live.filter(x=>["sent_verified","contact_reported","reply_reported","negotiating"].includes(x.stage))
     .filter(x=>(x.due_date&&x.due_date<=stamp)||(!x.due_date&&["reply_reported","negotiating"].includes(x.stage)))
     .sort((a,b)=>(a.due_date||"9999").localeCompare(b.due_date||"9999"))
     .map(x=>[x.contact_name+" · "+x.artist,
      (x.due_date?"Rever "+x.due_date:"Prazo por definir")+" · "+(x.next_step||"Verificar resposta"),"booking",null,x]);
   fill("follow",follow,"Sem follow-ups com prazo vencido ou para hoje.");
   const waiting=live.filter(x=>["sent_verified","contact_reported"].includes(x.stage)&&(!x.due_date||x.due_date>stamp))
     .sort((a,b)=>(a.due_date||"9999").localeCompare(b.due_date||"9999"))
     .map(x=>[x.contact_name+" · "+x.artist,(x.stage==="contact_reported"?"Envio por validar · ":"")+(x.due_date?"Rever "+x.due_date:"Sem prazo definido")+" · "+(x.next_step||"Aguardar"),"booking",null,x]);
   fill("waiting",waiting,"Nenhuma proposta enviada ou reportada à espera de resposta.");
   if(finance?.ok){
    const money=await finance.json();
    const due=(money.records||[]).filter(x=>x.status==="due"&&(!x.due_date||x.due_date<=stamp))
      .sort((a,b)=>(a.due_date||"9999").localeCompare(b.due_date||"9999"))
      .map(x=>[x.title,(x.type==="income"?"A receber ":"A pagar ")+new Intl.NumberFormat("pt-PT",{style:"currency",currency:"EUR"}).format(x.amount)+(x.due_date?" · "+x.due_date:" · sem prazo"),"finance"]);
    fill("finance",due,"Sem movimentos a receber ou pagar com prazo vencido ou por definir.");
   }else {fill("finance",[],"Não foi possível consultar os movimentos financeiros.");unavailable.push("Finanças")}
   if(agenda?.ok){
    const cal=await agenda.json();
    const horizon=new Date(stamp+"T00:00:00Z");horizon.setUTCDate(horizon.getUTCDate()+7);
    const until=horizon.toISOString().slice(0,10);
    const upcoming=(cal.records||[]).filter(x=>x.status==="planned"&&x.kind!=="unavailable"&&x.start_date<=until&&(x.kind==="deadline"||x.end_date>=stamp))
      .sort((a,b)=>a.start_date.localeCompare(b.start_date))
      .map(x=>[x.title+" · "+x.artist,x.start_date+(x.notes?" · "+x.notes.split("Gmail:")[0].slice(0,160):""),"agenda"]);
    fill("calendar",upcoming,"Sem compromissos próximos ou revisões vencidas registados.");
   }else {fill("calendar",[],"Agenda indisponível.");unavailable.push("Agenda")}
   const partners=(c.records||[]).filter(x=>x.network_priority==="high"&&["artist_exchange","international_agency","strategic_partner"].includes(x.network_role))
    .sort((a,b)=>String(a.name).localeCompare(String(b.name),"pt-PT"))
    .map(x=>[x.name,x.next_step||x.network_goal||"Acompanhar oportunidade","other-contacts"]);
   fill("network",partners,"Sem parceiros de prioridade alta classificados.");
   const board=window.CaravelaBookingBoard?.classify({
    bookings:live,contacts:contactsAll,actions:arc.actions||[],year:Number(stamp.slice(0,4))+(stamp.slice(5,7)>="10"?1:0),today:stamp
   });
   const ready=[...(board?.festival?.late||[]),...(board?.festival?.now||[])];
   fill("now",ready.map(x=>[(x.contact?.name||x.record?.contact_name)+" · "+(x.artists?.join(" + ")||"Banda a escolher"),
     x.window?.from?"Janela: "+x.window.from+"–"+x.window.to:"Contacto por rever","booking"]),
     "Nenhuma janela de abordagem validada para hoje. Consultar o planeamento em Booking.");
   const opened=(o.records||[]).filter(x=>window.CaravelaOpportunityCheck?.open(x,stamp))
     .sort((a,b)=>a.deadline.localeCompare(b.deadline));
   fill("opps",opened.map(x=>[x.title,x.provider+" · prazo "+x.deadline+" · abertura verificada "+x.open_verified_on,"opportunities"]),
     "Sem candidaturas oficialmente abertas e confirmadas recentemente no Radar.");
   pressSection();
   if(!archive.ok)unavailable.push("Histórico");
   statusLine.textContent=unavailable.length?"Informação por consultar: "+unavailable.join(", ")+".":"";
   if(unavailable.length)emptyToday.hidden=true;
  }catch(e){statusLine.textContent="Não foi possível consultar todas as prioridades. Os dados guardados permanecem nas respetivas áreas.";emptyToday.hidden=true}
 }
 window.addEventListener("caravela-control-press-context",e=>{presses=e.detail||[];pressSection()});
 for(const ev of ["caravela-control-token-ready","caravela-control-authenticated","caravela-control-booking-updated","caravela-control-contacts-updated","caravela-control-agenda-updated","caravela-control-bridge-updated"])
  window.addEventListener(ev,()=>{if(!view.hidden)void load()});
 window.addEventListener("caravela-control-view-opened",e=>{if(e.detail?.view==="dashboard")void load()});
 window.addEventListener("caravela-legacy-home-open",()=>void load());
 window.addEventListener("caravela-control-signed-out",()=>{for(const id of Object.keys(slots))fill(id,[],"Inicia sessão");emptyToday.hidden=true;statusLine.textContent="Sessão terminada"});
})();
