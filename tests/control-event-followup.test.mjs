import {test} from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const model=require("../control-work-model.js");
const today="2026-12-29";
const booking=(id,artist,subject,extra={})=>({id,revision:"v1",contact_name:"Example Moto Clube",artist,subject,booking_year:"2027",event_date:"2027-06-18",stage:"contact_reported",evidence_type:"sent_message",evidence_reference:"https://mail.google.com/mail/u/0/#all/abcd1234",last_contact_date:"2026-12-10",due_date:"2026-12-15",next_step:"Acompanhar proposta",...extra});
const a=booking("a","WILDCHAINS","Concentração — proposta individual");
const b=booking("b","WILDCHAINS + Devil of a Woman","Concentração — alternativa double bill");
test("documented outbound proposals are follow-ups even when overdue; one event, no fabricated individual Devil proposal",()=>{
 const view=model.overview({booking:[a,b]},today);
 assert.equal(view.focus.length,0);assert.equal(view.waiting.length,1);assert.equal(view.all.length,1);
 const r=view.waiting[0];assert.equal(r.members.length,2);assert.equal(r.overdue,true);
 assert.deepEqual(model.proposalChecks(r.records).map(x=>[x.key,x.sent]),[["double",true],["wildchains",true],["devil",false]]);
 assert.equal(view.upcoming.length,1);
});
test("same contact and date is not enough to merge different events or editions",()=>{
 const c=booking("c","Devil of a Woman","Another festival");
 const d=booking("d","Devil of a Woman","Concentração — proposta individual",{event_date:"2027-06-19"});
 assert.equal(model.groupBookings([a,b,c,d]).length,3);
});
test("the explicit follow-up remains waiting on or after the date",()=>{
 const work={source_ref:"booking:a",source_version:"v1",status:"waiting",due_date:today,next_step:"Follow-up"};
 assert.equal(model.project({booking:[a],work_items:[work]},today)[0].bucket,"waiting");
 assert.equal(model.project({booking:[a],work_items:[work]},"2026-12-30")[0].overdue,true);
});
test("submitted opportunities wait for results beyond application deadline",()=>{
 const o={id:"call",revision:"r",title:"Example festival",status:"submitted",artist:"Ambos",deadline:"2027-01-06",review_date:"2027-02-28",next_step:"Aguardar resultados"};
 const view=model.overview({opportunities:[o]},"2027-01-10");
 assert.equal(view.waiting.length,1);assert.equal(view.focus.length,0);
});
test("missing follow-up date uses a stable seven-day review from contact",()=>{
 assert.equal(model.suggestFollowup({...a,due_date:""},today),"2026-12-17");
});
