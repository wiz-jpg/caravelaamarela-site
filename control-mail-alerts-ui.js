/* Correspondence summaries; no Gmail credentials, raw messages or send actions. */
(()=>{
"use strict";
const view=document.getElementById("cc-view-inbox");if(!view)return;
const mk=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const button=(text,fn)=>{const b=mk("button",text,"cc-neutral");b.type="button";b.addEventListener("click",fn);return b};
const wrap=mk("div",undefined,"cc-mail-alerts"),bar=mk("div",undefined,"cc-actions"),info=mk("p","","cc-lead"),list=mk("div"),filter=mk("select");
for(const [v,t] of [["open","Por tratar"],["waiting","Follow-ups"],["all","Todas"],["closed","Concluídas / arquivadas"]]){const opt=mk("option",t);opt.value=v;filter.append(opt)}
filter.setAttribute("aria-label","Filtrar notificações");
bar.append(filter,button("Atualizar",()=>void load()));wrap.append(bar,info,list);view.append(wrap);
let records=[],epoch=0,busy=false;
const labels={high:"Alta",medium:"Normal",low:"Baixa"},states={new:"Por tratar",waiting:"Follow-up",done:"Concluída",archived:"Arquivada"};
const types={reply:"Resposta",action:"Ação",decision:"Decisão interna",waiting:"Aguardar",archive:"Arquivar",deadline:"Prazo"};
function today(){const d=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Lisbon",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());return ["year","month","day"].map(k=>d.find(x=>x.type===k).value).join("-")}
async function request(method="GET",body){return fetch("/api/control/mail/alerts",{method,credentials:"same-origin",cache:"no-store",headers:{"X-Caravela-Request":"1",...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})})}
function render(){
 list.replaceChildren();const stamp=today(),v=filter.value;
 const open=r=>r.status==="new"||r.status==="waiting"&&r.review_date<=stamp;
 const shown=records.filter(r=>v==="all"||v==="open"&&open(r)||v==="waiting"&&r.status==="waiting"||v==="closed"&&["done","archived"].includes(r.status)).sort((a,b)=>({high:0,medium:1,low:2}[a.priority]-{high:0,medium:1,low:2}[b.priority])||b.source_date.localeCompare(a.source_date));
 info.textContent=records.filter(open).length+" por tratar · "+records.filter(r=>r.status==="waiting"&&r.review_date>stamp).length+" follow-ups futuros. Concluir uma notificação não altera o booking.";
 if(!shown.length){list.append(mk("p","Sem notificações neste filtro.","cc-lead"));return}
 for(const r of shown){
  const card=mk("article",undefined,"cc-mail-alert-card"),top=mk("div",undefined,"cc-mail-alert-meta");
  top.append(mk("span",labels[r.priority]+" · "+states[r.status]+" · "+types[r.kind]),mk("span",r.source_date+" · "+r.artist));card.append(top,mk("h3",r.title),mk("p",r.contact_name+(r.contact_email?" · "+r.contact_email:"")),mk("p",r.summary));
  const next=mk("p");next.append(mk("strong","Próximo passo: "),document.createTextNode(r.next_step));card.append(next);
  if(r.review_date)card.append(mk("p","Data de revisão: "+r.review_date+" (interna salvo indicação no resumo)."));
  if(r.suggested_reply){const details=mk("details"),s=mk("summary","Minuta sugerida (não enviada)"),pre=mk("p",r.suggested_reply,"cc-mail-alert-draft");details.append(s,pre);card.append(details)}
  const actions=mk("div",undefined,"cc-actions"),source=mk("a","Email de origem");source.href=r.evidence_reference;source.target="_blank";source.rel="noopener noreferrer";actions.append(source);
  if(["new","waiting"].includes(r.status)){
   actions.append(button("Concluir",()=>void setStatus(r,"done","")),button("Arquivar",()=>void setStatus(r,"archived","")));
   const date=mk("input");date.type="date";date.min=stamp;date.value=r.review_date>=stamp?r.review_date:"";date.setAttribute("aria-label","Data de follow-up");actions.append(date,button("Passar para follow-up",()=>{if(!date.value||date.value<stamp){date.reportValidity();info.textContent="Escolhe uma data de revisão válida.";return}void setStatus(r,"waiting",date.value)}));
  }else actions.append(button("Reabrir",()=>void setStatus(r,"new","")));
  card.append(actions);list.append(card);
 }
}
async function load(){
 const n=++epoch;records=[];list.replaceChildren();info.textContent="A consultar notificações…";
 try{const res=await request(),d=await res.json();if(n!==epoch)return;if(!res.ok||!d.ok||!Array.isArray(d.records))throw Error();records=d.records;render()}
 catch{if(n===epoch)info.textContent="Não foi possível consultar a caixa de entrada. Tenta atualizar."}
}
async function setStatus(record,status,review_date){
 if(busy)return;busy=true;const n=epoch;
 try{const res=await request("PATCH",{id:record.id,revision:record.revision,status,review_date});if(n!==epoch)return;if(!res.ok){if(res.status===409){await load();info.textContent="A notificação foi alterada por outra pessoa. Revê o estado atual.";return}throw Error()}await load()}
 catch{if(n===epoch)info.textContent="Não foi possível guardar a alteração. Atualiza antes de tentar novamente."}finally{busy=false}
}
filter.addEventListener("change",render);
window.addEventListener("caravela-control-view-opened",e=>{if(e.detail?.view==="inbox")void load();else{epoch++;records=[];list.replaceChildren()}});
window.addEventListener("caravela-control-signed-out",()=>{epoch++;records=[];busy=false;list.replaceChildren();info.textContent=""});
})();
