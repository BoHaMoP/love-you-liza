"use strict";
const test=require("node:test"); const assert=require("node:assert/strict");
const g=require("../lib/couple-games");
test("six games are available",()=>assert.equal(Object.keys(g.CATALOG).length,6));
test("invites are restricted to two players and choices reveal only after both choose",()=>{
 const s=g.createState(), a="1",b="2",token="abcdef123456";
 assert.equal(g.createInvite(s,token,"rps",a,b).created,true);
 assert.equal(g.resolveInvite(s,token,b,"accept").ok,true);
 assert.equal(g.choose(s,token,a,0).finished,false);
 const done=g.choose(s,token,b,1); assert.equal(done.finished,true);
 assert.equal(s.pendingByUser.size,0);
});
test("only invited player can accept and initiator can cancel",()=>{
 const s=g.createState(),a="1",b="2",t="abcdef123456"; g.createInvite(s,t,"coin",a,b);
 assert.equal(g.resolveInvite(s,t,a,"accept").reason,"not_recipient");
 assert.equal(g.cancel(s,t,a).ok,true);
});
