/* Shared operational task validation and stable source identity. */
const SOURCE=/^(?:booking|agenda|finance|press_plans|opportunities|partnerships|contacts|campaigns):(?:[0-9a-f-]{36}|(?:festival|venue|promoter|press)_[a-f0-9]{22})$|^mail:\d{1,35}$|^gmail:[a-f0-9]{8,40}$/i;
const DAY=/^\d{4}-\d{2}-\d{2}$/;
function date(x){return !x||DAY.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x}
export function validateWorkItem(input){
 if(!input||typeof input!=="object"||Array.isArray(input))return null;
 const r={};
 for(const [key,max] of Object.entries({title:180,artist:110,owner:110,next_step:400,due_date:10,source_ref:100,source_version:80,evidence_reference:450,notes:1600,channel:30})){
  const x=input[key]??"";
  if(typeof x!=="string"||x.length>max)return null;
  r[key]=x.trim();
 }
 if(!r.title||!r.next_step||!date(r.due_date)||!["action","waiting","decision","ongoing","done","cancelled"].includes(input.status)||!["high","medium","low"].includes(input.priority))return null;
 if(input.status==="waiting"&&!r.due_date)return null;
 if(r.source_ref&&(!SOURCE.test(r.source_ref)||r.source_ref!==r.source_ref.toLowerCase()))return null;
 if(r.source_ref&&!r.source_ref.startsWith("gmail:")&&!r.source_version)return null;
 if(r.source_ref.startsWith("gmail:")&&!r.evidence_reference.startsWith("https://mail.google.com/"))return null;
 if(["done","cancelled"].includes(input.status)&&!r.notes)return null;
 const resolution=input.resolution??"";
 if(!["","action_only"].includes(resolution)||resolution&& !["done","cancelled"].includes(input.status))return null;
 if(!["","email","phone","whatsapp","meeting","other"].includes(r.channel))return null;
 return {...r,status:input.status,priority:input.priority,resolution};
}
export async function workItemId(ref){
 if(!SOURCE.test(ref))throw Error("invalid_work_source");
 const hex=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode("caravela-work-v1:"+ref))),x=>x.toString(16).padStart(2,"0")).join("");
 return hex.slice(0,8)+"-"+hex.slice(8,12)+"-5"+hex.slice(13,16)+"-a"+hex.slice(17,20)+"-"+hex.slice(20,32);
}

