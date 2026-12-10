import {test} from "node:test";
import assert from "node:assert/strict";
import "../control-operational-import.js";
const {plan}=globalThis.CaravelaOperationalImport;
const id="a1234567-0000-4000-8000-012345678901";
const book={id,contact_name:"Festival A",artist:"WILDCHAINS",subject:"2027",stage:"confirmed",contact_email:"a@example.test",evidence_reference:"source"};
const wrap=(kind,record)=>({schema:"caravela.crm.operational-import.v1",records:[{kind,record}]});
test("no verified booking without exact approved unshared contact",()=>{
 const a=plan(wrap("booking",book),{})[0];assert.equal(a.record.stage,"reply_reported");assert.equal(a.record.contact_id,"");
 const c={id,name:"Festival A",emails:["a@example.test"],contact_policy:"allowed"};
 assert.equal(plan(wrap("booking",book),{contacts:[c]})[0].record.stage,"confirmed");
 assert.equal(plan(wrap("booking",book),{contacts:[c,{...c,id:"other",name:"B"}]})[0].record.stage,"reply_reported");
});
test("import never duplicates known contact or overrides contact permission",()=>{
 const r={id,name:"The Example",kind:"other",emails:["a@example.test"],contact_policy:"allowed"};
 assert.equal(plan(wrap("contacts",r),{})[0].record.contact_policy,"review");
 assert.equal(plan(wrap("contacts",r),{archive:[{...r,id:"other"}]})[0].action,"skip");
 assert.equal(plan(wrap("booking",book),{booking:[{...book,id:"other"}]})[0].action,"skip");
});
test("reject malformed import and duplicate records",()=>{
 assert.throws(()=>plan({schema:"wrong",records:[]},{}));
 const b=wrap("booking",book);b.records.push(b.records[0]);assert.throws(()=>plan(b,{}));
});
