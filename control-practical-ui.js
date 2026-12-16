/* Progressive disclosure, private UI only. Existing nodes and handlers are moved, never cloned. */
(()=>{
"use strict";
const $=id=>document.getElementById(id);
const mk=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x};
const contacts=$("cc-view-contacts"),sources=$("cc-view-sources"),booking=$("cc-view-booking"),home=$("cc-view-dashboard");
let showContacts=()=>{};
if(contacts){
 const head=contacts.querySelector(".cc-panel-head");
 const mail=mk("div",undefined,"cc-practical-page"),directory=mk("div",undefined,"cc-practical-page");
 for(const child of [...contacts.children]){
  if(child===head)continue;
  if(child.matches(".cc-review-tasks-panel"))mail.append(child);
  else directory.append(child);
 }
 const tabs=mk("div",undefined,"cc-phase-tabs");tabs.setAttribute("role","group");tabs.setAttribute("aria-label","Emails e contactos");
 const emailButton=mk("button","Correspondência","cc-neutral"),contactButton=mk("button","Contactos","cc-neutral");
 emailButton.type=contactButton.type="button";
 showContacts=which=>{
  const isMail=which!=="directory";mail.hidden=!isMail;directory.hidden=isMail;
  emailButton.setAttribute("aria-pressed",String(isMail));contactButton.setAttribute("aria-pressed",String(!isMail));
 };
 emailButton.onclick=()=>showContacts("mail");contactButton.onclick=()=>showContacts("directory");
 tabs.append(emailButton,contactButton);contacts.append(tabs,mail,directory);showContacts("directory");
 window.addEventListener("caravela-control-view-opened",e=>{if(e.detail?.view==="contacts")showContacts("directory")});
 window.addEventListener("caravela-mail-focus",()=>showContacts("mail"));
}
if(sources){
 const head=sources.querySelector(".cc-panel-head"),status=sources.querySelector("#cc-live-ops");
 const drawer=mk("details",undefined,"cc-practical-drawer");
 drawer.append(mk("summary","Arquivo, cópias de segurança e ferramentas técnicas"));
 for(const child of [...sources.children])if(child!==head&&child!==status)drawer.append(child);
 sources.append(drawer);
}
if(booking){
 // A single optional area for technical/manual history, rather than a stack of
 // competing panels at the top of Booking. Editors open their own details.
 const board=booking.querySelector(".cc-booking-board");
 if(board){
   const head=booking.querySelector(".cc-panel-head");
   head?.after(board);
   for(const node of [...booking.children]){
    if(node===board||node===head||node.classList.contains("cc-booking-advanced"))continue;
    if(node.tagName==="DETAILS")booking.append(node);
   }
 }
}
if(home){
 // The archived suggestion queue remains accessible inside one drawer.
 const archive=home.querySelector(".cc-home-everything"),suggestions=home.querySelector(".cc-auto-review-drawer");
 if(archive&&suggestions)archive.append(suggestions);
}
window.CaravelaPracticalUI={showContacts};
})();
