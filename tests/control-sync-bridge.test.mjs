import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {parseQueue,prepare,processBridge} from "../control-sync-bridge.js";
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
