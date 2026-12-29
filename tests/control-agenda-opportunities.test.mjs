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
