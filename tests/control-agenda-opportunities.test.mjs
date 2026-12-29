import {test} from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
const require=createRequire(import.meta.url),model=require("../control-work-model.js");
const day="2026-12-29";
const manual=(kind,title,status="planned",date="2027-01-11")=>({kind:kind==="unavailable"?"unavailable":"manual",date,end:date,r:{kind,title,status}});
const interview=manual("interview","Caixa Negra Talks");
const concert={kind:"event",date:"2027-03-06",end:"2027-03-06",r:{stage:"confirmed",contact_name:"Rock in Rio Tea"}};
const negotiation={kind:"event",date:"2027-06-18",end:"2027-06-18",r:{stage:"negotiating",contact_name:"Moto Clube"}};
test("default agenda and upcoming list include scheduled professional commitments, exclude deadlines and ordinary unavailability",()=>{
 const deadline=manual("deadline","Deadline"),unavailable=manual("unavailable","Indisponível"),reserve=manual("unavailable","Reserva provisória"),cancel=manual("meeting","Cancelled","cancelled"),past=manual("release","Past","planned","2026-12-01");
 assert.equal(model.agendaMatchesKind(interview,"commitments"),true);
 assert.equal(model.agendaMatchesKind(interview,"confirmed"),true);
 assert.equal(model.agendaMatchesKind(negotiation,"confirmed"),false);
 assert.equal(model.agendaMatchesKind(deadline,"commitments"),false);
 assert.equal(model.agendaMatchesKind(deadline,"all"),true);
 assert.deepEqual(model.agendaUpcoming([negotiation,past,concert,deadline,cancel,unavailable,reserve,interview],day),[interview,reserve,concert,negotiation]);
});
test("open calls sort by real deadline, not review date; expired and submitted remain distinct",()=>{
 const open={title:"Earlier",deadline:"2027-01-01",review_date:"2027-02-01",status:"research"};
 const later={title:"Later",deadline:"2027-01-12",review_date:"2026-12-29",status:"interesting"};
 const unknown={title:"Unknown",status:"research"};
 assert.deepEqual([later,unknown,open].sort(model.compareOpportunityDeadlines),[open,later,unknown]);
 for(const [record,expected] of [
  [{...open,deadline:day},"active"],
  [{...open,deadline:"2026-12-28"},"expired"],
  [{...open,availability:"closed_verified"},"expired"],
  [{...open,status:"submitted",deadline:"2026-12-28"},"submitted"],
  [{...open,status:"awarded",deadline:"2026-12-28"},"history"]
 ])assert.equal(model.opportunityBucket(record,day),expected);
});
test("ordinary agenda appointments are not duplicated as Home follow-up tasks",()=>{
 const rec={id:"test",title:"Interview",kind:"interview",status:"planned",artist:"Devil of a Woman",start_date:"2027-01-11",end_date:"2027-01-11"};
 const overview=model.overview({agenda:[rec]},day);
 assert.equal(overview.all.length,0);assert.equal(overview.upcoming.length,1);
});
test("Home has no upcoming/change sidebar; Agenda has standalone top list; open call refresh has discovery and expired sections",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 assert.doesNotMatch(read("control-workspace-ui.js"),/Alterações desde a última consulta|Próximos compromissos|cc-home-secondary/);
 assert.match(read("control-agenda-ui.js"),/view.append\(nextPanel,toolbar/);
 assert.match(read("control-opportunities-ui.js"),/Atualizar e pesquisar novos/);
 assert.match(read("control-opportunities-ui.js"),/searchOpenCalls/);
 assert.match(read("control-opportunities-ui.js"),/Expirados/);
});
test("expired calls and their linked work never re-enter Home through orphaned overlays",()=>{
 const record={id:"expired",revision:"r1",title:"Athens Music Week",deadline:"2026-12-20",review_date:"2026-12-14",status:"interesting",next_step:"Preparar candidatura"};
 const linked={id:"task",source_ref:"opportunities:expired",source_version:"r1",title:record.title,status:"action",due_date:"2026-12-14",next_step:"Rever"};
 for(const status of ["action","waiting","ongoing","done","cancelled"]){
  const view=model.overview({opportunities:[record],work_items:[{...linked,status}]},day);
  for(const key of ["focus","waiting","ongoing","planned","all"])assert.equal(view[key].length,0,key+" · "+status);
 }
 const onDeadline=model.overview({opportunities:[record],work_items:[linked]},"2026-12-20");
 assert.equal(onDeadline.all.length,1,"Keep the call on its closing date");
 const sourceClosed={...record,deadline:"2027-01-20",availability:"closed_verified"};
 assert.equal(model.overview({opportunities:[sourceClosed],work_items:[linked]},day).all.length,0);
 const terminal={...record,status:"closed",deadline:"2027-01-20"};
 assert.equal(model.overview({opportunities:[terminal],work_items:[linked]},day).all.length,0);
 const missing=model.overview({work_items:[linked]},day);
 assert.equal(missing.focus.length,1,"Missing source is not proof of expiry");
});
test("an overdue internal review is not an expired call; submitted results survive both deadline and stale prep tasks",()=>{
 const call={id:"future",revision:"r2",title:"SubeRock",deadline:"2027-01-31",review_date:"2026-12-18",status:"interesting",next_step:"Preparar candidatura"};
 const pending=model.overview({opportunities:[call]},day);
 assert.equal(pending.focus.length,1);assert.equal(pending.focus[0].overdue,true);
 assert.equal(model.opportunityBucket(call,day),"active");
 const submitted={...call,status:"submitted",deadline:"2026-12-20",review_date:"",next_step:"Aguardar resultados"};
 const old={id:"old",source_ref:"opportunities:future",source_version:"r1",title:call.title,status:"action",due_date:"2026-12-18",next_step:"Preparar"};
 const view=model.overview({opportunities:[submitted],work_items:[old]},day);
 assert.equal(view.focus.length,0);assert.equal(view.waiting.length,1);assert.equal(view.waiting[0].next_step,"Aguardar resultados");assert.equal(view.waiting[0].due_date,"");assert.equal(view.waiting[0].overdue,false);
});
test("Home distinguishes application deadlines from internal reviews, reclassifies locally, and has one follow-up list",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const home=read("control-workspace-ui.js"),radar=read("control-opportunities-ui.js"),booking=read("control-booking-board-ui.js");
 assert.match(home,/Prazo de candidatura/);assert.match(home,/Revisão interna pendente/);
 assert.doesNotMatch(home,/waitingPanel|mk\("h3","A aguardar"\)/);
 assert.doesNotMatch(booking,/\["waiting","A aguardar resposta"\]/);
 assert.match(booking,/phase==="waiting"\?"followup"/);
 assert.match(home,/caravela-control-opportunities-updated/);
 assert.match(radar,/dispatchEvent\(new Event\("caravela-control-opportunities-updated"\)\)/);
 assert.match(home,/setInterval\(reclassifyDate,60000\)/);
 assert.match(radar,/setInterval\(reclassifyDate,60000\)/);
 const legacy=read("control-home-focus-ui.js");
 assert.doesNotMatch(legacy,/À espera de resposta|fill\("waiting"/);
 assert.match(legacy,/opportunityBucket\(x,stamp\)==="active"/);
});
