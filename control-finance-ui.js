/* Agency finances. Private Preview, manual ledger; no invoicing or banking claims. */
(()=>{"use strict";
const root=document.getElementById("cc-view-finance");if(!root)return;
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const fmt=value=>Number(value||0).toLocaleString("pt-PT",{style:"currency",currency:"EUR"});
const types={income:"Entrada",expense:"Despesa"};
const categories={agency_commission:"Comissão da Caravela",creative_service:"Serviço criativo",other_income:"Outra receita",
 travel:"Deslocação",production:"Produção",marketing:"Comunicação",other_expense:"Outra despesa"};
const statuses={planned:"Previsto",due:"Por receber / pagar",settled:"Liquidado",cancelled:"Cancelado"};
let rows=[],bookings=[],reviews=[],busy=false,editing=null,tab="pending",loaded=false,loadEpoch=0,partial=[];
const panel=el("section",undefined,"cc-finance");
panel.innerHTML='<div class="cc-finance-head"><div><h2>Controlo financeiro</h2><p class="cc-lead">Pagamentos, recebimentos e revisões financeiras da agência e dos artistas.</p></div><button class="cc-primary" id="cc-finance-new" type="button">+ Movimento</button></div>'+
'<div id="cc-finance-metrics" class="cc-finance-metrics" aria-live="polite"></div>'+
'<div class="cc-work-filters" id="cc-finance-tabs" role="group" aria-label="Estado do trabalho financeiro"></div><div class="cc-finance-tools"><label>Pesquisar <input type="search" id="cc-finance-search" placeholder="Artista, entidade, responsável..."></label></div>'+
'<p id="cc-finance-status" class="status" role="status"></p><div id="cc-finance-editor" hidden></div><div id="cc-finance-list"></div>'+
'<details class="cc-archive-toggle"><summary>Como interpretar estes valores</summary><p class="cc-finance-help">O cachet é o valor acordado com o artista/promotor; não é automaticamente receita da agência. Regista como entrada apenas a comissão que cabe à Caravela ou um serviço faturável da agência. Despesas devem ser registadas separadamente. Valores liquidados requerem data e comprovativo manual. O estado é declarado pela equipa, não confirmado pelo banco.</p></details>';
root.append(panel);
const money=(value)=>Math.round(Number(value)*100)/100;
const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Lisbon",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
async function call(kind,method,data){
 const t=window.CaravelaNativeTransport;
 if(!t)throw Error("Sessão de trabalho indisponível.");
 const res=await t.request(kind,method,data),json=await res.json();
 if(!res.ok||!json.ok)throw Error(({invalid_record:"Confirma campos, montante e comprovativos.",revision_conflict:"Este registo mudou noutra sessão. Atualiza antes de guardar.",finance_booking_not_found:"A proposta associada não existe.",finance_artist_mismatch:"O artista não coincide com a proposta associada."})[json.error]||json.error||"HTTP "+res.status);
 return json;
}
const bucket=x=>window.CaravelaWorkModel?.financeBucket(x)||(["settled","cancelled","done","completed"].includes(x.status)?"completed":"pending");
const action=(title,fn,cls="cc-neutral")=>{const b=el("button",title,cls);b.type="button";b.onclick=fn;return b};
const dateLabel=date=>date?date.split("-").reverse().join("/"):"";
function reviewAction(r,intent=""){
 window.dispatchEvent(new CustomEvent("caravela-finance-edit-review",{detail:{record:r,intent}}));
}
function render(){
 const box=$("cc-finance-metrics"),tabs=$("cc-finance-tabs"),list=$("cc-finance-list");
 box.replaceChildren();tabs.replaceChildren();list.replaceChildren();
 if(!loaded)return;
 if(!partial.includes("finance")){
  const totals=[
   ["A receber",rows.filter(x=>x.type==="income"&&x.status==="due").reduce((a,x)=>a+Number(x.amount),0)],
   ["Recebido",rows.filter(x=>x.type==="income"&&x.status==="settled").reduce((a,x)=>a+Number(x.amount),0)],
   ["A pagar",rows.filter(x=>x.type==="expense"&&x.status==="due").reduce((a,x)=>a+Number(x.amount),0)],
   ["Pago",rows.filter(x=>x.type==="expense"&&x.status==="settled").reduce((a,x)=>a+Number(x.amount),0)]
  ];
  for(const [label,value] of totals){const c=el("div",undefined,"cc-finance-metric");c.append(el("small",label),el("strong",fmt(value)));box.append(c);}
 }
 const all=[...reviews,...rows];
 for(const [key,label] of [["pending","A concluir"],["completed","Concluído"]]){
  const count=all.filter(x=>bucket(x)===key).length;
  const b=action(label+" · "+count,()=>{tab=key;render()});
  b.setAttribute("aria-pressed",String(tab===key));tabs.append(b);
 }
 const q=$("cc-finance-search").value.trim().toLocaleLowerCase("pt-PT");
 const matches=x=>bucket(x)===tab&&(!q||[x.title,x.artist,x.owner,x.category_note,x.next_step,x.notes,x.record?.notes].join(" ").toLocaleLowerCase("pt-PT").includes(q));
 const selected=rows.filter(matches).sort((a,b)=>tab==="pending"?(a.due_date||"9999").localeCompare(b.due_date||"9999"):String(b.settled_date||b.due_date||"").localeCompare(a.settled_date||a.due_date||""));
 const reviewList=reviews.filter(matches);
 if(!selected.length&&!reviewList.length){
  list.append(el("p",partial.length?"Sem resultados nos dados disponíveis; a consulta está incompleta.":tab==="pending"?"Sem trabalho financeiro por concluir.":"Sem registos financeiros concluídos.","cc-notice"));return;
 }
 if(reviewList.length){
  list.append(el("h3","Revisões financeiras"));
  for(const r of reviewList){
   const card=el("article",undefined,"cc-finance-card"),head=el("div",undefined,"cc-finance-item-head");
   const state=r.status==="cancelled"||r.record?.status==="cancelled"?"Cancelado":bucket(r)==="completed"?"Concluído":r.overdue?"Revisão vencida":"A concluir";
   head.append(el("strong",r.title),el("span",state,"cc-native-stage"));card.append(head);
   const detail=[r.artist||"Caravela",r.due_date?"Rever em "+dateLabel(r.due_date):"",r.kind==="finance"?"Revisão de movimento":"Revisão, sem lançamento contabilístico"].filter(Boolean).join(" · ");
   card.append(el("p",detail,"cc-finance-detail"),el("p",r.next_step||"Rever"));
   if(r.record?.notes)card.append(el("p",r.record.notes.split("Gmail:")[0].trim(),"cc-finance-detail"));
   if(r.notes)card.append(el("p",r.notes,"cc-finance-detail"));
   const controls=el("div",undefined,"cc-work-row-actions");
   if(bucket(r)==="pending")controls.append(action("Concluir revisão",()=>reviewAction(r,"done"),"cc-task-complete"),action("Editar revisão",()=>reviewAction(r)));
   else if(r.overlay)controls.append(action("Editar revisão",()=>reviewAction(r)));
   card.append(controls);list.append(card);
  }
 }
 if(selected.length){
  list.append(el("h3","Movimentos da agência"));
  for(const x of selected){
   const card=el("article",undefined,"cc-finance-card");
   const header=el("div",undefined,"cc-finance-item-head");header.append(el("strong",x.title),el("span",statuses[x.status],"cc-native-stage"));card.append(header);
   const date=x.status==="settled"&&x.settled_date?"Liquidado em "+dateLabel(x.settled_date):x.due_date?"Vencimento "+dateLabel(x.due_date):"";
   const detail=el("p",[types[x.type],categories[x.category],x.artist||"Caravela",date].filter(Boolean).join(" · "),"cc-finance-detail");
   const amount=el("div",fmt(x.amount),x.type==="income"?"cc-finance-positive":"cc-finance-negative");
   card.append(detail,amount);
   const controls=el("div",undefined,"cc-work-row-actions");
   controls.append(action("Editar",()=>openEditor(x)));
   if(bucket(x)==="pending")controls.append(action("Registar liquidação",()=>openEditor(x,"settled"),"cc-task-complete"));
   card.append(controls);list.append(card);
  }
 }
}
function addField(form,key,title,type,options,required=false){
 const label=el("label",title);const field=el(type==="select"?"select":"input");
 field.name=key;field.id="cc-finance-"+key;field.required=required;
 if(type==="select")for(const [value,name] of Object.entries(options)){const option=el("option",name);option.value=value;field.append(option)}
 else{field.type=type;if(type==="number"){field.min="0.01";field.step="0.01";field.max="10000000"}}
 label.append(field);form.append(label);return field;
}
function openEditor(entry=null,initialStatus=""){
 editing=entry;const shell=$("cc-finance-editor");shell.replaceChildren();shell.hidden=false;
 const form=el("form",undefined,"cc-finance-form");
 form.append(el("h3",entry?"Editar movimento":"Novo movimento"));
 const fields={};
 fields.title=addField(form,"title","Descrição","text",null,true);
 fields.type=addField(form,"type","Natureza","select",types,true);
 fields.category=addField(form,"category","Categoria","select",categories,true);
 fields.amount=addField(form,"amount","Montante (€)","number",null,true);
 fields.status=addField(form,"status","Situação","select",statuses,true);
 fields.artist=addField(form,"artist","Artista / projeto","text");
 fields.booking_id=addField(form,"booking_id","Associar a booking","select",{"":"Sem associação",...(entry?.booking_id&&!bookings.some(x=>x.id===entry.booking_id)?{[entry.booking_id]:"Associação atual (não consultada)"}:{}),...Object.fromEntries(bookings.map(x=>[x.id,x.contact_name+" · "+x.artist+" · "+x.subject]))});
 fields.due_date=addField(form,"due_date","Vencimento","date");
 fields.settled_date=addField(form,"settled_date","Data de liquidação","date");
 fields.reference=addField(form,"reference","Referência do comprovativo","text");
 fields.owner=addField(form,"owner","Registo interno","text");fields.owner.closest("label").hidden=true;
 fields.category_note=addField(form,"category_note","Nota de categoria","text");
 fields.notes=addField(form,"notes","Notas internas","text");
 const syncCategories=()=>{
  const appropriate=Object.entries(categories).filter(([key])=>fields.type.value==="income"
    ?["agency_commission","creative_service","other_income"].includes(key)
    :["travel","production","marketing","other_expense"].includes(key));
  const selected=fields.category.value;
  fields.category.replaceChildren();
  for(const [key,label] of appropriate){const option=el("option",label);option.value=key;fields.category.append(option)}
  if(appropriate.some(([key])=>key===selected))fields.category.value=selected;
 };
 fields.type.onchange=syncCategories;
 syncCategories();
 for(const [key,input] of Object.entries(fields))input.value=entry?.[key]??({type:"income",category:"agency_commission",status:"planned"}[key]||"");
 syncCategories();
 if(initialStatus)fields.status.value=initialStatus;
 if(entry?.category&&categories[entry.category])fields.category.value=entry.category;
 const hint=el("p","Seleciona «Liquidado» apenas quando confirmaste manualmente o pagamento. Nesse estado, data e referência são obrigatórias.","cc-lead");
 form.append(hint);
 const save=el("button","Guardar movimento","cc-primary");save.type="submit";
 const cancel=el("button","Cancelar","cc-neutral");cancel.type="button";cancel.onclick=()=>{shell.hidden=true;shell.replaceChildren()};
 const buttons=el("div",undefined,"cc-actions");buttons.append(save,cancel);form.append(buttons);
 const feedback=el("p",undefined,"status");feedback.setAttribute("role","status");form.append(feedback);
 form.onsubmit=async e=>{
  e.preventDefault();if(busy)return;
  const record=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value.trim()]));
  record.amount=money(record.amount);record.currency="EUR";
  if(entry){record.id=entry.id;record.revision=entry.revision}
  if(record.status==="settled"&&(!record.settled_date||!record.reference)){feedback.textContent="Indica a data e referência da liquidação.";return}
  busy=true;save.disabled=true;feedback.textContent="A guardar...";
  try{await call("finance",entry?"PATCH":"POST",record);shell.hidden=true;shell.replaceChildren();tab=bucket(record);await load();if(!partial.length)$("cc-finance-status").textContent="Movimento guardado com histórico de alterações."}
  catch(err){feedback.textContent=err.message}
  finally{busy=false;save.disabled=false}
 };
 shell.append(form);shell.scrollIntoView({behavior:"smooth",block:"start"});
}
async function load(){
 const gen=++loadEpoch;
 $("cc-finance-status").textContent="A consultar finanças…";
 const kinds=["finance","booking","agenda","work_items"];
 const records=await Promise.allSettled(kinds.map(kind=>call(kind,"GET")));
 if(gen!==loadEpoch)return;
 partial=kinds.filter((_,i)=>records[i].status!=="fulfilled");
 const get=i=>records[i].status==="fulfilled"?records[i].value.records||[]:[];
 rows=get(0);bookings=get(1);
 reviews=window.CaravelaWorkModel?.financialReviews({finance:rows,agenda:get(2),work_items:get(3)},today())||[];
 loaded=true;render();
 $("cc-finance-status").textContent=partial.length?"Alguns registos não puderam ser consultados. Os resultados podem estar incompletos.":"";
}
$("cc-finance-new").onclick=()=>openEditor();
$("cc-finance-search").oninput=render;
window.addEventListener("caravela-control-view-opened",e=>{if(e.detail?.view==="finance")void load()});
window.addEventListener("caravela-finance-review-saved",e=>{tab=bucket({status:e.detail?.status});render()});
for(const event of ["caravela-control-work-updated","caravela-control-agenda-updated","caravela-control-bridge-updated"])
 window.addEventListener(event,()=>{if(!root.hidden&&window.CaravelaControlSession?.authenticated)void load()});
window.addEventListener("caravela-control-signed-out",()=>{loadEpoch++;rows=[];bookings=[];reviews=[];loaded=false;tab="pending";partial=[];editing=null;$("cc-finance-editor").replaceChildren();$("cc-finance-editor").hidden=true;$("cc-finance-search").value="";$("cc-finance-status").textContent="";render()});
render();
})();
