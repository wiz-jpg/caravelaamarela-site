/* Local, administrator-reviewed batch import. No file is sent to GitHub,
 * no replacement of the vault, no mail send, no deletion or implicit contact approval. */
(function(root){
"use strict";
const normalize=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const email=s=>String(s||"").trim().toLowerCase();
const same=(a,b)=>normalize(a)===normalize(b);
const getEmails=c=>[...(c.emails||[]),...(c.people||[]).map(x=>x.email)].map(email).filter(Boolean);
const identity=(kind,r)=>kind==="contacts"?normalize(r.name)+"|"+r.kind:
 kind==="booking"?[r.contact_name,r.artist,r.subject].map(normalize).join("|"):
 [r.title,r.artist,r.kind,r.start_date,r.end_date].map(normalize).join("|");
function plan(bundle,state){
 if(bundle?.schema!=="caravela.crm.operational-import.v1"||!Array.isArray(bundle.records)||bundle.records.length>150||!bundle.records.length)throw Error("Formato ou dimensão do lote inválidos.");
 const seen=new Set(),result=[];
 const contacts=new Map((state.archive||[]).map(c=>[c.id,{...c,historical:true}]));
 for(const c of state.contacts||[])contacts.set(c.id,c);
 const all=[...contacts.values()];
 for(const item of bundle.records){
  const k=item?.kind,r=item?.record;
  if(!["contacts","booking","agenda"].includes(k)||!r||typeof r!=="object"||Array.isArray(r)||!r.id||!/^[-a-f0-9]{36}$/.test(r.id))throw Error("Registo inválido no lote.");
  const key=k+"|"+identity(k,r);
  if(seen.has(key))throw Error("O lote contém registos repetidos.");seen.add(key);
  const title=r.name||r.title||r.contact_name+" · "+r.artist+" · "+r.subject;
  const entry={kind:k,title,record:{...r},action:"create",reason:"Novo registo, sem substituir histórico"};
  const live=state[k]||[];
  const existing=live.filter(c=>c.id===r.id||identity(k,c)===identity(k,r));
  if(existing.length){entry.action="skip";entry.reason="Já existe registo operacional; conservar a versão atual";}
  if(k==="contacts"){
   const candidates=all.filter(c=>same(c.name,r.name)||getEmails(c).some(e=>getEmails(r).includes(e)));
   if(candidates.length){
    entry.action="skip";entry.reason="Possível ficha existente no arquivo ou CRM; não duplicar nem alterar automaticamente.";
   }
   entry.record.contact_policy="review";
   entry.record.authorization_source="none";
   entry.record.authorization_email="";entry.record.authorization_reference="";
   entry.record.origin_id="";
  }
  if(k==="booking"&&entry.action==="create"){
   const addr=email(r.contact_email);
   const candidates=all.filter(c=>same(c.name,r.contact_name)&&addr&&getEmails(c).includes(addr));
   const shared=all.filter(c=>addr&&getEmails(c).includes(addr));
   const match=candidates.length===1&&shared.length===1?candidates[0]:null;
   const safe=match&&!match.suppressed&&!match.control_blocked&&!match.control_blocked_possible&&!match.shared_email&&!match.review_required&&!match.canonical_id&&
    (match.historical?match.contact_policy!=="blocked":match.contact_policy==="allowed")&&
    (match.emails||[]).map(email).includes(addr);
   entry.record.contact_id=match?.id||"";
   if(match)entry.record.contact_name=match.name;
   if(["confirmed","sent_verified"].includes(r.stage)&&!safe){
    entry.record.stage=r.stage==="confirmed"?"reply_reported":"contact_reported";
    entry.record.evidence_type=r.stage==="confirmed"?"received_message":"sent_message";
    entry.record.notes=("Estado indicado na fonte: "+r.stage+". Associação/autoridade de contacto por validar. "+(r.notes||"")).slice(0,1600);
    entry.reason="Evidência preservada; estado comercial por validar (contacto não confirmado).";
   }
  }
  delete entry.record.revision;
  result.push(entry);
 }
 return result;
}
root.CaravelaOperationalImport={plan,identity};
if(typeof document==="undefined")return;
const view=document.getElementById("cc-view-sources");if(!view)return;
const make=(tag,label,cls)=>{const e=document.createElement(tag);if(label!==undefined)e.textContent=String(label);if(cls)e.className=cls;return e};
const panel=make("details",undefined,"panel");
panel.append(make("summary","Importação manual de emergência"),make("p","A ponte automática é o método normal de atualização. Usa este procedimento apenas para recuperar um lote ou para uma importação excecional. A pré-visualização não altera dados.","cc-lead"));
const file=make("input");file.type="file";file.accept=".json,application/json";file.setAttribute("aria-label","Ficheiro de atualização operacional");
const status=make("p","","status");status.setAttribute("role","status");
const rows=make("div");rows.style.maxHeight="400px";rows.style.overflowY="auto";const preview=make("button","Verificar lote","cc-neutral"),apply=make("button","Importar novos registos","cc-primary");
preview.type=apply.type="button";apply.disabled=true;
const bar=make("div",undefined,"cc-actions");bar.append(preview,apply);
panel.append(file,bar,status,rows);view.append(panel);
let bundle=null,current=null,busy=false,generation=0;
async function readState(){
 const t=root.CaravelaNativeTransport;
 if(!t)throw Error("Sessão privada indisponível.");
 const result=await Promise.all(["contacts","booking","agenda","archive"].map(k=>t.request(k,"GET").then(async res=>{if(!res.ok)throw Error("Não foi possível verificar "+k);const d=await res.json();if(!d.ok)throw Error("Resposta inválida");return d})));
 return {contacts:result[0].records||[],booking:result[1].records||[],agenda:result[2].records||[],archive:result[3].contacts||[]};
}
function render(items){
 rows.replaceChildren();
 const count=items.filter(x=>x.action==="create").length;
 status.textContent=count+" novos registos · "+(items.length-count)+" preservados/ignorados. Confirma a lista antes de importar.";
 for(const r of items){const line=make("p");line.append(make("strong",(r.action==="create"?"Criar: ":"Preservar: ")+r.title),make("small"," — "+r.reason));if(r.action==="create"){const x=r.record;line.append(make("small"," · "+[x.stage||x.network_role||x.kind,x.event_date||x.start_date,x.fee_amount==null?"":x.fee_amount+" €",x.next_step||""].filter(Boolean).join(" · ")))}rows.append(line)}
 apply.disabled=!count||busy;
}
file.onchange=()=>{generation++;bundle=null;current=null;apply.disabled=true;rows.replaceChildren();status.textContent="Ficheiro selecionado. Verifica o lote."};
preview.onclick=async()=>{
 if(busy)return;busy=true;preview.disabled=true;apply.disabled=true;
 const token=generation;
 try{const source=file.files?.[0];if(!source||source.size>500000)throw Error("Escolhe um JSON até 500 KB.");
 const data=JSON.parse(await source.text());const state=await readState();if(token!==generation)return;
 bundle=data;current=plan(data,state);busy=false;render(current);
 }catch(e){if(token===generation){bundle=null;current=null;status.textContent=String(e.message||e)}}
 finally{busy=false;preview.disabled=false}
};
apply.onclick=async()=>{
 if(busy||!bundle||!current)return;
 if(!root.confirm("Importar apenas os novos registos desta lista? Os estados dependentes de validação ficam por confirmar."))return;
 busy=true;preview.disabled=apply.disabled=file.disabled=true;const token=generation;let saved=0;
 try{
  // Reload all current records. Abort if the reviewed plan changed.
  const fresh=plan(bundle,await readState());if(token!==generation)return;
  if(JSON.stringify(fresh)!==JSON.stringify(current)){current=fresh;busy=false;render(fresh);status.textContent+=" A base mudou; confirma novamente.";return}
  for(const entry of fresh.filter(x=>x.action==="create")){
   if(token!==generation)return;
   status.textContent="A importar "+entry.title+" ("+saved+" guardados)…";
   const response=await root.CaravelaNativeTransport.request(entry.kind,"POST",entry.record);
   const data=await response.json();if(!response.ok||!data.ok||!data.record)throw Error("Falha em "+entry.title);
   saved++;
  }
  status.textContent=saved+" novos registos guardados. Nenhum registo anterior substituído.";
  current=null;bundle=null;rows.replaceChildren();file.value="";
  for(const ev of ["caravela-control-booking-updated","caravela-control-contacts-updated","caravela-control-agenda-updated"])root.dispatchEvent(new Event(ev));
 }catch(e){status.textContent=saved+" guardados antes da interrupção. "+String(e.message||e)+". Verifica novamente o mesmo lote antes de repetir; os registos existentes serão preservados.";current=null}
 finally{busy=false;preview.disabled=file.disabled=false;apply.disabled=true;if(current&&token===generation)apply.disabled=!current.some(x=>x.action==="create")}
};
root.addEventListener("caravela-control-signed-out",()=>{generation++;bundle=null;current=null;rows.replaceChildren();file.value="";status.textContent="Inicia sessão.";apply.disabled=true});
})(globalThis);
