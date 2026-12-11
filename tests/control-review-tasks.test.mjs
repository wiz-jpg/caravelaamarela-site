import {test,beforeEach,afterEach} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {materializeMailReviewTasks,matchMailTaskContacts} from "../control-review-tasks.js";
import {handleControl} from "../control-vault.js";

const ADDRESS="booking@caravelaamarela.com";
const HOST="https://feature-zoho-mail-readonly-o.caravelaamarela-site.pages.dev";
const ADMIN="admin-"+"z".repeat(48);
const CRON="cron-"+"z".repeat(48);
let sql,env;
const STAMP=Date.now()-86400000;
function adapter(db){
 const stmt=(query,args=[])=>({
  async first(){return db.prepare(query).get(...args)||null},
  async all(){return {results:db.prepare(query).all(...args)}},
  async run(){return db.prepare(query).run(...args)}
 });
 return {prepare(q){return {bind(...a){return stmt(q,a)},...stmt(q)}},
  async batch(statements){
   db.exec("BEGIN");
   try{
    const out=[];for(const s of statements)out.push(await s.run());
    db.exec("COMMIT");return out;
   }catch(e){db.exec("ROLLBACK");throw e}
  }};
}
beforeEach(()=>{
 sql=new DatabaseSync(":memory:");
 for(const file of ["0003_control_vault.sql","0005_control_mail_signals.sql","0006_control_review_tasks.sql"]){
  sql.exec(readFileSync(new URL("../migrations/"+file,import.meta.url),"utf8"));
 }
 env={ZOHO_DB:adapter(sql),ZOHO_ENABLED:"true",CONTROL_VAULT_ENABLED:"true",
  CONTROL_CRON_TOKEN:CRON,ZOHO_ADMIN_TOKEN:ADMIN};
});
afterEach(()=>sql.close());
function insert(id,email="venue@example.test",topic="booking",signal="interest",confidence="rule_based"){
 sql.prepare("INSERT INTO control_mail_headers(mailbox,folder_kind,message_id,folder_id,from_email,"+
  "to_json,received_ms,thread_id,first_seen_ms) VALUES (?,?,?,?,?,?,?,?,?)")
 .run(ADDRESS,"incoming",id,"11",email,"[]",STAMP,"123",STAMP);
 sql.prepare("INSERT INTO control_mail_signals(mailbox,folder_kind,message_id,thread_id,"+
  "external_email,message_ms,topic,signal,confidence,reason_code,classifier_version,observed_ms) "+
  "VALUES (?,?,?,?,?,?,?,?,?,?,1,?)")
 .run(ADDRESS,"incoming",id,"123",email,STAMP,topic,signal,confidence,"test_rule",STAMP);
}
function call(method="GET",body=null,token=ADMIN,headers={}){
 const url=new URL(HOST+"/api/control/mail/review-tasks");
 const request=new Request(url,{method,headers:{
  Authorization:"Bearer "+token,Origin:HOST,"X-Caravela-Request":"1",
  ...(body?{"Content-Type":"application/json"}:{}),...headers
 },...(body?{body:JSON.stringify(body)}:{})});
 return handleControl(request,env,url,async()=>Response.json({ok:false},{status:500}));
}
test("one pending task per real Zoho message; irrelevant, ambiguous and noreply messages excluded",async()=>{
 insert("100");insert("101","noreply@example.test");insert("102","editor@example.test","press","needs_reply");
 insert("103","contact@example.test","other","interest");insert("104","fest@example.test","other","ambiguous","insufficient");
 const out=await materializeMailReviewTasks(env.ZOHO_DB);
 assert.equal(out.created,2);
 assert.equal((await materializeMailReviewTasks(env.ZOHO_DB)).created,0);
 const rows=sql.prepare("SELECT * FROM control_review_tasks").all();
 assert.deepEqual(rows.map(x=>x.message_id).sort(),["100","102"]);
 assert.ok(rows.every(x=>x.status==="pending"&&x.revision===0));
 const saved=JSON.stringify(rows);assert.ok(!saved.includes("subject")&&!saved.includes("body"));
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM control_decision_events").get().n,0);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM control_audit").get().n,0);
});
test("private role checks, human-only disposition, revision conflict and retained history",async()=>{
 insert("200");
 await materializeMailReviewTasks(env.ZOHO_DB);
 assert.equal((await call("GET",null,CRON)).status,401);
 assert.equal((await call("PATCH",{message_id:"200",revision:0,status:"reviewed",note:""},CRON)).status,401);
 const listed=await call();
 assert.equal(listed.status,200);
 const payload=await listed.json();
 assert.equal(payload.kind,"human_review_queue");
 assert.equal(payload.counts.pending,1);
 assert.equal(payload.tasks[0].association,"unmatched");
 assert.equal(payload.tasks[0].requires_review,true);
 assert.equal((await call("PATCH",{message_id:"200",revision:0,status:"reviewed",note:"" },ADMIN,
  {"X-Caravela-Request":""})).status,403);
 const first=await call("PATCH",{message_id:"200",revision:0,status:"reviewed",note:""},ADMIN);
 assert.equal(first.status,200);
 assert.equal((await first.json()).commercial_records_unchanged,true);
 assert.equal((await call("PATCH",{message_id:"200",revision:0,status:"dismissed",note:""},ADMIN)).status,409);
 assert.equal((await materializeMailReviewTasks(env.ZOHO_DB)).created,0);
 const final=await (await call()).json();
 assert.equal(final.counts.pending,0);assert.equal(final.counts.reviewed,1);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM control_audit").get().n,1);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM control_decision_events").get().n,0);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM control_mail_signals").get().n,1);
});
test("missing migration disables task creation without touching Zoho or commercial decisions",async()=>{
 insert("301");
 sql.exec("DROP TABLE control_review_tasks");
 const out=await materializeMailReviewTasks(env.ZOHO_DB);
 assert.equal(out.enabled,false);assert.equal(out.reason,"migration_required");
 assert.equal((await call()).status,409);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM control_mail_signals").get().n,1);
});

test("email association checks entity and interlocutor exact addresses without ambiguous merges",()=>{
 const contacts=[
  {id:"venue-a",name:"Auditório A",emails:["geral@auditorio.test"],
   people:[{name:"João",email:"booking@produtora.test"}]},
  {id:"festival-b",name:"Festival B",emails:["booking@produtora.test"],people:[]},
  {id:"label-c",name:"Editora C",emails:["press@editora.test"],people:[],
   contact_policy:"blocked"}
 ];
 let result=matchMailTaskContacts(contacts,"booking@produtora.test");
 assert.equal(result.association,"shared_email");
 assert.equal(result.matches.length,2);
 result=matchMailTaskContacts(contacts,"geral@auditorio.test");
 assert.equal(result.association,"unique_candidate");
 assert.equal(result.matches[0].id,"venue-a");
 result=matchMailTaskContacts(contacts,"press@editora.test");
 assert.equal(result.association,"restricted");
 result=matchMailTaskContacts(contacts,"missing@empresa.test");
 assert.equal(result.association,"unmatched");
});


const sampleBooking=(patch={})=>({
 contact_name:"Example Venue",contact_id:"",contact_email:"venue@example.test",
 artist:"WILDCHAINS",subject:"Festival 2027",stage:"research",priority:"medium",
 fee_amount:null,commission_pct:null,currency:"EUR",fee_note:"",conditions:"",
 event_date:"",press_status:"unknown",press_reference:"",advance_status:"unknown",
 last_contact_date:"",owner:"Sérgio",next_step:"Validar condições",due_date:"",
 evidence_type:"none",evidence_reference:"",notes:"Nota de teste",origin_label:"Zoho teste",...patch
});
async function resolve(id,taskRevision,record,method="POST",token=ADMIN,headers={}){
 const url=new URL(HOST+"/api/control/mail/resolve-booking");
 return handleControl(new Request(url,{method:"POST",headers:{
  Authorization:"Bearer "+token,Origin:HOST,"X-Caravela-Request":"1",
  "Content-Type":"application/json",...headers
 },body:JSON.stringify({message_id:id,task_revision:taskRevision,
  booking_method:method,record,review_confirmed:true})}),env,url);
}
test("atomic booking resolution closes task once, audits and never sends email",async()=>{
 insert("701");await materializeMailReviewTasks(env.ZOHO_DB);
 const uuid=crypto.randomUUID(),record=sampleBooking({id:uuid});
 const result=await resolve("701",0,record);
 assert.equal(result.status,201);
 const body=await result.json();
 assert.equal(body.review_completed,true);
 assert.equal(body.record.id,uuid);
 const task=sql.prepare("SELECT status,revision,review_note FROM control_review_tasks WHERE message_id='701'").get();
 assert.equal(task.status,"reviewed");
 assert.equal(task.revision,1);
 assert.equal(task.review_note,"booking:"+uuid);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM control_decision_events WHERE operation='crm_booking_v1'").get().n,1);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM control_audit WHERE operation='crm_mail_task_resolved_booking'").get().n,1);
 const retry=await resolve("701",0,record);
 assert.equal(retry.status,200);
 assert.equal((await retry.json()).already_applied,true);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM control_decision_events WHERE operation='crm_booking_v1'").get().n,1);
 assert.equal((await (await call()).json()).counts.pending,0);
});
test("resolution rejects stale task, mismatched sender, wrong topic and unauthorized caller",async()=>{
 insert("711");insert("712","venue@example.test","press","interest");
 await materializeMailReviewTasks(env.ZOHO_DB);
 const row=sampleBooking({id:crypto.randomUUID()});
 assert.equal((await resolve("711",1,row)).status,409);
 assert.equal((await resolve("711",0,{...row,contact_email:"other@example.test"})).status,422);
 assert.equal((await resolve("712",0,{...row,id:crypto.randomUUID()})).status,409);
 assert.equal((await resolve("711",0,{...row,id:crypto.randomUUID()},"POST",CRON)).status,401);
 assert.equal((await resolve("711",0,{...row,id:crypto.randomUUID()},"POST",ADMIN,
  {"X-Caravela-Request":""})).status,403);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM control_decision_events WHERE operation='crm_booking_v1'").get().n,0);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM control_review_tasks WHERE status='pending'").get().n,2);
});
test("one Zoho message cannot create bookings for two different opportunities",async()=>{
 insert("801");await materializeMailReviewTasks(env.ZOHO_DB);
 const first=sampleBooking({id:crypto.randomUUID()}),another=sampleBooking({id:crypto.randomUUID()});
 assert.equal((await resolve("801",0,first)).status,201);
 assert.equal((await resolve("801",0,another)).status,409);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM control_decision_events WHERE operation='crm_booking_v1'").get().n,1);
});
test("booking validation errors leave the mail task pending",async()=>{
 insert("901");await materializeMailReviewTasks(env.ZOHO_DB);
 const wrong=sampleBooking({id:crypto.randomUUID(),stage:"confirmed"});
 assert.equal((await resolve("901",0,wrong)).status,422);
 assert.equal(sql.prepare("SELECT status FROM control_review_tasks WHERE message_id='901'").get().status,"pending");
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM control_decision_events").get().n,0);
});
test("atomic resolution can revise existing opportunity without duplicating it",async()=>{
 insert("991");await materializeMailReviewTasks(env.ZOHO_DB);
 const bookUrl=new URL(HOST+"/api/control/native/booking");
 const first=await handleControl(new Request(bookUrl,{method:"POST",headers:{
  Authorization:"Bearer "+ADMIN,Origin:HOST,"X-Caravela-Request":"1"},
  body:JSON.stringify(sampleBooking())
 }),env,bookUrl);
 assert.equal(first.status,201);
 const original=(await first.json()).record;
 const update={...original,next_step:"Resposta validada",stage:"reply_reported",evidence_type:"user_report"};
 const patched=await resolve("991",0,update,"PATCH");
 assert.equal(patched.status,200);
 const result=await patched.json();
 assert.equal(result.record.id,original.id);
 assert.equal(result.record.stage,"reply_reported");
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM control_decision_events WHERE operation='crm_booking_v1'").get().n,2);
 assert.equal(sql.prepare("SELECT status FROM control_review_tasks WHERE message_id='991'").get().status,"reviewed");
});
test("stale booking revision leaves a pending Zoho task unchanged",async()=>{
 insert("995");await materializeMailReviewTasks(env.ZOHO_DB);
 const bookUrl=new URL(HOST+"/api/control/native/booking");
 const first=await handleControl(new Request(bookUrl,{method:"POST",headers:{
  Authorization:"Bearer "+ADMIN,Origin:HOST,"X-Caravela-Request":"1"},
  body:JSON.stringify(sampleBooking())
 }),env,bookUrl);
 assert.equal(first.status,201);
 const old=(await first.json()).record;
 assert.equal((await resolve("995",0,{...old,revision:crypto.randomUUID()},"PATCH")).status,409);
 assert.equal(sql.prepare("SELECT status FROM control_review_tasks WHERE message_id='995'").get().status,"pending");
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM control_decision_events WHERE operation='crm_booking_v1'").get().n,1);
});

test("later sends separate old signals even when thread IDs differ; no commercial decision",async()=>{
 insert("1001","venue@example.test","booking","needs_reply");
 insert("1002","venue@example.test","booking","possible_confirmation");
 insert("1003","other@example.test","press","needs_reply");
 insert("1004","venue@example.test","booking","interest");
 sql.prepare("UPDATE control_mail_signals SET thread_id=? WHERE message_id=?").run("different","1004");
 sql.prepare("INSERT INTO control_mail_headers(mailbox,folder_kind,message_id,folder_id,from_email,to_json,received_ms,thread_id,first_seen_ms) VALUES (?,?,?,?,?,?,?,?,?)")
 .run(ADDRESS,"outgoing","1005","12",ADDRESS,JSON.stringify(["venue@example.test"]),STAMP+1000,"123",STAMP+1000);
 await materializeMailReviewTasks(env.ZOHO_DB);
 const data=await (await call()).json();
 assert.equal(data.counts.pending,1);
 assert.equal(data.counts.responded,1);
 assert.equal(data.counts.attention,2);
 assert.equal(data.counts.pending_total,4);
 assert.deepEqual(data.tasks.map(x=>x.message_id),["1003"]);
 const url=new URL(HOST+"/api/control/mail/review-tasks?scope=responded&page=0");
 const archived=await handleControl(new Request(url,{headers:{Authorization:"Bearer "+ADMIN}}),env,url);
 const archive=await archived.json();
 assert.deepEqual(archive.tasks.map(x=>x.message_id).sort(),["1001"]);
 const attention=await listScope("attention");
 assert.equal(attention.tasks.find(x=>x.message_id==="1004").triage_reason,"later_recipient");
 assert.equal(attention.tasks.find(x=>x.message_id==="1002").triage_reason,"decision_unverified");
 assert.equal(archive.tasks.find(x=>x.message_id==="1001").triage_reason,"later_same_thread");
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM control_review_tasks WHERE status='pending'").get().n,4);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM control_decision_events").get().n,0);
});
test("earlier sends and malformed recipients never suppress recent signals; missing dates remain historical",async()=>{
 insert("1011","venue@example.test","booking","needs_reply");
 insert("1012","venue@example.test","booking","needs_reply");
 insert("1013","venue@example.test","booking","needs_reply");
 sql.prepare("UPDATE control_mail_signals SET thread_id=NULL WHERE message_id='1012'").run();
 sql.prepare("UPDATE control_mail_signals SET message_ms=NULL WHERE message_id='1013'").run();
 const stmt=sql.prepare("INSERT INTO control_mail_headers(mailbox,folder_kind,message_id,folder_id,from_email,to_json,received_ms,thread_id,first_seen_ms) VALUES (?,?,?,?,?,?,?,?,?)");
 stmt.run(ADDRESS,"outgoing","1021","12",ADDRESS,JSON.stringify(["venue@example.test"]),STAMP-1000,"123",STAMP+1000);
 stmt.run(ADDRESS,"outgoing","1022","12",ADDRESS,"invalid",STAMP+1000,"123",STAMP+1000);
 await materializeMailReviewTasks(env.ZOHO_DB);
 const data=await (await call()).json();
 assert.equal(data.counts.pending,2);assert.equal(data.counts.attention,1);assert.equal(data.counts.responded,0);
});

async function listScope(scope,query=""){
 const url=new URL(HOST+"/api/control/mail/review-tasks?scope="+scope+query);
 return (await handleControl(new Request(url,{headers:{Authorization:"Bearer "+ADMIN}}),env,url)).json();
}
test("existing technical false positives and old mail leave daily work without deleting tasks",async()=>{
 insert("1101","mailer-daemon@example.test","booking","needs_reply");
 insert("1102","notifications@forms.caravelaamarela.com","booking","needs_reply");
 insert("1103","unknown-human@example.test","booking","needs_reply");
 insert("1104","old@example.test","booking","possible_confirmation");
 for(const id of ["1101","1102"])sql.prepare("INSERT INTO control_review_tasks(mailbox,folder_kind,message_id,status,revision,created_ms,updated_ms) VALUES(?, 'incoming',?,'pending',0,?,?)").run(ADDRESS,id,STAMP,STAMP);
 sql.prepare("UPDATE control_mail_signals SET message_ms=? WHERE message_id='1104'").run(STAMP-60*86400000);
 await materializeMailReviewTasks(env.ZOHO_DB);
 const a=await listScope("active");
 assert.deepEqual(a.tasks.map(x=>x.message_id),["1103"]);
 assert.equal(a.counts.attention,3);assert.equal(a.counts.historical,0);
 const attention=await listScope("attention");
 assert.deepEqual(attention.tasks.map(x=>x.message_id).sort(),["1101","1102","1104"]);
 assert.equal(attention.tasks.find(x=>x.message_id==="1104").triage_reason,"decision_unverified");
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM control_review_tasks WHERE status='pending'").get().n,4);
});
test("newer incoming signal returns to daily work after earlier send and supersedes only same-thread older signals",async()=>{
 insert("1201","venue@example.test","booking","needs_reply");
 insert("1202","venue@example.test","booking","interest");
 insert("1203","venue@example.test","booking","needs_reply");
 insert("1204","venue@example.test","press","needs_reply");
 sql.prepare("UPDATE control_mail_signals SET message_ms=? WHERE message_id='1202'").run(STAMP+2000);
 sql.prepare("UPDATE control_mail_signals SET thread_id='other',message_ms=? WHERE message_id='1203'").run(STAMP+3000);
 sql.prepare("UPDATE control_mail_signals SET message_ms=? WHERE message_id='1204'").run(STAMP+4000);
 sql.prepare("INSERT INTO control_mail_headers(mailbox,folder_kind,message_id,folder_id,from_email,to_json,received_ms,thread_id,first_seen_ms) VALUES (?,?,?,?,?,?,?,?,?)")
 .run(ADDRESS,"outgoing","1205","12",ADDRESS,JSON.stringify(["venue@example.test"]),STAMP+1000,"123",STAMP);
 await materializeMailReviewTasks(env.ZOHO_DB);
 const a=await listScope("active");
 assert.deepEqual(a.tasks.map(x=>x.message_id).sort(),["1202","1203","1204"]);
 assert.equal((await listScope("historical")).tasks[0].triage_reason,"newer_thread_signal");
 assert.equal((await listScope("active","&signal=interest&q=venue")).filtered_total,1);
 assert.equal((await listScope("active","&q=unrelated")).filtered_total,0);
});
