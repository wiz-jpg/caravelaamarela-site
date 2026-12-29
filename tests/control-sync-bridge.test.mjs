import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {parseQueue,inspectQueue,prepare,processBridge} from "../control-sync-bridge.js";
const head=["update_id","created_at","kind","operation","record_json","evidence_reference"];
const id="a1234567-0000-4000-8000-012345678901",stamp="2026-12-10T22:00:00Z";
const agenda={id,title:"Test meeting",artist:"Caravela Amarela",kind:"meeting",start_date:"2026-12-11",end_date:"2026-12-11",status:"planned"};
const cell=(k,r,op="create",uid=id)=>[uid,stamp,k,op,JSON.stringify(r),"Test source"];
test("strict queue envelope rejects duplicates and unsupported finance",()=>{
 assert.equal(parseQueue([head,cell("agenda",agenda)]).length,1);
 assert.throws(()=>parseQueue([head,cell("finance",agenda)]));
 assert.throws(()=>parseQueue([head,cell("agenda",agenda),cell("agenda",agenda)]));
});
test("bridge never grants contact permission or promotes commercial confirmation",()=>{
 const c={id,name:"Example",kind:"other",city:"Braga",emails:["x@example.test"],contact_policy:"allowed",notes:"",next_step:"Review",source_label:"Test"};
 const p=prepare(parseQueue([head,cell("contacts",c)])[0],{});
 assert.equal(p.state,"apply");assert.equal(p.record.contact_policy,"review");
 assert.equal(prepare(parseQueue([head,cell("contacts",c)])[0],{archive:[c]}).state,"review");
 const b={id,contact_name:"Example",contact_email:"x@example.test",artist:"WILDCHAINS",subject:"Concert",stage:"confirmed",priority:"high",fee_amount:600,currency:"EUR",next_step:"Check",evidence_type:"received_message",evidence_reference:"Test source"};
 const v=prepare(parseQueue([head,cell("booking",b)])[0],{});
 assert.equal(v.state,"apply");assert.equal(v.record.stage,"reply_reported");
});
test("patch needs exact revision and cannot touch financial or commercial fields",()=>{
 const s={agenda:[{...agenda,revision:"revision"}]};
 const row=(r)=>parseQueue([head,cell("agenda",r,"patch")])[0];
 assert.equal(prepare(row({id,revision:"wrong",owner:"Ana"}),s).state,"review");
 assert.equal(prepare(row({id,revision:"revision",status:"completed"}),s).state,"review");
 assert.equal(prepare(row({id,revision:"revision",owner:"Ana"}),s).state,"apply");
});
test("durable receipts make repeat polling safe and report edits to immutable IDs",async()=>{
 const sql=new DatabaseSync(":memory:");sql.exec(readFileSync(new URL("../migrations/0003_control_vault.sql",import.meta.url),"utf8"));
 const stmt=(q,args=[])=>({async first(){return sql.prepare(q).get(...args)||null},async all(){return {results:sql.prepare(q).all(...args)}},async run(){return sql.prepare(q).run(...args)}});
 const db={prepare(q){return {...stmt(q),bind(...a){return stmt(q,a)}}},async batch(items){sql.exec("BEGIN");try{const r=[];for(const x of items)r.push(await x.run());sql.exec("COMMIT");return r}catch(e){sql.exec("ROLLBACK");throw e}}};
 const env={ZOHO_DB:db};
 const first=await processBridge(env,[head,cell("agenda",agenda)]);assert.equal(first.summary.created,1);
 const repeat=await processBridge(env,[head,cell("agenda",agenda)]);assert.equal(repeat.created,0);
 const changed=await processBridge(env,[head,cell("agenda",{...agenda,title:"Changed"})]);assert.equal(changed.summary.conflicts,1);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM control_decision_events WHERE operation='crm_agenda_v1'").get().n,1);
 sql.close();
});

test("isolates malformed rows without blocking unrelated work",()=>{
 const valid=cell("agenda",agenda);
 const second=cell("agenda",{...agenda,id:"a1234567-0000-4000-8000-012345678902"},"create","a1234567-0000-4000-8000-012345678902");
 const check=inspectQueue([head,valid,valid,["broken"],second]);
 assert.equal(check.rows.length,1);assert.equal(check.issues.length,3);
});
test("guarded patch checks previous field values and current revision",()=>{
 const booking={id,contact_name:"Test",artist:"WILDCHAINS",subject:"Concert",stage:"contact_reported",priority:"medium",fee_amount:null,currency:"EUR",next_step:"Wait",due_date:"2026-12-15",evidence_type:"user_report",revision:"revision-one"};
 const state={booking:[booking]};
 const row=r=>parseQueue([head,cell("booking",r,"patch")])[0];
 const p=prepare(row({id,expected:{due_date:"2026-12-15"},due_date:""}),state);
 assert.equal(p.state,"apply");assert.equal(p.record.revision,"revision-one");
 assert.equal(prepare(row({id,expected:{due_date:"2026-12-14"},due_date:""}),state).reason,"previous_value_changed");
 assert.equal(prepare(row({id,expected:{stage:"contact_reported"},stage:"confirmed"}),state).state,"review");
});
test("native booking and contact creation use stable IDs and never auto-confirm",async()=>{
 const sql=new DatabaseSync(":memory:");sql.exec(readFileSync(new URL("../migrations/0003_control_vault.sql",import.meta.url),"utf8"));
 const stmt=(q,args=[])=>({async first(){return sql.prepare(q).get(...args)||null},async all(){return {results:sql.prepare(q).all(...args)}},async run(){return sql.prepare(q).run(...args)}});
 const db={prepare(q){return {...stmt(q),bind(...a){return stmt(q,a)}}},async batch(items){sql.exec("BEGIN");try{const r=[];for(const x of items)r.push(await x.run());sql.exec("COMMIT");return r}catch(e){sql.exec("ROLLBACK");throw e}}};
 const env={ZOHO_DB:db};
 const c={id,name:"Example partner",kind:"other",city:"Braga",emails:["x@example.test"],contact_policy:"allowed",network_role:"international_agency",network_priority:"high",next_step:"Review"};
 const bid="a1234567-0000-4000-8000-012345678903";
 const b={id:bid,contact_name:c.name,contact_email:c.emails[0],artist:"WILDCHAINS",subject:"Concert",stage:"confirmed",priority:"high",fee_amount:600,currency:"EUR",next_step:"Check",evidence_type:"received_message",evidence_reference:"Test source",event_date:"2027-01-11",booking_year:"2027"};
 const rows=[head,cell("contacts",c),cell("booking",b,"create",bid)];
 const result=await processBridge(env,rows);
 assert.equal(result.summary.created,2);
 const stored=sql.prepare("SELECT entity_id,evidence_json FROM control_decision_events ORDER BY rowid").all();
 assert.equal(stored.length,2);
 assert.equal(stored[0].entity_id,"crm-contact:"+id);
 assert.equal(JSON.parse(stored[0].evidence_json).contact_policy,"review");
 assert.equal(JSON.parse(stored[1].evidence_json).stage,"reply_reported");
 assert.equal(JSON.parse(stored[1].evidence_json).contact_id,id);
 assert.equal((await processBridge(env,rows)).created,0);
 const oldKey="bridge:receipt:"+bid;
 const receipt=JSON.parse(sql.prepare("SELECT value FROM control_state WHERE key=?").get(oldKey).value);
 receipt.outcome="review";receipt.reason="invalid_record";delete receipt.version;
 sql.prepare("UPDATE control_state SET value=? WHERE key=?").run(JSON.stringify(receipt),oldKey);
 const retry=await processBridge(env,rows);
 assert.equal(retry.summary.preserved,1);
 const newReceipt=JSON.parse(sql.prepare("SELECT value FROM control_state WHERE key=?").get(oldKey).value);
 assert.equal(newReceipt.previous.reason,"invalid_record");
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM control_decision_events").get().n,2);
 sql.close();
});


test("submission receipt can update an exact open-call record but not an award or a changed record",()=>{
 const r={id,title:"Test festival",provider:"Promoter",artist:"Ambos",kind:"other",source_url:"https://example.com/submit",status:"interesting",next_step:"Apply",review_date:"2026-12-14",revision:"r1"};
 const evidence="https://mail.google.com/mail/u/0/#all/abcd1234";
 const make=(record,source=evidence)=>parseQueue([head,[id,stamp,"opportunities","patch",JSON.stringify(record),source]])[0];
 const patch={id,status:"submitted",next_step:"Await results",review_date:"2027-02-28",expected:{status:"interesting",next_step:"Apply",review_date:"2026-12-14"}};
 const state={opportunities:[r]};
 assert.equal(prepare(make(patch),state).state,"apply");
 assert.equal(prepare(make({...patch,status:"awarded"}),state).state,"review");
 assert.equal(prepare(make(patch,"Test source"),state).state,"review");
 assert.equal(prepare(make(patch),{opportunities:[{...r,status:"preparing"}]}).state,"review");
 assert.equal(prepare(make(patch),{opportunities:[{...r,status:"awarded"}]}).state,"review");
});
