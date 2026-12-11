/* Caravela Control operational home: source freshness and suggested tasks.
 * All names come from the live private API, never from embedded source code.
 * A task is a review suggestion, NEVER permission to contact. */
(() => {"use strict";
  const target=document.getElementById("cc-view-sources");
  if(!target)return;
  const $=id=>document.getElementById(id);
  const dashboard=document.getElementById("cc-view-dashboard");
  const homeSync=document.createElement("section");
  homeSync.className="cc-mail-automation-status";
  homeSync.setAttribute("aria-label","Estado da automatização Zoho");
  homeSync.innerHTML='<div><strong>Zoho Mail</strong><p id="cc-home-zoho-status">A verificar sincronização…</p>'+
    '<small id="cc-home-zoho-analysis">Análise de mensagens: por verificar</small></div>'+
    '<button type="button" class="cc-neutral" id="cc-home-zoho-review">Rever mensagens</button>';
  dashboard?.querySelector(".cc-panel-head")?.after(homeSync);
  homeSync.querySelector("#cc-home-zoho-review").onclick=()=>
    window.CaravelaControlApp?.openView("contacts");
  const card=document.createElement("section");
  card.className="cc-live-ops";card.id="cc-live-ops";
  card.innerHTML=
    '<div class="cc-live-heading"><div><h2>Estado operacional</h2>'+
    '<p class="cc-lead">A atualização é automática. Só precisas de intervir nas decisões que exigem validação.</p></div>'+
    '<button type="button" id="cc-ops-refresh" class="cc-neutral">Ver estado</button></div>'+
    '<div class="cc-ops-health" id="cc-ops-health" aria-live="polite"></div>'+
    '<p id="cc-ops-message" class="cc-ops-message" role="status">Aguardamos a leitura do estado.</p>'+
    '<div class="cc-live-heading cc-live-subheading"><h2>Para rever</h2>'+
    '<small id="cc-ops-tasks-caption">Sem atualização disponível</small></div>'+
    '<div class="cc-ops-tasks" id="cc-ops-tasks"></div>'+
    '<p class="cc-ops-disclaimer">Nenhum email é enviado e nenhum compromisso comercial é aceite automaticamente.</p>';
  const stats=target.querySelector("#stats");
  target.insertBefore(card,stats||target.firstChild);
  const labels={zoho:"Email",sheets:"Atualização de registos"};
  const reviewReasons={
   existing_contact:"Já existe um contacto semelhante; conservar a ficha atual.",
   existing_record_differs:"Já existe um registo com informação diferente; não foi substituído.",
   possible_duplicate:"Possível duplicado; registo original preservado.",
   possible_duplicate_contact:"Contacto semelhante já existe.",
   historical_contact_exists:"Já consta do arquivo histórico.",
   possible_booking_overlap:"Possível negociação da mesma edição; confirmar se é distinta.",
   previous_value_changed:"A informação foi entretanto alterada; alteração não aplicada.",
   revision_or_record_missing:"A versão atual do registo precisa de ser consultada.",
   sensitive_change_requires_human:"Alteração comercial ou decisão que exige validação.",
   agenda_status_requires_human:"Alteração do estado da agenda por confirmar.",
   open_call_requires_validation:"Abertura da candidatura por verificar.",
   press_status_requires_human:"Estado da campanha por confirmar.",
   invalid_native_record:"Formato não aceite pelo CRM; revisão técnica.",
   invalid_record:"Formato não aceite pelo CRM; revisão técnica.",
   invalid_patch:"Alteração não aceite pelo CRM; revisão técnica.",
   invalid_origin:"Pedido interno não aceite; revisão técnica.",
   revision_conflict:"O registo mudou durante a atualização; dados preservados.",
   immutable_id_changed:"Pedido já processado foi alterado; versão anterior preservada.",
   bridge_duplicate_or_invalid_id:"Identificador repetido ou inválido na fila.",
   bridge_invalid_record:"Registo da fila incompleto.",
   bridge_invalid_envelope:"Campos obrigatórios da fila em falta.",
   bridge_invalid_json:"Formato do pedido inválido."
  };
  let lastBridgeUpdate=0;
  const healthLabels={
    recent:"Atualizado",warning:"Erro recente",stale:"Desatualizado",
    failed:"Última tentativa falhou",never:"Ainda sem sincronização",
    not_configured:"Por configurar"
  };
  const fmt=ms=>ms?new Date(ms).toLocaleString("pt-PT",{dateStyle:"short",timeStyle:"short"}):"—";
  function info(label,value,flag){
    const item=document.createElement("div");
    item.className="cc-ops-health-item"+(flag?" cc-health-"+flag:"");
    const title=document.createElement("small");title.textContent=label;
    const strong=document.createElement("strong");strong.textContent=value;
    item.append(title,strong);return item;
  }
  function render(data){
    const health=data.sync?.find(x=>x.provider==="zoho");
    const analysis=data.mail_intelligence||{};
    const time=Date.now(),isRecent=ms=>Number(ms)>0&&time-ms<=25*60000&&time-ms>=-60000;
    const running=health&&isRecent(health.last_automatic_success_ms);
    const interpreting=analysis.enabled&&analysis.schema_ready&&
      health&&isRecent(health.last_automatic_analysis_success_ms);
    const status=$("cc-home-zoho-status"),detail=$("cc-home-zoho-analysis");
    if(status){
      status.textContent=running?
        "Correspondência atualizada automaticamente":
        health?.last_success_ms?
          "Última atualização: "+fmt(health.last_success_ms):
          "Atualização ainda por confirmar";
      status.classList.toggle("cc-zoho-current",!!running);
    }
    if(detail){
      detail.textContent=interpreting?"As mensagens relevantes aparecem nas tarefas de correspondência.":
        "Consulta as mensagens pendentes antes de tomar decisões.";
    }
    const holder=$("cc-ops-health");holder.replaceChildren();
    const sync=data.sync||[];
    const cron=data.automation||{};
    let autophrase="Agendamento ainda não confirmado";
    if(cron.observed&&cron.all_configured_sources_automated)autophrase="Execuções automáticas confirmadas";
    else if(cron.observed)autophrase="Parcialmente automático";
    else if(cron.configured)autophrase="Credencial de agendamento presente; execução por confirmar";
    holder.append(info("Automatização",autophrase,cron.observed?"recent":"warning"));
    for(const record of sync){
      const value=(healthLabels[record.freshness]||"Por verificar")+
        (record.last_success_ms?" · "+fmt(record.last_success_ms):"");
      holder.append(info(labels[record.provider]||record.provider,value,record.freshness));
    }
    if(data.bridge?.configured){
      const b=data.bridge.summary,auto=data.bridge.last_automatic_success_ms;
      const proven=!!auto&&time-auto<=90*60000&&time-auto>=-60000;
      holder.replaceChildren(info("Email",running?"Automático":"A verificar",running?"recent":"warning"),
        info("Registos",proven?"Automático":b?"Ligação confirmada":"A iniciar",proven?"recent":"warning"),
        info("Atualizações",b?(b.created+b.patched+b.preserved)+" tratadas · "+b.pending+" pendentes":"A aguardar leitura",b?"recent":"warning"));
      if(b)holder.append(info("A validar",String(b.review+b.conflicts),b.review+b.conflicts?"warning":"recent"));
      if(status&&b&&b.updated_ms!==lastBridgeUpdate){
        const previous=lastBridgeUpdate;lastBridgeUpdate=b.updated_ms;
        if(previous)window.dispatchEvent(new Event("caravela-control-bridge-updated"));
      }
    }
    const backup=data.operational_backup;
    if(backup){const verified=backup.status==="verified"&&backup.last_verified_ms&&time-backup.last_verified_ms<36*3600000;holder.append(info("Backup operacional",backup.last_verified_ms?"Verificado · "+fmt(backup.last_verified_ms)+(verified?"":" · Rever"):(backup.configured?"Primeira cópia por confirmar":"Por configurar"),verified?"recent":"warning"));}
    const source=!data.bridge?.configured&&data.mode!=="historical_only"&&data.operational?.needs_source_review;
    const mode=data.mode==="historical_only"?"Arquivo histórico preservado · gestão diária no Booking nativo":
      "Fonte AÇÕES capturada em "+fmt(data.sheet_last_capture_ms);
    $("cc-ops-message").textContent=(source?"Atenção: informação operacional por atualizar. ":"")+mode+
      ". Emails indexados: "+(data.mail_indexed?.incoming||0)+" recebidos e "+
      (data.mail_indexed?.outgoing||0)+" enviados. "+
      "Os índices de emails não confirmam respostas comerciais.";
    if(data.bridge?.configured){
      const b=data.bridge.summary,auto=data.bridge.last_automatic_success_ms;
      $("cc-ops-message").textContent=b?
        "Última atualização: "+fmt(b.updated_ms)+(auto?" · Última execução automática: "+fmt(auto):" · Execução automática ainda por confirmar.")+
        (b.pending?" · Os pedidos pendentes são tratados nos próximos ciclos.":""):
        "A ligação está configurada. Ainda não existe uma leitura comprovada.";
    }
    $("cc-ops-message").classList.toggle("cc-ops-alert",!!source);
    const tasks=data.operational?.tasks||[];
    const area=$("cc-ops-tasks");area.replaceChildren();
    const caption=$("cc-ops-tasks-caption");
    if(data.bridge?.configured){
      const b=data.bridge.summary,issues=b?.issues||[];
      caption.textContent=b?(b.review+b.conflicts)+" pedidos a validar":"Sem validação pendente comprovada";
      if(!issues.length){const el=document.createElement("p");el.className="cc-notice";el.textContent=b?"Nenhuma exceção listada.":"A primeira execução ainda não foi confirmada.";area.append(el)}
      for(const issue of issues){
        const article=document.createElement("article");article.className="cc-ops-task";
        const detail=document.createElement("div"),name=document.createElement("strong"),reason=document.createElement("p");
        name.textContent=issue.title;reason.textContent=reviewReasons[issue.reason]||"Pedido não aplicado; dados anteriores preservados.";
        detail.append(name,reason);
        const view={contacts:"other-contacts",booking:"booking",agenda:"agenda",opportunities:"opportunities",press_plans:"press"}[issue.kind];
        if(view){const open=document.createElement("button");open.type="button";open.className="cc-neutral";open.textContent="Ver registos";open.onclick=()=>window.CaravelaControlApp?.openView(view);article.append(detail,open)}
        else article.append(detail);
        area.append(article);
      }
      return;
    }
    if(data.mode==="historical_only"){
      caption.textContent="Ações históricas consultáveis · gestão de tarefas no CRM nativo";
      const el=document.createElement("p");el.className="cc-notice";
      const b=data.bridge?.summary;
      el.textContent=data.bridge?.configured?(b?"Ponte privada: "+b.rows+" pedidos lidos. Última leitura "+fmt(b.updated_ms)+". Os conflitos e estados sensíveis exigem validação.":"Ponte configurada; nenhuma leitura comprovada. A sincronização usa o agendamento existente."):"A fonte Sheets é opcional. Regista e acompanha os novos follow-ups em Booking e ações.";
      area.append(el);
      for(const issue of b?.issues||[]){const p=document.createElement("p");p.className="cc-notice";p.textContent=issue.title+" · "+issue.reason;area.append(p)}
      return;
    }
    if(data.operational?.due_count===undefined){
      caption.textContent="Resumo disponível — sem permissões para consultar tarefas individuais";
      const el=document.createElement("p");el.className="cc-notice";
      el.textContent="Contacta o administrador para receberes tarefas específicas.";area.append(el);return;
    }
    caption.textContent=data.operational.due_count+" prazos vencidos ou a rever"+
      (source?" · origem desatualizada":"");
    if(!tasks.length){
      const empty=document.createElement("p");empty.className="cc-notice";
      empty.textContent="Não há tarefas datadas pendentes nesta captura. Isto não garante que todas as negociações estejam atualizadas.";
      area.append(empty);return;
    }
    for(const row of tasks.slice(0,8)){
      const article=document.createElement("article");article.className="cc-ops-task";
      const left=document.createElement("div");
      const title=document.createElement("strong");title.textContent=row.name;
      const meta=document.createElement("small");
      meta.textContent=[row.artist,row.state,"Prazo "+row.due].filter(Boolean).join(" · ");
      const next=document.createElement("p");next.textContent=row.next_step;
      left.append(title,meta,next);
      const right=document.createElement("span");
      right.className="cc-ops-priority";
      right.textContent=row.priority===3?"Alta prioridade":row.priority===2?"Prioridade média":"Rever";
      article.append(left,right);area.append(article);
    }
    const open=document.createElement("button");open.type="button";open.className="cc-neutral";
    open.textContent="Consultar Booking e ações";
    open.onclick=()=>window.CaravelaControlApp?.openView("booking");
    area.append(open);
  }
  let busy=false,loadedAt=0;
  async function load(force=false){
    if(busy||(!force&&Date.now()-loadedAt<60000))return;
    const transport=window.CaravelaControlRead;
    if(!transport){
      $("cc-ops-message").textContent="Ainda não foi possível ligar ao cofre.";
      return;
    }
    busy=true;
    $("cc-ops-refresh").disabled=true;
    try{
      const response=await transport.request("ops/overview");
      if(!response.ok)throw Error("Pedido não autorizado ("+response.status+").");
      const data=await response.json();
      if(!data.ok)throw Error("Não foi possível consultar o estado operacional.");
      loadedAt=Date.now();render(data);
    }catch(error){
      $("cc-ops-message").textContent="Não foi possível confirmar os dados atuais. "+
        "No modo de transição, introduz o token em Comunicações e volta a esta página. "+
        (error?.message||"");
      $("cc-ops-message").classList.add("cc-ops-alert");
    }finally{busy=false;$("cc-ops-refresh").disabled=false}
  }
  $("cc-ops-refresh").onclick=()=>load(true);
  window.addEventListener("caravela-control-view-opened",event=>{
    if(["sources","dashboard"].includes(event.detail?.view))load(true);
  });
  window.addEventListener("caravela-control-token-ready",()=>load(true));
  window.addEventListener("caravela-control-authenticated",()=>load(true));
  window.addEventListener("caravela-control-signed-out",()=>{
    loadedAt=0;$("cc-ops-health").replaceChildren();
    $("cc-ops-tasks").replaceChildren();
    $("cc-ops-message").textContent="Sessão terminada.";
    if($("cc-home-zoho-status"))$("cc-home-zoho-status").textContent="Sessão terminada";
    if($("cc-home-zoho-analysis"))$("cc-home-zoho-analysis").textContent="Análise: por verificar";
  });
  // Reload current server snapshot while the user is actively viewing the page.
  document.addEventListener("visibilitychange",()=>{
    if(!document.hidden&&(!target.hidden||!dashboard?.hidden))load();
  });
  // This is a read of server state, not a synchronization request. The cron
  // operates regardless of the browser. Refresh visible priorities only.
  setInterval(()=>{
    if(!document.hidden&&window.CaravelaControlSession?.authenticated&&(!target.hidden||!dashboard?.hidden))load();
  },120000);
})();