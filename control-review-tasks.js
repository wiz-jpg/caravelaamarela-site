/* Private, Preview-only follow-up queue.
 * A mail classification can open a TASK for human review, never a deal or outreach permission.
 * Never persist subjects, bodies or snippets, and never infer a specific artist/event. */
import {nativeArchive,handleNative} from "./control-native.js";

const MAILBOX="booking@caravelaamarela.com";
const VALID_ID=/^\d{1,35}$/;
const VALID_EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PREVIEW_HOST="feature-zoho-mail-readonly-o.caravelaamarela-site.pages.dev";
const json=(data,status=200)=>Response.json(data,{status,headers:{
  "Cache-Control":"no-store","X-Content-Type-Options":"nosniff"
}});
const error=(code,status=400)=>json({ok:false,error:code},status);

async function schemaReady(db){
  return !!(await db.prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='control_review_tasks'").first());
}

// Bounded, repeatable backfill; one item per Zoho message, across all cron cycles.
export async function materializeMailReviewTasks(db,{limit=80,now=Date.now()}={}){
  if(!(await schemaReady(db)))return {enabled:false,reason:"migration_required",created:0};
  const count=Math.min(200,Math.max(1,Math.trunc(limit)));
  const saved=await db.prepare(
    "INSERT OR IGNORE INTO control_review_tasks "+
    "(mailbox,folder_kind,message_id,status,revision,created_ms,updated_ms) "+
    "SELECT s.mailbox,s.folder_kind,s.message_id,'pending',0,?,? "+
    "FROM control_mail_signals s "+
    "LEFT JOIN control_review_tasks t "+
    "ON t.mailbox=s.mailbox AND t.folder_kind=s.folder_kind AND t.message_id=s.message_id "+
    "WHERE s.mailbox=? AND s.folder_kind='incoming' AND s.confidence='rule_based' "+
    "AND s.topic IN ('booking','partnership','press') "+
    "AND s.signal IN ('interest','decline','possible_confirmation','needs_reply') "+
    "AND s.external_email IS NOT NULL AND s.external_email<>? "+
    "AND s.external_email NOT LIKE 'noreply@%' AND s.external_email NOT LIKE 'no-reply@%' "+
    "AND s.external_email NOT LIKE 'donotreply@%' AND s.external_email NOT LIKE 'postmaster@%' "+
    "AND t.message_id IS NULL ORDER BY s.observed_ms DESC LIMIT ?"
  ).bind(now,now,MAILBOX,MAILBOX,count).run();
  return {enabled:true,created:Number(saved.meta?.changes??saved.changes??0),read_only_source:true};
}

const normalizeEmail=x=>typeof x==="string"?x.trim().toLowerCase():"";
export function matchMailTaskContacts(contacts,address){
  if(!VALID_EMAIL.test(address||""))return {matches:[],association:"unknown"};
  const map=new Map();
  for(const contact of contacts){
    if(!contact?.id||!contact?.name||!Array.isArray(contact.emails))continue;
    // Use exact addresses from both the entity and its named interlocutors.
    // A producer's shared mailbox must still produce several candidates.
    const entityAddresses=contact.emails||[];
    const peopleAddresses=(contact.people||[]).map(person=>person?.email);
    if(![...entityAddresses,...peopleAddresses].some(addr=>normalizeEmail(addr)===address))continue;
    map.set(contact.id,{
      id:contact.id,name:contact.name,kind:contact.kind||"other",
      restricted:!!(contact.suppressed||contact.control_blocked||
        contact.control_blocked_possible||contact.shared_email||
        contact.contact_policy==="blocked")
    });
  }
  const matches=[...map.values()];
  return {matches:matches.slice(0,6),association:matches.length===1&&!matches[0].restricted?
    "unique_candidate":matches.length>1?"shared_email":matches.some(x=>x.restricted)?"restricted":"unmatched"};
}

async function linkedContacts(env,rows,url){
  if(!rows.length)return new Map();
  try{
    const nativeUrl=new URL("/api/control/native/contacts",url);
    const [archived,working]=await Promise.all([
      nativeArchive(env),
      handleNative(new Request(nativeUrl,{method:"GET"}),env,nativeUrl,"native/contacts",{canRead:true})
    ]);
    if(!archived.ok||!working.ok)return new Map();
    const [archive,native]=await Promise.all([archived.json(),working.json()]);
    const merged=new Map();
    for(const x of archive.contacts||[])if(x?.id)merged.set(x.id,x);
    for(const x of native.records||[])if(x?.id)merged.set(x.id,{...merged.get(x.id),...x});
    const contacts=[...merged.values()],lookup=new Map();
    for(const row of rows){
      const address=normalizeEmail(row.external_email);
      if(!lookup.has(address))lookup.set(address,matchMailTaskContacts(contacts,address));
    }
    return lookup;
  }catch{return new Map()}
}


/* Read-only classification. A later sent message to the exact sender in the
 * same nonempty thread is evidence of a reply, not of a resolved agreement.
 * Confirmations and declines always stay visible until human review. */
const QUEUE_CTE = `WITH outgoing AS (
 SELECT h.thread_id,lower(trim(r.value)) AS recipient,MAX(h.received_ms) AS last_sent_ms
 FROM control_mail_headers h
 JOIN json_each(CASE WHEN json_valid(h.to_json) THEN
   CASE WHEN json_type(h.to_json)='array' THEN h.to_json ELSE '[]' END ELSE '[]' END) r
 WHERE h.mailbox=? AND h.folder_kind='outgoing' AND h.received_ms IS NOT NULL
 AND h.thread_id IS NOT NULL AND trim(h.thread_id)<>'' AND h.thread_id<>'0'
 AND r.type='text'
 GROUP BY h.thread_id,lower(trim(r.value))
), queue AS (
 SELECT t.message_id,t.status,t.revision,t.created_ms,s.external_email,s.thread_id,
 s.message_ms,s.topic,s.signal,s.confidence,s.reason_code,
 CASE WHEN t.status='pending' AND s.signal IN ('needs_reply','interest')
   AND s.message_ms IS NOT NULL AND s.external_email IS NOT NULL
   AND s.thread_id IS NOT NULL AND trim(s.thread_id)<>'' AND s.thread_id<>'0'
   AND o.last_sent_ms>s.message_ms
 THEN 'responded' ELSE 'active' END AS queue_state
 FROM control_review_tasks t JOIN control_mail_signals s
 ON s.mailbox=t.mailbox AND s.folder_kind=t.folder_kind AND s.message_id=t.message_id
 LEFT JOIN outgoing o ON o.thread_id=s.thread_id AND o.recipient=lower(trim(s.external_email))
 WHERE t.mailbox=? AND t.folder_kind='incoming'
)`;

export async function handleMailReviewTasks(request,env,url,{actor=""}={}){
  if(url.protocol!=="https:"||url.hostname!==PREVIEW_HOST)return error("not_found",404);
  const db=env.ZOHO_DB;
  if(!db)return error("storage_unavailable",503);
  try{
    if(!(await schemaReady(db)))return error("review_tasks_migration_required",409);
    if(request.method==="GET"){
      const scope=url.searchParams.get("scope")==="responded"?"responded":"active";
      const rawPage=Number(url.searchParams.get("page")||0);
      const page=Number.isSafeInteger(rawPage)?Math.max(0,Math.min(10000,rawPage)):0;
      const pageSize=80;
      const [counts,items]=await Promise.all([
        db.prepare(QUEUE_CTE+" SELECT status,queue_state,COUNT(*) AS n FROM queue GROUP BY status,queue_state").bind(MAILBOX,MAILBOX).all(),
        db.prepare(QUEUE_CTE+
          " SELECT * FROM queue WHERE status='pending' AND queue_state=? "+
          "ORDER BY CASE signal WHEN 'possible_confirmation' THEN 0 WHEN 'needs_reply' THEN 1 "+
          "WHEN 'interest' THEN 2 ELSE 3 END,COALESCE(message_ms,created_ms) DESC,message_id DESC LIMIT ? OFFSET ?"
        ).bind(MAILBOX,MAILBOX,scope,pageSize,page*pageSize).all()
      ]);
      const rows=items.results||[],matches=await linkedContacts(env,rows,url);
      const summary={pending:0,responded:0,reviewed:0,dismissed:0};
      for(const row of counts.results||[]){
        const key=row.status==="pending"?(row.queue_state==="responded"?"responded":"pending"):row.status;
        if(Object.hasOwn(summary,key))summary[key]+=Number(row.n)||0;
      }
      return json({ok:true,source:"zoho_signals",kind:"human_review_queue",scope,page,page_size:pageSize,
        counts:{...summary,pending_total:summary.pending+summary.responded},
        tasks:rows.map(({message_id,status,revision,created_ms,external_email,thread_id,message_ms,topic,signal,confidence,reason_code,queue_state})=>{
          const addr=normalizeEmail(external_email),linked=matches.get(addr)||{matches:[],association:"unknown"};
          return {message_id,status,revision,created_ms,external_email:addr,thread_id,
            message_ms,topic,signal,confidence,reason_code,queue_state,...linked,requires_review:true};
        }),
        limits:["Resposta observada não significa assunto resolvido. Todas as tarefas continuam disponíveis para revisão.",
          "Só se separa uma pergunta/interesse com envio posterior para o destinatário exato na mesma conversa.",
          "Concluir ou descartar uma tarefa não altera contactos, autorização de envio, booking ou finanças."]});
    }
    if(request.method!=="PATCH")return error("method_not_allowed",405);
    if(!actor||request.headers.get("X-Caravela-Request")!=="1"||
       (request.headers.get("Origin")&&request.headers.get("Origin")!==url.origin)||
       request.headers.get("Sec-Fetch-Site")==="cross-site")return error("invalid_origin",403);
    const raw=await request.text();
    if(raw.length>1400)return error("payload_too_large",413);
    let input;
    try{input=JSON.parse(raw)}catch{return error("invalid_json",400)}
    if(!VALID_ID.test(input?.message_id||"")||
       !Number.isInteger(input?.revision)||input.revision<0||
       !["reviewed","dismissed"].includes(input?.status)||
       typeof input?.note!=="string"||input.note.length>320)
      return error("invalid_review_action",422);
    const time=Date.now(),reviewer=String(actor).slice(0,80);
    const update=db.prepare(
      "UPDATE control_review_tasks SET status=?,reviewed_by=?,reviewed_ms=?,review_note=?,"+
      "revision=revision+1,updated_ms=? "+
      "WHERE mailbox=? AND folder_kind='incoming' AND message_id=? "+
      "AND status='pending' AND revision=?"
    ).bind(input.status,reviewer,time,input.note.trim(),time,MAILBOX,input.message_id,input.revision);
    const audit=db.prepare(
      "INSERT INTO control_audit(id,occurred_ms,operation,target,details_json) "+
      "SELECT ?,?,?,?,? WHERE EXISTS("+
      "SELECT 1 FROM control_review_tasks WHERE mailbox=? AND folder_kind='incoming' "+
      "AND message_id=? AND status=? AND revision=? AND reviewed_by=? AND reviewed_ms=?)"
    ).bind(crypto.randomUUID(),time,"crm_mail_task_"+input.status,
      "zoho-message:"+input.message_id,
      JSON.stringify({actor:reviewer,status:input.status,previous_revision:input.revision}),
      MAILBOX,input.message_id,input.status,input.revision+1,reviewer,time);
    const results=await db.batch([update,audit]);
    if(Number(results[0]?.meta?.changes??results[0]?.changes??0)!==1)
      return error("review_conflict",409);
    return json({ok:true,message_id:input.message_id,status:input.status,
      human_review_only:true,commercial_records_unchanged:true});
  }catch{
    return error("review_tasks_unavailable",503);
  }
}


/* One human-approved command: booking event and Zoho task in one D1 batch. */
export async function handleResolveMailBooking(request,env,url,{actor=""}={}){
  if(url.protocol!=="https:"||url.hostname!==PREVIEW_HOST)return error("not_found",404);
  if(request.method!=="POST")return error("method_not_allowed",405);
  if(!actor||request.headers.get("X-Caravela-Request")!=="1"||
     (request.headers.get("Origin")&&request.headers.get("Origin")!==url.origin)||
     request.headers.get("Sec-Fetch-Site")==="cross-site")return error("invalid_origin",403);
  let input;
  try{
    const raw=await request.text();
    if(raw.length>6500)return error("payload_too_large",413);
    input=JSON.parse(raw);
  }catch{return error("invalid_json",400)}
  if(!VALID_ID.test(input?.message_id||"")||
     !Number.isInteger(input?.task_revision)||input.task_revision<0||
     input.review_confirmed!==true||
     !["POST","PATCH"].includes(input.booking_method)||
     !input.record||typeof input.record!=="object"||Array.isArray(input.record)||
     typeof input.record.id!=="string"||
     !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(input.record.id))
    return error("invalid_resolution",422);
  if(!env.ZOHO_DB||!(await schemaReady(env.ZOHO_DB)))
    return error("review_tasks_migration_required",409);
  const nativeUrl=new URL("/api/control/native/booking",url);
  const adapted=new Request(nativeUrl,{
    method:input.booking_method,
    headers:{"Origin":url.origin,"X-Caravela-Request":"1","Content-Type":"application/json"},
    body:JSON.stringify(input.record)
  });
  return handleNative(adapted,env,nativeUrl,"native/booking",{
    canRead:true,canWrite:true,actor,
    mailReview:{message_id:input.message_id,revision:input.task_revision}
  });
}
