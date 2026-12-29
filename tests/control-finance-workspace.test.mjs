import {test} from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
const require=createRequire(import.meta.url),model=require("../control-work-model.js");
const day="2026-12-29";
const agenda=(id,title,notes,status="planned")=>({id,revision:"v1",title,notes,kind:"deadline",status,start_date:"2026-12-17",end_date:"2026-12-17",artist:"WILDCHAINS"});
const fnac=agenda("fnac","Rever FNAC Aveiro e Viseu","Encomendas a aguardar aprovação. Não registar pagamento como recebido.");
const coimbra=agenda("coimbra","Rever FNAC Braga e Coimbra","Recibo encaminhado para contabilidade; verificar pagamento.");
const completed=agenda("archive","Rever pagamento da sala","Confirmado manualmente","completed");
const cancelled=agenda("cancelled","Rever recibo","Cancelado","cancelled");
const logistics=agenda("logistics","Rever horários","Confirmar horários e logística");
const interview={...agenda("interview","Entrevista sobre receitas da música",""),kind:"interview",start_date:"2027-01-11",end_date:"2027-01-11"};
const task=(id,title,extra={})=>({id,revision:"v1",title,status:"action",due_date:"2026-12-17",next_step:"Rever",...extra});
const money={id:"payment",revision:"v1",title:"Comissão",type:"income",status:"due",amount:150,due_date:"2026-12-17"};
const booking={id:"book",revision:"v1",contact_name:"Promotor",subject:"Festival",artist:"WILDCHAINS",booking_year:"2027",event_date:"2027-06-18",stage:"negotiating",next_step:"Negociar cachet e pagamento das despesas",due_date:"2026-12-17"};
test("finance reviews, including FNAC source notes, are routed away from every Home queue and its summaries",()=>{
 const data={agenda:[fnac,coimbra,completed,cancelled,logistics,interview],finance:[money],booking:[booking],
 work_items:[task("manual","Rever despesas"),task("settled","Confirmar recebimento",{status:"done"}),task("linked","Rever",{source_ref:"finance:missing",source_version:"v1"}),task("normal","Preparar apresentação")]};
 const home=model.overview(data,day);
 assert.deepEqual(home.all.map(x=>x.title).sort(),["Preparar apresentação","Promotor · Festival","Rever horários"].sort());
 assert.equal(home.areas.some(x=>x.key==="finance"),false);
 assert.equal(home.upcoming.some(x=>x.title===interview.title),true);
 assert.equal(home.upcoming.some(x=>x.title===fnac.title),false);
 const finance=model.financialReviews(data,day);
 assert.deepEqual(finance.filter(x=>model.financeBucket(x)==="pending").map(x=>x.title).sort(),["Rever despesas","Rever","Rever FNAC Aveiro e Viseu","Rever FNAC Braga e Coimbra"].sort());
 assert.deepEqual(finance.filter(x=>model.financeBucket(x)==="completed").map(x=>x.title).sort(),["Rever pagamento da sala","Rever recibo","Confirmar recebimento"].sort());
 assert.equal(finance.some(x=>x.title==="Comissão"),false,"Native ledger entry is shown as a movement, not a second automatic review");
});
test("completing an FNAC review preserves the original agenda record, and completing a review does not liquidate a movement",()=>{
 const overlay=task("review",fnac.title,{source_ref:"agenda:fnac",source_version:"v1",status:"done",resolution:"action_only",notes:"Situação revista"});
 const ledgerReview=task("money-review","Verificar recebimento",{source_ref:"finance:payment",source_version:"v1",status:"done",resolution:"action_only"});
 const data={agenda:[fnac],finance:[money],work_items:[overlay,ledgerReview]};
 const reviews=model.financialReviews(data,day);
 assert.equal(reviews.length,2);
 assert.ok(reviews.every(x=>model.financeBucket(x)==="completed"));
 assert.equal(model.financeBucket(money),"pending");
 assert.equal(fnac.status,"planned");assert.equal(money.status,"due");
 assert.equal(model.overview(data,day).all.length,0);
});
test("planned and due are pending, settled and cancelled remain distinguishable in history",()=>{
 for(const status of ["planned","due"])assert.equal(model.financeBucket({status}),"pending");
 for(const status of ["settled","cancelled","done","completed"])assert.equal(model.financeBucket({status}),"completed");
});
test("finance has real tab filters and review actions, no legacy finance cards in Home",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const finance=read("control-finance-ui.js"),home=read("control-home-focus-ui.js"),native=read("control-native-ui.js"),work=read("control-workspace-ui.js");
 assert.match(finance,/\["pending","A concluir"\]/);assert.match(finance,/\["completed","Concluído"\]/);
 assert.match(finance,/bucket\(x\)===tab/);assert.match(finance,/caravela-finance-edit-review/);
 assert.match(work,/openView\(destinationFinance\?"finance":"dashboard"\)/);
 assert.match(finance,/if\(record.status==="settled"&&\(!record.settled_date\|\|!record.reference\)\)/);
 assert.doesNotMatch(home,/fill\("finance"|Pagamentos pendentes|request\("finance"/);
 assert.doesNotMatch(native,/Pagamentos a tratar|loadFinanceTasks/);
 for(const script of [finance,home,native,work])assert.doesNotThrow(()=>new Function(script));
});
