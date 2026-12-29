/* Mobile-first daily workspace. Shared tasks are version-bound and audited. */
(()=>{
"use strict";
const $=id=>document.getElementById(id),root=$("cc-view-dashboard"),app=$("control-app"),model=window.CaravelaWorkModel;
if(!root||!app||!model)return;
const mk=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n};
const button=(text,fn,cls="cc-neutral")=>{const b=mk("button",text,cls);b.type="button";b.onclick=fn;return b};
const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Lisbon",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const labels={booking:"Booking",agenda:"Agenda",finance:"Finanças",press_plans:"Imprensa",opportunities:"Oportunidades",contacts:"Rede",partnerships:"Parcerias",work_items:"Tarefa",campaigns:"Campanha de booking",mail:"Email"};
const views={booking:"booking",agenda:"agenda",finance:"finance",press_plans:"press",opportunities:"opportunities",contacts:"other-contacts",partnerships:"partnerships",campaigns:"booking",mail:"contacts"};
const states={action:"A fazer",decision:"A decidir",waiting:"A aguardar",upcoming:"Planeado",done:"Concluído",cancelled:"Cancelado"};
const workspace=mk("section",undefined,"cc-workspace-today"),bar=mk("div",undefined,"cc-work-top"),title=mk("div");
const refreshButton=button("Atualizar dados",()=>void manualRefresh(),"cc-neutral");
const topActions=mk("div",undefined,"cc-work-row-actions");
topActions.append(refreshButton);title.append(mk("h2","Trabalho da agência"),mk("p","O que precisa de atenção e os próximos compromissos.","cc-lead"));
bar.append(title,topActions);
const counts=mk("div",undefined,"cc-overview-areas"),list=mk("div",undefined,"cc-work-list"),notice=mk("p","A consultar os registos…","cc-work-notice"),calendar=mk("section",undefined,"cc-overview-calendar");
notice.setAttribute("role","status");const health=mk("p","Sincronizações por verificar","cc-work-sync-status");health.setAttribute("role","status");
const follow=mk("section",undefined,"cc-overview-follow");
const waitingPanel=mk("section",undefined,"cc-overview-waiting");
const changesPanel=mk("section",undefined,"cc-overview-changes");
const summaries=mk("details",undefined,"cc-work-details");summaries.append(mk("summary","Resumo e indicadores"),counts);
const shortcuts=mk("div",undefined,"cc-work-row-actions cc-daily-shortcuts");
shortcuts.append(button("Open calls",()=>window.CaravelaControlApp?.openView("opportunities")),button("Sítios a contactar",()=>{window.CaravelaControlApp?.openView("booking");window.dispatchEvent(new CustomEvent("caravela-booking-phase",{detail:{phase:"contact"}}))}));
const columns=mk("div",undefined,"cc-home-columns"),primary=mk("div",undefined,"cc-home-primary"),secondary=mk("aside",undefined,"cc-home-secondary");
primary.append(list,waitingPanel,follow);secondary.append(calendar,changesPanel);columns.append(primary,secondary);
workspace.append(bar,health,shortcuts,notice,columns,summaries);
root.querySelector(".cc-panel-head")?.after(workspace);
const details=mk("details",undefined,"cc-work-details");details.append(mk("summary","Histórico e planeamento detalhado"));
details.addEventListener("toggle",()=>{if(details.open)window.dispatchEvent(new Event("caravela-legacy-home-open"))});
for(const child of [...root.children])if(child!==workspace&&!child.matches(".cc-panel-head"))details.append(child);
root.append(details);
const modal=mk("dialog",undefined,"cc-work-dialog");app.append(modal);
let data={},mail={},unavailable=[],loading=false,dirty=false,epoch=0,editorBusy=false,loaded=false,lastLoaded=0,refreshing=false;
let expanded=false,showHistory=false,filter="focus",artistFilter="all",query="",recentChanges=[],compared=false;
function matchesArtist(row){const s=String(row.artist||"").toLowerCase();if(artistFilter==="all")return true;if(artistFilter==="agency")return !s||s==="caravela amarela";if(artistFilter==="other")return !!s&&!/wildchains|devil of a woman|ambos|caravela amarela/.test(s);return s==="ambos"||s.includes(artistFilter)}
let syncEpoch=0;
const refreshResult=mk("p","","cc-work-notice");refreshResult.setAttribute("role","status");health.after(refreshResult);
async function manualRefresh(){
 if(refreshing||!window.CaravelaControlSession?.authenticated)return;
 const gen=epoch;refreshing=true;refreshButton.disabled=true;refreshResult.textContent="A verificar email e novos registos…";
 try{
  const d=await window.CaravelaControlRead.refresh();
  if(gen!==epoch)return;
  if(!d.ok)throw Error();
  if(d.throttled)refreshResult.textContent="Já foi pedida uma atualização há menos de dois minutos. A consultar os dados existentes.";
  else{
   const a=d.zoho,b=d.sheets;
   const desc=(r,label)=>label+": "+(r?.status==="complete"?r.new_records+" novos registos":r?.status==="running"?"sincronização em curso":r?.status==="throttled"?"pedido recente; aguardar":"falhou");
   refreshResult.textContent=desc(a,"Correspondência")+" · "+desc(b,"Registos")+(d.partial?" · Alguns dados não puderam ser atualizados.":" · Verificação concluída.")+(b?.pending?" Ainda há alterações em processamento.":"");
  }
  window.CaravelaControlRead.invalidate();lastLoaded=0;
  await load(true);window.dispatchEvent(new Event("caravela-control-manual-refresh"));
 }catch{if(gen===epoch)refreshResult.textContent="Não foi possível concluir a verificação. Os dados anteriores permanecem guardados; tenta novamente mais tarde."}
 finally{refreshing=false;refreshButton.disabled=false}
}
function fmtTime(ms){return new Date(ms).toLocaleString("pt-PT",{dateStyle:"short",timeStyle:"short",timeZone:"Europe/Lisbon"})}
async function refreshHealth(){
 if(!window.CaravelaControlSession?.authenticated||root.hidden)return;
 const gen=++syncEpoch;
 try{const res=await window.CaravelaControlRead.request("ops/overview"),d=await res.json();if(gen!==syncEpoch)return;if(!res.ok||!d.ok)throw Error();
 const sync=d.sync||[],zoho=sync.find(s=>s.provider==="zoho"),sheets=sync.find(s=>s.provider==="sheets"),b=d.bridge?.summary;
 const healthy=zoho?.freshness==="recent"&&sheets?.freshness==="recent"&&!!b;
 health.dataset.state=healthy&&!b.pending&&!b.review&&!b.conflicts?"ok":"attention";
 const times=[zoho?.last_success_ms,sheets?.last_success_ms].filter(Number.isFinite);
 health.textContent=healthy&&times.length===2?"Dados verificados às "+new Date(Math.min(...times)).toLocaleTimeString("pt-PT",{hour:"2-digit",minute:"2-digit",timeZone:"Europe/Lisbon"})+(b.pending?" · Há alterações em processamento.":""):"Alguns dados podem estar desatualizados. Atualiza os dados quando precisares.";
 health.title="Correspondência: "+(zoho?.last_success_ms?fmtTime(zoho.last_success_ms):"por confirmar")+" · Registos: "+(sheets?.last_success_ms?fmtTime(sheets.last_success_ms):"por confirmar");
 }catch{if(gen===syncEpoch){health.dataset.state="attention";health.textContent="Não foi possível verificar a atualização dos dados."}}
}
function openSource(r){
 const ref=r.source_ref||"",kind=ref.split(":")[0]||r.kind;
 if(kind==="gmail"){if(/^https:\/\/mail\.google\.com\//.test(r.evidence_reference||""))window.open(r.evidence_reference,"_blank","noopener,noreferrer");return}
 if(kind==="mail"){window.CaravelaControlApp?.openView("contacts");window.dispatchEvent(new CustomEvent("caravela-mail-focus",{detail:{id:ref.split(":")[1],scope:r.source_current_status==="pending"?"assigned":"active"}}));return}
 if(views[kind])window.CaravelaControlApp?.openView(views[kind]);
 if(kind==="campaigns")window.dispatchEvent(new CustomEvent("caravela-booking-phase",{detail:{phase:"campaigns"}}));
 if(kind==="booking"&&r.record?.id)window.dispatchEvent(new CustomEvent("caravela-board-open-booking",{detail:{record:r.record}}));
}
function proposalList(r){
 const box=mk("div",undefined,"cc-proposal-list");
 for(const p of model.proposalChecks(r.records||[r.record]))box.append(mk("p",(p.sent?"✓ ":"○ ")+p.label+" · "+p.summary));
 return box;
}
function taskActions(r){
 const controls=mk("div",undefined,"cc-work-row-actions cc-task-actions");
 if(r.bucket!=="done"){
  if(r.members?.length>1)controls.append(button(r.bucket==="waiting"?"Reagendar follow-up":"Passar para follow-up",()=>edit(r,"waiting")));
  else {const target=r.members?.[0]||r;controls.append(button("Concluir",()=>edit(target,"done"),"cc-task-complete"),button(r.bucket==="waiting"?"Reagendar follow-up":"Passar para follow-up",()=>edit(target,"waiting")),button("Cancelar",()=>edit(target,"cancelled"),"cc-task-cancel"))}
 }
 controls.append(button("Info",()=>info(r)));
 return controls;
}
function info(r){
 if(r.members?.length>1){
  modal.replaceChildren();const body=mk("div",undefined,"cc-work-form");body.append(mk("h2",r.title),proposalList(r));
  for(const member of r.members){const panel=mk("section",undefined,"cc-work-row");panel.append(mk("strong",member.record.artist),mk("p",member.record.subject),mk("p",member.next_step),mk("small",member.due_date?"Rever em "+member.due_date:"Sem data"),taskActions(member));body.append(panel)}
  body.append(button("Fechar",()=>modal.close()));modal.append(body);if(!modal.open)modal.showModal();return;
 }
 if(r.members?.length===1)r=r.members[0];
 if(window.CaravelaFriendly){const original=r.record||r.overlay||r;const k=r.record?r.kind:"work_items";window.CaravelaFriendly.open(k,original,{title:r.title,next:r.next_step,context:r.notes||"",edit:()=>edit(r),source:()=>openSource(r)});return}
 modal.replaceChildren();const body=mk("div",undefined,"cc-work-form");body.append(mk("h2",r.title),mk("p",r.artist||"Agência"),mk("p",r.next_step),mk("p","Estado: "+(states[r.status]||r.status)+(r.due_date?" · Rever em "+r.due_date:"")));
 if(r.notes)body.append(mk("p",r.notes));
 const b=r.record;
 if(b){
  for(const [label,value] of [["Data do evento",b.event_date],["Fim da janela",b.event_end_date],["Condições",b.conditions],["Email",b.contact_email],["Notas da ficha",b.notes]])if(value)body.append(mk("p",label+": "+value));
 }
 if(/^https:\/\/mail\.google\.com\//.test(r.evidence_reference||"")){const link=mk("a","Abrir email original");link.href=r.evidence_reference;link.target="_blank";link.rel="noopener noreferrer";body.append(link)}
 const actions=mk("div",undefined,"cc-work-row-actions");
 if(r.source_ref||views[r.kind])actions.append(button("Abrir registo original",()=>{modal.close();openSource(r)}));
 actions.append(button("Editar detalhes",()=>{modal.close();edit(r)}),button("Fechar",()=>modal.close()));body.append(actions);modal.append(body);if(!modal.open)modal.showModal();
}
function render(){
 counts.replaceChildren();calendar.replaceChildren();list.replaceChildren();follow.replaceChildren();waitingPanel.replaceChildren();changesPanel.replaceChildren();
 if(!loaded)return;
 const overview=model.overview(data,today(),mail,unavailable);
 counts.append(mk("h3","Resumo da agência","cc-overview-section-title"));
 for(const a of overview.areas){
  const view=views[a.key]||a.key;
  const b=button("",()=>window.CaravelaControlApp?.openView(view),"cc-overview-area");
  b.dataset.tone=a.tone;
  const info=mk("div");info.append(mk("strong",a.title),mk("p",a.summary),mk("small",a.detail));
  b.append(info,mk("span","›","cc-overview-arrow"));counts.append(b);
 }
 const heading=mk("div",undefined,"cc-overview-heading");heading.append(mk("h3","Próximos compromissos"),button("Agenda",()=>window.CaravelaControlApp?.openView("agenda")));calendar.append(heading);
 const events=overview.upcoming.filter(matchesArtist);
 for(const item of events.slice(0,5)){
  const b=button("",()=>window.CaravelaFriendly?window.CaravelaFriendly.open(item.kind,item.record,{source:()=>openSource(item)}):openSource(item),"cc-overview-event");
  b.append(mk("time",item.date.split("-").reverse().join("/")),mk("div",item.title+(item.artist?" · "+item.artist:"")+(item.label?" · "+item.label:"")),mk("span","›"));calendar.append(b);
 }
 if(!events.length)calendar.append(mk("p","Sem compromissos futuros registados.","cc-work-empty"));
 const focusHead=mk("div",undefined,"cc-overview-heading");focusHead.append(mk("h3","A fazer e decidir"),mk("small",overview.focus.length+" ações registadas"));list.append(focusHead);
 const filters=mk("div",undefined,"cc-work-filters");
 for(const [key,label,n] of [["focus","A fazer",overview.focus.length],["waiting","Follow-up",overview.waiting.length],["planned","Planeado",overview.planned.length],["all","Tudo",overview.all.filter(x=>x.bucket!=="done").length]]){const b=button(label+" · "+n,()=>{filter=key;expanded=false;showHistory=false;render()});b.setAttribute("aria-pressed",String(filter===key));filters.append(b)}
 const projectSelect=mk("select");projectSelect.setAttribute("aria-label","Filtrar por artista");
 for(const [key,label] of [["all","Todos os projetos"],["wildchains","WILDCHAINS"],["devil of a woman","Devil of a Woman"],["agency","Agência"],["other","Outros"]]){const opt=mk("option",label);opt.value=key;projectSelect.append(opt)}projectSelect.value=artistFilter;projectSelect.onchange=()=>{artistFilter=projectSelect.value;expanded=false;render()};
 filters.append(projectSelect);
 const search=mk("input");search.type="search";search.placeholder="Pesquisar assunto…";search.setAttribute("aria-label","Pesquisar assunto");search.value=query;
 search.onchange=()=>{query=search.value;expanded=false;render()};
 filters.append(search);list.append(filters);
 const raw=filter==="waiting"?overview.waiting:filter==="planned"?overview.planned:filter==="all"?(showHistory?overview.all:overview.all.filter(x=>x.bucket!=="done")):overview.focus;
 const q=query.trim().toLocaleLowerCase("pt-PT");
 const selected=raw.filter(r=>matchesArtist(r)&&(!q||[r.title,r.artist,r.next_step].some(v=>String(v||"").toLocaleLowerCase("pt-PT").includes(q))));
 const rows=expanded?selected:selected.slice(0,6);
 for(const r of rows){
  const article=mk("article",undefined,"cc-work-row");article.dataset.state=r.overdue?"overdue":r.bucket;
  const top=mk("div",undefined,"cc-work-row-main");top.append(mk("small",(labels[r.kind]||"Tarefa")+(r.artist?" · "+r.artist:""),"cc-overview-meta"),mk("strong",r.title));
 if(r.kind==="booking"&&r.record)top.append(proposalList(r));
 const context=r.members?.length>1?"":r.notes||r.record?.notes||r.record?.conditions||"";
 if(context)top.append(mk("p",context.length>230?context.slice(0,227)+"…":context,"cc-task-context"));
 top.append(mk("p","Próximo passo: "+r.next_step,"cc-task-next"));
  if(r.due_date)top.append(mk("small",(r.overdue?"Revisão vencida · ":"Rever · ")+r.due_date));
  else if(expanded)top.append(mk("small",states[r.bucket]||"Em acompanhamento"));
  const controls=taskActions(r);
  article.append(top,controls);list.append(article);
 }
 if(!rows.length)list.append(mk("p","Sem próximos passos registados nesta vista.","cc-work-empty"));
 const more=mk("div",undefined,"cc-work-row-actions");
 if(selected.length>6)more.append(button(expanded?"Mostrar menos":"Ver todos ("+selected.length+")",()=>{expanded=!expanded;render()}));
 if(filter==="all")more.append(button(showHistory?"Ocultar tratados":"Incluir tratados",()=>{showHistory=!showHistory;expanded=true;render()}));
 list.append(more);
 const waits=overview.waiting.filter(matchesArtist);
 waitingPanel.hidden=filter==="waiting"||!waits.length;
 if(!waitingPanel.hidden){
  const head=mk("div",undefined,"cc-overview-heading");head.append(mk("h3","A aguardar"),button("Ver todos",()=>{filter="waiting";expanded=true;render();list.scrollIntoView({block:"start"})}));waitingPanel.append(head);
  for(const r of waits.slice(0,3)){
   const row=mk("div",undefined,"cc-work-row");row.dataset.state="waiting";
   const body=mk("div",undefined,"cc-work-row-main");body.append(mk("strong",r.title),mk("p",r.next_step),mk("small",r.due_date?"Rever em "+r.due_date:"Sem data de revisão"));if(r.kind==="booking"&&r.record)body.append(proposalList(r));
   row.append(body,taskActions(r));waitingPanel.append(row);
  }
 }
 const ch=mk("div",undefined,"cc-overview-heading");ch.append(mk("h3",compared?"Alterações desde a última consulta":"Atualizações dos últimos 7 dias"));changesPanel.append(ch);
 const changed=recentChanges.filter(matchesArtist);
 for(const r of changed.slice(0,6)){
  const row=button("",()=>window.CaravelaFriendly?window.CaravelaFriendly.open(r.kind,r.record,{edit:r.kind==="work_items"?()=>edit({...r.record,kind:"work_items",overlay:r.record}):undefined,source:()=>openSource(r)}):r.kind==="work_items"?edit({...r.record,kind:"work_items",overlay:r.record}):openSource(r),"cc-overview-event");
  row.append(mk("div",r.title+" · "+r.change),mk("small",fmtTime(r.updated_ms)));changesPanel.append(row);
 }
 if(!changed.length)changesPanel.append(mk("p",unavailable.length?"Verificação parcial; consulta as áreas indisponíveis.":"Sem alterações detetadas nos registos consultados.","cc-work-empty"));
 const pending=mail.counts?.pending;
 if(mail.ok&&pending){follow.append(button("Respostas recentes por verificar ("+pending+")",()=>{window.CaravelaControlApp?.openView("contacts");window.CaravelaPracticalUI?.showContacts("mail")}))}
 else if(!mail.ok)follow.append(button("Correspondência por consultar",()=>{window.CaravelaControlApp?.openView("contacts");window.CaravelaPracticalUI?.showContacts("mail")}));
}
async function load(force=false){
 if(!window.CaravelaControlSession?.authenticated||root.hidden)return;
 if(loading){if(force)dirty=true;return}
 if(!force&&loaded&&Date.now()-lastLoaded<5*60000)return;
 const gen=epoch;loading=true;notice.textContent="A consultar prioridades…";void refreshHealth();
 try{
  const t=window.CaravelaNativeTransport,kinds=["booking","agenda","finance","opportunities","press_plans","contacts","work_items","campaigns"];
  const results=await Promise.allSettled([...kinds.map(k=>t.request(k)),window.CaravelaPartnershipTransport.request("GET"),window.CaravelaMailReviewTasks.list("active",0)]);
  if(gen!==epoch)return;
  const failed=[];const next={};
  for(let i=0;i<results.length;i++){
   const k=[...kinds,"partnerships","mail"][i],r=results[i];
   try{if(r.status!=="fulfilled"||!r.value.ok)throw Error();const v=await r.value.json();if(!v.ok)throw Error();if(k==="mail")mail=v;else next[k]=k==="partnerships"?v.partners||[]:v.records||[]}
   catch{failed.push(k);if(k==="mail")mail={};else next[k]=data[k]||[]}
  }
  if(gen!==epoch)return;compared=loaded;recentChanges=model.changes(loaded?data:null,next,Date.now(),failed);data=next;unavailable=failed;loaded=true;lastLoaded=Date.now();
  notice.textContent=unavailable.length?"Algumas áreas não estão disponíveis nesta sessão.":"";render();
 }catch{if(gen===epoch)notice.textContent="Não foi possível consultar a lista de trabalho."}
 finally{loading=false;if(dirty){dirty=false;void load(true)}}
}
function edit(r,intent=""){
 if(!window.CaravelaControlSession?.authenticated||editorBusy)return;
 modal.replaceChildren();const form=mk("form",undefined,"cc-work-form");form.append(mk("h2",intent==="done"?"Concluir ação":intent==="waiting"?"Passar para follow-up":intent==="cancelled"?"Cancelar ação":r.title?"Próximo passo":"Registo rápido"));
 const field=(label,key,value,options=null,area=false)=>{
  const lab=mk("label",label),el=mk(options?"select":area?"textarea":"input");
  if(options){for(const [v,t] of options){const o=mk("option",t);o.value=v;el.append(o)}
   if(value&&!options.some(o=>o[0]===value)){const o=mk("option",value);o.value=value;el.append(o)}}
  else if(key==="due_date")el.type="date";else if(area)el.rows=3;
  el.name=key;el.value=value||"";lab.append(el);form.append(lab);return el;
 };
 const name=field("Assunto","title",r.title);name.required=true;
 const artist=field("Artista / âmbito","artist",r.artist||"Caravela Amarela",[["Caravela Amarela","Agência"],["WILDCHAINS","WILDCHAINS"],["Devil of a Woman","Devil of a Woman"],["Ambos","Ambos"],["Ana Beatriz","Ana Beatriz"]]);
 const step=field("Próximo passo","next_step",r.next_step,null,true);step.required=true;
  const due=field("Rever em","due_date",intent==="waiting"&&(!r.due_date||r.due_date<=today())?model.plusDays(today(),7):r.due_date);
 const status=field("Estado","status",intent||r.status||"action",Object.entries({action:"A fazer",waiting:"Follow-up",decision:"A decidir",done:"Concluído",cancelled:"Cancelado"}));
 const options=mk("details",undefined,"cc-work-optional");options.append(mk("summary","Detalhes opcionais"));
 const priority=field("Prioridade","priority",r.priority||"medium",[["high","Alta"],["medium","Normal"],["low","Baixa"]]);options.append(priority.closest("label"));
 const channel=field("Canal","channel",r.channel||"other",[["other","Outro"],["email","Email"],["phone","Telefone"],["whatsapp","WhatsApp"],["meeting","Reunião"]]);options.append(channel.closest("label"));form.append(options);
 const notes=field(intent==="cancelled"?"Motivo do cancelamento":"Resultado / notas","notes",r.notes,null,true);
 if(intent){
  name.closest("label").hidden=true;artist.closest("label").hidden=true;status.closest("label").hidden=true;options.hidden=true;
  if(intent!=="waiting"){due.value="";due.closest("label").hidden=true;step.closest("label").hidden=true;notes.required=true}
  else {due.required=true;notes.closest("label").hidden=true;}
 }
 form.append(mk("small",intent==="cancelled"?"Cancela apenas esta ação. Não cancela concertos, propostas nem pagamentos. Se a ficha original mudar, a ação pode voltar a aparecer.":intent==="done"?"Conclui apenas esta ação; o estado do concerto ou da negociação não muda.": "O follow-up exige uma data de revisão. A ficha comercial permanece inalterada."));
 const error=mk("p","","status");error.setAttribute("role","status");
 const actions=mk("div",undefined,"cc-work-row-actions"),save=mk("button","Guardar","cc-primary");save.type="submit";actions.append(save,button("Cancelar",()=>{if(!editorBusy)modal.close()}));form.append(error,actions);
 const newId=crypto.randomUUID();
 form.onsubmit=async e=>{
  e.preventDefault();if(editorBusy)return;editorBusy=true;save.disabled=true;error.textContent="";
  try{
   if(status.value==="waiting"&&!due.value)throw Error("Define quando voltar a acompanhar.");
   if(["done","cancelled"].includes(status.value)&&!notes.value.trim())throw Error("Regista o resultado antes de concluir.");
   const targets=intent==="waiting"&&r.members?.length>1?r.members.filter(x=>x.bucket!=="done"):[r];
   let saved=0;
   for(const target of targets){
    const existing=target.overlay||(target.kind==="work_items"&&target.revision?target:null);
    const grouped=targets.length>1;
    const payload={id:existing?.id||(grouped?crypto.randomUUID():newId),...(existing?{revision:existing.revision}:{}),title:grouped?target.title:name.value,artist:grouped?target.artist:artist.value,owner:target.owner||"",next_step:grouped&&step.value===r.next_step?target.next_step:step.value,due_date:due.value,status:status.value,resolution:["done","cancelled"].includes(status.value)?"action_only":"",priority:grouped?target.priority:priority.value,channel:grouped?target.channel||"other":channel.value,notes:grouped?target.notes||"":notes.value,source_ref:target.source_ref||"",source_version:target.source_version||"",evidence_reference:target.evidence_reference||""};
    const res=await window.CaravelaNativeTransport.request("work_items",existing?"PATCH":"POST",payload);
    const out=await res.json();if(!res.ok||!out.ok){if(saved){window.dispatchEvent(new Event("caravela-control-work-updated"));void load(true)}throw Error((saved?saved+" ações guardadas. ":"")+(["revision_conflict","work_source_changed","record_exists"].includes(out.error)?"O registo mudou. Fecha e reabre para não substituir alterações da equipa.":out.error||"Não foi possível guardar."))}
    saved++;
   }
   if(status.value==="waiting"){filter="waiting";expanded=true;showHistory=false;}
   modal.close();window.CaravelaControlApp?.openView("dashboard");window.dispatchEvent(new Event("caravela-control-work-updated"));void load(true);
  }catch(e){error.textContent=e.message}finally{editorBusy=false;save.disabled=false}
 };
 modal.append(form);if(!modal.open)modal.showModal();
}
window.addEventListener("caravela-friendly-edit-task",e=>{if(e.detail?.record?.id)edit({...e.detail.record,kind:"work_items",overlay:e.detail.record})});
window.addEventListener("caravela-friendly-new-task",()=>edit({kind:"work_items",title:"",status:"action",priority:"medium",channel:"other"}));
window.addEventListener("caravela-work-mail",async e=>{
 const t=e.detail?.task;if(!t)return;
 try{
  const response=await window.CaravelaNativeTransport.request("work_items"),d=await response.json();if(!response.ok||!d.ok)throw Error();
  const ref="mail:"+t.message_id,existing=(d.records||[]).find(x=>x.source_ref===ref);
  edit(existing?{...existing,overlay:existing,kind:"mail",source_version:String(t.revision)}:{kind:"mail",source_ref:ref,source_version:String(t.revision),title:t.matches?.[0]?.name||t.external_email,artist:"Caravela Amarela",next_step:"Rever mensagem e definir ação",status:"decision",priority:"medium",channel:"email"});
 }catch{window.alert("Não foi possível consultar as tarefas partilhadas. Nenhum registo foi alterado.")}
});
const nav=mk("nav",undefined,"cc-mobile-nav");nav.setAttribute("aria-label","Navegação mobile");
const menu=mk("dialog",undefined,"cc-mobile-menu");app.append(menu);
const more=button("Mais",()=>{
 menu.replaceChildren();const head=mk("div",undefined,"cc-work-top");head.append(mk("h2","Mais"),button("Fechar",()=>menu.close()));menu.append(head);
 for(const original of app.querySelectorAll(".cc-sidebar button[data-view]")){
  if(original.hidden||["dashboard","booking","agenda","contacts","opportunities"].includes(original.dataset.view))continue;
  menu.append(button(original.querySelector(".cc-nav-text")?.textContent||original.dataset.view,()=>{menu.close();window.CaravelaControlApp.openView(original.dataset.view)}));
 }
 menu.append(button("Terminar sessão",()=>{menu.close();$("cc-logout")?.click()}));menu.showModal();
});
const navButtons=new Map();
for(const [view,label,symbol] of [["dashboard","Início","⌂"],["booking","Booking","◇"],["agenda","Agenda","▦"],["contacts","Contactos","▣"],["opportunities","Open calls","⌕"]]){
 const b=button("",()=>window.CaravelaControlApp.openView(view));b.append(mk("span",symbol),mk("small",label));nav.append(b);navButtons.set(view,b);
}
more.replaceChildren(mk("span","☰"),mk("small","Mais"));nav.append(more);app.append(nav);
function syncNav(view){
 for(const [v,b] of navButtons){b.setAttribute("aria-current",v===view?"page":"false");const original=app.querySelector('.cc-sidebar button[data-view="'+v+'"]');b.hidden=!!original?.hidden}
 more.setAttribute("aria-current",navButtons.has(view)?"false":"page");
}
window.addEventListener("caravela-control-view-opened",e=>{syncNav(e.detail?.view);if(e.detail?.view==="dashboard")void load()});
window.addEventListener("caravela-control-authenticated",()=>{syncNav("dashboard");void load()});
for(const event of ["caravela-control-booking-updated","caravela-control-contacts-updated","caravela-control-agenda-updated","caravela-control-bridge-updated","caravela-control-campaign-updated"])window.addEventListener(event,()=>{lastLoaded=0;void load(true)});
window.addEventListener("caravela-control-signed-out",()=>{epoch++;data={};mail={};unavailable=[];loaded=false;lastLoaded=0;recentChanges=[];compared=false;refreshResult.textContent="";expanded=false;showHistory=false;filter="focus";artistFilter="all";query="";syncEpoch++;health.dataset.state="attention";health.textContent="Sessão terminada";modal.close();menu.close();render()});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!root.hidden)void load()});
// No timer-driven data refresh. Opening the dashboard or returning to the tab
// refreshes data if the local snapshot is more than five minutes old.
})();

