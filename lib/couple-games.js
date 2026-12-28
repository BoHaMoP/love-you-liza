"use strict";
const CATALOG={
 rps:{title:"✊ Камень, ножницы, бумага",prompt:"Выберите ход тайно.",options:["✊ Камень","✌️ Ножницы","✋ Бумага"]},
 coin:{title:"🪙 Орёл или решка",prompt:"Угадайте, какая сторона выпадет.",options:["🦅 Орёл","🌙 Решка"]},
 vibe:{title:"💞 На одной волне?",prompt:"Ответьте независимо друг от друга и проверьте, насколько совпадают ваши вкусы."},
 word:{title:"🔎 Угадай слово",prompt:"Пять загадок, подсказки и общий счёт."}
};
const VIBE_QUESTIONS=[
 ["Идеальный вечер — это:",["🏕️ Ночь под звёздами","🎬 Домашний кино-марафон"]],
 ["Идеальный отпуск — это:",["🌊 Море и пляж","🏔️ Горы и поход"]],
 ["После тяжёлого дня лучше всего:",["❤️ Объятия","😘 Поцелуи"]],
 ["Свидание мечты:",["🍽️ Ужин в уютном месте","🌃 Ночная прогулка вдвоём"]],
 ["Выходной вместе — это:",["🛋️ Остаться дома","🚗 Спонтанно куда-нибудь поехать"]],
 ["Подарок без повода:",["💐 Цветы","✍️ Личное письмо"]],
 ["Романтическое путешествие:",["🏙️ Новый красивый город","🏝️ Тихий отдых у воды"]],
 ["Вечер вдвоём:",["🎲 Настольные игры","🍿 Фильм и вкусняшки"]],
 ["Что важнее в планах?",["🗓️ Всё заранее организовать","✨ Решить спонтанно"]]
].map(([question,options])=>({question,options}));
const WORD_RIDDLES=[
 ["Его дарят без повода, а иногда оно говорит больше тысячи слов.",["💐 Цветы","💌 Письмо","🍫 Шоколад","🧸 Игрушка"],1,"Это можно перечитать спустя годы.","Письмо — в нём остаются слова и чувства."],
 ["У него нет голоса, но он может сказать «я рядом» без слов.",["🧣 Шарф","🤗 Объятие","📷 Фотография","🌹 Цветок"],1,"Для этого нужны двое и близость.","Объятие иногда говорит больше слов."],
 ["Чем больше делишься этим, тем больше его становится.",["🍰 Торт","❤️ Любовь","🎁 Подарки","⏰ Время"],1,"Это чувство, а не предмет.","Любовь становится сильнее, когда ею делятся."],
 ["Оно хранит мгновение, даже когда оно давно прошло.",["📅 Календарь","📸 Фотография","🎵 Песня","🕯️ Свеча"],1,"Его часто делают камерой.","Фотография сохраняет воспоминание."],
 ["Его нельзя купить, но его часто не хватает занятым людям.",["💎 Украшение","🕰️ Время","🌷 Букет","🍬 Сладость"],1,"Его можно провести вместе.","Время — ценный ресурс, особенно проведённый вместе."],
 ["Оно появляется между двумя людьми и крепнет от доверия.",["🌈 Радуга","🤝 Отношения","🏠 Дом","🧩 Загадка"],1,"Это то, что вы строите вдвоём.","Отношения держатся на доверии и заботе."],
 ["Его ждут вечером, а утром вспоминают с улыбкой.",["🌙 Сон","💬 Сообщение","☀️ Рассвет","🍵 Чай"],1,"Оно приходит на телефон.","Сообщение от любимого человека может порадовать."],
 ["Чем чаще его создаёшь вместе, тем больше общих историй.",["🧳 Воспоминания","🧱 Стена","📦 Коробка","🪴 Растение"],0,"Это остаётся в памяти.","Совместные воспоминания делают пару ближе."],
 ["Его не видно, но без него отношениям трудно выдержать расстояние.",["🌬️ Ветер","🔐 Доверие","🌧️ Дождь","🪄 Волшебство"],1,"Это уверенность друг в друге.","Доверие помогает быть рядом на расстоянии."],
 ["Оно может начаться с маленького поступка и согреть на весь день.",["🔥 Костёр","😊 Забота","☕ Кофе","🎈 Праздник"],1,"Это внимание к другому человеку.","Забота проявляется в небольших поступках."],
 ["Что помогает не потерять связь, даже если вы далеко друг от друга?",["📱 Сообщение","🧳 Чемодан","🕰️ Будильник","☂️ Зонт"],0,"Это можно отправить за секунду.","Сообщение помогает оставаться рядом на расстоянии."],
 ["Его открывают, когда хотят сохранить маленькую историю на память.",["📦 Коробка","📖 Альбом","🪞 Зеркало","🧤 Перчатка"],1,"В нём собирают фотографии.","Фотоальбом хранит общие воспоминания."],
 ["Оно согревает даже зимой, если его дарят от души.",["🧣 Шарф","☕ Чай","🤗 Объятие","🧦 Носки"],2,"Для него не нужны вещи.","Тёплое объятие создаёт чувство близости."],
 ["Что становится особенным, когда его планируют вдвоём?",["🧾 Список дел","🗺️ Путешествие","🧹 Уборка","⏰ Расписание"],1,"Это может стать общим приключением.","Совместное путешествие превращается в общую историю."],
 ["Его можно услышать, даже когда вокруг полная тишина.",["🎧 Музыка","💓 Сердцебиение","📻 Радио","🔔 Звонок"],1,"Оно напоминает о волнении и чувствах.","Сердцебиение часто ассоциируется с влюблённостью."],
 ["Что помогает помириться после небольшой ссоры?",["🧊 Молчание","💬 Разговор","🚪 Уход","📱 Лента новостей"],1,"Важно спокойно выслушать друг друга.","Искренний разговор помогает понять чувства партнёра."],
 ["Его ждут с нетерпением, когда любимый человек в дороге.",["🧳 Багаж","🚉 Возвращение","🎫 Билет","🌧️ Дождь"],1,"Это момент встречи.","Возвращение любимого человека — долгожданное событие."],
 ["Что можно подарить, не потратив ни гривны?",["💎 Кольцо","⏳ Время","🌹 Букет","🍰 Торт"],1,"Это самое ценное внимание.","Время и внимание — важный подарок."],
 ["Что остаётся после самого душевного вечера?",["🧹 Посуда","💭 Воспоминания","🧾 Чек","🕯️ Воск"],1,"Это можно потом вспоминать с улыбкой.","Тёплые воспоминания остаются надолго."],
 ["Что делает обычный день немного праздничным?",["📅 Дата","❤️ Маленький сюрприз","🧮 Расчёт","🧥 Пальто"],1,"Не обязательно ждать особого повода.","Небольшое внимание может превратить день в праздник."],
 ["Его можно перечитывать, когда скучаешь по человеку.",["💌 Письмо","📰 Газета","📋 Инструкция","🧾 Квитанция"],0,"В нём живут личные слова.","Письмо сохраняет чувства и мысли."],
 ["Что помогает двум людям двигаться в одном направлении?",["🧭 Компас","🤝 Общая цель","🚲 Велосипед","🛣️ Дорога"],1,"Это то, к чему стремятся вместе.","Общая цель объединяет пару."],
 ["Что лучше всего показывает, что тебя внимательно слушают?",["👀 Взгляд","📺 Телевизор","🎮 Игра","🔕 Тишина"],0,"Это можно заметить по человеку.","Внимательный взгляд показывает участие."],
 ["Что можно разделить пополам, и от этого станет только приятнее?",["🍕 Пиццу","❤️ Радость","🧊 Лёд","📦 Коробку"],1,"Чувство становится сильнее, когда им делятся.","Разделённая радость приносит больше счастья."],
 ["Что помогает сохранить доверие?",["🤫 Секреты","🗣️ Честность","🎭 Маска","🧩 Тайна"],1,"Это противоположность обману.","Честность укрепляет доверие."],
 ["Что чаще всего хочется сделать при долгожданной встрече?",["🤗 Обнять","🧹 Убраться","📊 Посчитать","🛒 Купить"],0,"Это тёплый жест без слов.","Объятие помогает выразить радость встречи."],
 ["Что может стать вашим маленьким семейным ритуалом?",["☕ Утренний кофе вместе","📦 Доставка","🧾 Оплата счетов","🧼 Стирка"],0,"Это приятная повторяющаяся привычка.","Совместный кофе может стать особенным ритуалом."],
 ["Что помогает пережить трудный день?",["📈 График","❤️ Поддержка","🧊 Холод","🗂️ Папка"],1,"Это ощущение, что ты не один.","Поддержка близкого человека придаёт сил."],
 ["Что делает фотографию особенно ценной?",["📷 Камера","🖼️ Рамка","💞 История за кадром","🖨️ Принтер"],2,"Важен не только снимок, но и момент.","История и эмоции делают снимок дорогим."],
 ["Что лучше всего подходит для спонтанного свидания?",["✨ Неожиданная прогулка","📑 Отчёт","🧮 Таблица","🧹 Генеральная уборка"],0,"Иногда лучший план — отсутствие плана.","Спонтанная прогулка может стать прекрасным свиданием."]
].map(([riddle,options,answer,hint,explanation])=>({riddle,options,answer,hint,explanation})).map((item,index)=>({...item,image:["letter","hug","love","photo","clock","relationship","message","memories","trust","care"][index%10]}));
function createState(){return{games:new Map(),pendingByUser:new Map()};}
function initializeWordDuo(game,now=Date.now()){game.answers={[game.initiatorId]:[],[game.recipientId]:[]};game.completed={[game.initiatorId]:false,[game.recipientId]:false};game.createdAt=now;game.expiresAt=now+24*60*60*1000;}
function shuffled(items){const a=[...items];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function clearStaleSoloGame(s,userId){
 const oldToken=s.pendingByUser.get(userId);
 if(!oldToken)return;
 const oldGame=s.games.get(oldToken);
 if(oldGame?.solo&&oldGame.status==="active"){
  oldGame.status="abandoned";
  release(s,oldGame);
 }
}
function createSoloWordGame(s,token,userId,difficulty="medium"){
 clearStaleSoloGame(s,userId);
 if(s.pendingByUser.has(userId))return{created:false};
 const g={token,type:"word",initiatorId:userId,recipientId:"ai",status:"active",difficulty:["easy","medium","hard"].includes(difficulty)?difficulty:"medium",choices:{},rounds:shuffled(WORD_RIDDLES).slice(0,5),round:0,scores:{[userId]:0,ai:0},history:[],hints:{},solo:true};
 s.games.set(token,g);s.pendingByUser.set(userId,token);return{created:true,game:g};
}
function chooseSoloWord(s,t,userId,userIndex,aiIndex){
 const g=s.games.get(t);if(!g||g.type!=="word"||!g.solo||g.status!=="active"||g.initiatorId!==userId)return{ok:false};
 const r=g.rounds[g.round];if(!r||!Number.isInteger(userIndex)||userIndex<0||userIndex>=r.options.length||!Number.isInteger(aiIndex)||aiIndex<0||aiIndex>=r.options.length)return{ok:false};
 const rr={round:g.round+1,answer:r.answer,initiatorChoice:userIndex,recipientChoice:aiIndex,initiatorCorrect:userIndex===r.answer,recipientCorrect:aiIndex===r.answer,explanation:r.explanation};
 if(rr.initiatorCorrect)g.scores[userId]++;if(rr.recipientCorrect)g.scores.ai++;
 g.history.push(rr);g.round++;const finished=g.round===g.rounds.length;if(finished){g.status="finished";release(s,g);}return{ok:true,game:g,finished,roundFinished:true,roundResult:rr};
}
function createInvite(s,token,type,a,b){
 clearStaleSoloGame(s,a);clearStaleSoloGame(s,b);
 if(!CATALOG[type]||s.pendingByUser.has(a)||s.pendingByUser.has(b))return{created:false};
 const g={token,type,initiatorId:a,recipientId:b,status:"pending",choices:{}};
 if(type==="vibe"){g.question=VIBE_QUESTIONS[Math.floor(Math.random()*VIBE_QUESTIONS.length)];g.options=g.question.options;}
 if(type==="word"){g.rounds=shuffled(WORD_RIDDLES).slice(0,5);g.round=0;g.scores={[a]:0,[b]:0};g.history=[];initializeWordDuo(g);}
 if(type==="rps"||type==="coin")g.options=CATALOG[type].options;
 s.games.set(token,g);s.pendingByUser.set(a,token);s.pendingByUser.set(b,token);return{created:true,game:g};
}
function release(s,g){s.pendingByUser.delete(g.initiatorId);s.pendingByUser.delete(g.recipientId);}
function resolveInvite(s,t,id,d){const g=s.games.get(t);if(!g||g.status!=="pending")return{ok:false};if(id!==g.recipientId)return{ok:false,reason:"not_recipient"};g.status=d==="accept"?"active":"declined";if(d!=="accept")release(s,g);return{ok:true,game:g};}
function choose(s,t,id,index){
 const g=s.games.get(t);if(!g||g.status!=="active"||(id!==g.initiatorId&&id!==g.recipientId))return{ok:false};
 const opts=g.type==="word"?g.rounds[g.round]?.options:g.options;
 if(!opts||!Number.isInteger(index)||index<0||index>=opts.length||g.choices[id]!==undefined)return{ok:false};
 g.choices[id]=index;if(g.choices[g.initiatorId]===undefined||g.choices[g.recipientId]===undefined)return{ok:true,game:g,finished:false,roundFinished:false};
 if(g.type==="word"){
  const r=g.rounds[g.round],a=g.choices[g.initiatorId],b=g.choices[g.recipientId];
  const rr={round:g.round+1,answer:r.answer,initiatorChoice:a,recipientChoice:b,initiatorCorrect:a===r.answer,recipientCorrect:b===r.answer,explanation:r.explanation};
  if(rr.initiatorCorrect)g.scores[g.initiatorId]++;if(rr.recipientCorrect)g.scores[g.recipientId]++;
  g.history.push(rr);g.round++;g.choices={};const finished=g.round===g.rounds.length;if(finished){g.status="finished";release(s,g);}
  return{ok:true,game:g,finished,roundFinished:true,roundResult:rr};
 }
 g.status="finished";release(s,g);return{ok:true,game:g,finished:true,roundFinished:true};
}

function submitWordAnswer(s,token,userId,index,now=Date.now()){
 const g=s.games.get(token);if(!g||g.type!=="word"||g.solo||g.status!=="active")return{ok:false,reason:"inactive"};
 if(userId!==g.initiatorId&&userId!==g.recipientId)return{ok:false,reason:"not_player"};
 if(g.expiresAt&&now>g.expiresAt){g.status="expired";release(s,g);return{ok:false,reason:"expired"};}
 const answers=g.answers[userId];if(!Array.isArray(answers)||answers.length>=g.rounds.length)return{ok:false,reason:"completed"};
 const question=g.rounds[answers.length];if(!Number.isInteger(index)||index<0||index>=question.options.length)return{ok:false,reason:"invalid_choice"};
 answers.push(index);g.scores[userId]=answers.reduce((score,choice,i)=>score+(choice===g.rounds[i].answer?1:0),0);
 if(answers.length===g.rounds.length)g.completed[userId]=true;
 const finished=g.completed[g.initiatorId]&&g.completed[g.recipientId];
 if(finished){g.status="finished";g.history=g.rounds.map((q,i)=>({round:i+1,answer:q.answer,initiatorChoice:g.answers[g.initiatorId][i],recipientChoice:g.answers[g.recipientId][i],initiatorCorrect:g.answers[g.initiatorId][i]===q.answer,recipientCorrect:g.answers[g.recipientId][i]===q.answer,explanation:q.explanation}));release(s,g);}
 return{ok:true,game:g,finished,completed:g.completed[userId],answered:answers.length};
}
function getWordPlayerView(g,userId,partnerName){
 const partnerId=userId===g.initiatorId?g.recipientId:g.initiatorId,answers=g.answers?.[userId]||[];
 const finished=g.status==="finished",q=finished?null:g.rounds[answers.length];
 const view={status:g.status,mode:"duo",title:"🔎 Угадай слово",opponentName:partnerName,round:Math.min(answers.length+1,g.rounds.length),totalRounds:g.rounds.length,answered:answers.length,completed:!!g.completed?.[userId],partnerCompleted:!!g.completed?.[partnerId],question:q?.riddle||null,image:q?.image||null,options:q?.options||[],myChoice:null,scores:{me:g.scores[userId]||0,partner:finished?(g.scores[partnerId]||0):"—"}};
 if(finished)view.history=g.rounds.map((item,i)=>({round:i+1,riddle:item.riddle,image:item.image,options:item.options,myChoice:g.answers[userId][i],partnerChoice:g.answers[partnerId][i],answer:item.answer,myCorrect:g.answers[userId][i]===item.answer,partnerCorrect:g.answers[partnerId][i]===item.answer,explanation:item.explanation}));
 return view;
}
function cancel(s,t,id){const g=s.games.get(t);if(!g||g.status!=="pending"||g.initiatorId!==id)return{ok:false};g.status="cancelled";release(s,g);return{ok:true,game:g};}
function outcome(g){const a=g.choices[g.initiatorId],b=g.choices[g.recipientId];if(g.type==="rps"){if(a===b)return"🤝 Ничья!";return({0:1,1:2,2:0})[a]===b?"🏆 Победил инициатор!":"🏆 Победил второй игрок!";}if(g.type==="coin"){const flip=Math.floor(Math.random()*2);return`🪙 Выпало: ${g.options[flip]}\n${a===flip&&b===flip?"🎉 Оба угадали!":a===flip?"🏆 Угадал инициатор!":b===flip?"🏆 Угадал второй игрок!":"😄 Никто не угадал."}`;}return a===b?"💞 Совпадение! Вы на одной волне ❤️":"😄 Разные ответы — есть о чём поговорить!";}
function getWordHint(g){return g.rounds[g.round]?.hint||"Подсказка уже недоступна.";}
function formatWordRound(g,r,n1,n2){
 return `🔎 Раунд ${r.round}/5 завершён!\n\nОба ответа сохранены. Правильные ответы откроются после пятого раунда.\n\nТекущий счёт: ${g.scores[g.initiatorId]} — ${g.scores[g.recipientId]}\n\nГотовьтесь к следующей загадке ❤️`;
}
function formatWordFinalSummary(g,n1,n2){
 const lines=g.history.map((r,i)=>{const q=g.rounds[i];return `Раунд ${i+1}: ${q.riddle}\n${n1}: ${q.options[r.initiatorChoice]}\n${n2}: ${q.options[r.recipientChoice]}\n✅ Правильный ответ: ${q.options[q.answer]}\n${q.explanation}`;});
 const a=g.scores[g.initiatorId],b=g.scores[g.recipientId];
 const winner=a===b?"🤝 Ничья!":a>b?`🏆 Победил ${n1}!`:`🏆 Победила ${n2}!`;
 return `🏁 Игра «Угадай слово» завершена!\n\nИтоговый счёт: ${n1} — ${a} | ${n2} — ${b}\n${winner}\n\n📖 Все ответы:\n\n${lines.join("\n\n────────────\n\n")}\n\nСпасибо за игру ❤️`;
}
module.exports={CATALOG,VIBE_QUESTIONS,WORD_RIDDLES,createState,createInvite,createSoloWordGame,chooseSoloWord,resolveInvite,choose,cancel,outcome,getWordHint,formatWordRound,formatWordFinalSummary,submitWordAnswer,getWordPlayerView};
