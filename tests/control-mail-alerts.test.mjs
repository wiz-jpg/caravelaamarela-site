import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {validateAlert,appendAlert,handleMailAlerts,ALERT_OP} from "../control-mail-alerts.js";
import {processBridge} from "../control-sync-bridge.js";
import {handleControl} from "../control-vault.js";
import {nativeExport} from "../control-native.js";
const id="a1234567-0000-4000-8000-012345678901",message="aabbccddeeff1234",evidence="https://mail.google.com/mail/u/0/#all/"+message;
const host="https://feature-zoho-mail-readonly-o.caravelaamarela-site.pages.dev",url=new URL(host+"/api/control/mail/alerts");
const alert={id,contact_name:"Test promoter",contact_email:"test@example.test",artist:"Ambos",title:"Test reply",summary:"No date confirmed",next_step:"Review",priority:"high",kind:"reply",due_date:"",suggested_reply:"Thanks",source_ref:"gmail:aabbccddeeff1234",source_version:message,source_date:"2026-12-18"};
function database(){
 const sql=new DatabaseSync(":memory:");sql.exec(readFileSync(new URL("../migrations/0003_control_vault.sql",import.meta.url),"utf8"));
 const stmt=(q,args=[])=>({async first(){return sql.prepare(q).get(...args)||null},async all(){return {results:sql.prepare(q).all(...args)}},async run(){return sql.prepare(q).run(...args)}});
 return {sql,env:{ZOHO_DB:{prepare(q){return {...stmt(q),bind(...a){return stmt(q,a)}}}},ZOHO_ENABLED:"true",CONTROL_VAULT_ENABLED:"true",ZOHO_ADMIN_TOKEN:"x".repeat(50)}};
}
test("strict source validation and rejection of commercial fields",()=>{
 assert.ok(validateAlert(alert,evidence));
 for(const bad of [{...alert,source_version:"fake"},{...alert,source_date:"2026-02-31"},{...alert,stage:"confirmed"},{...alert,summary:"x".repeat(1501)}])assert.equal(validateAlert(bad,evidence),null);
 assert.equal(validateAlert(alert,"https://mail.google.com.evil.test/mail/#all/"+message),null);
 assert.equal(validateAlert(alert,"https://mail.google.com/mail/#all/other"),null);
});
test("bridge dedup, human follow-up CAS, no commercial effects, export includes events",async()=>{
 const {sql,env}=database();
 try{
 const head=["update_id","created_at","kind","operation","record_json","evidence_reference"];
 const row=[id,"2026-12-18T15:00:00Z","mail_alerts","create",JSON.stringify(alert),evidence];
 assert.equal((await processBridge(env,[head,row])).created,1);
 assert.equal((await processBridge(env,[head,row])).created,0);
 const list=async()=>await (await handleMailAlerts(new Request(url),env,url,"manager")).json();
 const initial=(await list()).records[0];assert.equal(initial.status,"new");
 const payload={id:initial.id,revision:initial.revision,status:"waiting",review_date:"2027-01-18"};
 const patch=(p,origin=host)=>handleMailAlerts(new Request(url,{method:"PATCH",headers:{"Origin":origin,"X-Caravela-Request":"1"},body:JSON.stringify(p)}),env,url,"manager");
 assert.equal((await patch(payload,"https://other.example")).status,403);
 assert.equal((await patch({...payload,review_date:""})).status,422);
 assert.equal((await patch(payload)).status,200);
 assert.equal((await patch(payload)).status,409);
 assert.equal((await appendAlert(env,{...alert,id:"a1234567-0000-4000-8000-012345678902"},evidence)).already_applied,true);
 assert.equal((await appendAlert(env,{...alert,summary:"Changed"},evidence)).status,409);
 assert.equal((await list()).records[0].status,"waiting");
 assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM control_decision_events WHERE operation<>?").get(ALERT_OP).n,0);
 assert.equal((await (await nativeExport(env)).json()).count,2);
 assert.equal((await handleControl(new Request(url),env,url)).status,401);
 const bad=new URL("https://caravelaamarela.com/api/control/mail/alerts");
 assert.equal((await handleControl(new Request(bad),env,bad)).status,404);
 assert.equal((await handleMailAlerts(new Request(url,{method:"POST"}),env,url,"manager")).status,405);
 }finally{sql.close()}
});
