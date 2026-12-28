"use strict";

const CATALOG = {
  rps: { title:"✊ Камень, ножницы, бумага", prompt:"Выберите свой ход. Победитель определяется по классическим правилам.", options:["✊ Камень","✌️ Ножницы","✋ Бумага"], kind:"rps" },
  coin: { title:"🪙 Орёл или решка", prompt:"Каждый тайно выберите, какая сторона выпадет. Монетка решит!", options:["🦅 Орёл","🌙 Решка"], kind:"coin" },
  choice: { title:"💞 Что выберешь?", prompt:"Какой совместный вечер вы выберете?", options:["🏕️ Ночь под звёздами","🎬 Домашний кино-марафон"], kind:"match", question:"Ваш идеальный вечер:" },
  know: { title:"🧠 Насколько хорошо ты меня знаешь?", prompt:"Угадайте, что выбрал бы Кирилл/Лиза в этой ситуации:", options:["🌊 Море и пляж","🏔️ Горы и поход"], kind:"match", question:"Идеальный отпуск — это:" },
  quiz: { title:"⚡ Любовный блиц", prompt:"Ответьте на вопрос одновременно. Посмотрим, совпадут ли ответы!", options:["❤️ Объятия","😘 Поцелуи"], kind:"match", question:"Что лучше поднимает настроение после тяжёлого дня?" },
  word: { title:"🔎 Угадай слово", prompt:"Выберите, что скрывается за загадкой: «Его дарят без повода, а иногда оно говорит больше тысячи слов»", options:["💐 Цветы","💌 Письмо","🍫 Шоколад"], kind:"match", question:"Загадка:" }
};

function createState(){ return { games:new Map(), pendingByUser:new Map() }; }
function createInvite(state, token, type, initiatorId, recipientId) {
  if (!CATALOG[type] || state.pendingByUser.has(initiatorId) || state.pendingByUser.has(recipientId)) return {created:false};
  const game={token,type,initiatorId,recipientId,status:"pending",choices:{},messages:{}};
  state.games.set(token,game); state.pendingByUser.set(initiatorId,token); state.pendingByUser.set(recipientId,token);
  return {created:true,game};
}
function release(state,game){ state.pendingByUser.delete(game.initiatorId); state.pendingByUser.delete(game.recipientId); }
function resolveInvite(state,token,actorId,decision){
  const g=state.games.get(token); if(!g||g.status!=="pending") return {ok:false};
  if(actorId!==g.recipientId) return {ok:false,reason:"not_recipient"};
  g.status=decision==="accept"?"active":"declined"; if(decision!=="accept") release(state,g);
  return {ok:true,game:g};
}
function choose(state,token,actorId,index){
  const g=state.games.get(token); if(!g||g.status!=="active") return {ok:false};
  if(actorId!==g.initiatorId&&actorId!==g.recipientId) return {ok:false};
  const options=CATALOG[g.type].options; if(!Number.isInteger(index)||index<0||index>=options.length||g.choices[actorId]!==undefined) return {ok:false};
  g.choices[actorId]=index;
  if(g.choices[g.initiatorId]!==undefined&&g.choices[g.recipientId]!==undefined){ g.status="finished"; release(state,g); }
  return {ok:true,game:g,finished:g.status==="finished"};
}
function cancel(state,token,actorId){
 const g=state.games.get(token); if(!g||g.status!=="pending"||g.initiatorId!==actorId)return {ok:false};
 g.status="cancelled"; release(state,g); return {ok:true,game:g};
}
function outcome(g){
 const c=CATALOG[g.type], a=g.choices[g.initiatorId], b=g.choices[g.recipientId];
 if(g.type==="rps"){ if(a===b)return "🤝 Ничья!"; const wins={0:1,1:2,2:0}; return wins[a]===b?"🏆 Победил инициатор!":"🏆 Победил второй игрок!"; }
 if(g.type==="coin"){ const flip=Math.floor(Math.random()*2); return `🪙 Выпало: ${c.options[flip]}\n${a===flip&&b===flip?"🎉 Оба угадали!":a===flip?"🏆 Угадал инициатор!":b===flip?"🏆 Угадал второй игрок!":"😄 На этот раз никто не угадал."}`; }
 return a===b?"💞 Совпадение! Вы на одной волне ❤️":"😄 У вас разные ответы — зато есть о чём поговорить!";
}
module.exports={CATALOG,createState,createInvite,resolveInvite,choose,cancel,outcome};
