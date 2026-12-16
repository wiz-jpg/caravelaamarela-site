import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("shared workspace is loaded with private light theme and explicit note transport",()=>{
 const html=read("crm-control.html"),ui=read("control-friendly-ui.js");
 assert.match(html,/control-friendly\.css\?v=/);assert.match(html,/control-friendly-ui\.js\?v=/);
 assert.match(ui,/T\(\)\.history\(kind,r\.id/);assert.match(ui,/CaravelaControlSession\?\.authenticated/);
 assert.match(ui,/caravela-control-signed-out/);assert.match(ui,/Pesquisar na agência/);assert.match(ui,/Rascunhos de email/);
 assert.doesNotMatch(html,/control-mail-drafts-ui\.js\?/);
 for(const p of ["control-friendly-ui.js","control-native-ui.js","control-agenda-ui.js","control-workspace-ui.js","control-booking-board-ui.js","control-mail-drafts-ui.js"])assert.doesNotThrow(()=>new Function(read(p)));
});
test("calendar modes and contact selection use existing private records",()=>{
 const ag=read("control-agenda-ui.js"),contacts=read("control-native-ui.js");
 assert.match(ag,/monthGrid\(cursor,chosen\)/);assert.match(ag,/cc-calendar-year/);assert.match(ag,/x.date<=day&&x.end>=day/);
 assert.match(contacts,/cc-contact-table/);assert.match(contacts,/selectionCheckbox\(r\)/);assert.match(contacts,/contactBookingState/);
 assert.match(read("control-friendly.css"),/cc-calendar-event\[data-commitment=confirmed\]/);
});
