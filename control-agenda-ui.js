/* Read-only agenda projection of native booking: no invented dates, no duplicate writes. */
(()=>{
"use strict";
const view=document.getElementById("cc-view-agenda");if(!view)return;
const make=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=String(text);if(cls)el.className=cls;return el};
const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Lisbon",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const validDate=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
function bands(artist){
 const s=String(artist||"").toLowerCase();
 if(/\bambos\b|\bboth\b|double.bill/.test(s)||s.includes("wildchains")&&s.includes("devil"))return ["wc","devil"];
 if(s.includes("wildchains"))return ["wc"];
 if(s.includes("devil of a woman"))return ["devil"];
 return [];
}
const labels={research:"Por avaliar",draft:"Proposta em preparação",contact_reported:"Contacto por verificar",sent_verified:"Proposta enviada",reply_reported:"Resposta por verificar",negotiating:"Em negociação",confirmed:"Confirmado",declined:"Recusado",closed:"Encerrado",paused:"Em pausa"};
const toolbar=make("div",undefined,"cc-agenda-toolbar");
function select(label,values){const wrap=make("label",label),el=make("select");for(const [v,t] of values){const o=make("option",t);o.value=v;el.append(o)}wrap.append(el);toolbar.append(wrap);return el}
const year=select("Ano",[[String(Number(today().slice(0,4))),today().slice(0,4)],[String(Number(today().slice(0,4))+1),String(Number(today().slice(0,4))+1)],["all","Todos"]]);year.value=String(Number(today().slice(0,4))+1);
const artist=select("Artista",[["all","Todos"],["wc","WILDCHAINS"],["devil","Devil of a Woman"]]);
const kind=select("Mostrar",[["all","Concertos e prazos"],["event","Datas de concertos"],["due","Prazos de booking"]]);
const status=make("p","A aguardar sessão privada.","cc-lead");status.setAttribute("role","status");
const list=make("div",undefined,"cc-agenda-list");
const refresh=make("button","Atualizar","cc-neutral");refresh.type="button";toolbar.append(refresh);
view.append(toolbar,status,list);
let records=[],generation=0,loaded=false;
function draw(){
 if(!loaded)return;
 list.replaceChildren();const all=[];
 for(const r of records){
  if(["closed","declined","paused"].includes(r.stage))continue;
  if(validDate(r.event_date))all.push({r,date:r.event_date,kind:"event",bands:bands(r.artist)});
  if(r.stage!=="confirmed"&&validDate(r.due_date))all.push({r,date:r.due_date,kind:"due",bands:bands(r.artist)});
 }
 const chosen=all.filter(x=>(year.value==="all"||x.date.startsWith(year.value+"-"))&&(artist.value==="all"||x.bands.includes(artist.value))&&(kind.value==="all"||x.kind===kind.value)).sort((a,b)=>a.date.localeCompare(b.date)||a.kind.localeCompare(b.kind));
 const missing=records.filter(r=>!["closed","declined","paused"].includes(r.stage)&&!validDate(r.event_date)&&!validDate(r.due_date)).length;
 status.textContent=chosen.length+" entradas registadas · "+missing+" negociações sem data ou prazo (consultar Booking). Não representa a disponibilidade completa dos músicos.";
 for(const x of chosen){
  const row=make("article",undefined,"cc-agenda-row");row.dataset.band=x.bands.length===2?"both":x.bands[0]||"other";
  const date=make("time",new Intl.DateTimeFormat("pt-PT",{day:"2-digit",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(x.date)));date.dateTime=x.date;
  const details=make("div");details.append(make("strong",x.r.contact_name+" · "+(x.r.subject||"Proposta")),make("small",(x.r.artist||"Artista por definir")+" · "+(x.kind==="due"?"Prazo: "+(x.r.next_step||"Rever"):labels[x.r.stage]||"Estado por rever")));
  if(x.kind==="event"&&x.bands.length&&all.some(y=>y!==x&&y.kind==="event"&&y.date===x.date&&y.r.id!==x.r.id&&y.bands.some(b=>x.bands.includes(b))))details.append(make("p","Datas sobrepostas: confirmar se são propostas alternativas ou conflito real.","cc-agenda-alert"));
  const button=make("button","Abrir Booking","cc-neutral");button.type="button";button.onclick=()=>window.CaravelaControlApp?.openView("booking");
  row.append(date,details,button);list.append(row);
 }
 if(!chosen.length)list.append(make("p","Sem datas registadas para estes filtros.","cc-lead"));
}
async function load(){
 const t=window.CaravelaNativeTransport;if(!t)return;
 const version=++generation;refresh.disabled=true;status.textContent="A consultar Booking…";
 try{const response=await t.request("booking","GET");if(!response.ok)throw Error("Booking indisponível");
  const data=await response.json();if(version!==generation)return;
  records=data.records||[];loaded=true;draw();
 }catch(e){if(version===generation){loaded=false;list.replaceChildren();status.textContent="Não foi possível consultar a agenda. "+String(e.message||e)}}
 finally{if(version===generation)refresh.disabled=false}
}
for(const el of [year,artist,kind])el.onchange=draw;
refresh.onclick=()=>void load();
window.addEventListener("caravela-control-view-opened",e=>{if(e.detail?.view==="agenda")void load()});
window.addEventListener("caravela-control-booking-updated",()=>{if(!view.hidden)void load();else loaded=false});
window.addEventListener("caravela-control-signed-out",()=>{generation++;records=[];loaded=false;list.replaceChildren();status.textContent="Inicia sessão.";refresh.disabled=false});
})();
