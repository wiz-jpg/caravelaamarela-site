/* Mobile-first daily workspace. Shared tasks are version-bound and audited. */
(()=>{
"use strict";
const $=id=>document.getElementById(id),root=$("cc-view-dashboard"),app=$("control-app"),model=window.CaravelaWorkModel;
if(!root||!app||!model)return;
const mk=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n};
const button=(text,fn,cls="cc-neutral")=>{const b=mk("button",text,cls);b.type="button";b.onclick=fn;return b};
const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Lisbon",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const labels={booking:"Booking",agenda:"Agenda",finance:"Finanças",press_plans:"Imprensa",opportunities:"Oportunidades",contacts:"Rede",partnerships:"Parcerias",work_items:"Tarefa",mail:"Email"};
const views={booking:"booking",agenda:"agenda",finance:"finance",press_plans:"press",opportunities:"opportunities",contacts:"other-contacts",partnerships:"partnerships",mail:"contacts"};
const states={action:"A fazer",decision:"A decidir",waiting:"A aguardar",upcoming:"Planeado",done:"Tratado"};
const workspace=mk("section",undefined,"cc-workspace-today"),bar=mk("div",undefined,"cc-work-top"),title=mk("div");
title.append(mk("small","TRABALHO DA EQUIPA"),mk("h2","Próximas ações"));bar.append(title,button("+ Registo rápido",()=>edit({kind:"work_items",title:"",status:"action",priority:"medium",channel:"other"}),"cc-primary"));
const who=mk("div",undefined,"cc-work-filters"),phase=mk("div",undefined,"cc-work-filters"),counts=mk("div",undefined,"cc-work-counts"),list=mk("div",undefined,"cc-work-list"),notice=mk("p","A consultar prioridades…","cc-work-notice"),inbox=mk("div",undefined,"cc-work-inbox");
notice.setAttribute("role","status");workspace.append(bar,who,counts,inbox,phase,notice,list);
root.querySelector(".cc-panel-head")?.after(workspace);
const details=mk("details",undefined,"cc-work-details");details.append(mk("summary","Planeamento, prospeção e histórico"));
details.addEventListener("toggle",()=>{if(details.open)window.dispatchEvent(new Event("caravela-legacy-home-open"))});
for(const child of [...root.children])if(child!==workspace&&!child.matches(".cc-panel-head"))details.append(child);
root.append(details);
const modal=mk("dialog",undefined,"cc-work-dialog");app.append(modal);
let data={},mail={},items=[],person="Equipa",mode="action",loading=false,dirty=false,epoch=0,max=12,editorBusy=false;
const modeButtons=new Map();
const ownerSelect=mk("select");ownerSelect.setAttribute("aria-label","Responsável");
for(const name of ["Equipa","Sérgio","Ana","Sem responsável","Outro"]){const option=mk("option",name);option.value=name;ownerSelect.append(option)}
ownerSelect.onchange=()=>{person=ownerSelect.value;max=12;render()};who.append(ownerSelect);
const unassigned=button("Sem responsável",()=>{person="Sem responsável";ownerSelect.value=person;mode="action";max=12;render()});who.append(unassigned);
for(const key of ["upcoming","done"]){const b=button(states[key],()=>{mode=key;max=12;render()});modeButtons.set(key,b);phase.append(b)}
function openSource(r){
 const ref=r.source_ref||"",kind=ref.split(":")[0]||r.kind;
 if(kind==="gmail"){if(/^https:\/\/mail\.google\.com\//.test(r.evidence_reference||""))window.open(r.evidence_reference,"_blank","noopener,noreferrer");return}
 if(kind==="mail"){window.CaravelaControlApp?.openView("contacts");window.dispatchEvent(new CustomEvent("caravela-mail-focus",{detail:{id:ref.split(":")[1],scope:r.source_current_status==="pending"?"assigned":"active"}}));return}
 if(views[kind])window.CaravelaControlApp?.openView(views[kind]);
 if(kind==="booking"&&r.record?.id)window.dispatchEvent(new CustomEvent("caravela-board-open-booking",{detail:{record:r.record}}));
}
function render(){
 ownerSelect.value=person;
 unassigned.textContent="Sem responsável · "+items.filter(x=>x.owner_label==="Sem responsável"&&x.bucket!=="done").length;
 const relevant=items.filter(x=>person==="Equipa"||x.owner_label===person);counts.replaceChildren();
 for(const key of ["action","decision","waiting"]){
  const num=relevant.filter(x=>x.bucket===key).length,b=button("",()=>{mode=key;max=12;render()},"cc-work-metric");
  b.dataset.state=key;b.setAttribute("aria-pressed",String(mode===key));b.append(mk("strong",num),mk("span",states[key]));counts.append(b);
 }
 for(const [key,b] of modeButtons)b.setAttribute("aria-pressed",String(key===mode));
 list.replaceChildren();const visible=relevant.filter(x=>x.bucket===mode);
 for(const r of visible.slice(0,max)){
  const article=mk("article",undefined,"cc-work-row");article.dataset.state=r.overdue?"overdue":r.bucket;
  const meta=mk("div",undefined,"cc-work-meta");meta.append(mk("span",labels[r.kind]||"Tarefa"),mk("span",r.artist||"Agência"),mk("span",r.owner_label));
  const top=mk("div",undefined,"cc-work-row-main");top.append(meta,mk("strong",r.title),mk("p",r.next_step),mk("small",r.due_date?(r.overdue?"Prazo ultrapassado · ":"Rever · ")+r.due_date:"Sem prazo definido"));
  const controls=mk("div",undefined,"cc-work-row-actions");controls.append(button(r.bucket==="done"?"Reabrir / editar":"Tratar",()=>edit(r),"cc-primary"));
  if(r.source_ref)controls.append(button("Origem",()=>openSource(r)));
  article.append(top,controls);list.append(article);
 }
 if(!visible.length)list.append(mk("p","Nenhuma tarefa nesta vista.","cc-work-empty"));
 if(visible.length>max)list.append(button("Ver mais ("+(visible.length-max)+")",()=>{max+=12;render()}));
 inbox.replaceChildren();const cov=mail.coverage||{},c=mail.counts||{};
 const heading=mk("div",undefined,"cc-work-inbox-head");heading.append(mk("strong","Correspondência"),button("Abrir Inbox",()=>window.CaravelaControlApp?.openView("contacts")));
 inbox.append(heading);
 const go=scope=>{window.CaravelaControlApp?.openView("contacts");window.dispatchEvent(new CustomEvent("caravela-mail-focus",{detail:{scope}}))};
 if(mail.ok){const actions=mk("div",undefined,"cc-work-row-actions");actions.append(button((c.pending||0)+" por responder",()=>go("active")),button((c.attention||0)+" a esclarecer",()=>go("attention")));inbox.append(actions)}
 else inbox.append(mk("p","Estado da correspondência indisponível"));
 if(mail.ok&&Number(cov.unclassified)>0)inbox.append(mk("small",cov.unclassified+" mensagens indexadas ainda sem análise. A fila não representa toda a caixa de correio."));
 if(mail.ok&&Number(cov.ambiguous_without_task)>0)inbox.append(mk("small",cov.ambiguous_without_task+" sinais ambíguos sem tarefa; consultar email original quando necessário."));
}
async function load(){
 if(!window.CaravelaControlSession?.authenticated||root.hidden)return;
 if(loading){dirty=true;return}
 const gen=epoch;loading=true;notice.textContent="A consultar prioridades…";
 try{
  const t=window.CaravelaNativeTransport,kinds=["booking","agenda","finance","opportunities","press_plans","contacts","work_items"];
  const results=await Promise.allSettled([...kinds.map(k=>t.request(k)),window.CaravelaPartnershipTransport.request("GET"),window.CaravelaMailReviewTasks.list("active",0)]);
  if(gen!==epoch)return;
  const unavailable=[];const next={};
  for(let i=0;i<results.length;i++){
   const k=[...kinds,"partnerships","mail"][i],r=results[i];
   try{if(r.status!=="fulfilled"||!r.value.ok)throw Error();const v=await r.value.json();if(!v.ok)throw Error();if(k==="mail")mail=v;else next[k]=k==="partnerships"?v.partners||[]:v.records||[]}
   catch{unavailable.push(k);if(k==="mail")mail={};else next[k]=data[k]||[]}
  }
  if(gen!==epoch)return;data=next;items=model.project(data,today());
  notice.textContent=unavailable.length?"Informação por consultar: "+unavailable.map(x=>labels[x]||x).join(", ")+". Não assumes que a lista está completa.":"";render();
 }catch{if(gen===epoch)notice.textContent="Não foi possível consultar a lista de trabalho."}
 finally{loading=false;if(dirty){dirty=false;void load()}}
}
function edit(r){
 if(!window.CaravelaControlSession?.authenticated||editorBusy)return;
 modal.replaceChildren();const form=mk("form",undefined,"cc-work-form");form.append(mk("h2",r.title?"Próximo passo":"Registo rápido"));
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
 const owner=field("Responsável","owner",r.owner?model.ownerKey(r.owner)==="Outro"?r.owner:model.ownerKey(r.owner):"",[["","Sem responsável"],["Sérgio","Sérgio"],["Ana","Ana"]]);
 const due=field("Rever em","due_date",r.due_date);
 const status=field("Estado","status",r.status||"action",Object.entries({action:"A fazer",waiting:"A aguardar",decision:"A decidir",done:"Tratado"}));
 const priority=field("Prioridade","priority",r.priority||"medium",[["high","Alta"],["medium","Normal"],["low","Baixa"]]);
 const channel=field("Canal","channel",r.channel||"other",[["other","Outro"],["email","Email"],["phone","Telefone"],["whatsapp","WhatsApp"],["meeting","Reunião"]]);
 const notes=field("Resultado / notas","notes",r.notes,null,true);
 form.append(mk("small","Aguardar requer uma data de revisão. Tratar exige resultado. Isto não confirma concertos nem pagamentos."));
 const error=mk("p","","status");error.setAttribute("role","status");
 const actions=mk("div",undefined,"cc-work-row-actions"),save=mk("button","Guardar","cc-primary");save.type="submit";actions.append(save,button("Cancelar",()=>{if(!editorBusy)modal.close()}));form.append(error,actions);
 const newId=crypto.randomUUID();
 form.onsubmit=async e=>{
  e.preventDefault();if(editorBusy)return;editorBusy=true;save.disabled=true;error.textContent="";
  try{
   if(status.value==="waiting"&&!due.value)throw Error("Define quando voltar a acompanhar.");
   if(status.value==="done"&&!notes.value.trim())throw Error("Regista o resultado antes de concluir.");
   const existing=r.overlay||(r.kind==="work_items"&&r.revision?r:null);
   const payload={id:existing?.id||newId,...(existing?{revision:existing.revision}:{}),title:name.value,artist:artist.value,owner:owner.value,next_step:step.value,due_date:due.value,status:status.value,priority:priority.value,channel:channel.value,notes:notes.value,source_ref:r.source_ref||"",source_version:r.source_version||"",evidence_reference:r.evidence_reference||""};
   const res=await window.CaravelaNativeTransport.request("work_items",existing?"PATCH":"POST",payload);
   const out=await res.json();if(!res.ok||!out.ok)throw Error(["revision_conflict","work_source_changed","record_exists"].includes(out.error)?"O registo mudou. Fecha e reabre para não substituir alterações da equipa.":out.error||"Não foi possível guardar.");
   modal.close();window.CaravelaControlApp?.openView("dashboard");void load();
  }catch(e){error.textContent=e.message}finally{editorBusy=false;save.disabled=false}
 };
 modal.append(form);if(!modal.open)modal.showModal();
}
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
  if(original.hidden||["dashboard","booking","agenda","contacts"].includes(original.dataset.view))continue;
  menu.append(button(original.querySelector(".cc-nav-text")?.textContent||original.dataset.view,()=>{menu.close();window.CaravelaControlApp.openView(original.dataset.view)}));
 }
 menu.append(button("Terminar sessão",()=>{menu.close();$("cc-logout")?.click()}));menu.showModal();
});
const navButtons=new Map();
for(const [view,label,symbol] of [["dashboard","Hoje","⌂"],["booking","Booking","◇"],["agenda","Agenda","▦"],["contacts","Inbox","✉"]]){
 const b=button("",()=>window.CaravelaControlApp.openView(view));b.append(mk("span",symbol),mk("small",label));nav.append(b);navButtons.set(view,b);
}
more.replaceChildren(mk("span","☰"),mk("small","Mais"));nav.append(more);app.append(nav);
function syncNav(view){
 for(const [v,b] of navButtons){b.setAttribute("aria-current",v===view?"page":"false");const original=app.querySelector('.cc-sidebar button[data-view="'+v+'"]');b.hidden=!!original?.hidden}
 more.setAttribute("aria-current",navButtons.has(view)?"false":"page");
}
window.addEventListener("caravela-control-view-opened",e=>{syncNav(e.detail?.view);if(e.detail?.view==="dashboard")void load()});
window.addEventListener("caravela-control-authenticated",e=>{
 const user=e.detail?.user||window.CaravelaControlApp?.getUser();
 const key=model.ownerKey((user?.display_name||"")+" "+(user?.username||""));
 person=["Sérgio","Ana"].includes(key)?key:"Equipa";ownerSelect.value=person;
 syncNav("dashboard");void load();
});
for(const event of ["caravela-control-booking-updated","caravela-control-contacts-updated","caravela-control-agenda-updated","caravela-control-bridge-updated"])window.addEventListener(event,()=>void load());
window.addEventListener("caravela-control-signed-out",()=>{epoch++;data={};mail={};items=[];person="Equipa";mode="action";modal.close();menu.close();render()});
setInterval(()=>{if(!document.hidden&&!root.hidden)void load()},180000);
})();
