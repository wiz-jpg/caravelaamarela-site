/* Private Preview operational backup. No credentials, raw mail bodies or auth tables.
 * Archive and D1 Time Travel remain independent. Never delete or auto-restore. */
import {nativeExport} from "./control-native.js";
const KEY="operational_backup:last",MAX=8*1024*1024,DAY=86400000;
const encoder=new TextEncoder();
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),x=>x.toString(16).padStart(2,"0")).join("");
const day=ms=>new Date(ms).toISOString().slice(0,10);
export async function operationalBackupStatus(env){
 const configured=env.CONTROL_R2_BACKUP_ENABLED==="true"&&!!env.CONTROL_BACKUP_BUCKET;
 if(!configured)return {configured:false,status:"not_configured",last_verified_ms:null};
 const row=await env.ZOHO_DB.prepare("SELECT value FROM control_state WHERE key=?").bind(KEY).first();
 let saved={};try{saved=JSON.parse(row?.value||"{}")}catch{}
 return {configured:true,status:saved.status||"never",last_verified_ms:saved.last_verified_ms||null,
  last_attempt_ms:saved.last_attempt_ms||null,event_count:saved.event_count??null};
}
export async function backupOperational(env,{now=Date.now()}={}){
 if(env.CONTROL_R2_BACKUP_ENABLED!=="true"||!env.CONTROL_BACKUP_BUCKET)return {status:"not_configured"};
 const db=env.ZOHO_DB,bucket=env.CONTROL_BACKUP_BUCKET;
 const row=await db.prepare("SELECT value FROM control_state WHERE key=?").bind(KEY).first();
 let old={};try{old=JSON.parse(row?.value||"{}")}catch{}
 if(old.status==="verified"&&old.last_verified_ms&&day(old.last_verified_ms)===day(now))return {status:"already_verified"};
 if(old.status==="failed"&&now-(old.last_attempt_ms||0)<3600000)return {status:"retry_later"};
 async function save(value){await db.prepare("INSERT INTO control_state(key,value,changed_ms) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,changed_ms=excluded.changed_ms").bind(KEY,JSON.stringify(value),now).run()}
 try{
  const response=await nativeExport(env);
  if(!response.ok)throw Error("export_failed");
  const native=await response.json();
  if(!Array.isArray(native.events)||native.events.length!==native.count)throw Error("export_incomplete");
  const reviewTable=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='control_review_tasks'").first();
  const review=reviewTable?(await db.prepare("SELECT * FROM control_review_tasks ORDER BY mailbox,folder_kind,message_id LIMIT 15001").all()).results||[]:[];
  const receipts=(await db.prepare("SELECT key,value,changed_ms FROM control_state WHERE key LIKE 'bridge:receipt:%' ORDER BY key LIMIT 3001").all()).results||[];
  if(review.length>15000||receipts.length>3000)throw Error("export_limit");
  const bytes=encoder.encode(JSON.stringify({schema:"caravela.crm.operational-backup.v1",day:day(now),events:native.events,review_tasks:review,bridge_receipts:receipts,
    scope:"Operational decision history, mail review dispositions and bridge receipts. No auth, raw mail or full D1 image."}));
  if(bytes.length>MAX)throw Error("export_size");
  const digest=await hash(bytes),key="operational/v1/"+day(now)+"/"+digest+".json";
  if(!await bucket.head(key))await bucket.put(key,bytes,{httpMetadata:{contentType:"application/json"},customMetadata:{sha256:digest}});
  const object=await bucket.get(key);
  if(!object||await hash(new Uint8Array(await object.arrayBuffer()))!==digest)throw Error("verification_failed");
  await save({status:"verified",last_verified_ms:now,last_attempt_ms:now,event_count:native.count,review_count:review.length,receipt_count:receipts.length,key,sha256:digest});
  return {status:"verified",event_count:native.count};
 }catch{
  await save({...old,status:"failed",last_attempt_ms:now});
  return {status:"failed"};
 }
}
