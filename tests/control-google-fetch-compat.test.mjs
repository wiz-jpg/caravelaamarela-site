import {test} from "node:test";
import assert from "node:assert/strict";
import {serviceAccountAccess} from "../control-sync-sheets.js";
import {readBridge} from "../control-sync-bridge.js";
test("token request compatible with old Workers runtimes and never follows redirects",async()=>{
 const keys=await crypto.subtle.generateKey({name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"},true,["sign","verify"]);
 const der=Buffer.from(await crypto.subtle.exportKey("pkcs8",keys.privateKey)).toString("base64");
 const env={CONTROL_GOOGLE_SERVICE_ACCOUNT_JSON:JSON.stringify({type:"service_account",client_email:"test@example.invalid",private_key:"-----BEGIN PRIVATE KEY-----\n"+der+"\n-----END PRIVATE KEY-----"})};
 let calls=0;
 const token=await serviceAccountAccess(env,async(url,init)=>{
  calls++;assert.equal(url,"https://oauth2.googleapis.com/token");assert.equal(init.redirect,"manual");
  assert.equal(init.method,"POST");assert.ok(init.body.get("assertion").split(".").length===3);
  return Response.json({access_token:"test-only"});
 });
 assert.equal(calls,1);assert.equal(token,"test-only");
 await assert.rejects(()=>serviceAccountAccess(env,async(url,init)=>{
  assert.equal(init.redirect,"manual");return new Response(null,{status:302,headers:{Location:"https://example.invalid"}});
 }),/google_auth_redirect/);
});
test("private sheet reads also refuse redirects without following them",async()=>{
 await assert.rejects(()=>readBridge({CONTROL_BRIDGE_SHEET_ID:"abcdefghijklmnopqrstuvwxyz123456"},"test",async(url,init)=>{
  assert.equal(init.redirect,"manual");return new Response(null,{status:302,headers:{Location:"https://example.invalid"}});
 }),/bridge_google_redirect/);
});
