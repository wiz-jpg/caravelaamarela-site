/* Conservative mail triage; preserves all underlying mail and decisions. */
export const ACTIVE_DAYS=30;
export const SCOPES=["active","attention","assigned","responded","historical","system"];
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

// Delivery failure and form intake can contain real work; route them to
// exceptions rather than discarding them as ordinary notifications.
export function actionableSystemSender(address){
 const a=String(address||"").trim().toLowerCase();
 const local=a.split("@")[0].split("+")[0].replace(/[-_.]/g,"");
 return a==="notifications@forms.caravelaamarela.com"||
 ["mailerdaemon","postmaster","bounce","bounces","deliverystatus"].includes(local);
}
export function actionableSystemSQL(column){
 const a="lower(trim(coalesce("+column+",'')))";
 const l="substr("+a+",1,instr("+a+",'@')-1)";
 const b="substr("+l+",1,instr("+l+"||'+','+')-1)";
 const n="replace(replace(replace("+b+",'-',''),'_',''),'.','')";
 return "("+a+"='notifications@forms.caravelaamarela.com' OR "+n+" IN ('mailerdaemon','postmaster','bounce','bounces','deliverystatus'))";
}
