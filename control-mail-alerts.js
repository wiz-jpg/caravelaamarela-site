/* Private correspondence inbox. The bridge may append observations only.
 * Human actions change only the notification, never booking, payments or mail. */
export const ALERT_OP="crm_mail_alert_v1";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const HEX=/^[a-f0-9]{8,40}$/;
const EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PREFIX="crm-mail-alert:";
const kinds=new Set(["reply","action","decision","waiting","archive","deadline"]);
const statuses=new Set(["new","waiting","done","archived"]);
const priorities=new Set(["high","medium","low"]);
const out=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Cross-Origin-Resource-Policy":"same-origin"}});
const fail=(error,status=400)=>out({ok:false,error},status);
const changes=r=>Number(r?.meta?.changes??r?.changes??0);
const plain=r=>r&&typeof r==="object"&&!Array.isArray(r);
function day(s){return typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+"T00:00:00Z"))&&new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s}
function field(r,k,max,required=false){
 const v=r[k]??"";if(typeof v!=="string"||v.length>max||required&&!v.trim())throw Error("invalid_field");return v.trim();
}
export function validateAlert(r,evidence){
 if(!plain(r)||!UUID.test(r.id||""))return null;
 const keys=["id","contact_name","contact_email","artist","title","summary","next_step","priority","kind","due_date","suggested_reply","source_ref","source_version","source_date","evidence_reference"];
 if(Object.keys(r).some(k=>!keys.includes(k)))return null;
 try{
  const v={contact_name:field(r,"contact_name",140,true),contact_email:field(r,"contact_email",254).toLowerCase(),artist:field(r,"artist",110,true),title:field(r,"title",180,true),summary:field(r,"summary",1500,true),next_step:field(r,"next_step",400,true),priority:r.priority,kind:r.kind,due_date:field(r,"due_date",10),suggested_reply:field(r,"suggested_reply",1200),source_ref:field(r,"source_ref",50,true),source_version:field(r,"source_version",40,true),source_date:field(r,"source_date",10,true),evidence_reference:evidence};
  if(v.contact_email&&!EMAIL.test(v.contact_email)||!priorities.has(v.priority)||!kinds.has(v.kind)||v.due_date&&!day(v.due_date)||!day(v.source_date)||!/^gmail:[a-f0-9]{8,40}$/.test(v.source_ref)||!HEX.test(v.source_version)||typeof evidence!=="string"||evidence.length>450||r.evidence_reference!==undefined&&r.evidence_reference!==evidence)return null;
  const u=new URL(evidence);if(u.protocol!=="https:"||u.hostname!=="mail.google.com"||u.port||u.username||u.password||!u.pathname.startsWith("/mail/")||u.hash!=="#all/"+v.source_version)return null;
  return {id:r.id,...v};
 }catch{return null}
}
async function sourceId(version){
 const h=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode("caravela-mail-alert-v1:"+version))),b=>b.toString(16).padStart(2,"0")).join("");
 return h.slice(0,8)+"-"+h.slice(8,12)+"-5"+h.slice(13,16)+"-a"+h.slice(17,20)+"-"+h.slice(20,32);
}
export async function appendAlert(env,input,evidence){
 const v=validateAlert(input,evidence);if(!v)return {ok:false,status:422,error:"invalid_mail_alert"};
 const id=await sourceId(v.source_version),{id:ignored,...record}=v,db=env.ZOHO_DB,entity=PREFIX+id,payload=JSON.stringify(record);
 try{
  const written=await db.prepare("INSERT OR IGNORE INTO control_decision_events(id,entity_id,artist_name,operation,decision,rationale,evidence_json,created_ms) VALUES(?,?,?,?,?,?,?,?)").bind(id,entity,record.artist,ALERT_OP,"new","Correspondência observada",payload,Date.now()).run();
  if(changes(written)===1)return {ok:true,status:201,record:{id}};
  const old=await db.prepare("SELECT entity_id,operation,evidence_json FROM control_decision_events WHERE id=?").bind(id).first();
  // Never create another card or overwrite a human disposition on replay.
  if(old?.entity_id===entity&&old.operation===ALERT_OP&&old.evidence_json===payload)return {ok:true,status:200,already_applied:true,record:{id}};
  return {ok:false,status:409,error:"mail_alert_source_conflict"};
 }catch{return {ok:false,status:503,error:"mail_alert_storage_unavailable"}}
}
async function listAlerts(db){
 const rows=(await db.prepare("SELECT id,entity_id,decision,evidence_json,created_ms FROM control_decision_events WHERE operation=? ORDER BY created_ms ASC,rowid ASC LIMIT 12001").bind(ALERT_OP).all()).results||[];
 if(rows.length>12000)throw Error("mail_alert_limit");
 const records=new Map();
 for(const event of rows){
  if(!event.entity_id?.startsWith(PREFIX))continue;
  const id=event.entity_id.slice(PREFIX.length);if(!UUID.test(id))continue;
  let v;try{v=JSON.parse(event.evidence_json)}catch{continue}
  if(event.id===id&&event.decision==="new"){
   const alert=validateAlert({id,...v},v.evidence_reference);
   if(alert)records.set(id,{...alert,status:"new",review_date:alert.due_date,revision:event.id,updated_ms:event.created_ms});
  }else if(records.has(id)&&statuses.has(event.decision)&&plain(v)&&typeof v.actor==="string"&&(v.review_date===""||day(v.review_date))){
   const old=records.get(id);records.set(id,{...old,status:event.decision,review_date:v.review_date,revision:event.id,updated_ms:event.created_ms});
  }
 }
 return [...records.values()].sort((a,b)=>b.source_date.localeCompare(a.source_date)||b.updated_ms-a.updated_ms);
}
export async function handleMailAlerts(request,env,url,actor){
 if(!actor)return fail("forbidden",403);
 const db=env.ZOHO_DB;
 try{
  if(request.method==="GET")return out({ok:true,records:await listAlerts(db)});
  if(request.method!=="PATCH")return fail("method_not_allowed",405);
  if(request.headers.get("Origin")!==url.origin||request.headers.get("X-Caravela-Request")!=="1"||request.headers.get("Sec-Fetch-Site")==="cross-site")return fail("invalid_origin",403);
  if(Number(request.headers.get("Content-Length")||0)>2048)return fail("invalid_request",413);
  const raw=await request.text();if(raw.length>2048)return fail("invalid_request",413);
  let p;try{p=JSON.parse(raw)}catch{return fail("invalid_request")}
  if(!plain(p)||Object.keys(p).some(k=>!["id","revision","status","review_date"].includes(k))||!UUID.test(p.id||"")||!UUID.test(p.revision||"")||!statuses.has(p.status)||p.status==="waiting"&&!day(p.review_date)||p.status!=="waiting"&&p.review_date!=="")return fail("invalid_request",422);
  const entity=PREFIX+p.id;
  const current=await db.prepare("SELECT id,artist_name,decision FROM control_decision_events WHERE entity_id=? AND operation=? ORDER BY created_ms DESC,rowid DESC LIMIT 1").bind(entity,ALERT_OP).first();
  if(!current)return fail("not_found",404);
  if(current.id!==p.revision)return fail("revision_conflict",409);
  const revision=crypto.randomUUID();
  const result=await db.prepare("INSERT INTO control_decision_events(id,entity_id,artist_name,operation,decision,rationale,evidence_json,created_ms) SELECT ?,?,?,?,?,?,?,? WHERE (SELECT id FROM control_decision_events WHERE entity_id=? AND operation=? ORDER BY created_ms DESC,rowid DESC LIMIT 1)=?").bind(revision,entity,current.artist_name,ALERT_OP,p.status,"Decisão interna da equipa",JSON.stringify({review_date:p.review_date,actor:String(actor).slice(0,110)}),Date.now(),entity,ALERT_OP,p.revision).run();
  if(changes(result)!==1)return fail("revision_conflict",409);
  return out({ok:true,revision});
 }catch{return fail("mail_alert_storage_unavailable",503)}
}
