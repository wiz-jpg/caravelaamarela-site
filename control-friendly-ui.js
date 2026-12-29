/* Shared private record inspector and on-demand global navigation. */
(()=>{
"use strict";
const app=document.getElementById("control-app"),host=document.getElementById("cc-global-actions");if(!app||!host)return;
const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=String(text);if(cls)x.className=cls;return x};
const btn=(text,action,cls="cc-neutral")=>{const b=el("button",text,cls);b.type="button";b.onclick=action;return b};
const emit=(name,detail={})=>window.dispatchEvent(new CustomEvent(name,{detail}));
const T=()=>window.CaravelaNativeTransport;
const views={booking:"booking",contacts:"contacts",opportunities:"opportunities",press_plans:"press",agenda:"agenda",work_items:"dashboard",finance:"finance",campaigns:"booking",partnerships:"partnerships"};
const types={booking:"Booking",contacts:"Contacto",opportunities:"Open call",press_plans:"Imprensa",agenda:"Agenda",work_items:"Tarefa",finance:"Finanças",campaigns:"Campanha",partnerships:"Parceria"};
const states={confirmed:"Confirmado",negotiating:"Em negociação",reply_reported:"Resposta recebida · por confirmar",sent_verified:"A aguardar resposta",contact_reported:"Contacto por confirmar",research:"Por avaliar",draft:"Em preparação",declined:"Recusado",closed:"Encerrado",paused:"Em pausa",allowed:"Contacto autorizado",review:"Verificar contacto",blocked:"Não contactar",waiting:"Follow-up",ongoing:"On going",action:"A fazer",decision:"A decidir",done:"Concluído",cancelled:"Cancelado",planned:"Planeado",completed:"Concluído",submitted:"Submetida",preparing:"Em preparação",interesting:"A avaliar",in_progress:"Em curso",awarded:"Aprovada",sent_reported:"Envio declarado",prepared:"Preparada",due:"Pendente",settled:"Liquidado"};
const state=x=>states[x]||"Por confirmar",title=r=>r.title||r.contact_name||r.name||r.subject||"Registo";
const stamp=x=>x?new Date(x).toLocaleString("pt-PT",{dateStyle:"short",timeStyle:"short",timeZone:"Europe/Lisbon"}):"";
const money=x=>typeof x==="number"?x.toLocaleString("pt-PT",{style:"currency",currency:"EUR"}):"";
const permitted=()=>["manager","admin"].includes(window.CaravelaControlApp?.getUser()?.role)&&!!window.CaravelaControlSession?.authenticated;
const panel=el("dialog",undefined,"cc-friendly-drawer"),search=el("dialog",undefined,"cc-friendly-search"),create=el("dialog",undefined,"cc-friendly-search");app.append(panel,search,create);
let epoch=0,searchEpoch=0,searchData=null,searchTime=0;
function close(){epoch++;panel.close();panel.replaceChildren()}
panel.addEventListener("close",()=>{if(!panel.open){epoch++;panel.replaceChildren()}});
function pair(parent,label,value){if(value===null||value===undefined||value==="")return;const x=el("div",undefined,"cc-info-pair");x.append(el("dt",label),el("dd",value));parent.append(x)}
function open(kind,r,options={}){
 if(!permitted()||!r)return;const gen=++epoch;
 panel.replaceChildren();panel.setAttribute("aria-label",options.title||title(r));
 const header=el("header",undefined,"cc-info-header");header.append(el("small",types[kind]||"Informação"),btn("Fechar",close));panel.append(header);
 panel.append(el("h2",options.title||title(r)),el("p",[r.artist,r.city,r.country].filter(Boolean).join(" · ")||"Caravela Amarela","cc-info-subtitle"));
 const badge=el("span",state(r.stage||r.status||r.contact_policy),"cc-info-badge");badge.dataset.state=r.stage||r.status||r.contact_policy||"";panel.append(badge);
 const context=el("section",undefined,"cc-info-section");context.append(el("h3","Situação e próximo passo"));
 const notes=[options.context,r.notes,r.conditions].filter(Boolean).filter((x,i,a)=>a.indexOf(x)===i);
 if(notes.length)for(const text of notes)context.append(el("p",text,"cc-info-text"));else context.append(el("p","Ainda não existe um resumo detalhado nesta ficha. Acrescenta uma nota quando houver novidades.","cc-info-muted"));
 if(options.next||r.next_step)context.append(el("p",options.next||r.next_step,"cc-info-next"));
 panel.append(context);
 const fields=el("dl",undefined,"cc-info-facts");
 pair(fields,"Data do evento",r.event_date?(r.event_date+(r.event_end_date&&r.event_end_date!==r.event_date?" a "+r.event_end_date:"")):(r.start_date?(r.start_date+(r.end_date&&r.end_date!==r.start_date?" a "+r.end_date:"")):""));
 pair(fields,"Acompanhar em",r.due_date||r.review_date);pair(fields,"Prazo de candidatura",r.deadline);pair(fields,"Último contacto",r.last_contact_date);pair(fields,"Última alteração",stamp(r.updated_ms));
 pair(fields,"Valor registado",money(r.fee_amount));pair(fields,"Total para promotor",money(r.promoter_total_amount));pair(fields,"Condições",r.conditions);pair(fields,"Contacto",r.contact_email||(r.emails||[]).join(", "));pair(fields,"Interlocutor",r.contact_person||r.source_contact_person);pair(fields,"Assunto",r.subject);pair(fields,"Elegibilidade",r.eligibility_note);panel.append(fields);
 const actions=el("div",undefined,"cc-info-actions");
 const edit=options.edit||(()=>{if(kind==="booking")emit("caravela-board-open-booking",{record:r});else if(kind==="contacts")emit("caravela-board-open-contact",{id:r.id});else if(kind==="work_items"){window.CaravelaControlApp.openView("dashboard");emit("caravela-friendly-edit-task",{record:r})}else if(["agenda","opportunities","press_plans"].includes(kind)){window.CaravelaControlApp.openView(views[kind]);emit({agenda:"caravela-friendly-edit-agenda",opportunities:"caravela-friendly-edit-opportunity",press_plans:"caravela-friendly-edit-press"}[kind],{record:r})}else if(views[kind])window.CaravelaControlApp.openView(views[kind])});
 actions.append(btn("Editar / abrir área",()=>{close();edit()}));
 if(kind==="booking"&&r.id)actions.append(btn("Preparar email",()=>{close();void openDraft({to:r.contact_email||"",artist:r.artist||"",subject:r.subject||"",context:r.contact_name||"",booking_id:r.id})},"cc-primary"));
 if(options.source&&kind!=="work_items")actions.append(btn("Abrir registo original",()=>{close();options.source()}));
 if(/^https:\/\//.test(r.source_url||"")){const a=el("a","Consultar fonte");a.href=r.source_url;a.target="_blank";a.rel="noopener noreferrer";actions.append(a)}
 if(/^https:\/\/mail\.google\.com\//.test(r.evidence_reference||"")){const a=el("a","Email original (se tiveres acesso)");a.href=r.evidence_reference;a.target="_blank";a.rel="noopener noreferrer";actions.append(a)}
 panel.append(actions);
 if(kind==="contacts"&&options.related?.length){const related=el("section",undefined,"cc-info-section");related.append(el("h3","Negociações associadas"));for(const b of options.related)related.append(btn(title(b)+" · "+state(b.stage),()=>open("booking",b),"cc-global-result"));panel.append(related)}
 const history=el("section",undefined,"cc-info-section");history.append(el("h3","Histórico e notas da equipa"));
 const feedback=el("p","A consultar histórico…","cc-info-muted");feedback.setAttribute("role","status");const entries=el("div",undefined,"cc-info-timeline");history.append(feedback,entries);panel.append(history);if(!panel.open)panel.showModal();
 if(!["booking","contacts","agenda","opportunities","press_plans","work_items","campaigns","finance"].includes(kind)||!r.id){feedback.textContent="Ainda não existe histórico partilhado para este assunto.";return}
 async function refresh(){
  try{const response=await T().history(kind,r.id),data=await response.json();if(gen!==epoch||!panel.open)return;if(!response.ok||!data.ok)throw Error();
   entries.replaceChildren();feedback.textContent=data.entries.length?(data.truncated?"Últimos 60 registos.":"Alterações guardadas na plataforma."):"Ainda não há notas ou alterações guardadas.";
   for(const e of data.entries){const item=el("article",undefined,"cc-info-entry");item.append(el("small",stamp(e.created_ms)+" · "+(e.type==="note"?e.author:state(e.state))));if(e.type==="note"){if(e.source_date)item.append(el("small","Email de "+e.source_date));item.append(el("p",e.text));if(/^https:\/\/mail\.google\.com\//.test(e.evidence_reference||"")){const link=el("a","Fonte (se tiveres acesso)");link.href=e.evidence_reference;link.target="_blank";link.rel="noopener noreferrer";item.append(link)}}else{if(e.notes)item.append(el("p",e.notes));if(e.next_step)item.append(el("p","Próximo passo: "+e.next_step));const meta=[e.event_date?"Evento: "+e.event_date:"",e.due_date?"Rever: "+e.due_date:"",money(e.fee_amount)].filter(Boolean).join(" · ");if(meta)item.append(el("small",meta));}entries.append(item)}
  }catch{if(gen===epoch)feedback.textContent="Não foi possível consultar o histórico. A informação acima continua disponível."}
 }
 const form=el("form",undefined,"cc-info-note"),label=el("label","Nova nota interna"),input=el("textarea");input.rows=3;input.maxLength=2000;input.required=true;label.append(input);const save=el("button","Guardar nota","cc-primary");save.type="submit";const status=el("p","","cc-info-muted");status.setAttribute("role","status");form.append(label,save,status);history.insertBefore(form,entries);
 let noteId=crypto.randomUUID(),lastText="";
 form.onsubmit=async e=>{e.preventDefault();const text=input.value.trim();if(!text||save.disabled)return;if(lastText&&lastText!==text)noteId=crypto.randomUUID();lastText=text;save.disabled=true;status.textContent="A guardar…";try{const response=await T().history(kind,r.id,{id:noteId,text}),d=await response.json();if(gen!==epoch)return;if(!response.ok||!d.ok)throw Error();input.value="";noteId=crypto.randomUUID();lastText="";status.textContent="Nota guardada e disponível para a equipa.";await refresh()}catch{if(gen===epoch)status.textContent="Não foi possível guardar. O texto foi mantido."}finally{save.disabled=false}};
 void refresh();
}
let draftScript=null;
async function openDraft(context=null){
 if(!permitted())return;
 try{
  if(!draftScript)draftScript=new Promise((resolve,reject)=>{const s=document.createElement("script");s.src="/control-mail-drafts-ui.js?v=20261216friendly1";s.onload=resolve;s.onerror=()=>{draftScript=null;s.remove();reject(Error("drafts"))};document.head.append(s)});
  await draftScript;if(!permitted())return;window.CaravelaControlApp.openView("booking");
  emit(context?"caravela-control-draft-compose":"caravela-friendly-show-drafts",context||{});
 }catch{window.alert("Não foi possível abrir os rascunhos. Os dados guardados permanecem intactos.")}
}
const searchButton=btn("Pesquisar",()=>void showSearch()),newButton=btn("+ Novo",showCreate,"cc-primary");host.append(searchButton,newButton);
const normalize=x=>String(x||"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();
async function showSearch(){
 if(!permitted())return;const gen=++searchEpoch;search.replaceChildren();
 const head=el("header",undefined,"cc-info-header");head.append(el("h2","Pesquisar na agência"),btn("Fechar",()=>search.close()));search.append(head);
 const input=el("input");input.type="search";input.placeholder="Nome, evento, artista, email…";input.setAttribute("aria-label","Pesquisar na agência");
 const project=el("select");project.setAttribute("aria-label","Filtrar por artista");for(const [v,label] of [["","Todos os projetos"],["wildchains","WILDCHAINS"],["devil of a woman","Devil of a Woman"]]){const opt=el("option",label);opt.value=v;project.append(opt)}
 const result=el("div",undefined,"cc-global-results"),msg=el("p","A carregar registos…","cc-info-muted");search.append(input,project,msg,result);if(!search.open)search.showModal();input.focus();
 const draw=()=>{result.replaceChildren();if(!searchData)return;const q=normalize(input.value.trim());if(q.length<2){msg.textContent="Escreve pelo menos dois caracteres.";return}
 const rows=searchData.filter(({kind,r})=>(!project.value||kind==="contacts"||normalize(r.artist).includes(project.value)||normalize(r.artist)==="ambos")&&normalize([title(r),r.subject,r.artist,r.contact_email,(r.emails||[]).join(" "),r.city,r.country,r.next_step].join(" ")).includes(q));
 msg.textContent=rows.length+" resultados"+(rows.length>40?" · refina a pesquisa":"");for(const {kind,r} of rows.slice(0,40)){const b=btn("",()=>{search.close();open(kind,r)},"cc-global-result");b.append(el("strong",title(r)),el("small",types[kind]+" · "+(r.artist||r.city||r.country||state(r.stage||r.status||r.contact_policy))));result.append(b)}};
 input.oninput=draw;project.onchange=draw;
 if(searchData&&Date.now()-searchTime<120000){draw();return}
 try{
 const kinds=["booking","archive","contacts","opportunities","agenda","press_plans","work_items"];
 const rs=await Promise.allSettled(kinds.map(async kind=>{const res=await T().request(kind),d=await res.json();if(!res.ok||!d.ok)throw Error();return {kind,rows:kind==="archive"?d.contacts||[]:d.records||[]}}));
 if(gen!==searchEpoch||!search.open||!permitted())return;
 const rows=[],contacts=new Map();
 for(const x of rs){if(x.status!=="fulfilled")continue;const {kind,rows:items}=x.value;if(kind==="archive")for(const r of items)contacts.set(r.id,{...r,contact_policy:r.suppressed||r.control_blocked||r.control_blocked_possible?"blocked":"review"});else if(kind==="contacts")for(const r of items)contacts.set(r.id,{...contacts.get(r.id),...r});else for(const r of items)rows.push({kind,r})}
 for(const r of contacts.values())rows.push({kind:"contacts",r});searchData=rows;searchTime=Date.now();draw();if(rs.some(x=>x.status==="rejected"))msg.textContent+=" · Algumas áreas indisponíveis.";
 }catch{if(gen===searchEpoch)msg.textContent="Pesquisa indisponível. Tenta novamente."}
}
function showCreate(){
 if(!permitted())return;create.replaceChildren();const head=el("header",undefined,"cc-info-header");head.append(el("h2","Novo registo"),btn("Fechar",()=>create.close()));create.append(head);
 const go=(view,selector)=>{create.close();window.CaravelaControlApp.openView(view);document.querySelector(selector)?.click()};
 const items=[["Tarefa",()=>{create.close();window.CaravelaControlApp.openView("dashboard");emit("caravela-friendly-new-task")}],["Proposta de booking",()=>{create.close();emit("caravela-board-create-booking",{})}],["Contacto",()=>go("contacts","#cc-native-contacts-new")],["Compromisso",()=>go("agenda","#cc-view-agenda .cc-agenda-toolbar .cc-primary")],["Open call",()=>go("opportunities","#cc-view-opportunities .cc-primary")],["Campanha de imprensa",()=>go("press","#cc-view-press .cc-primary")],["Rascunhos de email",()=>{create.close();void openDraft()}]];
 for(const [label,fn] of items)create.append(btn(label,fn,"cc-global-result"));if(!create.open)create.showModal();
}
for(const ev of ["caravela-control-booking-updated","caravela-control-contacts-updated","caravela-control-agenda-updated","caravela-control-bridge-updated","caravela-control-manual-refresh","caravela-control-work-updated"])window.addEventListener(ev,()=>{searchData=null;searchTime=0});
window.addEventListener("caravela-control-authenticated",()=>{host.hidden=!permitted();searchData=null});
window.addEventListener("caravela-control-signed-out",()=>{epoch++;searchEpoch++;searchData=null;panel.close();search.close();create.close();for(const d of [panel,search,create])d.replaceChildren();host.hidden=true});
host.hidden=!permitted();window.CaravelaFriendly={open};
})();
