import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {validateWorkItem} from "../control-work-items.js";
import {validateNative} from "../control-native.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const {project}=new Function("const module={exports:{}};\n"+read("control-work-model.js")+"\nreturn module.exports;")();
test("explicit action completion and cancellation preserve source and reopen only when revised",()=>{
 const b={id:"123",revision:"r1",contact_name:"Test",subject:"2027",stage:"negotiating",next_step:"Reply",due_date:"2026-12-15"};
 const item={id:"task",source_ref:"booking:123",source_version:"r1",status:"done",resolution:"action_only",notes:"Replied",due_date:""};
 for(const status of ["done","cancelled"]){
  const w={...item,status};
  assert.equal(project({booking:[b],work_items:[w]},"2026-12-16")[0].bucket,"done");
  assert.equal(project({booking:[{...b,revision:"r2"}],work_items:[w]},"2026-12-16")[0].bucket,"decision");
 }
 assert.equal(b.stage,"negotiating");
 const valid={title:"Test",artist:"WILDCHAINS",next_step:"Reply",status:"cancelled",priority:"medium",notes:"Not necessary",resolution:"action_only"};
 assert.ok(validateWorkItem(valid));assert.equal(validateWorkItem({...valid,notes:""}),null);
 assert.equal(validateWorkItem({...valid,status:"waiting"}),null);
});
test("event date range uses real dates; invalid end dates rejected",()=>{
 const r={contact_name:"Venue",artist:"WILDCHAINS",subject:"Festival",next_step:"Check",stage:"negotiating",priority:"medium",evidence_type:"user_report",fee_amount:null,currency:"EUR",event_date:"2027-07-30",event_end_date:"2027-07-31"};
 assert.equal(validateNative("booking",r).event_end_date,"2027-07-31");
 assert.equal(validateNative("booking",{...r,event_end_date:"2027-07-29"}),null);
 assert.equal(validateNative("booking",{...r,event_date:""}),null);
});
test("daily UI provides explicit actions, shared selection and separate event dates",()=>{
 const ui=read("control-workspace-ui.js"),agenda=read("control-agenda-ui.js"),contacts=read("control-native-ui.js");
 for(const word of ["Concluir","Passar para follow-up","Cancelar","Info","Open calls","Sítios a contactar"])assert.ok(ui.includes(word));
 assert.match(contacts,/headings=\["Para"/);
 assert.match(contacts,/async function freshExport/);
 assert.match(agenda,/Concertos e datas negociadas/);
 for(const p of ["control-workspace-ui.js","control-native-ui.js","control-press-ui.js","control-booking-board-ui.js","control-agenda-ui.js","control-practical-ui.js"])assert.doesNotThrow(()=>new Function(read(p)));
});
