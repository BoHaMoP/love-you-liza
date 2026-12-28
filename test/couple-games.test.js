"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),g=require("../lib/couple-games");
test("four distinct games are available",()=>assert.deepEqual(Object.keys(g.CATALOG),["rps","coin","vibe","word"]));
test("two-player choices stay private and release players",()=>{const s=g.createState(),a="1",b="2",t="abcdef123456";g.createInvite(s,t,"rps",a,b);g.resolveInvite(s,t,b,"accept");assert.equal(g.choose(s,t,a,0).finished,false);assert.equal(g.choose(s,t,b,1).finished,true);assert.equal(s.pendingByUser.size,0);});
test("only invited player can accept and initiator can cancel",()=>{const s=g.createState();g.createInvite(s,"abcdef123456","coin","1","2");assert.equal(g.resolveInvite(s,"abcdef123456","1","accept").reason,"not_recipient");assert.equal(g.cancel(s,"abcdef123456","1").ok,true);});
test("vibe combines both former games into one random question game",()=>{const s=g.createState(),g1=g.createInvite(s,"abcdef123456","vibe","1","2").game;assert.ok(g.VIBE_QUESTIONS.includes(g1.question));assert.equal(g1.options.length,2);});
test("word game has five scored rounds and releases both players",()=>{const s=g.createState(),a="1",b="2",t="abcdef123456",game=g.createInvite(s,t,"word",a,b).game;g.resolveInvite(s,t,b,"accept");for(let i=0;i<5;i++){const answer=game.rounds[i].answer;g.choose(s,t,a,answer);const result=g.choose(s,t,b,answer);assert.equal(result.roundFinished,true);assert.equal(result.roundResult.initiatorCorrect,true);}assert.equal(game.status,"finished");assert.equal(game.scores[a],5);assert.equal(s.pendingByUser.size,0);});
test("word hint does not expose the answer",()=>{const game=g.createInvite(g.createState(),"abcdef123456","word","1","2").game;assert.notEqual(g.getWordHint(game),game.rounds[0].options[game.rounds[0].answer]);});

test("word round feedback hides answers until final summary",()=>{
 const s=g.createState(),a="1",b="2",t="abcdef123456",game=g.createInvite(s,t,"word",a,b).game;
 g.resolveInvite(s,t,b,"accept");
 const answer=game.rounds[0].answer;
 g.choose(s,t,a,(answer+1)%4);const result=g.choose(s,t,b,(answer+2)%4);
 const interim=g.formatWordRound(game,result.roundResult,"A","B");
 assert.match(interim,/после пятого раунда/);
 assert.doesNotMatch(interim,/Правильный ответ:/);
});
test("final word summary reveals all five correct answers",()=>{
 const s=g.createState(),a="1",b="2",t="abcdef123456",game=g.createInvite(s,t,"word",a,b).game;
 g.resolveInvite(s,t,b,"accept");
 for(let i=0;i<5;i++){g.choose(s,t,a,0);g.choose(s,t,b,0);}
 const summary=g.formatWordFinalSummary(game,"A","B");
 assert.match(summary,/Все ответы/);
 assert.equal((summary.match(/Правильный ответ:/g)||[]).length,5);
});
test("every word riddle has its own illustration name",()=>assert.ok(g.WORD_RIDDLES.every(item=>typeof item.image==="string"&&item.image.length>0)));

test("solo word game creates an AI opponent and scores both players",()=>{const s=g.createState(),t="solo12345678",game=g.createSoloWordGame(s,t,"1").game;assert.equal(game.solo,true);const r=g.chooseSoloWord(s,t,"1",game.rounds[0].answer,game.rounds[0].answer);assert.equal(r.roundFinished,true);assert.equal(game.scores["1"],1);assert.equal(game.scores.ai,1);});
test("solo word game releases player after five rounds",()=>{const s=g.createState(),t="solo12345678",game=g.createSoloWordGame(s,t,"1").game;for(let i=0;i<5;i++)g.chooseSoloWord(s,t,"1",game.rounds[i].answer,0);assert.equal(game.status,"finished");assert.equal(s.pendingByUser.size,0);});

test("starting a fresh solo word game releases a stale unfinished solo game",()=>{const s=g.createState(),first=g.createSoloWordGame(s,"firstsolo1234","1").game;const second=g.createSoloWordGame(s,"secondsolo12","1");assert.equal(first.status,"abandoned");assert.equal(second.created,true);assert.equal(s.pendingByUser.get("1"),"secondsolo12");});
test("inviting a player releases stale solo game for initiator",()=>{const s=g.createState(),first=g.createSoloWordGame(s,"firstsolo1234","1").game;const invite=g.createInvite(s,"invite123456","word","1","2");assert.equal(first.status,"abandoned");assert.equal(invite.created,true);});

test("word bank has at least 30 unique riddles",()=>{assert.ok(g.WORD_RIDDLES.length>=30);assert.equal(new Set(g.WORD_RIDDLES.map(x=>x.riddle)).size,g.WORD_RIDDLES.length);});
test("word players progress independently and reveal only after both finish",()=>{
 const s=g.createState(),a="1",b="2",token="independent123",game=g.createInvite(s,token,"word",a,b).game;g.resolveInvite(s,token,b,"accept");
 for(let i=0;i<5;i++){const ra=g.submitWordAnswer(s,token,a,game.rounds[i].answer);assert.equal(ra.ok,true);assert.equal(ra.completed,i===4);if(i===4)assert.equal(game.status,"active");}
 const view=g.getWordPlayerView(game,a,"B");assert.equal(view.completed,true);assert.equal(view.question,null);assert.equal(view.status,"active");
 assert.equal(g.submitWordAnswer(s,token,a,0).reason,"completed");
 for(let i=0;i<5;i++)g.submitWordAnswer(s,token,b,game.rounds[i].answer);
 assert.equal(game.status,"finished");assert.equal(game.history.length,5);assert.equal(g.getWordPlayerView(game,a,"B").history.length,5);
});
test("word duo expiry releases both players",()=>{const s=g.createState(),game=g.createInvite(s,"expiry123456","word","1","2").game;g.resolveInvite(s,game.token,"2","accept");assert.equal(g.submitWordAnswer(s,game.token,"1",0,game.expiresAt+1).reason,"expired");assert.equal(s.pendingByUser.size,0);});

test("word puzzle difficulty is stored and five selected riddles are unique",()=>{const s=g.createState(),game=g.createSoloWordGame(s,"difficulty1234","1","hard").game;assert.equal(game.difficulty,"hard");assert.equal(game.rounds.length,5);assert.equal(new Set(game.rounds.map(x=>x.riddle)).size,5);});
test("every word riddle has a valid unambiguous answer and illustration",()=>{for(const item of g.WORD_RIDDLES){assert.ok(item.options.length>=3);assert.ok(Number.isInteger(item.answer));assert.ok(item.answer>=0&&item.answer<item.options.length);assert.equal(new Set(item.options).size,item.options.length);assert.ok(item.image);assert.ok(item.explanation);}});
