"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),crypto=require("node:crypto");
const{validateTelegramWebAppInitData}=require("../lib/telegram-webapp-auth");
function signed(token,user,date=1700000000){const p=new URLSearchParams({auth_date:String(date),user:JSON.stringify(user),query_id:"test"});const check=[...p.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>`${k}=${v}`).join("\n");const key=crypto.createHmac("sha256",token).update("WebAppData").digest();p.set("hash",crypto.createHmac("sha256",key).update(check).digest("hex"));return p.toString();}
test("valid signed Telegram initData is accepted",()=>{const r=validateTelegramWebAppInitData(signed("token",{id:476515161}),"token",{now:1700000100});assert.equal(r.ok,true);assert.equal(r.user.id,"476515161");});
test("modified initData is rejected",()=>assert.equal(validateTelegramWebAppInitData(signed("token",{id:1})+"&x=1","token",{now:1700000100}).ok,false));
test("expired initData is rejected",()=>assert.equal(validateTelegramWebAppInitData(signed("token",{id:1},1600000000),"token",{now:1700000100}).reason,"expired"));

test("signature metadata is excluded from the bot-token data check string", () => {
 const token="token", payload=signed(token,{id:476515161});
 const withSignature=payload+"&signature=metadata";
 assert.equal(validateTelegramWebAppInitData(withSignature,token,{now:1700000100}).ok,true);
});

test("uses actual newline separators in Telegram data-check string", () => {
 const token="123456:secret", user={id:476515161}, date=1700000000;
 const params=new URLSearchParams({auth_date:String(date),user:JSON.stringify(user),query_id:"line-break-test"});
 const check=[...params.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>`${k}=${v}`).join("\n");
 const secret=crypto.createHmac("sha256",token).update("WebAppData").digest();
 params.set("hash",crypto.createHmac("sha256",secret).update(check).digest("hex"));
 assert.equal(validateTelegramWebAppInitData(params.toString(),token,{now:1700000100}).ok,true);
});
