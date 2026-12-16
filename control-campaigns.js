/* Pure campaign selection and CSV generation. Never sends email. */
(function(root){"use strict";
 const norm=x=>String(x??"").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
 const mail=x=>String(x??"").trim().toLowerCase();
 const addr=x=>/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(x);
 const id=x=>typeof x==="string"&&/^(?:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}|(?:festival|venue|promoter|press)_[0-9a-f]{22})$/.test(x);
 const date=x=>x===""||/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const addresses=c=>[...new Set([...(c.emails||[]),...(c.people||[]).map(p=>p.email),c.source_primary_email].map(mail).filter(addr))];
 function mergeContacts(archive,working){
  const map=new Map(archive.map(c=>[c.id,{...c,contact_policy:"review",source_suppressed:!!(c.suppressed||c.control_blocked||c.control_blocked_possible),source_shared_email:!!(c.shared_email||c.review_required)}]));
  for(const c of working){const old=map.get(c.id)||{};map.set(c.id,{...old,...c,source_suppressed:!!(old.source_suppressed||c.source_suppressed),source_shared_email:!!(old.source_shared_email||c.source_shared_email)})}
  return [...map.values()];
 }
 const prohibited=c=>c.contact_policy!=="allowed"||c.suppressed||c.source_suppressed||c.control_blocked||c.control_blocked_possible||c.shared_email||c.source_shared_email||c.review_required||c.duplicate_decision==="secondary"||!!c.canonical_id;
 function actsOn(a,c,email){return a.matched_entity_id===c.id||mail(a.email)===email||norm(a.name)===norm(c.name)}
 const matchesArtist=(a,b)=>{const s=norm(a),t=norm(b);if(!s||!t)return true;const both=x=>/ambos|both|double.bill/.test(x)||x.includes("wildchains")&&x.includes("devil");return both(s)||both(t)||s.includes(t)||t.includes(s)};
 function candidates({contacts=[],bookings=[],actions=[],campaigns=[],year,artist,mode,today,excludeCampaign=""}){
  const yearOf=b=>String(b.booking_year||b.event_date?.slice(0,4)||"");
  const emailCount=new Map();for(const c of contacts)for(const e of addresses(c))emailCount.set(e,(emailCount.get(e)||0)+1);
  const result=[];
  for(const c of contacts){
   if(!id(c.id)||!["festival","venue","promoter"].includes(c.kind)||prohibited(c))continue;
   const primary=mail(c.authorization_email||c.source_primary_email||(c.emails||[])[0]);
   if(!addr(primary)||!(c.emails||[]).map(mail).includes(primary)||emailCount.get(primary)!==1)continue;
   const matchingActions=actions.filter(a=>actsOn(a,c,primary));
   if(matchingActions.some(a=>a.no_outreach||a.contact_policy==="blocked"||/nao (avancar|contactar|enviar)/.test(norm(a.status))))continue;
   const related=bookings.filter(b=>(b.contact_id===c.id||mail(b.contact_email)===primary||norm(b.contact_name)===norm(c.name))&&(yearOf(b)===String(year)||!yearOf(b)));
   const relevant=related.filter(b=>matchesArtist(b.artist,artist));
   if(related.some(b=>["confirmed","declined","closed","paused","negotiating","reply_reported"].includes(b.stage)))continue;
   const previous=campaigns.filter(k=>k.id!==excludeCampaign&&String(k.year)===String(year)&&k.recipients?.some(x=>x.id===c.id||mail(x.email)===primary));
   if(mode==="first"){
    if(related.some(b=>!["research","draft"].includes(b.stage)||b.last_contact_date))continue;
    if(matchingActions.some(a=>a.last_contact_iso||!["","por contactar","por avaliar"].includes(norm(a.status))))continue;
    if(previous.some(k=>k.status!=="closed"||k.sent_on))continue;
   }else if(mode==="followup"){
    const due=relevant.filter(b=>["sent_verified","contact_reported"].includes(b.stage)&&b.evidence_type==="sent_message"&&b.evidence_reference&&b.due_date&&b.due_date<=today&&b.last_contact_date);
    if(!due.length||related.some(b=>["sent_verified","contact_reported"].includes(b.stage)&&!due.includes(b)))continue;
    if(previous.some(k=>k.mode==="followup"&&(k.status==="prepared"||!!k.sent_on&&due.some(b=>b.last_contact_date<=k.sent_on))))continue;
   }else continue;
   result.push({id:c.id,email:primary,name:c.name,person:c.contact_person||(c.people||[]).find(p=>mail(p.email)===primary)?.name||"",city:c.city||"",country:c.country||"",kind:c.kind,artist,bookingCount:related.length});
  }
  return result.sort((a,b)=>a.name.localeCompare(b.name,"pt-PT"));
 }
 function validate(x){
  if(!x||!["first","followup"].includes(x.mode)||!["prepared","sent_reported","closed"].includes(x.status)||!Array.isArray(x.recipients)||x.recipients.length<1||x.recipients.length>250)return null;
  const r={};
  for(const [k,max] of Object.entries({title:180,artist:110,year:4,subject:180,next_step:400,notes:1600,sent_on:10,review_date:10,evidence_reference:450})){
   const v=x[k]??"";if(typeof v!=="string"||v.length>max)return null;r[k]=v.trim();
  }
  if(!r.title||!r.artist||!/^20[2-9]\d$/.test(r.year)||!r.next_step||!date(r.sent_on)||!date(r.review_date)||x.status==="prepared"&&r.sent_on||x.status==="sent_reported"&&(!r.sent_on||!r.evidence_reference||!r.review_date||r.review_date<r.sent_on))return null;
  const seen=new Set(),emails=new Set(),recipients=[];
  for(const p of x.recipients){const email=mail(p?.email);if(!id(p?.id)||!addr(email)||email.length>254||seen.has(p.id)||emails.has(email))return null;seen.add(p.id);emails.add(email);recipients.push({id:p.id,email})}
  return {...r,mode:x.mode,status:x.status,recipients};
 }
 function csv(rows,{subject="",personalizations={}}={}){
  const seen=new Set(),safe=x=>{let s=String(x??"").replace(/[\r\n\t\u0000-\u001f\u007f]/g," ").trim();if(/^[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
  const cells=[["Para","Festival","Artista","Contacto","Assunto","Personalizacao"]];
  for(const r of rows){const e=mail(r.email);if(!addr(e)||seen.has(e))throw Error("duplicate_or_invalid_recipient");seen.add(e);cells.push([e,r.name,r.artist,r.person,subject,personalizations[r.id]||""])}
  return "\uFEFF"+cells.map(r=>r.map(safe).join(",")).join("\r\n")+"\r\n";
 }
 const api=Object.freeze({mergeContacts,candidates,validate,csv,matchesArtist});
 root.CaravelaCampaigns=api;if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof globalThis!=="undefined"?globalThis:this);
