/* Radar da Caravela: official discovery sources + human-managed calls.
 * No background scraping, no inferred open status, no application submission. */
(()=>{"use strict";
 const view=document.getElementById("cc-view-opportunities");if(!view)return;
 const mk=(tag,t,cls)=>{const x=document.createElement(tag);if(t!==undefined)x.textContent=t;if(cls)x.className=cls;return x};
 const official=[
  {title:"DGARTES · Apoio a Projetos – Internacionalização",provider:"DGARTES",
   kind:"international",url:"https://www.dgartes.gov.pt/pt/apoio/9487",
   note:"O concurso de 2026 já teve decisão final. Verificar novo aviso e elegibilidade antes de planear qualquer candidatura.",
   tags:"internacionalização música circulação projetos"},
  {title:"DGARTES · Concursos e candidaturas",provider:"DGARTES",kind:"grant",
   url:"https://www.dgartes.gov.pt/pt/vnode/1",
   note:"Consulta geral de avisos oficiais. Nem todos os concursos se aplicam a bandas de rock ou a pessoas singulares.",
   tags:"candidaturas avisos apoio financeiro música"},
  {title:"Fundação GDA · Showcases Internacionais",provider:"Fundação GDA",kind:"showcase",
   url:"https://www.fundacaogda.pt/internacionalizacao/showcases-internacionais/",
   note:"Programa para apresentação em festivais internacionais de showcase. Confirmar orçamento disponível e regras atuais.",
   tags:"showcase internacional música bandas"},
  {title:"Europa Criativa Portugal · Concursos",provider:"Europa Criativa Portugal",
   kind:"international",url:"https://europacriativa.eu/",
   note:"Pesquisar concursos de cultura e mobilidade e ler critérios específicos antes de candidatar.",
   tags:"mobilidade culture moves europe financiamento circulação"},
  {title:"Culture Moves Europe",provider:"Comissão Europeia",
   kind:"international",url:"https://culture.ec.europa.eu/culture-moves-europe",
   note:"Fonte europeia de oportunidades de mobilidade; confirmar elegibilidade e calendário na convocatória oficial.",
   tags:"europa mobilidade profissionais artistas"}
 ];
 const kindLabels={international:"Internacionalização / mobilidade",grant:"Apoio / financiamento",
  showcase:"Showcase",contest:"Concurso",program:"Programa",other:"Outro"};
 const states={research:"A investigar",interesting:"Relevante",preparing:"A preparar candidatura",
  submitted:"Submetida (declarado)",awarded:"Aprovada (declarado)",declined:"Recusada",closed:"Fechada / arquivada"};
 const box=mk("div",undefined,"cc-radar");
 box.append(mk("h2","Radar de oportunidades"),
  mk("p","Encontrar apoios, showcases e candidaturas relevantes para o roster. As fontes são pontos de pesquisa, não provas de candidaturas abertas.","cc-lead"));
 const tools=mk("div",undefined,"cc-radar-tools");
 const query=mk("input");query.type="search";query.placeholder="Pesquisar apoios, programas, países, artistas…";
 query.setAttribute("aria-label","Pesquisar fontes e oportunidades");
 const create=mk("button","+ Guardar oportunidade","cc-primary");create.type="button";
 const reload=mk("button","Atualizar e pesquisar novos","cc-primary");reload.type="button";
 const searchYear=mk("select");searchYear.setAttribute("aria-label","Ano da pesquisa");
 const stamp=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Lisbon",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const thisYear=Number(stamp().slice(0,4));for(const y of [thisYear,thisYear+1]){const o=mk("option",String(y));o.value=String(y);searchYear.append(o)}
 searchYear.value=String(Number(stamp().slice(5,7))>=10?thisYear+1:thisYear);
 const territory=mk("select");territory.setAttribute("aria-label","Território da pesquisa");
 for(const [v,label] of [["EU","Europa"],["PT","Portugal"],["ES","Espanha"],["FR","França"]]){const o=mk("option",label);o.value=v;territory.append(o)}
 tools.append(query,create);const searchTools=mk("div",undefined,"cc-radar-tools cc-open-call-search");searchTools.append(searchYear,territory,reload);box.append(tools,searchTools);
 const discovery=mk("section",undefined,"cc-radar-tracked");discovery.hidden=true;
 const discoveryTitle=mk("h3","Novas oportunidades a verificar"),discoveryStatus=mk("p","","cc-lead");discoveryStatus.setAttribute("role","status");
 const discoveryList=mk("div",undefined,"cc-radar-grid");discovery.append(discoveryTitle,discoveryStatus,discoveryList);
 const sources=mk("details",undefined,"cc-radar-sources cc-radar-source-drawer");
 sources.append(mk("summary","Fontes oficiais para investigar · "+official.length+" referências"));
 const sourceList=mk("div",undefined,"cc-radar-grid");sources.append(sourceList);
 const tracked=mk("section",undefined,"cc-radar-tracked");
 tracked.append(mk("h3","Open calls a acompanhar"));
 const status=mk("p","","cc-lead");status.setAttribute("role","status");
 const trackedList=mk("div",undefined,"cc-radar-grid");tracked.append(status,trackedList);
 const submitted=mk("section",undefined,"cc-radar-tracked"),submittedList=mk("div",undefined,"cc-radar-grid");
 submitted.append(mk("h3","Candidaturas submetidas · aguardar resultados"),submittedList);
 const expired=mk("details",undefined,"cc-radar-tracked cc-board-secondary"),expiredSummary=mk("summary","Expirados"),expiredList=mk("div",undefined,"cc-radar-grid");
 expired.append(expiredSummary,expiredList);
 const inactive=mk("details",undefined,"cc-radar-tracked cc-board-secondary"),inactiveSummary=mk("summary","Decisões / histórico"),inactiveList=mk("div",undefined,"cc-radar-grid");
 inactive.append(inactiveSummary,inactiveList);
 const editShell=mk("div",undefined,"cc-radar-editor");editShell.hidden=true;
 box.append(tracked,submitted,discovery,expired,inactive,sources,editShell);
 view.querySelector(".cc-panel-head")?.after(box);
 let rows=[],busy=false,ready=false,loadEpoch=0,searchEpoch=0,searching=false,leads=[],renderedDay="";
 const search=()=>query.value.trim().toLocaleLowerCase("pt-PT");
 const includes=(s,q)=>!q||s.toLocaleLowerCase("pt-PT").includes(q);
 function externalLink(url,label){
  const a=mk("a",label,"cc-radar-source-link");
  a.href=url;a.target="_blank";a.rel="noopener noreferrer";return a;
 }
 function render(){
  const q=search();sourceList.replaceChildren();trackedList.replaceChildren();submittedList.replaceChildren();expiredList.replaceChildren();inactiveList.replaceChildren();
  if(q)sources.open=true;
  const matches=official.filter(s=>includes([s.title,s.provider,s.note,s.tags].join(" "),q));
  for(const source of matches){
   const card=mk("article",undefined,"cc-radar-item");
   card.append(mk("strong",source.title),mk("small",kindLabels[source.kind]),
    mk("p",source.note,"cc-lead"));
   const acts=mk("div",undefined,"cc-radar-actions");
   acts.append(externalLink(source.url,"Consultar fonte oficial"));
   const capture=mk("button","Registar oportunidade","cc-neutral");capture.type="button";
   capture.onclick=()=>edit({title:source.title,provider:source.provider,kind:source.kind,
    source_url:source.url,status:"research"});
   acts.append(capture);card.append(acts);sourceList.append(card);
  }
  if(!matches.length)sourceList.append(mk("p","Nenhuma fonte coincide com a pesquisa.","cc-lead"));
  const filtered=rows.filter(r=>includes([r.title,r.provider,r.artist,r.country,r.next_step,
    r.status,r.notes,r.eligibility_note].join(" "),q));
  const model=window.CaravelaWorkModel;if(!model)return;
  const day=stamp(),bucket=r=>model.opportunityBucket(r,day);renderedDay=day;
  const sorted=filtered.sort(model.compareOpportunityDeadlines);
  const lists={active:trackedList,submitted:submittedList,expired:expiredList,history:inactiveList};
  const counts={active:0,submitted:0,expired:0,history:0};
  const openRecords=sorted.filter(x=>bucket(x)==="active"&&window.CaravelaOpportunityCheck?.open(x,day));
  for(const row of sorted){
   const group=bucket(row);counts[group]++;
   const card=mk("article",undefined,"cc-radar-item cc-radar-saved");
   if(row.deadline){
    const due=mk("time",row.deadline.split("-").reverse().join("/"),"cc-call-deadline");due.dateTime=row.deadline;
    const days=Math.round((Date.parse(row.deadline)-Date.parse(day))/86400000);
    if(group==="active"){due.dataset.urgency=days<=7?"soon":"normal";due.append(mk("small",days===0?"Fecha hoje":days===1?"Fecha amanhã":"Fecha em "+days+" dias"))}
    if(group==="expired")due.append(mk("small",days<0?"Prazo terminado":"Abertura encerrada"));
    card.append(due);
   }else card.append(mk("small","Prazo por confirmar","cc-call-no-deadline"));
   card.append(mk("strong",row.title),mk("small",row.provider+" · "+(kindLabels[row.kind]||row.kind)));
   card.append(mk("span",group==="expired"?"Expirada / encerrada":states[row.status]||row.status,"cc-radar-state"));
   if(row.artist)card.append(mk("small","Artista: "+row.artist));
   if(row.review_date&&["active","submitted"].includes(group))card.append(mk("small",(group==="submitted"?"Rever resultados: ":"Revisão interna: ")+row.review_date.split("-").reverse().join("/")));
   if(openRecords.includes(row))card.append(mk("small","Abertura verificada em: "+row.open_verified_on));
   else if(group==="submitted")card.append(mk("small","Acompanhar decisão"));
   else if(group==="active")card.append(mk("small","Abertura por verificar · consultar fonte"));
   else if(group==="expired"&&row.availability==="closed_verified")card.append(mk("small","Encerramento confirmado na fonte"));
   if(group==="active"||group==="submitted")card.append(mk("p",row.next_step,"cc-lead"));
   else if(group==="expired")card.append(mk("small","Prazo encerrado · consultar histórico em Info."));
   const acts=mk("div",undefined,"cc-radar-actions");acts.append(externalLink(row.source_url,"Consultar fonte"));
   const button=mk("button","Info","cc-neutral");button.type="button";
   button.onclick=()=>window.CaravelaFriendly?window.CaravelaFriendly.open("opportunities",row,{edit:()=>edit(row)}):edit(row);acts.append(button);card.append(acts);
   lists[group].append(card);
  }
  if(!counts.active)trackedList.append(mk("p","Sem oportunidades ativas neste filtro.","cc-lead"));
  submitted.hidden=!counts.submitted;
  expiredSummary.textContent="Expirados ("+counts.expired+")";
  inactiveSummary.textContent="Decisões / histórico ("+counts.history+")";
  if(!counts.expired)expiredList.append(mk("p","Sem candidaturas expiradas.","cc-lead"));
  if(!counts.history)inactiveList.append(mk("p","Sem decisões ou registos arquivados.","cc-lead"));
  if(ready)status.textContent=counts.active+" a acompanhar · "+openRecords.length+" abertas e verificadas.";
  renderDiscovery();
 }
 function urlKey(value){
  try{const u=new URL(value);u.hash="";for(const k of [...u.searchParams.keys()])if(/^utm_|^(fbclid|gclid)$/i.test(k))u.searchParams.delete(k);u.searchParams.sort();return u.hostname.replace(/^www\./,"")+u.pathname.replace(/\/$/,"")+u.search}
  catch{return String(value||"")}
 }
 function renderDiscovery(){
  discoveryList.replaceChildren();
  const known=new Set(rows.map(r=>urlKey(r.source_url))),seen=new Set();
  for(const lead of leads){
   const key=urlKey(lead.url);if(known.has(key)||seen.has(key))continue;seen.add(key);
   const card=mk("article",undefined,"cc-radar-item");
   card.append(mk("strong",lead.title),mk("small",lead.source_host+" · Abertura e prazo por confirmar"),mk("p",lead.description,"cc-lead"));
   const acts=mk("div",undefined,"cc-radar-actions"),capture=mk("button","Rever e guardar","cc-neutral");capture.type="button";
   capture.onclick=()=>edit({title:lead.title,provider:lead.source_host,kind:"other",source_url:lead.url,artist:"Ambos",status:"research",availability:"unverified",next_step:"Confirmar entidade, elegibilidade, abertura e prazo na fonte oficial"});
   acts.append(externalLink(lead.url,"Consultar fonte"),capture);card.append(acts);discoveryList.append(card);
  }
  if(leads.length&&!discoveryList.children.length)discoveryList.append(mk("p","Os resultados encontrados já estão registados.","cc-lead"));
 }
 async function refreshAndSearch(){
  if(searching)return;searching=true;reload.disabled=true;const version=++searchEpoch;
  discovery.hidden=false;leads=[];discoveryList.replaceChildren();discoveryStatus.textContent="A atualizar registos e pesquisar novas candidaturas…";
  const updated=await load(true);
  if(version!==searchEpoch)return;
  const prefix=updated?"Registos atualizados. ":"Não foi possível atualizar os registos. ";
  try{
   if(!updated)throw Error("records_unavailable");
   const api=window.CaravelaFestivalSearch;if(!api?.searchOpenCalls)throw Error("search_provider_not_configured");
   const response=await api.searchOpenCalls(Number(searchYear.value),territory.value);
   const data=await response.json();if(version!==searchEpoch)return;
   if(!response.ok||!data.ok)throw Error(data.error||"search_provider_unavailable");
   leads=Array.isArray(data.items)?data.items:[];renderDiscovery();
   discoveryStatus.textContent=prefix+(leads.length?"Resultados para verificar manualmente; nenhuma abertura ou prazo foi confirmado pela pesquisa.":"Nenhuma nova referência encontrada.")+(data.queries_succeeded<data.queries_requested?" Pesquisa parcial.":"");
  }catch(e){if(version===searchEpoch)discoveryStatus.textContent=prefix+(e.message==="search_provider_not_configured"?"Pesquisa externa por configurar.":e.message==="records_unavailable"?"Pesquisa adiada para evitar duplicados.":"Não foi possível concluir a pesquisa externa.")}
  finally{if(version===searchEpoch){searching=false;reload.disabled=false}}
 }
 function field(form,name,title,type="text",opts=null,val=""){
  const label=mk("label",title),element=mk(type==="select"?"select":type==="textarea"?"textarea":"input");
  element.name=name;if(!["select","textarea"].includes(type))element.type=type;
  if(type==="select")for(const [v,l] of Object.entries(opts||{})){
   const opt=mk("option",l);opt.value=v;element.append(opt);
  }
  element.value=val||"";label.append(element);form.append(label);return element;
 }
 function edit(entry={}){
  editShell.hidden=false;editShell.replaceChildren();
  const form=mk("form",undefined,"cc-radar-form");
  form.append(mk("h3",entry.revision?"Editar oportunidade":"Nova oportunidade"));
  field(form,"title","Oportunidade / programa","text",null,entry.title).required=true;
  field(form,"provider","Entidade responsável","text",null,entry.provider).required=true;
  field(form,"kind","Categoria","select",kindLabels,entry.kind||"international");
  field(form,"source_url","Link oficial de referência","url",null,entry.source_url).required=true;
  field(form,"artist","Artista / projeto (se aplicável)","text",null,entry.artist);
  field(form,"country","País / território","text",null,entry.country);
  field(form,"status","Estado confirmado pela equipa","select",states,entry.status||"research");
  field(form,"deadline","Prazo do edital (se confirmado)","date",null,entry.deadline);
  field(form,"review_date","Próxima revisão","date",null,entry.review_date);
  field(form,"verified_on","Data em que a equipa consultou o edital","date",null,entry.verified_on);
  field(form,"availability","Abertura da candidatura (verificação humana)","select",{
   unverified:"Não verificada / por confirmar",
   open_verified:"Aberta · confirmei na fonte oficial",
   closed_verified:"Encerrada · confirmei na fonte oficial"
  },entry.availability||"unverified");
  field(form,"open_verified_on","Última confirmação da abertura","date",null,entry.open_verified_on);
  field(form,"owner","Registo interno","text",null,entry.owner).closest("label").hidden=true;
  field(form,"next_step","Próxima ação","textarea",null,entry.next_step||"Verificar elegibilidade e prazo no edital oficial").required=true;
  field(form,"eligibility_note","Requisitos / elegibilidade por confirmar","textarea",null,entry.eligibility_note);
  field(form,"notes","Notas internas","textarea",null,entry.notes);
  const buttons=mk("div",undefined,"cc-radar-actions");
  const save=mk("button","Guardar no cofre","cc-primary");save.type="submit";
  const cancel=mk("button","Cancelar","cc-neutral");cancel.type="button";cancel.onclick=()=>{
   editShell.hidden=true;editShell.replaceChildren()
  };
  buttons.append(save,cancel);
  const notice=mk("p","","cc-lead");notice.setAttribute("role","status");
  form.append(buttons,notice);
  form.onsubmit=async event=>{
   event.preventDefault();
   if(busy)return;
   const record=Object.fromEntries(new FormData(form).entries());
   if(entry.id)record.id=entry.id;
   if(entry.revision)record.revision=entry.revision;
   busy=true;save.disabled=true;notice.textContent="A guardar com histórico…";
   try{
    const t=window.CaravelaNativeTransport;
    if(!t)throw Error("Sessão privada indisponível");
    const response=await t.request("opportunities",entry.revision?"PATCH":"POST",record);
    const data=await response.json();
    if(!response.ok||!data.ok)throw Error(data.error||"Registo rejeitado");
    editShell.hidden=true;editShell.replaceChildren();window.dispatchEvent(new Event("caravela-control-opportunities-updated"));await load();
   }catch(e){notice.textContent="Erro: "+e.message}
   finally{busy=false;save.disabled=false}
  };
  editShell.append(form);editShell.scrollIntoView({behavior:"smooth",block:"start"});
 }
 async function load(force=false){
  const t=window.CaravelaNativeTransport;if(!t){status.textContent="Inicia sessão para consultar as candidaturas.";return false}
  const version=++loadEpoch;status.textContent="A consultar o cofre privado…";
  try{
   const response=await (force&&t.refreshOpportunities?t.refreshOpportunities():t.request("opportunities","GET"));
   if(!response.ok)throw Error("Acesso indisponível");
   const data=await response.json();if(!data.ok)throw Error("Leitura indisponível");
   if(version!==loadEpoch)return false;
   rows=data.records||[];ready=true;render();return true;
  }catch(e){if(version===loadEpoch)status.textContent="Não foi possível consultar candidaturas: "+e.message;return false}
 }
 window.addEventListener("caravela-friendly-edit-opportunity",e=>{if(e.detail?.record?.id)edit(e.detail.record)});
 query.oninput=render;create.onclick=()=>edit();reload.onclick=()=>void refreshAndSearch();
 window.addEventListener("caravela-control-view-opened",e=>{if(e.detail?.view==="opportunities")void load()});
 window.addEventListener("caravela-control-token-ready",()=>void load());
 window.addEventListener("caravela-control-authenticated",()=>void load());
 // Reclassify cached records at midnight in Lisbon; never initiate searches or reads on this timer.
 function reclassifyDate(){if(ready&&!document.hidden&&!view.hidden&&renderedDay!==stamp())render()}
 setInterval(reclassifyDate,60000);document.addEventListener("visibilitychange",reclassifyDate);
 window.addEventListener("caravela-control-signed-out",()=>{loadEpoch++;searchEpoch++;searching=false;reload.disabled=false;rows=[];leads=[];ready=false;discovery.hidden=true;discoveryList.replaceChildren();editShell.hidden=true;editShell.replaceChildren();render();status.textContent="Sessão terminada";});
 render();
})();

