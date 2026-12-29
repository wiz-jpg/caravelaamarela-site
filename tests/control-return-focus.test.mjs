import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
const model=createRequire(import.meta.url)("../control-work-model.js");
const source=readFileSync(new URL("../control-workspace-ui.js",import.meta.url),"utf8");
const section=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
for(const bucket of ["ongoing","waiting","upcoming"])test("return grouped "+bucket+" to focus and reload",async()=>{
 const writes=[],today=()=>"2026-12-29";
 const mk=(tag,text)=>({tag,text,children:[],append(...xs){this.children.push(...xs)},closest(){return this},setAttribute(){}});
 const modal={replaceChildren(){},append(form){this.form=form},showModal(){},close(){}};
 const window={CaravelaControlSession:{authenticated:true},dispatchEvent(){},CaravelaNativeTransport:{
  async request(kind,method,payload){writes.push(payload);return {ok:true,json:async()=>({ok:true})}}
 }};
 const actions=new Function("model","window","mk","today","modal",`
 let editorBusy=false,filter="",expanded=false,showHistory=false,query="",artistFilter="",lastLoaded=0;
 const load=()=>{},button=(text,click)=>({text,click});
 ${section("function taskActions(","function info(")}
 ${section("function edit(r,intent=", 'window.addEventListener("caravela-return-to-focus"')}
 return taskActions;`)(model,window,mk,today,modal);
 const booking=["WILDCHAINS","Devil of a Woman"].map((artist,i)=>({id:String(i),revision:"1",contact_name:"Evento",subject:"Festival",artist,stage:"confirmed",event_date:"2027-07-12",next_step:"Horários "+i,due_date:"2027-03-01"}));
 const work_items=booking.map(r=>({...r,source_ref:"booking:"+r.id,source_version:"1",title:r.subject,status:bucket==="upcoming"?"action":bucket,notes:r.artist}));
 const data={booking,work_items},row=model.overview(data,today()).all[0];
 assert.equal(row.bucket,bucket);
 actions(row).children.find(x=>x.text==="Mover para «A fazer»").click();
 await modal.form.onsubmit({preventDefault(){}});
 assert.equal(writes.length,2);
 for(const w of writes){assert.equal(w.status,"action");assert.equal(w.notes,w.artist);assert.equal(w.due_date,today())}
 assert.equal(model.overview({booking,work_items:writes},today()).focus.length,1);
});
