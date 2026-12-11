/* Preview private human-validation queue. No inferred deadline, artist, agreement or send. */
(()=>{"use strict";
 const home=document.getElementById("cc-view-dashboard");
 const contacts=document.getElementById("cc-view-contacts");
 if(!home||!contacts)return;
 const make=(tag,value,cls)=>{
  const x=document.createElement(tag);if(value!==undefined)x.textContent=String(value);
  if(cls)x.className=cls;return x;
 };
 const topics={booking:"Booking",partnership:"Parceria",press:"Imprensa"};
 const signals={
  possible_confirmation:"Possível confirmação",
  needs_reply:"Pergunta a responder",
  interest:"Possível interesse",
  decline:"Possível recusa"
 };
 const guidance={
  possible_confirmation:"Verificar o acordo e as condições no Zoho antes de confirmar algo.",
  needs_reply:"Verificar a pergunta e decidir se é necessário responder.",
  interest:"Verificar se existe uma oportunidade concreta para a agência.",
  decline:"Verificar a recusa antes de atualizar o histórico ou insistir."
 };
 const priorities={possible_confirmation:0,needs_reply:1,interest:2,decline:3};
 const date=x=>x?new Date(x).toLocaleString("pt-PT",{dateStyle:"short",timeStyle:"short"}):"Data desconhecida";
 const btn=(label,onclick,css="cc-neutral")=>{
  const b=make("button",label,css);b.type="button";b.onclick=onclick;return b;
 };
 const compact=make("section",undefined,"cc-review-tasks-home");
 const compactHeader=make("div",undefined,"cc-review-tasks-home-header");
 const homeCount=make("span","A verificar…");
 const homeOpen=btn("Ver emails",()=>window.CaravelaControlApp?.openView("contacts"));
 compactHeader.append(make("strong","Emails a rever"),homeCount,homeOpen);
 const homePreviews=make("div",undefined,"cc-review-tasks-home-preview");
 compact.append(compactHeader,homePreviews);
 // Show actionable mail review first; keep transport health accessible
 // but out of the daily decision path.
 home.querySelector(".cc-panel-head")?.after(compact);
 const homeStatus=home.querySelector(".cc-mail-automation-status");
 if(homeStatus){
  const technical=make("details",undefined,"cc-zoho-health-drawer");
  technical.append(make("summary","Estado técnico da sincronização"),homeStatus);
  compact.append(technical);
 }
 const panel=make("section",undefined,"cc-review-tasks-panel");
 const heading=make("div",undefined,"cc-review-tasks-heading");
 const left=make("div");
 left.append(make("h2","Emails a rever"),
  make("p","Confirma a mensagem original antes de responder ou registar uma decisão.","cc-lead"));
 const refresh=btn("Atualizar fila",()=>void load());
 heading.append(left,refresh);
 const filters=make("div",undefined,"cc-review-task-filters");
 const filterLabel=make("label","Tipo de sinal"),filter=make("select");
 for(const [key,label] of [
  ["all","Todos os sinais"],
  ["needs_reply","Perguntas a rever"],
  ["possible_confirmation","Possíveis confirmações"],
  ["interest","Possível interesse"],
  ["decline","Possíveis recusas"]
 ]){const option=make("option",label);option.value=key;filter.append(option)}
 filterLabel.append(filter);
 const searchLabel=make("label","Pesquisar remetente ou contacto");
 const search=make("input");search.type="search";search.placeholder="Pesquisar…";search.autocomplete="off";
 searchLabel.append(search);
 const scopeLabel=make("label","Fila"),scopeSelect=make("select");
 for(const [key,label] of [["active","A responder"],["attention","A esclarecer"],["assigned","Com tarefa atribuída"],["responded","Com envio posterior"],["historical","Histórico / anteriores"],["system","Notificações automáticas"]]){
  const option=make("option",label);option.value=key;scopeSelect.append(option);
 }
 scopeLabel.append(scopeSelect);filters.append(scopeLabel,filterLabel,searchLabel);
 searchLabel.firstChild.textContent="Pesquisar endereço de email na fila";
 const queueLabels={active:"A responder",attention:"A esclarecer",assigned:"Com tarefa atribuída",responded:"Com envio posterior",historical:"Histórico / anteriores",system:"Notificações automáticas"};
 const queueReasons={linked_work:"Existe uma tarefa partilhada para este email.",technical_action:"Formulário ou falha de entrega: pode exigir ação.",decision_unverified:"Decisão comercial ainda sem validação.",context_uncertain:"O conteúdo não permite determinar o próximo passo.",later_same_thread:"Envio posterior na mesma conversa; resolução por confirmar.",later_recipient:"Envio posterior para o mesmo endereço; pode tratar-se de outro assunto.",newer_thread_signal:"Existe um sinal mais recente nesta conversa.",older_than_window:"Mensagem com mais de 30 dias.",date_unknown:"Data original por confirmar.",automatic_sender:"Remetente técnico ou notificação interna."};
 const totalFor=data=>data.counts?.[data.scope==="active"?"pending":data.scope]||0;
 const pager=make("div",undefined,"cc-review-pagination");
 const previous=btn("Anterior",()=>{if(page>0){page--;void load()}});
 const nextPage=btn("Seguinte",()=>{page++;void load()});
 const pageInfo=make("span","");
 pager.append(previous,pageInfo,nextPage);
 const info=make("p","A aguardar ligação privada.","cc-lead");
 info.setAttribute("role","status");info.setAttribute("aria-live","polite");
 const items=make("div",undefined,"cc-review-tasks-items");
 const foot=make("p","Rever a mensagem original no Zoho. Um sinal não comprova uma proposta aceite, recusa definitiva, autorização de envio ou data acordada.","cc-lead");
 panel.append(heading,filters,info,items,pager,foot);
 // Keep urgent Zoho work visible above the contact directory. Other
 // reconciliation tools live in collapsed drawers further down the page.
 contacts.querySelector(".cc-panel-head")?.after(panel);
 let loading=false,lastData=null,page=0,reloadRequested=false,sessionVersion=0,focusTaskId="";
 const priorityName=x=>["needs_reply","possible_confirmation"].includes(x)?"Rever primeiro":"Rever";
 const association=x=>x.association==="unique_candidate"?"Ficha candidata por email exato":
  x.association==="shared_email"?"Email partilhado: escolher entidade manualmente":
  x.association==="restricted"?"Contacto com restrições — não contactar automaticamente":
  "Identidade por confirmar";
 window.addEventListener("caravela-mail-focus",e=>{
  const d=e.detail||{};filter.value="all";search.value=d.address||"";scopeSelect.value=queueLabels[d.scope]?d.scope:"active";page=0;focusTaskId=d.id||"";void load();
 });
 function openTask(task){
  filter.value="all";search.value="";scopeSelect.value="active";page=0;focusTaskId=task.message_id;
  window.CaravelaControlApp?.openView("contacts");
  void load();
 }
 async function decide(task,status){
  const verb=status==="reviewed"?"Concluir a revisão":"Descartar este sinal";
  if(!window.confirm(verb+"? Apenas a tarefa será fechada; o contacto e o booking não mudam."))return;
  try{
    info.textContent="A guardar decisão de revisão…";
    const response=await window.CaravelaMailReviewTasks.update(task.message_id,task.revision,status,"");
    const result=await response.json();
    if(!response.ok||!result.ok)throw Error(result.error||"Operação recusada.");
    lastData=null;await load();
  }catch(err){info.textContent="Não foi possível concluir a revisão: "+err.message+". Atualiza a fila."}
 }
 async function resolveBookingInPlace(task,article){
  const existingPanel=article.querySelector(".cc-task-resolver");
  if(existingPanel){existingPanel.remove();return}
  const box=make("section",undefined,"cc-task-resolver");
  box.append(make("strong","Resolver numa única janela"),
    make("p","Confirma primeiro a mensagem original no Zoho. Escolhe uma oportunidade e regista uma decisão tua; o sinal automático não confirma acordos nem envia emails.","cc-lead"));
  const progress=make("p","A consultar oportunidades…","cc-lead");
  progress.setAttribute("role","status");
  box.append(progress);article.append(box);
  const transport=window.CaravelaNativeTransport;
  if(!transport){progress.textContent="A sessão de booking não está disponível.";return}
  try{
   const response=await transport.request("booking","GET");
   if(!response.ok)throw Error("Não foi possível consultar as oportunidades.");
   const data=await response.json(),all=data.records||[];
   const candidates=new Set((task.matches||[]).map(x=>x.id));
   const similar=all.filter(x=>!["confirmed","closed"].includes(x.stage)&&(
     x.contact_email?.toLowerCase()===task.external_email?.toLowerCase()||
     x.contact_id&&candidates.has(x.contact_id)
   )).slice(0,25);
   progress.remove();
   const form=make("form",undefined,"cc-task-resolve-form");
   const labeled=(label,type,initial="")=>{
    const outer=make("label",label),el=make(type==="select"?"select":"input");
    if(type!=="select")el.type=type;el.value=initial;outer.append(el);form.append(outer);return el;
   };
   const choose=labeled("Oportunidade","select");
   let opt=make("option","Criar nova oportunidade");opt.value="";choose.append(opt);
   for(const row of similar){
    const option=make("option",row.contact_name+" · "+row.artist+" · "+(row.subject||"Proposta"));
    option.value=row.id;choose.append(option);
   }
   const entity=labeled("Entidade / promotor","text");
   entity.maxLength=140;entity.required=true;
   const linked=labeled("Ficha da entidade (associação manual)","select");
   let unlinked=make("option","Sem associação confirmada");unlinked.value="";linked.append(unlinked);
   for(const x of task.matches||[]){
    const option=make("option",x.name+(x.restricted?" · restrição":""));
    option.value=x.id;linked.append(option);
   }
   const artist=labeled("Artista","text");artist.maxLength=110;artist.required=true;
   const examples=make("datalist");examples.id="cc-task-artists-"+task.message_id;
   for(const name of ["WILDCHAINS","Devil of a Woman"]){
    const option=make("option");option.value=name;examples.append(option);
   }
   artist.setAttribute("list",examples.id);form.append(examples);
   const subject=labeled("Proposta / evento","text");subject.maxLength=180;subject.required=true;
   const stage=labeled("Estado depois da revisão","select");
   for(const [key,label] of [
    ["research","Por avaliar"],["draft","Proposta por preparar"],
    ["contact_reported","Contacto referido, por comprovar"],
    ["reply_reported","Resposta referida, por comprovar"],
    ["negotiating","Em negociação"],["declined","Recusado"],
    ["paused","Em pausa"]
   ]){const option=make("option",label);option.value=key;stage.append(option)}
   const owner=labeled("Responsável","text");owner.maxLength=110;
   const next=labeled("Próximo passo","text");next.maxLength=400;next.required=true;
   const due=labeled("Rever em (opcional)","date");
   const proof=make("label",undefined,"cc-task-resolve-consent");
   const checkbox=make("input");checkbox.type="checkbox";checkbox.required=true;
   proof.append(checkbox,make("span","Li a mensagem no Zoho e confirmo esta decisão manual."));
   form.append(proof);
   const controls=make("div",undefined,"cc-task-resolve-controls");
   const submit=make("button","Guardar oportunidade e concluir revisão","cc-primary");
   submit.type="submit";
   const dismiss=btn("Cancelar",()=>box.remove());
   controls.append(submit,dismiss);form.append(controls);
   const feedback=make("p","","cc-lead");feedback.setAttribute("role","status");form.append(feedback);
   let saved=false;
   const newBookingId=crypto.randomUUID();
   const updateForm=()=>{
    const selected=similar.find(x=>x.id===choose.value);
    if(selected){
     entity.value=selected.contact_name||"";entity.readOnly=true;
     linked.value=selected.contact_id||"";
     artist.value=selected.artist||"";subject.value=selected.subject||"";
     stage.value=selected.stage||"research";
     // Preserve existing verified states without offering them for new assignments.
     if(!stage.value){
      const option=make("option","Estado já verificado — conservar");option.value=selected.stage;
      stage.append(option);stage.value=selected.stage;
     }
     owner.value=selected.owner||"";next.value=selected.next_step||"";
     due.value=selected.due_date||"";
    }else{
     entity.readOnly=false;
     entity.value=task.association==="unique_candidate"&&task.matches?.[0]?.name||"";
     linked.value="";artist.value="";subject.value="";stage.value="research";
     owner.value="";next.value="";due.value="";
    }
    feedback.textContent="";
   };
   linked.onchange=()=>{
    const candidate=(task.matches||[]).find(x=>x.id===linked.value);
    if(candidate)entity.value=candidate.name;
   };
   choose.onchange=updateForm;
   updateForm();
   form.onsubmit=async e=>{
    e.preventDefault();if(saved)return;
    if(!checkbox.checked){feedback.textContent="Confirma primeiro a revisão da mensagem.";return}
    const old=similar.find(x=>x.id===choose.value);
    const select=task.matches?.find(x=>x.id===linked.value);
    const newEntry={
     contact_name:select?select.name:entity.value.trim(),
     contact_id:linked.value,
     contact_email:task.external_email||"",
     artist:artist.value.trim(),subject:subject.value.trim(),stage:stage.value,
     priority:"medium",evidence_type:stage.value==="reply_reported"?"user_report":"none",
     evidence_reference:"",fee_amount:null,commission_pct:null,currency:"EUR",
     fee_note:"",conditions:"",event_date:"",press_status:"unknown",press_reference:"",
     advance_status:"unknown",last_contact_date:"",owner:owner.value.trim(),
     next_step:next.value.trim(),due_date:due.value,
     notes:"[Revisão humana Zoho · mensagem "+task.message_id+"]",
     origin_label:"Zoho · mensagem "+task.message_id
    };
    const record=old?{
      ...old,
      // Never unlink an existing association just because the current email
      // has no unambiguous matching candidate in this task.
      contact_name:newEntry.contact_id?newEntry.contact_name:old.contact_name,
      contact_id:newEntry.contact_id||old.contact_id,
      artist:newEntry.artist,subject:newEntry.subject,stage:newEntry.stage,
      owner:newEntry.owner,next_step:newEntry.next_step,due_date:newEntry.due_date,
      evidence_type:newEntry.stage==="reply_reported"&&old.evidence_type==="none"?
        "user_report":old.evidence_type,
      notes:((old.notes||"").slice(0,1400)+"\n"+
        "[Revisão humana Zoho · mensagem "+task.message_id+"]").trim()
    }:{...newEntry,id:newBookingId};
    // A verified state is not created from an automatic classification.
    if(["confirmed","sent_verified"].includes(record.stage)&&!old){
      feedback.textContent="Confirmações e envios exigem a ficha completa e evidência.";return;
    }
    submit.disabled=true;feedback.textContent="A guardar oportunidade e revisão numa operação…";
    try{
     const result=await window.CaravelaMailReviewTasks.resolveBooking(
       task.message_id,task.revision,old?"PATCH":"POST",record);
     const payload=await result.json();
     if(!result.ok||!payload.ok)throw Error(payload.error||"Não foi possível concluir a operação.");
     saved=true;
     feedback.textContent=payload.already_applied?
       "Esta mensagem já tinha sido resolvida. Nenhuma oportunidade foi duplicada.":
       "Oportunidade guardada e tarefa concluída na mesma operação.";
     lastData=null;await load();
     window.dispatchEvent(new CustomEvent("caravela-control-booking-updated"));
    }catch(error){
     feedback.textContent=String(error.message||error)+
       " Se houve falha de ligação, podes repetir com a mesma seleção sem criar duplicados.";
    }finally{submit.disabled=saved}
   };
   box.append(form);
  }catch(error){progress.textContent=String(error.message||error)}
 }
 function taskCard(task){
  const article=make("article",undefined,"cc-review-task");
  article.dataset.messageId=task.message_id;article.dataset.state=task.queue_state;
  const top=make("div",undefined,"cc-review-task-head");
  const name=task.association==="unique_candidate"?task.matches?.[0]?.name:"";
  top.append(make("strong",name||task.external_email||"Remetente desconhecido"),
    make("span",task.queue_state==="system"?"Notificação":signals[task.signal]||"Sinal por rever","cc-review-task-signal"));
  article.append(top);
  const desc=[date(task.message_ms),task.queue_state==="system"?"Sistema":topics[task.topic]||"Outro",name?task.external_email:""].filter(Boolean);
  article.append(make("p",desc.join(" · "),"cc-lead"));
  if(queueReasons[task.triage_reason])article.append(make("p",queueReasons[task.triage_reason],"cc-lead"));
  const actions=make("div",undefined,"cc-review-task-actions");
  const extra=make("details",undefined,"cc-mail-actions-more");
  extra.append(make("summary","Mais opções"));
  const secondary=make("div",undefined,"cc-review-task-actions");
  if(task.queue_state!=="system"&&task.association==="unique_candidate"&&task.matches?.[0]){
    secondary.append(btn("Abrir ficha: "+task.matches[0].name,()=>
      window.dispatchEvent(new CustomEvent("caravela-control-contact-action",{
        detail:{action:"open",id:task.matches[0].id}
      }))));
  }else if(task.matches?.length){
    secondary.append(make("small",(task.matches||[]).map(x=>x.name).join(" / ")));
  }
  const mail=document.createElement("a");
  mail.href="https://mail.zoho.eu/zm/#mail/folder/inbox";
  mail.textContent="Consultar no Zoho";mail.target="_blank";mail.rel="noopener noreferrer";
  mail.className="cc-review-task-link";
  actions.append(mail);
  if(task.queue_state!=="system"&&task.triage_reason!=="technical_action")secondary.append(btn("Preparar email · sem enviar",()=>{
    window.dispatchEvent(new CustomEvent("caravela-control-draft-compose",{
      detail:{to:task.external_email||"",source_message_id:task.message_id,
       context:"Preparado após revisão da mensagem Zoho "+task.message_id+
        ". Confirmar identidade e destinatário antes de eventual envio."}
    }));
  }));
  if(task.topic==="booking"&&task.confidence==="rule_based"&&task.queue_state!=="system"&&task.triage_reason!=="technical_action")
    secondary.append(btn("Registar decisão de booking",()=>void resolveBookingInPlace(task,article)));
  actions.append(btn("Marcar como tratado",()=>decide(task,"reviewed"),"cc-neutral"));
  secondary.append(btn("Descartar sinal",()=>decide(task,"dismissed")));
  extra.append(secondary);
  if(task.queue_state!=="system"){
    const plan=btn("Delegar / definir próximo passo",()=>window.dispatchEvent(new CustomEvent("caravela-work-mail",{detail:{task}})));
    extra.append(plan);
  }
  article.append(actions,extra);return article;
 }
 function drawQueue(){
  if(!lastData)return;
  const data=lastData,total=data.filtered_total??totalFor(data),visible=data.tasks||[];
  items.replaceChildren();
  info.textContent=total+" "+queueLabels[data.scope].toLowerCase()+
    (data.scope==="active"?" · respostas recentes":"")+(data.scope==="attention"?" · inclui assuntos antigos e ambíguos":"");
  if(data.scope==="active"&&data.counts?.attention)info.textContent+=" · "+data.counts.attention+" assuntos a esclarecer";
  const totalPages=Math.max(1,Math.ceil(total/(data.page_size||20)));
  pageInfo.textContent="Página "+(data.page+1)+" de "+totalPages;
  previous.disabled=data.page===0||loading;
  nextPage.disabled=data.page+1>=totalPages||loading;
  if(!visible.length)items.append(make("p","Sem mensagens neste filtro.","cc-lead"));
  else for(const task of visible)items.append(taskCard(task));
 }
 let searchTimer=null;
 filter.onchange=()=>{page=0;void load()};
 search.oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{page=0;void load()},350)};
 scopeSelect.onchange=()=>{page=0;void load()};
 function renderHome(data){
  const count=data.counts?.pending||0,attention=data.counts?.attention||0;
  homeCount.textContent=count+" por responder"+(attention?" · "+attention+" a esclarecer":"");
  homePreviews.replaceChildren();
  const preview=(data.tasks||[]).slice().sort((a,b)=>
   (priorities[a.signal]??4)-(priorities[b.signal]??4)||
   (b.message_ms||b.created_ms||0)-(a.message_ms||a.created_ms||0)).slice(0,2);
  if(!count){homePreviews.append(make("p",attention?"Consulta os assuntos a esclarecer.":"Sem sinais recentes pendentes; cobertura de análise separada.","cc-lead"));return}
  for(const task of preview){
    const name=task.association==="unique_candidate"&&task.matches?.[0]?
      task.matches[0].name:(task.external_email||"Remetente desconhecido");
    const button=btn((signals[task.signal]||"Rever")+" · "+name,()=>openTask(task),"cc-review-home-entry");
    button.title="Abrir esta tarefa na fila de revisão; não altera estados comerciais";
    homePreviews.append(button);
  }
  if(count>preview.length)homePreviews.append(make("small","+"+(count-preview.length)+" na fila de revisão"));
 }
 function render(data){lastData=data;if(data.scope==="active"&&data.page===0&&filter.value==="all"&&!search.value.trim())renderHome(data);drawQueue();if(focusTaskId){const row=[...items.children].find(x=>x.dataset?.messageId===focusTaskId);if(row){focusTaskId="";row.scrollIntoView({behavior:"smooth",block:"center"})}}}
 async function load(){
  if(loading){reloadRequested=true;return}
  const transport=window.CaravelaMailReviewTasks;
  if(!transport){info.textContent="A aguardar sessão privada.";return}
  loading=true;refresh.disabled=true;const version=sessionVersion,requestedScope=scopeSelect.value,requestedPage=page,requestedSignal=filter.value,requestedQuery=search.value.trim();
  try{
    const response=await transport.list(requestedScope,requestedPage,requestedSignal,requestedQuery),data=await response.json();
    if(version!==sessionVersion)return;
    if(requestedScope!==scopeSelect.value||requestedPage!==page||requestedSignal!==filter.value||requestedQuery!==search.value.trim()){reloadRequested=true;return}
    if(response.status===403){
      homeCount.textContent="Acesso reservado a gestores";
      info.textContent="Esta fila exige perfil de gestor ou administrador.";
      lastData=null;items.replaceChildren();homePreviews.replaceChildren();return;
    }
    if(response.status===409&&data.error==="review_tasks_migration_required"){
      homeCount.textContent="Migração privada pendente";
      info.textContent="A migração 0006 ainda não está disponível no D1 Preview.";
      lastData=null;items.replaceChildren();homePreviews.replaceChildren();return;
    }
    if(!response.ok||!data.ok)throw Error(data.error||"Não foi possível carregar.");
    const total=data.filtered_total??totalFor(data);
    if(page>0&&page*(data.page_size||80)>=total){page=Math.max(0,Math.ceil(total/(data.page_size||80))-1);reloadRequested=true;return}
    if(data.scope!=="active"||data.page!==0||requestedSignal!=="all"||requestedQuery){const active=await transport.list("active",0);const homeData=await active.json();if(version!==sessionVersion)return;if(homeData.ok)renderHome(homeData)}
    render(data);
  }catch(err){
    if(version!==sessionVersion)return;
    homeCount.textContent="Fila temporariamente indisponível";
    info.textContent="Não foi possível consultar as tarefas: "+err.message;
  }finally{loading=false;refresh.disabled=false;if(lastData)drawQueue();if(reloadRequested){reloadRequested=false;void load()}}
 }
 window.addEventListener("caravela-control-view-opened",e=>{
  if(["dashboard","contacts"].includes(e.detail?.view))void load();
 });
 window.addEventListener("caravela-control-authenticated",()=>void load());
 window.addEventListener("caravela-control-token-ready",()=>void load());
 window.addEventListener("caravela-control-signed-out",()=>{
  clearTimeout(searchTimer);sessionVersion++;reloadRequested=false;focusTaskId="";lastData=null;page=0;scopeSelect.value="active";homeCount.textContent="Sessão terminada";
  homePreviews.replaceChildren();items.replaceChildren();
  info.textContent="Inicia sessão para consultar as tarefas.";
 });
})();
