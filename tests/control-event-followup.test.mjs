import {test} from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const model=require("../control-work-model.js");
const today="2026-12-29";
test("logistics and active press move to ongoing, explicit action wins on reload",()=>{
 const r={...a,stage:"reply_reported",next_step:"Data fechada. Combinar transporte e jantar."};
 const data={booking:[r],press_plans:[{id:"p",status:"in_progress",title:"Campanha"}]};
 assert.equal(model.overview(data,today).ongoing.length,2);
 for(const next_step of ["Se a data for confirmada, combinar transporte","Data fechada? Rever transporte","Data fechada. Renegociar contrato"]){
  assert.equal(model.overview({booking:[{...r,next_step}]},today).focus.length,1);
 }
 data.work_items=[{source_ref:"booking:a",source_version:"v1",status:"action",due_date:today}];
 const view=model.overview(data,today);
 assert.equal(view.focus.length,1);
 assert.equal(view.ongoing.length,1);
 assert.equal(view.focus[0].record.stage,"reply_reported");
});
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
test("confirmed or reported-confirmed event with pending logistics is ongoing even without a review date",()=>{
 const devil=booking("devil","Devil of a Woman","Concentração — concerto Devil",{contact_name:"Grupo Motard Vilar de Mouros",stage:"reply_reported",event_date:"2027-08-21",due_date:"",next_step:"Acertar horários e logística mais perto do concerto.",notes:"Estado indicado pela fonte: confirmed. Validação comercial humana pendente."});
 const wild=booking("wc","WILDCHAINS","Concentração — inclusão WILDCHAINS",{contact_name:devil.contact_name,event_date:devil.event_date,due_date:"",next_step:"Aguardar decisão sobre acrescentar WILDCHAINS"});
 const data={booking:[wild,devil]};
 const view=model.overview(data,today);
 assert.equal(view.ongoing.length,1);assert.equal(view.waiting.length,0);assert.equal(view.focus.length,0);
 assert.equal(view.ongoing[0].members.length,2);
 assert.equal(view.ongoing[0].next_step,devil.next_step);assert.equal(view.ongoing[0].due_date,"");
 assert.equal(view.ongoing[0].records.find(r=>r.id==="wc").stage,"contact_reported");
 assert.equal(view.ongoing[0].record.stage,"reply_reported");
 const confirmed={...devil,stage:"confirmed",due_date:"2027-07-01"};
 assert.equal(model.overview({booking:[confirmed]},today).ongoing.length,1);
 assert.equal(model.overview({booking:[confirmed]},"2027-08-22").ongoing.length,0);
});
test("confirmation to validate and open proposals do not become logistics just because names or dates match",()=>{
 const open={...a,stage:"reply_reported",notes:"Estado indicado pela fonte: confirmed.",next_step:"Confirmar a natureza da atuação e localizar confirmação original",due_date:""};
 assert.equal(model.overview({booking:[open]},today).focus.length,1);
 assert.equal(model.overview({booking:[open]},today).ongoing.length,0);
 const noStep={...a,stage:"confirmed",next_step:"",due_date:""};
 assert.equal(model.overview({booking:[noStep]},today).ongoing.length,0);
});
test("ongoing can be set explicitly on a task or proposal, optionally without review date, and completed independently",()=>{
 const manual={id:"manual",title:"Ajustar material",status:"ongoing",priority:"medium",due_date:"",next_step:"Acertar logística"};
 assert.equal(model.overview({work_items:[manual]},today).ongoing.length,1);
 const overlay={id:"overlay",source_ref:"booking:a",source_version:"v1",status:"ongoing",due_date:"",next_step:"Horários"};
 assert.equal(model.overview({booking:[a],work_items:[overlay]},today).ongoing.length,1);
 const done={...overlay,status:"done",resolution:"action_only",notes:"Logística fechada"};
 assert.equal(model.overview({booking:[a],work_items:[done]},today).ongoing.length,0);
 assert.equal(model.overview({booking:[a],work_items:[done]},today).all[0].bucket,"done");
});
