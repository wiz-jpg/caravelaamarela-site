import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import "../control-campaigns.js";
import {validateNative} from "../control-native.js";
const C=globalThis.CaravelaCampaigns,read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const id="festival_1234567890123456789012",id2="venue_1234567890123456789012",email="example@festival.test";
const contact={id,name:"Festival A",kind:"festival",emails:[email],contact_policy:"allowed"};
const context={contacts:[contact],bookings:[],actions:[],campaigns:[],year:2027,artist:"WILDCHAINS",mode:"first",today:"2026-12-16"};
test("campaign excludes shared, restricted, ambiguous and contacted identities",()=>{
 assert.equal(C.candidates(context).length,1);
 for(const c of [{...contact,contact_policy:"review"},{...contact,source_suppressed:true},{...contact,source_shared_email:true},{...contact,canonical_id:id2}]){
  assert.equal(C.candidates({...context,contacts:[c]}).length,0);
 }
 assert.equal(C.candidates({...context,contacts:[contact,{...contact,id:id2,name:"Other"}]}).length,0);
 assert.equal(C.candidates({...context,actions:[{matched_entity_id:id,no_outreach:true}]}).length,0);
 assert.equal(C.candidates({...context,bookings:[{contact_id:id,booking_year:"2027",stage:"contact_reported"}]}).length,0);
 assert.equal(C.candidates({...context,campaigns:[{year:"2027",recipients:[{id,email}],status:"prepared"}]}).length,0);
});
test("due follow-up uses sent evidence, and later negotiations and duplicate campaigns are excluded",()=>{
 const b={contact_id:id,booking_year:"2027",artist:"WILDCHAINS",stage:"sent_verified",evidence_type:"sent_message",evidence_reference:"Zoho",last_contact_date:"2026-12-01",due_date:"2026-12-15"};
 const ctx={...context,mode:"followup",bookings:[b]};
 assert.equal(C.candidates(ctx).length,1);
 assert.equal(C.candidates({...ctx,bookings:[{...b,due_date:"2026-12-20"}]}).length,0);
 assert.equal(C.candidates({...ctx,bookings:[b,{...b,stage:"negotiating"}]}).length,0);
 assert.equal(C.candidates({...ctx,campaigns:[{year:"2027",mode:"followup",status:"sent_reported",sent_on:"2026-12-12",recipients:[{id,email}]}]}).length,0);
});
test("CSV has exact Para header and escapes spreadsheet formula input",()=>{
 const csv=C.csv([{id,email,name:"=cmd",artist:"WILDCHAINS",person:"a, b"}]);
 assert.match(csv,/^\uFEFF"Para","Festival"/);assert.match(csv,/"'=cmd"/);assert.match(csv,/"a, b"/);
 assert.throws(()=>C.csv([{id,email},{id:id2,email}]));
});
test("native campaign record does not permit unproved sent status or duplicate membership",()=>{
 const r={title:"Campaign",artist:"WILDCHAINS",year:"2027",mode:"first",status:"prepared",next_step:"Review",recipients:[{id,email}]};
 assert.ok(validateNative("campaigns",r));
 assert.equal(validateNative("campaigns",{...r,status:"sent_reported"}),null);
 assert.ok(validateNative("campaigns",{...r,status:"sent_reported",sent_on:"2026-12-16",review_date:"2026-12-30",evidence_reference:"Zoho sent"}));
 assert.equal(validateNative("campaigns",{...r,recipients:[{id,email},{id:id2,email}]}),null);
});
test("practical daily views and opportunity expiry are safe",()=>{
 const {activeOpportunity,changes}=new Function("const module={exports:{}};\n"+read("control-work-model.js")+"\nreturn module.exports;")();
 assert.equal(activeOpportunity({status:"interesting",deadline:"2026-12-15"},"2026-12-16"),false);
 assert.equal(activeOpportunity({status:"submitted",deadline:"2026-12-15"},"2026-12-16"),true);
 const a={id:"a",revision:"1",updated_ms:1000},b={...a,revision:"2",updated_ms:2000};
 assert.equal(changes({booking:[a]},{booking:[a]},2000).length,0);
 assert.equal(changes({booking:[a]},{booking:[b]},2000)[0].change,"Atualizado");
 assert.equal(changes({booking:[a]},{booking:[b]},2000,["booking"]).length,0);
 for(const p of ["control-campaign-ui.js","control-workspace-ui.js","control-booking-board-ui.js","control-opportunities-ui.js"])assert.doesNotThrow(()=>new Function(read(p)));
});
