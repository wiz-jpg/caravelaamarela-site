import {test,beforeEach,afterEach} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {validateWorkItem,workItemId} from "../control-work-items.js";
import {handleControl} from "../control-vault.js";
import {materializeMailReviewTasks} from "../control-review-tasks.js";
import {processBridge} from "../control-sync-bridge.js";
const model=new Function("const module={exports:{}};\n"+readFileSync(new URL("../control-work-model.js",import.meta.url),"utf8")+"\nreturn module.exports;")();
const HOST="https://feature-zoho-mail-readonly-o.caravelaamarela-site.pages.dev",ADMIN="admin-"+"z".repeat(48),CRON="cron-"+"z".repeat(48),ADDRESS="booking@caravelaamarela.com";
let sql,env;
beforeEach(()=>{
 sql=new DatabaseSync(":memory:");
 for(const name of ["0003_control_vault.sql","0005_control_mail_signals.sql","0006_control_review_tasks.sql"])sql.exec(readFileSync(new URL("../migrations/"+name,import.meta.url),"utf8"));
 const stmt=(q,args=[])=>({async first(){return sql.prepare(q).get(...args)||null},async all(){return {results:sql.prepare(q).all(...args)}},async run(){return sql.prepare(q).run(...args)}});
 env={ZOHO_DB:{prepare(q){return {...stmt(q),bind(...a){return stmt(q,a)}}},async batch(items){sql.exec("BEGIN");try{const out=[];for(const x of items)out.push(await x.run());sql.exec("COMMIT");return out}catch(e){sql.exec("ROLLBACK");throw e}}},ZOHO_ENABLED:"true",CONTROL_VAULT_ENABLED:"true",ZOHO_ADMIN_TOKEN:ADMIN,CONTROL_CRON_TOKEN:CRON};
});
afterEach(()=>sql.close());
const task=(extra={})=>({id:crypto.randomUUID(),title:"Follow up",artist:"WILDCHAINS",owner:"Ana",next_step:"Check availability",status:"action",priority:"medium",channel:"phone",...extra});
async function call(route,method="GET",record=null,token=ADMIN){
 const url=new URL(HOST+"/api/control/"+route);
 return handleControl(new Request(url,{method,headers:{Authorization:"Bearer "+token,Origin:HOST,"X-Caravela-Request":"1","Content-Type":"application/json"},...(record?{body:JSON.stringify(record)}:{})}),env,url,async()=>Response.json({ok:false},{status:500}));
}
test("manual tasks require next step, waiting review date and outcome when done",()=>{
 assert.ok(validateWorkItem(task()));
 assert.equal(validateWorkItem(task({status:"waiting"})),null);
 assert.equal(validateWorkItem(task({status:"done"})),null);
 assert.equal(validateWorkItem(task({due_date:"2027-02-31"})),null);
 assert.ok(validateWorkItem(task({status:"done",notes:"Call completed"})));
});
test("ongoing operational tasks accept an optional date and persist without modifying commercial status",async()=>{
 const original=task({status:"ongoing",next_step:"Acertar logística",due_date:""});
 assert.ok(validateWorkItem(original));
 const created=await call("native/work_items","POST",original);assert.equal(created.status,201);
 const saved=(await created.json()).record;assert.equal(saved.status,"ongoing");
 const list=await (await call("native/work_items")).json();assert.equal(list.records[0].status,"ongoing");
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM control_decision_events WHERE operation='crm_booking_v1'").get().n,0);
});
test("shared task is revision protected, auditable and exportable",async()=>{
 const original=task();
 const a=await call("native/work_items","POST",original);assert.equal(a.status,201);
 const saved=(await a.json()).record;
 assert.equal(saved.id,original.id);
 const next=await call("native/work_items","PATCH",{...saved,owner:"Sérgio"});assert.equal(next.status,200);
 assert.equal((await call("native/work_items","PATCH",{...saved,owner:"Ana"})).status,409);
 assert.equal((await call("native/work_items","GET",null,CRON)).status,401);
 const backup=await (await call("native/export")).json();assert.ok(backup.events.some(e=>e.operation==="crm_work_item_v1"));
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM control_decision_events WHERE operation='crm_work_item_v1'").get().n,2);
});
test("linked source work is unique and an updated source invalidates stale task instructions",async()=>{
 const a=await call("native/agenda","POST",{title:"Call",artist:"Caravela Amarela",kind:"meeting",status:"planned",start_date:"2027-01-03",end_date:"2027-01-03"});
 assert.equal(a.status,201);const source=(await a.json()).record;
 const ref="agenda:"+source.id;
 const w=task({source_ref:ref,source_version:source.revision});
 const created=await call("native/work_items","POST",w);assert.equal(created.status,201);
 const saved=(await created.json()).record;assert.equal(saved.id,await workItemId(ref));
 const duplicate=await call("native/work_items","POST",{...w,id:crypto.randomUUID()});assert.equal(duplicate.status,200);
 const edited=await call("native/agenda","PATCH",{...source,title:"Updated call"});assert.equal(edited.status,200);
 const updated=(await edited.json()).record;
 assert.equal((await call("native/work_items","PATCH",{...saved,owner:"Sérgio"})).status,409);
 const projected=model.project({agenda:[updated],work_items:[saved]},"2026-12-11");
 assert.equal(projected.length,1);assert.equal(projected[0].bucket,"decision");assert.equal(projected[0].owner_label,"Ana");
});
test("delegated exact mail task is removed from unassigned inbox, not from source history",async()=>{
 const ts=Date.now()-86400000;
 sql.prepare("INSERT INTO control_mail_headers(mailbox,folder_kind,message_id,folder_id,from_email,to_json,received_ms,thread_id,first_seen_ms) VALUES(?,?,?,?,?,?,?,?,?)").run(ADDRESS,"incoming","123456","11","venue@example.test","[]",ts,"123",ts);
 sql.prepare("INSERT INTO control_mail_signals(mailbox,folder_kind,message_id,thread_id,external_email,message_ms,topic,signal,confidence,reason_code,classifier_version,observed_ms) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").run(ADDRESS,"incoming","123456","123","venue@example.test",ts,"booking","needs_reply","rule_based","test_rule",1,ts);
 await materializeMailReviewTasks(env.ZOHO_DB);
 const before=await (await call("mail/review-tasks")).json();assert.equal(before.counts.pending,1);
 const r=await call("native/work_items","POST",task({source_ref:"mail:123456",source_version:"0"}));assert.equal(r.status,201);
 const data=await (await call("mail/review-tasks")).json();assert.equal(data.counts.pending,0);assert.equal(data.counts.assigned,1);
 assert.equal(sql.prepare("SELECT status FROM control_review_tasks").get().status,"pending");
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM control_decision_events WHERE operation='crm_booking_v1'").get().n,0);
 const listed=await (await call("native/work_items")).json();assert.equal(listed.records[0].source_current_version,"0");
});
test("a completed action does not hide an open booking, unpaid invoice or waiting task forever",()=>{
 const b={id:"a1234567-0000-4000-8000-012345678901",revision:"r1",contact_name:"Venue",subject:"Concert",artist:"WILDCHAINS",stage:"negotiating",next_step:"Agree conditions",owner:"Ana"};
 const w=task({source_ref:"booking:"+b.id,source_version:"r1",status:"done",notes:"Call done"});
 const p=model.project({booking:[b],work_items:[w]},"2026-12-11");assert.equal(p.length,1);assert.equal(p[0].bucket,"decision");
 const follow=model.project({booking:[b],work_items:[{...w,due_date:"2026-12-12"}]},"2026-12-11");assert.equal(follow[0].bucket,"waiting");
 const due=model.project({booking:[b],work_items:[{...w,due_date:"2026-12-12"}]},"2026-12-12");assert.equal(due[0].bucket,"decision");
 const waiting=model.project({work_items:[task({status:"waiting",due_date:"2026-12-11"})]},"2026-12-12")[0];assert.equal(waiting.bucket,"waiting");assert.equal(waiting.overdue,true);
});
test("Gmail bridge creates a source-bound task once and cannot auto-complete",async()=>{
 const head=["update_id","created_at","kind","operation","record_json","evidence_reference"],stamp="2026-12-11T00:00:00Z";
 const row=task({source_ref:"gmail:abcdef1234567890",source_version:"message1",evidence_reference:"https://mail.google.com/mail/u/0/#all/abcdef1234567890"});
 const request=[crypto.randomUUID(),stamp,"work_items","create",JSON.stringify(row),"Source"];
 const result=await processBridge(env,[head,request]);assert.equal(result.summary.created,1);
 assert.equal((await processBridge(env,[head,request])).created,0);
 const dup=[crypto.randomUUID(),stamp,"work_items","create",JSON.stringify({...row,id:crypto.randomUUID()}),"Source"];
 const rejected=[crypto.randomUUID(),stamp,"work_items","create",JSON.stringify(task({source_ref:"gmail:abcdef1234567891",evidence_reference:row.evidence_reference,status:"done",notes:"Do not auto-complete"})),"Source"];
 const replay=await processBridge(env,[head,request,dup,rejected]);
 assert.equal(replay.summary.review,2);assert.equal(sql.prepare("SELECT COUNT(*) n FROM control_decision_events WHERE operation='crm_work_item_v1'").get().n,1);
});

test("Gmail task context advances with exact evidence and prior values, never overwriting human ownership",async()=>{
 const head=["update_id","created_at","kind","operation","record_json","evidence_reference"],stamp="2026-12-11T00:00:00Z";
 const ref="gmail:abcdef1234567890",firstVersion="abcdef1234567891",secondVersion="abcdef1234567892",thirdVersion="abcdef1234567893";
 const link=id=>"https://mail.google.com/mail/u/0/#all/"+id;
 const initial=task({source_ref:ref,source_version:firstVersion,evidence_reference:link(firstVersion),status:"action"});
 const row=(op,r)=>[crypto.randomUUID(),stamp,"work_items",op,JSON.stringify(r),r.evidence_reference||"Source"];
 const first=row("create",initial);
 assert.equal((await processBridge(env,[head,first])).created,1);
 let current=(await (await call("native/work_items")).json()).records[0];
 const human=await call("native/work_items","PATCH",{...current,owner:"Sérgio",notes:"Human note"});
 assert.equal(human.status,200);
 current=(await human.json()).record;
 const patch={id:crypto.randomUUID(),source_ref:ref,expected:{source_version:firstVersion,evidence_reference:link(firstVersion),next_step:initial.next_step,status:"action"},source_version:secondVersion,evidence_reference:link(secondVersion),next_step:"Review latest reply",status:"decision"};
 const second=row("patch",patch);
 assert.equal((await processBridge(env,[head,first,second])).patched,1);
 const latest=(await (await call("native/work_items")).json()).records[0];
 assert.equal(latest.owner,"Sérgio");assert.equal(latest.notes,"Human note");assert.equal(latest.next_step,"Review latest reply");
 const unsafe=row("patch",{...patch,id:crypto.randomUUID(),source_version:thirdVersion,evidence_reference:link(thirdVersion),owner:"Ana"});
 const stale=row("patch",{...patch,id:crypto.randomUUID(),source_version:thirdVersion,evidence_reference:link(thirdVersion)});
 const rejected=await processBridge(env,[head,first,second,unsafe,stale]);assert.equal(rejected.summary.review,2);
 assert.equal((await (await call("native/work_items")).json()).records[0].source_version,secondVersion);
});

