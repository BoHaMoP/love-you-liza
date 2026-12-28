"use strict";
const crypto=require("crypto");
function extractTelegramWebAppInitData(authorization){
 return typeof authorization==="string"?authorization.replace(/^tma\\s+/i,""): "";
}
function validateTelegramWebAppInitData(initData,botToken,options={}){
 if(typeof initData!=="string"||!initData||typeof botToken!=="string"||!botToken)return{ok:false,reason:"missing"};
 let params;try{params=new URLSearchParams(initData);}catch{return{ok:false,reason:"malformed"};}
 const hash=params.get("hash");if(!hash||!/^[a-f0-9]{64}$/i.test(hash))return{ok:false,reason:"hash"};
 const entries=[...params.entries()].filter(([k])=>k!=="hash").sort(([a],[b])=>a.localeCompare(b));
 const check=entries.map(([k,v])=>`${k}=${v}`).join("\n");
 const secret=crypto.createHmac("sha256","WebAppData").update(botToken).digest();
 const expected=crypto.createHmac("sha256",secret).update(check).digest(),actual=Buffer.from(hash,"hex");
 if(actual.length!==expected.length||!crypto.timingSafeEqual(actual,expected))return{ok:false,reason:"signature"};
 const authDate=Number(params.get("auth_date")),now=options.now??Math.floor(Date.now()/1000),maxAge=options.maxAgeSeconds??86400;
 if(!Number.isFinite(authDate)||authDate>now+60||now-authDate>maxAge)return{ok:false,reason:"expired"};
 let user;try{user=JSON.parse(params.get("user")||"null");}catch{return{ok:false,reason:"user"};}
 if(!user||!Number.isSafeInteger(Number(user.id)))return{ok:false,reason:"user"};
 return{ok:true,user:{...user,id:String(user.id)},authDate};
}
module.exports={validateTelegramWebAppInitData,extractTelegramWebAppInitData};
