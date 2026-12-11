/* Conservative mail triage; preserves all underlying mail and decisions. */
export const ACTIVE_DAYS=30;
export const SCOPES=["active","responded","historical","system"];
const aliases=["notifications@forms.caravelaamarela.com","booking@caravelaamarela.com","acaravelaamarela@gmail.com"];
const systemNames=["mailerdaemon","postmaster","noreply","donotreply","bounce","bounces","deliverystatus"];
export function automaticSender(address){
 const a=String(address||"").trim().toLowerCase();
 const local=a.split("@")[0].split("+")[0].replace(/[-_.]/g,"");
 return aliases.includes(a)||systemNames.includes(local);
}
export function automaticSenderSQL(column){
 const addr="lower(trim(coalesce("+column+",'')))";
 const local="substr("+addr+",1,instr("+addr+",'@')-1)";
 const base="substr("+local+",1,instr("+local+"||'+','+')-1)";
 const normalized="replace(replace(replace("+base+",'-',''),'_',''),'.','')";
 return "("+addr+" IN ("+aliases.map(a=>"'"+a+"'").join(",")+") OR "+normalized+" IN ("+systemNames.map(a=>"'"+a+"'").join(",")+"))";
}
