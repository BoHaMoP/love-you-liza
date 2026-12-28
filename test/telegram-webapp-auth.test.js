"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),crypto=require("node:crypto"),http=require("node:http");
const{validateTelegramWebAppInitData,extractTelegramWebAppInitData}=require("../lib/telegram-webapp-auth");
function signIndependently(token,fields){
 const params=new URLSearchParams(fields);
 const check=[...params.entries()].filter(([k])=>k!=="hash").sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>`${k}=${v}`).join("\n");
 const secret=crypto.createHmac("sha256","WebAppData").update(token,"utf8").digest();
 params.set("hash",crypto.createHmac("sha256",secret).update(check,"utf8").digest("hex"));
 return params.toString();
}
const TOKEN="123456:independent-test-token";
const NOW=1700000100;
test("accepts independently signed Telegram initData with correct user ID",()=>{
 const raw=signIndependently(TOKEN,{auth_date:"1700000000",query_id:"q-test",user:JSON.stringify({id:476515161,first_name:"Test"})});
 const result=validateTelegramWebAppInitData(raw,TOKEN,{now:NOW});
 assert.equal(result.ok,true);assert.equal(result.user.id,"476515161");
});
test("includes Telegram signature field in bot-token HMAC data-check string",()=>{
 const raw=signIndependently(TOKEN,{auth_date:"1700000000",query_id:"q-test",signature:"ed25519-signature-metadata",user:JSON.stringify({id:476515161})});
 assert.equal(validateTelegramWebAppInitData(raw,TOKEN,{now:NOW}).ok,true);
});
test("rejects an incorrect signature",()=>{
 const raw=signIndependently(TOKEN,{auth_date:"1700000000",user:JSON.stringify({id:1})});
 const p=new URLSearchParams(raw);p.set("hash","0".repeat(64));
 assert.equal(validateTelegramWebAppInitData(p.toString(),TOKEN,{now:NOW}).reason,"signature");
});
test("rejects tampered data after signing",()=>{
 const raw=signIndependently(TOKEN,{auth_date:"1700000000",user:JSON.stringify({id:1})})+"&x=changed";
 assert.equal(validateTelegramWebAppInitData(raw,TOKEN,{now:NOW}).reason,"signature");
});
test("rejects missing hash",()=>{
 const raw="auth_date=1700000000&user=%7B%22id%22%3A1%7D";
 assert.equal(validateTelegramWebAppInitData(raw,TOKEN,{now:NOW}).reason,"hash");
});
test("rejects expired auth_date",()=>{
 const raw=signIndependently(TOKEN,{auth_date:"1600000000",user:JSON.stringify({id:1})});
 assert.equal(validateTelegramWebAppInitData(raw,TOKEN,{now:NOW}).reason,"expired");
});
test("rejects future auth_date beyond clock tolerance",()=>{
 const raw=signIndependently(TOKEN,{auth_date:"1700001000",user:JSON.stringify({id:1})});
 assert.equal(validateTelegramWebAppInitData(raw,TOKEN,{now:NOW}).reason,"expired");
});
test("validates the tma Authorization header through an actual HTTP request",async()=>{
 const raw=signIndependently(TOKEN,{auth_date:"1700000000",user:JSON.stringify({id:476515161})});
 const server=http.createServer((req,res)=>{
  const header=req.headers.authorization||"";
  const initData=header.replace(/^tma\s+/i,"");
  const result=validateTelegramWebAppInitData(initData,TOKEN,{now:NOW});
  res.writeHead(result.ok?200:401,{"Content-Type":"application/json"});
  res.end(JSON.stringify(result.ok?{userId:result.user.id}:{reason:result.reason}));
 });
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 try{
  const response=await fetch(`http://127.0.0.1:${server.address().port}/api/miniapp/word/test`,{headers:{Authorization:"tma "+raw}});
  const body=await response.json();assert.equal(response.status,200);assert.equal(body.userId,"476515161");
 }finally{await new Promise((resolve,reject)=>server.close(err=>err?reject(err):resolve()));}
});

test("matches Telegram's published HMAC validation example",()=>{
 const token="5768337691:AAH5YkoiEuPk8-FZa32hStHTqXiLPtAEhx8";
 const raw="query_id=AAHdF6IQAAAAAN0XohDhrOrc&user=%7B%22id%22%3A279058397%2C%22first_name%22%3A%22Vladislav%22%2C%22last_name%22%3A%22Kibenko%22%2C%22username%22%3A%22vdkfrost%22%2C%22language_code%22%3A%22ru%22%2C%22is_premium%22%3Atrue%7D&auth_date=1662771648&hash=c501b71e775f74ce10e377dea85a7ea24ecd640b223ea86dfe453e0eaed2e2b2";
 const result=validateTelegramWebAppInitData(raw,token,{now:1662771700});
 assert.equal(result.ok,true);assert.equal(result.user.id,"279058397");
});
test("extracts raw initData from Telegram Authorization header",()=>{
 const raw="user=%7B%22id%22%3A1%7D&hash=abc";
 assert.equal(extractTelegramWebAppInitData("tma "+raw),raw);
 assert.equal(extractTelegramWebAppInitData(raw),raw);
});
