import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const {overview}=new Function("const module={exports:{}};\n"+read("control-work-model.js")+"\nreturn module.exports;")();
test("shared overview counts registered work, not past concerts or rejected proposals",()=>{
 const data={booking:[
 {id:"a",stage:"confirmed",event_date:"2027-01-10",contact_name:"Future"},
 {id:"b",stage:"confirmed",event_date:"2026-01-10",contact_name:"Past"},
 {id:"c",stage:"declined",contact_name:"Rejected"},
 {id:"d",stage:"negotiating",contact_name:"Negotiating",subject:"2027"},
 {id:"e",stage:"research",contact_name:"Prospect",subject:"2027"}],finance:[{id:"f",status:"due",type:"income"},{id:"g",status:"settled",type:"expense"}]};
 const r=overview(data,"2026-12-11",{ok:true,counts:{pending:3,attention:4}});
 assert.equal(r.areas.find(x=>x.key==="booking").summary,"1 em curso · 1 confirmados");
 assert.equal(r.areas.some(x=>x.key==="finance"),false,"Financial work belongs only in Finanças");
 assert.equal(r.all.some(x=>x.kind==="finance"),false);
 assert.equal(r.upcoming.length,1);assert.equal(r.upcoming[0].title,"Future");
 assert.equal(r.focus.some(x=>x.record?.id==="e"),false);
 assert.equal(overview(data,"2026-12-11",{},["booking"]).areas[0].summary,"Por consultar");
 assert.deepEqual(overview({...data,booking:data.booking.map(x=>({...x,owner:"Ana"}))},"2026-12-11").areas,overview(data,"2026-12-11").areas);
});
test("daily view does not load mail composer or display owner controls",()=>{
 assert.doesNotMatch(read("crm-control.html"),/src="\/control-mail-drafts-ui\.js/);
 assert.doesNotMatch(read("control-workspace-ui.js"),/ownerSelect|Sem responsável|field\("Responsável"/);
 assert.doesNotThrow(()=>new Function(read("control-workspace-ui.js")));
});

test("past proposals remain accessible but do not inflate the main active booking count",()=>{
 const past={id:"p",stage:"negotiating",event_date:"2026-10-10",contact_name:"Old",subject:"2026",due_date:"2026-09-10"};
 const r=overview({booking:[past]},"2026-12-11");
 assert.equal(r.areas.find(x=>x.key==="booking").summary,"0 em curso · 0 confirmados");
 assert.match(r.areas.find(x=>x.key==="booking").detail,/1 datas passadas/);
 assert.equal(r.focus.length,0);assert.equal(r.all.length,1);
});
test("operational screens contain no active mail composer shortcuts",()=>{
 for(const file of ["control-native-ui.js","control-review-tasks-ui.js","control-workspace-ui.js"]){
  const c=read(file);assert.doesNotMatch(c,/caravela-control-draft-compose|Preparar email/);
 }
});
