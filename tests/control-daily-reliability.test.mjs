import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {selectBridgeBatch} from "../control-sync-bridge.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const {overview}=new Function("const module={exports:{}};\n"+read("control-work-model.js")+"\nreturn module.exports;")();
test("urgent contextual decision wins over undated routine tasks; archive counts not daily work",()=>{
 const item=(id,title,priority,status,due_date="")=>({id,title,priority,status,due_date,next_step:"Review"});
 const r=overview({work_items:[item("a","Routine","medium","action"),item("b","Urgent","high","decision"),item("c","Awaiting","medium","waiting","2026-12-15"),item("d","Planned","medium","action","2026-12-16")]}, "2026-12-11",{ok:true,counts:{pending:7,attention:1018}});
 assert.equal(r.focus[0].id,"b");assert.equal(r.waiting[0].id,"c");assert.equal(r.planned[0].id,"d");
 assert.equal(r.areas.find(a=>a.key==="mail").summary,"7 respostas recentes a verificar");
 assert.doesNotThrow(()=>new Function(read("control-workspace-ui.js")));
});
test("bounded bridge prioritizes one contextual action without starving older FIFO requests",()=>{
 const rows=Array.from({length:8},(_,id)=>({id,k:id===6||id===7?"work_items":"contacts"}));
 assert.deepEqual(selectBridgeBatch(rows,4).map(x=>x.id),[0,1,2,6]);
 assert.deepEqual(selectBridgeBatch(rows.filter(x=>x.id!==6),4).map(x=>x.id),[0,1,2,7]);
 assert.deepEqual(selectBridgeBatch(rows,1).map(x=>x.id),[0]);
 assert.deepEqual(selectBridgeBatch(rows.slice(4),4).map(x=>x.id),[4,5,6,7]);
});
