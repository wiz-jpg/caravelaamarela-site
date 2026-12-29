/* Booking dates and private calendar blocks. Never infer availability from absence. */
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
const types={unavailable:"Indisponibilidade",meeting:"Reunião",rehearsal:"Ensaio",release:"Lançamento",interview:"Entrevista",deadline:"Prazo",other:"Outro"};
const states={planned:"Planeado",completed:"Concluído",cancelled:"Cancelado"};
const toolbar=make("div",undefined,"cc-agenda-toolbar");
function select(parent,label,values,initial=""){const wrap=make("label",label),el=make("select");for(const [v,t] of values){const o=make("option",t);o.value=v;el.append(o)}if(initial)el.value=initial;wrap.append(el);parent.append(wrap);return el}
const current=Number(today().slice(0,4));
const year=select(toolbar,"Período",[["upcoming","Próximos compromissos"],["all","Todos"],[String(current),String(current)],[String(current+1),String(current+1)]],"upcoming");
const artist=select(toolbar,"Artista",[["all","Todos"],["wc","WILDCHAINS"],["devil","Devil of a Woman"],["agency","Caravela Amarela"]]);
const kind=select(toolbar,"Mostrar",[["commitments","Compromissos"],["event","Concertos e datas negociadas"],["all","Tudo (inclui prazos)"],["confirmed","Confirmados / agendados"],["provisional","Em negociação / reservados"],["due","Prazos de booking"],["unavailable","Indisponibilidades"],["manual","Outros compromissos"]],"commitments");
const layout=select(toolbar,"Vista",[["month","Mensal"],["annual","Anual"],["list","Lista cronológica"]],"month");
const status=make("p","A consultar a agenda…","cc-lead");status.setAttribute("role","status");
const editor=make("section",undefined,"cc-agenda-editor");editor.hidden=true;
const list=make("div",undefined,"cc-agenda-list");
const refresh=make("button","Atualizar","cc-neutral");refresh.type="button";
const add=make("button","+ Novo compromisso","cc-primary");add.type="button";add.onclick=()=>openEditor();toolbar.append(refresh,add);
const legend=make("div",undefined,"cc-agenda-legend");for(const [state,label] of [["confirmed","Confirmado"],["provisional","Em negociação / reserva"],["professional","Compromisso"],["deadline","Prazo"],["unavailable","Indisponibilidade"]]){const pill=make("span",label);pill.dataset.commitment=state;legend.append(pill)}
const undated=make("details",undefined,"cc-work-details");
const calendarNav=make("div",undefined,"cc-calendar-nav");
const previous=make("button","‹ Anterior","cc-neutral"),next=make("button","Seguinte ›","cc-neutral"),jump=make("button","Hoje","cc-neutral"),monthTitle=make("strong","");
for(const b of [previous,next,jump])b.type="button";calendarNav.append(previous,monthTitle,next,jump);
let cursor=today().slice(0,7),initialCalendar=true;
const nextPanel=make("section",undefined,"cc-agenda-upcoming");
let showAllUpcoming=false;
view.append(nextPanel,toolbar,legend,status,calendarNav,editor,list,undated);
let bookings=[],manual=[],generation=0,loaded=false;
const fmt=d=>new Intl.DateTimeFormat("pt-PT",{day:"2-digit",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(d));
function openEditor(entry=null){
 editor.replaceChildren();editor.hidden=false;
 const form=make("form"),grid=make("div",undefined,"cc-field-grid");
 form.append(make("h3",entry?"Editar compromisso":"Novo compromisso"),grid);
 function input(key,label,type,initial="",required=false,max=180){
  const wrap=make("label",label),el=make(type==="textarea"?"textarea":"input");
  if(type!=="textarea")el.type=type;el.name=key;el.value=initial;el.required=required;el.maxLength=max;wrap.append(el);grid.append(wrap);return el;
 }
 const title=input("title","Título","text",entry?.title||"",true);
 const type=select(grid,"Tipo",Object.entries(types),entry?.kind||"meeting");
 const band=select(grid,"Projeto",[["WILDCHAINS","WILDCHAINS"],["Devil of a Woman","Devil of a Woman"],["Ambos","Ambos"],["Caravela Amarela","Caravela Amarela"]],entry?.artist||"Caravela Amarela");
 const start=input("start_date","Início","date",entry?.start_date||today(),true);
 const end=input("end_date","Fim (inclusive)","date",entry?.end_date||start.value,true);
 start.onchange=()=>{if(!end.value||end.value<start.value)end.value=start.value};
 const person=input("person","Pessoa / músico (opcional)","text",entry?.person||"",false,110);
 const owner=input("owner","Registo interno","text",entry?.owner||"",false,110);owner.closest("label").hidden=true;
 const note=input("notes","Notas","textarea",entry?.notes||"",false,1000);
 const state=select(grid,"Estado",Object.entries(states),entry?.status||"planned");
 const controls=make("div",undefined,"cc-actions"),save=make("button","Guardar","cc-primary");save.type="submit";
 const cancel=make("button","Cancelar","cc-neutral");cancel.type="button";cancel.onclick=()=>{editor.hidden=true;editor.replaceChildren()};
 controls.append(save,cancel);form.append(controls);const feedback=make("p","","status");feedback.setAttribute("role","status");form.append(feedback);
 const newId=entry?.id||crypto.randomUUID();
 form.onsubmit=async e=>{
  e.preventDefault();if(save.disabled)return;
  if(!validDate(start.value)||!validDate(end.value)||end.value<start.value){feedback.textContent="Confirma o intervalo de datas.";return}
  if(type.value==="unavailable"&&band.value==="Caravela Amarela"){feedback.textContent="Escolhe a banda afetada ou Ambos.";return}
  const record={id:newId,...(entry?{revision:entry.revision}:{}),title:title.value.trim(),kind:type.value,artist:band.value,start_date:start.value,end_date:end.value,person:person.value.trim(),owner:owner.value.trim(),notes:note.value.trim(),status:state.value};
  save.disabled=true;
  const version=generation;
  try{
   const response=await window.CaravelaNativeTransport.request("agenda",entry?"PATCH":"POST",record),data=await response.json();
   if(version!==generation)return;
   if(!response.ok||!data.ok||!data.record)throw Error(data.error||"Não foi possível guardar.");
   editor.hidden=true;editor.replaceChildren();await load();window.dispatchEvent(new Event("caravela-control-agenda-updated"));
  }catch(err){if(version===generation)feedback.textContent="Não foi possível guardar. "+String(err.message||err)+"; atualiza se outra sessão alterou o registo."}
  finally{save.disabled=false}
 };
 editor.append(form);editor.scrollIntoView({behavior:"smooth",block:"start"});title.focus();
}
function commitment(x){return x.kind==="unavailable"&&/reservad|provisóri/i.test(x.r.title)?"provisional":x.kind==="unavailable"?"unavailable":x.kind==="due"||x.r.kind==="deadline"?"deadline":x.kind==="event"?(x.r.stage==="confirmed"?"confirmed":"provisional"):"professional"}
function eventTitle(x){return x.kind==="event"||x.kind==="due"?x.r.contact_name:x.r.title}
function eventOpen(x){
 if(x.members?.length>1){
  const dialog=make("dialog",undefined,"cc-work-dialog"),body=make("div",undefined,"cc-work-form");
  body.append(make("h2",eventTitle(x)));for(const member of x.members){const b=make("button",member.r.artist+" · "+member.r.subject,"cc-neutral");b.type="button";b.onclick=()=>{dialog.close();eventOpen(member)};body.append(b)}
  const close=make("button","Fechar","cc-neutral");close.onclick=()=>dialog.close();body.append(close);dialog.append(body);dialog.addEventListener("close",()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();return;
 }
 const k=x.kind==="event"||x.kind==="due"?"booking":"agenda";const edit=()=>k==="booking"?window.dispatchEvent(new CustomEvent("caravela-board-open-booking",{detail:{record:x.r}})):openEditor(x.r);if(window.CaravelaFriendly)window.CaravelaFriendly.open(k,x.r,{edit,context:x.conflicts?.length?"Sobreposição a verificar: "+x.conflicts.map(eventTitle).join(" · "):""});else edit()}
function eventChip(x,day){const b=make("button",eventTitle(x),"cc-calendar-event");b.type="button";b.dataset.commitment=commitment(x);b.title=eventTitle(x)+" · "+(x.r.artist||"")+" · "+fmt(x.date);if(x.conflicts?.length){b.textContent="! "+eventTitle(x);b.title+=" · Sobreposição a verificar"}b.setAttribute("aria-label",b.title);b.onclick=()=>eventOpen(x);return b}
function monthGrid(month,events){
 const grid=make("div",undefined,"cc-calendar-grid");
 for(const day of ["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"])grid.append(make("span",day,"cc-calendar-weekday"));
 const first=new Date(month+"-01T12:00:00Z"),shift=(first.getUTCDay()+6)%7,days=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
 for(let i=0;i<shift;i++)grid.append(make("div",undefined,"cc-calendar-blank"));
 for(let n=1;n<=days;n++){const day=month+"-"+String(n).padStart(2,"0"),cell=make("div",undefined,"cc-calendar-day");if(day===today())cell.classList.add("cc-calendar-today");cell.append(make("strong",n));for(const x of events.filter(x=>x.date<=day&&x.end>=day))cell.append(eventChip(x,day));grid.append(cell)}
 return grid;
}
function renderUpcoming(items){
 nextPanel.replaceChildren(make("h3","Próximos compromissos"));
 const visible=showAllUpcoming?items:items.slice(0,8);
 if(!visible.length)nextPanel.append(make("p","Sem compromissos futuros registados.","cc-lead"));
 for(const x of visible){
  const row=make("button",undefined,"cc-agenda-upcoming-row");row.type="button";row.dataset.commitment=commitment(x);row.onclick=()=>eventOpen(x);
  const date=make("time",fmt(x.date)+(x.end!==x.date?" — "+fmt(x.end):""));date.dateTime=x.date;
  const time=x.kind==="manual"&&String(x.r.notes||"").match(/^\s*([01]?\d|2[0-3])h(?:([0-5]\d))?\b/i);
  if(time)date.append(make("small",time[1].padStart(2,"0")+"h"+(time[2]||"00")));
  const detail=make("span",undefined,"cc-agenda-upcoming-detail"),state=commitment(x);
  detail.append(make("strong",eventTitle(x)),make("small",(x.bands.length===2?"WILDCHAINS + Devil of a Woman":x.r.artist||"Caravela Amarela")+" · "+(state==="confirmed"?"Confirmado":state==="provisional"?(x.kind==="event"?"Em negociação · por confirmar":"Reserva provisória"):(types[x.r.kind]||"Compromisso")+" · Agendado")));
  row.append(date,detail,make("span","›","cc-agenda-upcoming-arrow"));nextPanel.append(row);
 }
 if(items.length>8){const toggle=make("button",showAllUpcoming?"Mostrar menos":"Ver todos ("+items.length+")","cc-neutral");toggle.type="button";toggle.onclick=()=>{showAllUpcoming=!showAllUpcoming;renderUpcoming(items)};nextPanel.append(toggle)}
}
function draw(){
 if(!loaded)return;
 list.replaceChildren();const all=[];
 for(const r of bookings){
  if(["closed","declined","paused"].includes(r.stage))continue;
  if(["confirmed","negotiating","reply_reported","sent_verified","contact_reported"].includes(r.stage)&&validDate(r.event_date))all.push({r,date:r.event_date,end:validDate(r.event_end_date)&&r.event_end_date>=r.event_date?r.event_end_date:r.event_date,kind:"event",bands:bands(r.artist)});
  if(r.stage!=="confirmed"&&validDate(r.due_date))all.push({r,date:r.due_date,end:r.due_date,kind:"due",bands:bands(r.artist)});
 }
 for(const r of manual)if(r.status!=="cancelled"&&validDate(r.start_date)&&validDate(r.end_date))all.push({r,date:r.start_date,end:r.end_date,kind:r.kind==="unavailable"?"unavailable":"manual",bands:bands(r.artist)});
 // Alternative proposals are one event, not overlapping concerts.
 const model=window.CaravelaWorkModel;
 if(model){
  const source=all.filter(x=>x.kind==="event"||x.kind==="due"),other=all.filter(x=>x.kind!=="event"&&x.kind!=="due");
  const grouped=new Map();
  for(const x of source){const key=model.bookingEventKey(x.r)+"|"+x.kind+"|"+x.date;if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(x)}
  for(const members of grouped.values()){
   const first=members.find(x=>x.r.stage==="confirmed")||members[0],bands=[...new Set(members.flatMap(x=>x.bands))];
   other.push({...first,bands,members,end:members.map(x=>x.end).sort().at(-1)});
  }
  all.splice(0,all.length,...other);
 }
 for(const x of all)if(x.kind==="event"&&x.bands.length)x.conflicts=all.filter(y=>y!==x&&y.r.id!==x.r.id&&["event","unavailable"].includes(y.kind)&&y.r.status!=="completed"&&y.date<=x.end&&y.end>=x.date&&y.bands.some(b=>x.bands.includes(b)));
 const years=new Set([current,current+1]);for(const x of all){years.add(Number(x.date.slice(0,4)));years.add(Number(x.end.slice(0,4)))}
 const keep=year.value;year.replaceChildren();for(const [v,t] of [["upcoming","Próximos compromissos"],["all","Todos"],...[...years].sort((a,b)=>a-b).map(y=>[String(y),String(y)])]){const opt=make("option",t);opt.value=v;year.append(opt)}year.value=keep||"upcoming";
 const stamp=today();
 const upcoming=x=>x.r.status!=="completed"&&(x.end>=stamp||x.kind==="due"||x.r.kind==="deadline"&&x.r.status==="planned");
 const reserved=x=>x.kind==="unavailable"&&/reservad|provisóri/i.test(x.r.title);
 const matchesKind=x=>model.agendaMatchesKind(x,kind.value);
 renderUpcoming(model.agendaUpcoming(all,stamp));
 const chosen=all.filter(x=>(year.value==="upcoming"?upcoming(x):year.value==="all"||x.date<=year.value+"-12-31"&&x.end>=year.value+"-01-01")&&(artist.value==="all"||x.bands.includes(artist.value)||artist.value==="agency"&&x.r.artist==="Caravela Amarela")&&matchesKind(x)).sort((a,b)=>a.date.localeCompare(b.date)||a.kind.localeCompare(b.kind));
 const missing=bookings.filter(r=>["negotiating","reply_reported","sent_verified","contact_reported","confirmed"].includes(r.stage)&&!validDate(r.event_date)&&(year.value==="all"||year.value==="upcoming"||r.booking_year===year.value)&&(artist.value==="all"||bands(r.artist).includes(artist.value)));
 undated.replaceChildren(make("summary","Negociações sem data do evento ("+missing.length+")"));
 for(const r of missing){const row=make("p",r.contact_name+" · "+r.artist+" · "+(r.next_step||"Confirmar data do evento"));const open=make("button","Info","cc-neutral");open.type="button";open.onclick=()=>window.dispatchEvent(new CustomEvent("caravela-board-open-booking",{detail:{record:r}}));row.append(open);undated.append(row)}
 undated.hidden=!missing.length;
 status.textContent=chosen.length+" entradas"+(missing.length?" · "+missing.length+" negociações sem data definida":"")+".";
 calendarNav.hidden=layout.value==="list";
 if(layout.value!=="list"){
  const y=year.value;if(/^\d{4}$/.test(y)&&cursor.slice(0,4)!==y)cursor=y+"-01";
  if(initialCalendar){initialCalendar=false;if(y==="upcoming"&&chosen.length&&!chosen.some(x=>x.date.slice(0,7)===cursor))cursor=chosen[0].date.slice(0,7)}
  const displayed=layout.value==="month"?new Intl.DateTimeFormat("pt-PT",{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(cursor+"-01T12:00:00Z")):cursor.slice(0,4);
  monthTitle.textContent=displayed;
  if(layout.value==="month")list.append(monthGrid(cursor,chosen));
  else{
   const annual=make("div",undefined,"cc-calendar-year");
   for(let m=1;m<=12;m++){const month=cursor.slice(0,4)+"-"+String(m).padStart(2,"0"),box=make("section",undefined,"cc-calendar-month"),last=new Date(Date.UTC(Number(cursor.slice(0,4)),m,0)).toISOString().slice(0,10),events=chosen.filter(x=>x.date<=last&&x.end>=month+"-01");
    const go=make("button",new Intl.DateTimeFormat("pt-PT",{month:"long",timeZone:"UTC"}).format(new Date(month+"-01T12:00:00Z")),"cc-calendar-month-title");go.type="button";go.onclick=()=>{cursor=month;layout.value="month";draw()};box.append(go,make("small",events.length+" compromissos"));
    for(const x of events){const b=eventChip(x);b.textContent=(x.conflicts?.length?"! ":"")+(x.date<month+"-01"?"1":x.date.slice(8))+" · "+eventTitle(x);box.append(b)}annual.append(box)}
   list.append(annual);
  }
  return;
 }
 let shown=0;
 const drawNext=()=>{
 for(const x of chosen.slice(shown,shown+30)){
  const row=make("article",undefined,"cc-agenda-row");row.dataset.band=x.bands.length===2?"both":x.bands[0]||"other";
  row.dataset.commitment=reserved(x)?"provisional":x.kind==="unavailable"?"unavailable":x.kind==="due"||x.r.kind==="deadline"?"deadline":x.kind==="event"?(x.r.stage==="confirmed"?"confirmed":"provisional"):"professional";
  const date=make("time",fmt(x.date)+(x.end!==x.date?" — "+fmt(x.end):""));date.dateTime=x.date;
  const details=make("div");
  const isBooking=x.kind==="event"||x.kind==="due";
  details.append(make("strong",isBooking?x.r.contact_name+" · "+(x.r.subject||"Proposta"):x.r.title),make("small",(x.r.artist||"Artista por definir")+" · "+(x.kind==="due"?"Prazo: "+(x.r.next_step||"Rever"):x.kind==="event"?labels[x.r.stage]||"Estado por rever":reserved(x)?"Reserva provisória":types[x.r.kind]+" · "+states[x.r.status])));
  if(x.r.person)details.append(make("small",x.r.person));
  if(x.kind==="event"&&x.bands.length){
   const conflicts=all.filter(y=>y!==x&&y.r.id!==x.r.id&&["event","unavailable"].includes(y.kind)&&y.r.status!=="completed"&&y.date<=x.end&&y.end>=x.date&&y.bands.some(b=>x.bands.includes(b)));
   if(conflicts.length)details.append(make("p","Sobreposição a validar: "+conflicts.map(y=>y.r.title||y.r.contact_name).slice(0,3).join(" · "),"cc-agenda-alert"));
  }
  if(x.kind==="event"&&x.r.stage!=="confirmed")details.append(make("small","Data em consideração · não é confirmação"));
  if(x.kind==="unavailable"&&/reservad|provisóri/i.test(x.r.title))details.append(make("small","Reserva interna · não é concerto confirmado"));
  const button=make("button",isBooking?"Abrir negociação":"Editar","cc-neutral");button.type="button";
  button.textContent="Info";button.onclick=()=>eventOpen(x);
  row.append(date,details,button);list.append(row);
 }
 shown=Math.min(chosen.length,shown+30);
 more.hidden=shown>=chosen.length;
 more.textContent="Ver mais ("+(chosen.length-shown)+")";
 list.append(more);
 };
 const more=make("button","Ver mais","cc-neutral");more.type="button";more.onclick=()=>{more.remove();drawNext()};
 if(chosen.length)drawNext();
 else list.append(make("p","Sem datas registadas para estes filtros.","cc-lead"));
}
async function load(){
 const t=window.CaravelaNativeTransport;if(!t)return;
 const version=++generation;refresh.disabled=true;add.disabled=true;status.textContent="A consultar Booking e Agenda…";
 try{
  const [book,cal]=await Promise.all([t.request("booking","GET"),t.request("agenda","GET")]);
  if(!book.ok||!cal.ok)throw Error("Dados operacionais indisponíveis");
  const [b,c]=await Promise.all([book.json(),cal.json()]);if(version!==generation)return;
  if(!b.ok||!c.ok)throw Error("Dados operacionais indisponíveis");
  bookings=b.records||[];manual=c.records||[];loaded=true;draw();
 }catch(e){if(version===generation){loaded=false;list.replaceChildren();nextPanel.replaceChildren();status.textContent="Não foi possível consultar a agenda. "+String(e.message||e)}}
 finally{if(version===generation){refresh.disabled=false;add.disabled=false}}
}
function move(delta){const d=new Date(cursor+"-01T12:00:00Z");d.setUTCMonth(d.getUTCMonth()+delta*(layout.value==="annual"?12:1));cursor=d.toISOString().slice(0,7);year.value="all";draw()}
previous.onclick=()=>move(-1);next.onclick=()=>move(1);jump.onclick=()=>{cursor=today().slice(0,7);year.value="upcoming";draw()};
for(const el of [year,artist,kind,layout])el.onchange=draw;
refresh.onclick=()=>void load();
window.addEventListener("caravela-friendly-edit-agenda",e=>{if(e.detail?.record?.id)openEditor(e.detail.record)});
window.addEventListener("caravela-control-view-opened",e=>{if(e.detail?.view==="agenda")void load()});
for(const event of ["caravela-control-booking-updated","caravela-control-agenda-updated","caravela-control-bridge-updated"])
 window.addEventListener(event,()=>{if(!view.hidden)void load();else loaded=false});
window.addEventListener("caravela-control-signed-out",()=>{generation++;bookings=[];manual=[];loaded=false;initialCalendar=true;cursor=today().slice(0,7);list.replaceChildren();nextPanel.replaceChildren();showAllUpcoming=false;editor.replaceChildren();editor.hidden=true;status.textContent="Inicia sessão.";refresh.disabled=false;add.disabled=true});
})();

