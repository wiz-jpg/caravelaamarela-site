import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {backupOperational,operationalBackupStatus} from "../control-operational-backup.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const {overview}=new Function("const module={exports:{}};\n"+read("control-work-model.js")+"\nreturn module.exports;")();
test("reported confirmation remains provisional and deadlines visible",()=>{
 const r=overview({booking:[{id:"b",stage:"reply_reported",event_date:"2027-01-10",contact_name:"Festival",artist:"WILDCHAINS",notes:"Estado indicado pela fonte: confirmed. Validar"}],agenda:[{id:"a",title:"Grant",kind:"deadline",status:"planned",start_date:"2026-12-20",end_date:"2026-12-20"}]},"2026-12-11");
 assert.match(r.areas.find(x=>x.key==="booking").summary,/0 confirmados/);
 assert.match(r.areas.find(x=>x.key==="booking").detail,/1 confirmações por validar/);
 assert.deepEqual(r.upcoming.map(x=>x.label),["Prazo","Confirmação por validar"]);
});
test("daily backup verifies bytes, preserves previous verification on failure and avoids repeat writes",async()=>{
 const sql=new DatabaseSync(":memory:");sql.exec(read("migrations/0003_control_vault.sql"));
 const d1={prepare(q){const stmt=(a=[])=>({first:async()=>sql.prepare(q).get(...a),all:async()=>({results:sql.prepare(q).all(...a)}),run:async()=>sql.prepare(q).run(...a)});return {...stmt(),bind:(...a)=>stmt(a)}}};
 const objects=new Map();let writes=0,broken=false;
 const env={ZOHO_DB:d1,CONTROL_R2_BACKUP_ENABLED:"true",CONTROL_BACKUP_BUCKET:{head:async k=>objects.has(k)?{}:null,put:async(k,v)=>{writes++;objects.set(k,v)},get:async k=>({arrayBuffer:async()=>broken?new Uint8Array([0]).buffer:objects.get(k).buffer})}};
 try{const now=Date.parse("2026-12-11T00:00:00Z");
 assert.equal((await backupOperational(env,{now})).status,"verified");
 assert.equal((await backupOperational(env,{now:now+60000})).status,"already_verified");assert.equal(writes,1);
 broken=true;assert.equal((await backupOperational(env,{now:now+86400000})).status,"failed");
 const s=await operationalBackupStatus(env);assert.equal(s.last_verified_ms,now);assert.equal(s.status,"failed");
 assert.equal((await backupOperational(env,{now:now+86400000+60000})).status,"retry_later");
 }finally{sql.close()}
});
