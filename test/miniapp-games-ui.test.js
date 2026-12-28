"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const hub=fs.readFileSync(path.join(__dirname,"../public/games/hub.js"),"utf8");
const server=fs.readFileSync(path.join(__dirname,"../server.js"),"utf8");
test("Mini App defines the async game creation handler used by every launch button",()=>{assert.match(hub,/async function create\(path,done,primary=false,body=\{\}\)/);assert.match(hub,/await api\(path,body\)/);});
test("difficulty buttons submit the selected level and launch only after token response",()=>{assert.match(hub,/b\.onclick=\(\)=>create\(endpoint,d=>launch\(d\),false,\{difficulty:level\}\)/);assert.match(hub,/Выбери сложность ШИ/);});
test("AI mode is selected before difficulty controls are displayed",()=>{assert.match(hub,/add\("🤖 Играть с ШИ",\(\)=>\{picker\.classList\.toggle\("hidden"\);\}\)/);});
test("all games are listed once in the API catalog",()=>{assert.match(server,/filter\(\(\[id\]\)=>!\["rps","coin","vibe"\]\.includes\(id\)\)/);});
test("active game can be continued or explicitly abandoned",()=>{assert.match(hub,/Продолжить: /);assert.match(hub,/Завершить текущую игру/);assert.match(server,/api\/miniapp\/active\/abandon/);});
\ntest("coin round review emphasizes the correct answer and reports the final score and winner",()=>{assert.match(hub,/className="correct-answer"/);assert.match(hub,/value\.textContent=item\.options\[item\.answer\]/);assert.match(hub,/className="final-score"/);assert.match(hub,/Ты: /);assert.match(hub,/Победитель: ты!/);assert.match(hub,/Победитель: /);assert.match(hub,/Ничья!/);});\n