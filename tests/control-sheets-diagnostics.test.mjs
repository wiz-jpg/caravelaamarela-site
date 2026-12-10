import {test} from "node:test";
import assert from "node:assert/strict";
import {sheetsDiagnostic} from "../control-sync-sheets.js";
import {readBridge} from "../control-sync-bridge.js";
test("diagnostics are fixed codes, never raw credentials or errors",()=>{
 assert.equal(sheetsDiagnostic(new Error("google_private_key_invalid")),"google_private_key_invalid");
 assert.equal(sheetsDiagnostic(new Error("private secret abc")),"sheets_storage_or_runtime_error");
});
test("Google disabled API, permission and missing sheet are distinguished",async()=>{
 const env={CONTROL_BRIDGE_SHEET_ID:"abcdefghijklmnopqrstuvwxyz123456"};
 for(const [status,details,code] of [[403,[{reason:"SERVICE_DISABLED"}],"bridge_google_api_disabled"],[403,[],"bridge_google_permission_denied"],[404,[],"bridge_google_sheet_not_found"]]){
   await assert.rejects(()=>readBridge(env,"example",async()=>Response.json({error:{details}},{status})),new RegExp(code));
 }
});
