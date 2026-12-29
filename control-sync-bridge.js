/* Private operational bridge. Read-only Google account; D1 writes via
 * native validators and audit. No external actions or deletions. */
import {handleNative,nativeArchive,validateNative,validateBookingContext,appendBookingContext} from "./control-native.js";
import {validateAlert,appendAlert} from "./control-mail-alerts.js";
const HEAD=["update_id","created_at","kind","operation","record_json","evidence_reference"];
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const KINDS=new Set(["contacts","booking","agenda","opportunities","press_plans","work_items","booking_context","mail_alerts"]);
const BRIDGE_VERSION=2;
const RECHECK=new Set(["invalid_origin","bridge_operation_forbidden","invalid_id","invalid_record","invalid_native_record","revision_conflict","record_exists","possible_duplicate","possible_duplicate_contact","historical_contact_exists","existing_contact","invalid_patch"]);
const isPlain=x=>!!x&&typeof x==="object"&&!Array.isArray(x);
const exact=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const HOST="https://feature-zoho-mail-readonly-o.caravelaamarela-site.pages.dev";
const clean=x=>String(x??"").trim();
const normal=x=>clean(x).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const emails=x=>(Array.isArray(x.emails)?x.emails:[]).map(e=>clean(e).toLowerCase()).filter(Boolean);
const identity=(kind,r)=>kind==="contacts"?[r.kind,r.name,r.city].map(normal).join("|"):
 kind==="booking"?[r.contact_name,r.artist,r.subject].map(normal).join("|"):
 kind==="agenda"?[r.title,r.artist,r.kind,r.start_date,r.end_date].map(normal).join("|"):
 [r.title,r.artist,r.kind,kind==="opportunities"?r.provider:r.event_date].map(normal).join("|");
const title=(k,r)=>k==="booking_context"?"Resumo de correspondência":clean(r.name||r.title||(r.contact_name+" · "+r.artist+" · "+r.subject)).slice(0,220);
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,"0")).join("");
async function native(env,k,method="GET",record){
 const url=new URL(HOST+"/api/control/native/"+k);
 const req=new Request(url,{method,headers:{"X-Caravela-Request":"1","Origin":HOST,"Content-Type":"application/json"},...(record?{body:JSON.stringify(record)}:{})});
 const res=await handleNative(req,env,url,"native/"+k,{canRead:true,canWrite:method!=="GET",actor:"sheets_bridge",bridgeCreate:method==="POST"});
 return {status:res.status,...await res.json()};
}
export function parseQueue(values){
 if(!Array.isArray(values)||!Array.isArray(values[0])||HEAD.some((h,i)=>values[0][i]!==h)||values.length>2001)throw Error("bridge_header_or_limit");
 const seen=new Set(),rows=[];
 for(const raw of values.slice(1)){
  if(!Array.isArray(raw))throw Error("bridge_invalid_row");
  if(raw.every(x=>!clean(x)))continue;
  const [id,created,k,op,body,evidence]=raw.map(clean);
  if(!UUID.test(id)||seen.has(id))throw Error("bridge_duplicate_or_invalid_id");
  seen.add(id);
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(created)||!Number.isFinite(Date.parse(created))||
    !KINDS.has(k)||!["create","patch"].includes(op)||!body||body.length>6200||!evidence||evidence.length>450)throw Error("bridge_invalid_envelope");
  let record;
  try{record=JSON.parse(body)}catch{throw Error("bridge_invalid_json")}
  if(!record||typeof record!=="object"||Array.isArray(record)||!UUID.test(record.id||""))throw Error("bridge_invalid_record");
  rows.push({id,created,k,op,record,evidence,raw:JSON.stringify([id,created,k,op,body,evidence])});
 }
 return rows;
}
// A broken cell or a repeated ID is isolated, not allowed to stop unrelated work.
export function inspectQueue(values){
 if(!Array.isArray(values)||!Array.isArray(values[0])||HEAD.some((h,i)=>values[0][i]!==h)||values.length>2001)throw Error("bridge_header_or_limit");
 const counts=new Map();
 for(const r of values.slice(1))if(Array.isArray(r)&&clean(r[0]))counts.set(clean(r[0]),(counts.get(clean(r[0]))||0)+1);
 const rows=[],issues=[];
 for(let i=1;i<values.length;i++){
  const raw=values[i];
  if(Array.isArray(raw)&&raw.every(x=>!clean(x)))continue;
  const label="Linha "+(i+1)+" da fila";
  if(Array.isArray(raw)&&counts.get(clean(raw[0]))>1){issues.push({title:label,reason:"bridge_duplicate_or_invalid_id"});continue}
  try{const parsed=parseQueue([HEAD,raw]);rows.push(...parsed)}
  catch(e){const allowed=new Set(["bridge_invalid_row","bridge_duplicate_or_invalid_id","bridge_invalid_envelope","bridge_invalid_json","bridge_invalid_record"]);
   issues.push({title:label,reason:allowed.has(e?.message)?e.message:"bridge_invalid_row"})}
 }
 return {rows,issues};
}
function bookingOverlap(a,b){
 const name=normal(a.contact_name)===normal(b.contact_name),artist=normal(a.artist)===normal(b.artist);
 const year=x=>clean(x.booking_year)||clean(x.event_date).slice(0,4);
 if(!name||!artist||!year(a)||year(a)!==year(b))return false;
 // Different dated events are not conflated. The same day, or an undated
 // negotiation in the same edition, is ambiguous until explicitly reconciled.
 return !a.event_date||!b.event_date||a.event_date===b.event_date;
}
export function prepare(row,state){
 const k=row.k,r={...row.record},all=state[k]||[];
 const label=title(k,r);
 const result=(state,reason,record=null)=>({state,reason,title:label,record});
 if(k==="mail_alerts"){const validated=row.op==="create"?validateAlert(r,row.evidence):null;return validated?result("apply","mail_alert",validated):result("review","invalid_mail_alert")}
 if(k==="booking_context"){const validated=row.op==="create"?validateBookingContext(r,row.evidence):null;return validated?result("apply","booking_context",validated):result("review","invalid_context")}
 const found=k==="work_items"&&row.op==="patch"&&r.source_ref?all.find(x=>x.source_ref===r.source_ref):all.find(x=>x.id===r.id);
 if(row.op==="patch"&&k==="work_items"){
  // Exact Gmail source identity, a newer evidence reference and compare-and-
  // swap of every modified field. Never overwrite the team's owner or notes.
  const allowed=["next_step","due_date","status","priority","source_version","evidence_reference"];
  const keys=Object.keys(r).filter(x=>!["id","source_ref","expected"].includes(x));
  if(!found||!/^gmail:[a-f0-9]{8,40}$/.test(r.source_ref||"")||
     !keys.length||keys.some(x=>!allowed.includes(x))||
     !["action","waiting","decision"].includes(r.status)||
     typeof r.source_version!=="string"||!/^[a-f0-9]{8,40}$/.test(r.source_version)||
     typeof r.evidence_reference!=="string"||!r.evidence_reference.startsWith("https://mail.google.com/")||
     !r.evidence_reference.endsWith("/"+r.source_version))
   return result("review","sensitive_change_requires_human");
  if(keys.every(key=>exact(found[key],r[key])))return result("preserved","already_current");
  if(r.source_version===found.source_version||!isPlain(r.expected)||
     Object.keys(r.expected).length!==keys.length||
     keys.some(key=>!Object.prototype.hasOwnProperty.call(r.expected,key)||!exact(found[key],r.expected[key])))
   return result("review","previous_value_changed");
  const next={...found,...Object.fromEntries(keys.map(key=>[key,r[key]])),revision:found.revision};
  if(!validateNative(k,next))return result("review","invalid_patch");
  return result("apply","gmail_context_update",next);
 }
 if(row.op==="patch"){
  if(!found)return result("review","revision_or_record_missing");
  if(r.revision&&r.revision!==found.revision)return result("review","revision_or_record_missing");
  // Submission receipts update tracking only; never grant acceptance,
  // financial approval, contact permissions or any commercial confirmation.
  const receiptEvidence=/^https:\/\/mail\.google\.com\/mail\/[^\s]+#[^\s]+\/[a-f0-9]{8,40}$/i.test(row.evidence);
  const submitted=k==="opportunities"&&r.status==="submitted"&&
    ["research","interesting","preparing","submitted"].includes(found.status)&&receiptEvidence&&
    isPlain(r.expected)&&Object.hasOwn(r.expected,"status");
  const permitted=k==="contacts"?["next_step","review_date","owner","network_goal","network_priority","network_role","network_beneficiary"]:
    k==="booking"?["next_step","due_date","owner"]:k==="agenda"?["owner"]:
    k==="opportunities"?["next_step","review_date","owner",...(submitted?["status","notes"]:[])]:k==="press_plans"?["next_step","review_date","owner"]:[];
  const keys=Object.keys(r).filter(x=>!["id","revision","expected"].includes(x));
  if(!keys.length||keys.some(x=>!permitted.includes(x)))return result("review","sensitive_change_requires_human");
  // A known previously submitted value can be used as an explicit precondition
  // instead of guessing a revision. The native PATCH still checks the exact
  // observed revision atomically. No change if a human already edited a field.
  if(!r.revision){
   if(!isPlain(r.expected)||Object.keys(r.expected).length!==keys.length||
      keys.some(key=>!Object.prototype.hasOwnProperty.call(r.expected,key)||!exact(found[key],r.expected[key])))
     return result("review","previous_value_changed");
  }
  if(keys.every(key=>exact(found[key],r[key])))return result("preserved","already_current");
  const next={...found,...Object.fromEntries(keys.map(key=>[key,r[key]])),revision:found.revision};
  if(!validateNative(k,next))return result("review","invalid_patch");
  return result("apply","metadata_patch",next);
 }
 if(found)return result("preserved","record_exists");
 if(k==="work_items"){
   if(row.op!=="create"||!/^gmail:/.test(r.source_ref||"")||["done","cancelled"].includes(r.status))return result("review","sensitive_change_requires_human");
   if(all.some(x=>x.source_ref===r.source_ref))return result("review","existing_record_differs");
   return validateNative(k,r)?result("apply","new_record",r):result("review","invalid_native_record");
 }
 const identical=all.filter(x=>identity(k,x)===identity(k,r));
 if(identical.length>1)return result("review","possible_duplicate");
 delete r.revision;
 if(k==="contacts"){
  const known=new Map([...(state.archive||[]),...all].map(x=>[x.id,x]));
  if([...known.values()].some(x=>normal(x.name)===normal(r.name)||emails(x).some(e=>emails(r).includes(e)))){
   // Exact existing records are preserved; never grant permission or create a
   // parallel entity just to attach strategic metadata.
   const old=identical[0];
   if(old&&normal(old.name)===normal(r.name)&&exact(emails(old).sort(),emails(r).sort())&&
      ["network_role","network_priority","network_beneficiary","network_goal","next_step","relationship"].every(key=>exact(old[key]??"",r[key]??"")))
    return result("preserved","already_current");
   return result("review","existing_contact");
  }
  r.contact_policy="review";r.authorization_source="none";r.authorization_email="";r.authorization_reference="";
  r.origin_id="";r.canonical_id="";r.linked_producer_ids=[];
 }
 if(k==="booking"){
  const known=new Map([...(state.archive||[]),...(state.contacts||[])].map(x=>[x.id,x]));
  const addr=clean(r.contact_email).toLowerCase();
  const matches=[...known.values()].filter(x=>addr&&emails(x).includes(addr));
  const match=matches.length===1&&normal(matches[0].name)===normal(r.contact_name)?matches[0]:null;
  r.contact_id=match&&!match.suppressed&&!match.control_blocked&&!match.control_blocked_possible&&!match.shared_email&&match.contact_policy!=="blocked"&&
    (/^(festival|venue|promoter|press)_[a-f0-9]{22}$/.test(match.id)||UUID.test(match.id))?match.id:"";
  if(["confirmed","sent_verified"].includes(r.stage)){
   const original=r.stage;
   r.stage=original==="confirmed"?"reply_reported":"contact_reported";
   r.evidence_type=original==="confirmed"?"received_message":"sent_message";
   r.notes=("Estado indicado pela fonte: "+original+". Validação comercial humana pendente. "+clean(r.notes)).slice(0,1600);
  }
  r.evidence_reference=clean(r.evidence_reference)||row.evidence;
 }
 if(k==="agenda"&&r.status!=="planned")return result("review","agenda_status_requires_human");
 if(k==="opportunities"&&r.availability==="open_verified")return result("review","open_call_requires_validation");
 if(k==="press_plans"&&r.status!=="planned")return result("review","press_status_requires_human");
 const validated=validateNative(k,r);
 if(!validated)return result("review","invalid_native_record");
 if(identical.length===1){
  const existing=validateNative(k,identical[0]);
  if(existing&&exact(existing,validated))return result("preserved","already_current");
  // A previously reported booking already confirmed by a manager must not
  // be downgraded or duplicated; retain the decision if evidence/identity agree.
  if(k==="booking"&&existing&&existing.contact_name===validated.contact_name&&
    existing.artist===validated.artist&&existing.subject===validated.subject&&
    existing.event_date===validated.event_date&&existing.fee_amount===validated.fee_amount&&
    existing.evidence_reference===validated.evidence_reference)return result("preserved","already_current");
  return result("review","existing_record_differs");
 }
 if(k==="booking"&&all.some(x=>bookingOverlap(x,r)))return result("review","possible_booking_overlap");
 return result("apply","new_record",r);
}
/* Reserve one slot for contextual work, preserving FIFO for all other requests. */
export function selectBridgeBatch(pending,limit=4){
 const n=Math.max(0,Math.trunc(limit));if(n<2||pending.length<=n)return pending.slice(0,n);
 const first=pending.slice(0,n);if(first.some(r=>r.k==="work_items"))return first;
 const contextual=pending.slice(n).find(r=>r.k==="work_items");
 return contextual?[...first.slice(0,n-1),contextual]:first;
}
export async function processBridge(env,values,{limit=4}={}){
 const db=env.ZOHO_DB,checked=inspectQueue(values),rows=checked.rows;
 const receipts=await db.prepare("SELECT key,value FROM control_state WHERE key LIKE 'bridge:receipt:%'").all();
 const stored=new Map((receipts.results||[]).map(x=>[x.key.slice("bridge:receipt:".length),x.value]));
 const done=new Map([...stored].map(([key,value])=>[key,JSON.parse(value)]));
 const pending=[],conflicts=[];
 for(const row of rows){
  row.digest=await hash(row.raw);
  const old=done.get(row.id);
  if(old){
   if(old.digest!==row.digest){conflicts.push({id:row.id,title:title(row.k,row.record),reason:"immutable_id_changed"});continue}
   // One automatic recheck after a software upgrade. Never replay accepted
   // writes or retry a substantive decision indefinitely.
   if(old.outcome==="review"&&(old.version||1)<BRIDGE_VERSION&&RECHECK.has(old.reason))pending.push(row);
  }else pending.push(row);
 }
 const batch=selectBridgeBatch(pending,limit);
 const state={};
 let created=0,patched=0,review=0,preserved=0;
 const outcomes=[];
 if(pending.length){
  const kinds=new Set(batch.map(x=>x.k).filter(k=>k!=="booking_context"&&k!=="mail_alerts"));
  if(kinds.has("contacts")||kinds.has("booking")){
   kinds.add("contacts");const archive=await (await nativeArchive(env)).json();
   if(!archive.ok)throw Error("bridge_archive_unavailable");state.archive=archive.contacts||[];
  }
  for(const k of kinds){const d=await native(env,k);if(!d.ok)throw Error("bridge_native_unavailable");state[k]=d.records||[]}
  for(const row of batch){
   const p=prepare(row,state);
   let outcome=p.state,reason=p.reason;
   if(p.state==="apply"){
    const d=row.k==="mail_alerts"?await appendAlert(env,p.record,row.evidence):row.k==="booking_context"?await appendBookingContext(env,p.record,row.evidence):await native(env,row.k,row.op==="create"?"POST":"PATCH",p.record);
    if(!d.ok){
     if(d.status>=500)throw Error("bridge_native_write_failed");
     outcome="review";reason=clean(d.error||"native_rejected").slice(0,80);
    }else{
     outcome=d.already_applied?"preserved":row.op==="create"?"created":"patched";
     const list=state[row.k]||[];state[row.k]=[d.record,...list.filter(x=>x.id!==d.record.id)];p.record=d.record;
    }
   }
   const old=done.get(row.id);
   const receipt={digest:row.digest,outcome,reason,title:p.title,kind:row.k,record_id:p.record?.id||row.record.id,at:Date.now(),version:BRIDGE_VERSION,
    ...(old?{previous:{outcome:old.outcome,reason:old.reason,at:old.at,version:old.version||1}}:{})};
   const key="bridge:receipt:"+row.id;
   if(old){
    const changed=await db.prepare("UPDATE control_state SET value=?,changed_ms=? WHERE key=? AND value=?").bind(JSON.stringify(receipt),Date.now(),key,stored.get(row.id)).run();
    if(Number(changed?.meta?.changes??changed?.changes??0)!==1)throw Error("bridge_storage_error");
   }else await db.prepare("INSERT OR IGNORE INTO control_state(key,value,changed_ms) VALUES(?,?,?)").bind(key,JSON.stringify(receipt),Date.now()).run();
   done.set(row.id,receipt);outcomes.push(receipt);
   if(outcome==="created")created++;else if(outcome==="patched")patched++;else if(outcome==="review")review++;else preserved++;
  }
 }
 const processed=new Set(batch.slice(0,outcomes.length).map(x=>x.id));
 const outstanding=new Set(pending.filter(x=>!processed.has(x.id)).map(x=>x.id));
 const conflicted=new Set(conflicts.map(x=>x.id));
 const activeReceipts=rows.filter(x=>!outstanding.has(x.id)&&!conflicted.has(x.id)).map(x=>done.get(x.id)).filter(Boolean);
 const summary={rows:rows.length+checked.issues.length,pending:Math.max(0,pending.length-outcomes.length),created:activeReceipts.filter(x=>x.outcome==="created").length,patched:activeReceipts.filter(x=>x.outcome==="patched").length,preserved:activeReceipts.filter(x=>x.outcome==="preserved").length,review:activeReceipts.filter(x=>x.outcome==="review").length+checked.issues.length,conflicts:conflicts.length,
  issues:[...conflicts,...checked.issues,...activeReceipts.filter(x=>x.outcome==="review").map(x=>({title:x.title,reason:x.reason,kind:x.kind}))].slice(0,100),updated_ms:Date.now()};
 await db.prepare("INSERT INTO control_state(key,value,changed_ms) VALUES('bridge:last',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,changed_ms=excluded.changed_ms").bind(JSON.stringify(summary),Date.now()).run();
 return {summary,created,patched,review,preserved};
}
export async function readBridge(env,token,fetcher=fetch){
 const id=env.CONTROL_BRIDGE_SHEET_ID;
 if(typeof id!=="string"||!/^[A-Za-z0-9_-]{25,125}$/.test(id))throw Error("bridge_configuration_invalid");
 const url="https://sheets.googleapis.com/v4/spreadsheets/"+id+"/values/"+encodeURIComponent("QUEUE!A:F")+"?valueRenderOption=UNFORMATTED_VALUE";
 const res=await fetcher(url,{headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"manual",signal:AbortSignal.timeout(12000)}).catch(()=>{throw Error("bridge_google_transport")});
 if(res.status>=300&&res.status<400)throw Error("bridge_google_redirect");
 if(!res.ok){
   let body=null;try{body=await res.json()}catch{}
   const reasons=[...(body?.error?.details||[]),...(body?.error?.errors||[])].map(x=>x.reason);
   if(reasons.includes("SERVICE_DISABLED")||reasons.includes("accessNotConfigured"))throw Error("bridge_google_api_disabled");
   if(res.status===403||res.status===401)throw Error("bridge_google_permission_denied");
   if(res.status===404)throw Error("bridge_google_sheet_not_found");
   if(res.status===400)throw Error("bridge_google_range_invalid");
   if(res.status===429)throw Error("bridge_google_quota");
   throw Error("bridge_google_read_failed");
 }
 const raw=await res.text();if(raw.length>1600000)throw Error("bridge_size_limit");
 return processBridge(env,JSON.parse(raw).values);
}

