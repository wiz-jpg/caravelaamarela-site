/* Campaigns are shared preparation records; actual sending remains in Zoho. */
(()=>{"use strict";
 const api=window.CaravelaCampaigns;
 let generation=0,previousSelection=null;
 const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n};
 const btn=(txt,fn,cls="cc-neutral")=>{const b=el("button",txt,cls);b.type="button";b.onclick=fn;return b};
 const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Lisbon",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 function field(parent,label,tag="input",initial=""){const wrap=el("label",label),node=el(tag);node.value=initial;wrap.append(node);parent.append(wrap);return node}
 async function native(method="GET",record){const r=await window.CaravelaNativeTransport.request("campaigns",method,record);const d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||"Não foi possível guardar");return d}
 function download(content,record){
  const blob=new Blob([content],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=el("a");
  a.href=url;a.download="caravela-"+record.year+"-"+record.mode+"-"+record.id.slice(0,8)+".csv";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
 async function render(holder,context){
  const token=++generation,panel=el("section",undefined,"cc-campaign-panel"),feedback=el("p","A consultar campanhas…","cc-lead");feedback.setAttribute("role","status");panel.append(feedback);holder.append(panel);
  if(!api||!context.archiveReady){feedback.textContent="Arquivo de restrições indisponível. A preparação de destinatários fica bloqueada até recuperar as fontes.";return}
  let records=[];
  try{records=(await native()).records||[]}catch(e){if(token===generation)feedback.textContent="Campanhas indisponíveis: "+e.message;return}
  if(token!==generation||!panel.isConnected)return;
  feedback.textContent="Escolhe contactos validados. O ficheiro CSV tem uma coluna Para e não envia emails; os envios e respostas são acompanhados nas negociações.";
  const title=field(panel,"Nome da campanha");title.placeholder="Ex.: Festivais 2027 · proposta conjunta";title.maxLength=180;
  const artist=field(panel,"Artistas","select");
  for(const s of ["WILDCHAINS + Devil of a Woman","WILDCHAINS","Devil of a Woman"]){const o=el("option",s);o.value=s;artist.append(o)}
  const mode=field(panel,"Tipo","select");for(const [v,t] of [["first","Primeiro contacto"],["followup","Follow-up com prazo devido"]]){const o=el("option",t);o.value=v;mode.append(o)}
  const subject=field(panel,"Assunto (opcional, rever antes de enviar)");subject.maxLength=180;
  const query=field(panel,"Pesquisar destinatários");query.type="search";
  const list=el("div"),counter=el("p","","cc-lead"),selection=new Map();let candidates=[];
  const base=(a,m,excludeCampaign="")=>api.candidates({...context,campaigns:records,artist:a,mode:m,today:today(),excludeCampaign});
  const refreshList=()=>{
   candidates=base(artist.value,mode.value);selection.clear();draw();
  };
  function draw(){
   const q=query.value.toLocaleLowerCase("pt-PT").trim(),matches=candidates.filter(r=>[r.name,r.email,r.city,r.country].join(" ").toLocaleLowerCase("pt-PT").includes(q));
   list.replaceChildren();counter.textContent=selection.size+" selecionados · "+matches.length+" elegíveis neste filtro. Máximo 250 por ficheiro.";
   const makeRow=r=>{const label=el("label",undefined,"cc-campaign-select"),check=el("input");check.type="checkbox";check.checked=selection.has(r.id);check.disabled=!check.checked&&selection.size>=250;check.onchange=()=>{if(check.checked&&selection.size<250)selection.set(r.id,r);else selection.delete(r.id);draw()};const text=el("div");text.append(el("strong",r.name),el("small",r.email+" · "+[r.city,r.country].filter(Boolean).join(", ")));label.append(check,text);list.append(label)};
   for(const r of matches.slice(0,250))makeRow(r);
   if(matches.length>250)list.append(el("p","Refina a pesquisa para selecionar outros contactos.","cc-lead"));
   if(!matches.length)list.append(el("p","Sem destinatários que cumpram as regras. Revê as fichas e as negociações; contactos ambíguos ou já abordados não são incluídos automaticamente.","cc-lead"));
   save.disabled=!selection.size||!title.value.trim();
  }
  const actions=el("div",undefined,"cc-work-row-actions");
  const save=btn("Guardar campanha preparada",async()=>{
   if(!selection.size||!title.value.trim())return;save.disabled=true;
   const record={id:crypto.randomUUID(),title:title.value.trim(),year:String(context.year),artist:artist.value,mode:mode.value,subject:subject.value.trim(),status:"prepared",next_step:"Rever a personalização e os destinatários no Zoho; confirmar o envio efetivo.",notes:"",sent_on:"",review_date:"",evidence_reference:"",recipients:[...selection.values()].map(x=>({id:x.id,email:x.email}))};
   try{const d=await native("POST",record);if(token!==generation)return;records=[d.record,...records];selection.clear();title.value="";feedback.textContent="Campanha guardada. Nenhum email enviado.";refreshList();drawSaved();window.dispatchEvent(new Event("caravela-control-campaign-updated"))}
   catch(e){feedback.textContent="Não foi possível guardar: "+e.message+". Recarrega o Booking se os dados mudaram."}finally{draw()}
  },"cc-primary");
  actions.append(btn("Selecionar resultados (até 250)",()=>{const q=query.value.toLowerCase().trim();for(const r of candidates.filter(x=>[x.name,x.email,x.city,x.country].join(" ").toLowerCase().includes(q))){if(selection.size>=250)break;selection.set(r.id,r)}draw()}),btn("Limpar seleção",()=>{selection.clear();draw()}),save);
  panel.append(counter,actions,list);
  const saved=el("section");panel.append(saved);
  function drawSaved(){
   saved.replaceChildren();saved.append(el("h3","Campanhas guardadas"));
   for(const record of records.filter(r=>r.year===String(context.year))){
    const box=el("details",undefined,"cc-work-details");box.append(el("summary",record.title+" · "+record.recipients.length+" destinatários · "+({prepared:"Preparada",sent_reported:"Envio declarado",closed:"Encerrada"}[record.status]||record.status)));
    const desc=el("p",record.next_step,"cc-lead");box.append(desc);
    const allowed=base(record.artist,record.mode,record.id),byId=new Map(allowed.map(x=>[x.id+"|"+x.email,x]));
    const matching=record.recipients.map(x=>byId.get(x.id+"|"+x.email)).filter(Boolean);
    const current=context.bookings.filter(b=>record.recipients.some(x=>x.id===b.contact_id||x.email===String(b.contact_email||"").toLowerCase())&&(b.booking_year||b.event_date?.slice(0,4))===record.year&&api.matchesArtist(b.artist,record.artist));
    box.append(el("p",current.filter(b=>["sent_verified","contact_reported"].includes(b.stage)).length+" registos de envio · "+current.filter(b=>["reply_reported","negotiating","confirmed"].includes(b.stage)).length+" registos com resposta/negociação/confirmação. Indicadores das fichas, não recibos do Zoho.","cc-lead"));
    if(record.status==="prepared"){
     const exportButton=btn("Exportar CSV para Zoho",async()=>{exportButton.disabled=true;feedback.textContent="A revalidar destinatários…";try{
      const response=await window.CaravelaNativeTransport.campaignExport(record.id),d=await response.json();
      if(!response.ok||!d.ok||d.count!==record.recipients.length||typeof d.csv!=="string")throw Error(d.error||"Dados incompletos");
      if(token!==generation||!panel.isConnected)return;download(d.csv,record);feedback.textContent="CSV exportado. Confirma o campo Para, personalização e histórico recente no Zoho antes de enviar.";
     }catch(e){if(token===generation)feedback.textContent="Exportação bloqueada: "+e.message+". Revê as fichas ou prepara nova seleção."}finally{exportButton.disabled=false}});
     exportButton.disabled=matching.length!==record.recipients.length;box.append(exportButton);
     if(exportButton.disabled)box.append(el("p","Destinatários alterados ou restringidos: prepara uma nova seleção após validação.","cc-lead"));
     const sent=field(box,"Data de envio efetivo");sent.type="date";sent.value=today();
     const evidence=field(box,"Referência do envio no Zoho / Gmail");evidence.maxLength=450;
     const review=field(box,"Voltar a acompanhar em");review.type="date";
     box.append(btn("Registar envio efetuado",async()=>{if(!sent.value||!evidence.value.trim()||sent.value>today()||!review.value||review.value<sent.value){feedback.textContent="Indica data de envio, referência e data de acompanhamento.";return}await update(record,{status:"sent_reported",sent_on:sent.value,review_date:review.value,evidence_reference:evidence.value.trim(),next_step:"Acompanhar as respostas e follow-ups nas fichas de Booking."})}));
    }
    if(record.status==="sent_reported")box.append(el("small","Rever em: "+record.review_date+" · Envio declarado em "+record.sent_on));
    if(record.status!=="closed")box.append(btn("Encerrar campanha",()=>{if(window.confirm("Encerrar esta campanha sem eliminar o histórico?"))void update(record,{status:"closed",next_step:"Campanha encerrada pela equipa."})}));
    const detail=el("details");detail.append(el("summary","Destinatários e estado nas fichas"));
    for(const r of record.recipients){const matches=current.filter(b=>b.contact_id===r.id||String(b.contact_email||"").toLowerCase()===r.email);detail.append(el("p",r.email+" · "+(matches.map(b=>b.contact_name+": "+({sent_verified:"Enviado",contact_reported:"Envio por validar",reply_reported:"Resposta por validar",negotiating:"Em negociação",confirmed:"Confirmado",declined:"Recusado",closed:"Encerrado",research:"Por avaliar",draft:"Em preparação"}[b.stage]||b.stage)).join(" / ")||"Sem ficha de booking associada")))}
    box.append(detail);saved.append(box);
   }
   if(saved.children.length===1)saved.append(el("p","Nenhuma campanha guardada para este ano.","cc-lead"));
  }
  let changing=false;
  async function update(record,fields){if(changing)return;changing=true;try{const d=await native("PATCH",{...record,...fields});if(token!==generation)return;records=records.map(x=>x.id===record.id?d.record:x);feedback.textContent="Estado atualizado. As negociações individuais não foram modificadas.";refreshList();drawSaved();window.dispatchEvent(new Event("caravela-control-campaign-updated"))}catch(e){feedback.textContent="Falha ao atualizar: "+e.message}finally{changing=false}}
  artist.onchange=refreshList;mode.onchange=refreshList;query.oninput=draw;title.oninput=()=>{save.disabled=!selection.size||!title.value.trim()};refreshList();drawSaved();
 }
 window.addEventListener("caravela-control-signed-out",()=>{generation++;previousSelection=null});
 window.CaravelaCampaignUI={render};
})();
