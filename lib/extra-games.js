"use strict";
const CATALOG = Object.freeze({
 rps:{title:"✊ Камень, ножницы, бумага",description:"Дуэль на три жеста.",prompt:"Выбери свой ход.",rounds:[{question:"Камень, ножницы или бумага — твой ход!",options:["✊ Камень","✌️ Ножницы","✋ Бумага"],answer:Math.floor(Math.random()*3),explanation:"В этой дуэли важен твой выбор."},{question:"Ещё один раунд! Как сыграешь?",options:["✊ Камень","✌️ Ножницы","✋ Бумага"],answer:Math.floor(Math.random()*3),explanation:"Каждый жест побеждает один и проигрывает другому."},{question:"Финальный бросок!",options:["✊ Камень","✌️ Ножницы","✋ Бумага"],answer:Math.floor(Math.random()*3),explanation:"Камень бьёт ножницы, ножницы режут бумагу, бумага накрывает камень."},{question:"Раунд 4 — не угадаешь!",options:["✊ Камень","✌️ Ножницы","✋ Бумага"],answer:Math.floor(Math.random()*3),explanation:"Это игра на удачу и чтение соперника."},{question:"Последний ход!",options:["✊ Камень","✌️ Ножницы","✋ Бумага"],answer:Math.floor(Math.random()*3),explanation:"Партия завершена."}]},
 coin:{title:"🪙 Орёл или решка",description:"Пять бросков монеты.",prompt:"Угадай сторону монеты.",rounds:Array.from({length:5},(_,i)=>({question:"Бросок монеты №"+(i+1)+". Что выпадет?",options:["🦅 Орёл","🌙 Решка"],answer:Math.floor(Math.random()*2),explanation:"Монета честная: результат случаен."}))},
 vibe:{title:"💞 На одной волне?",description:"Пять вопросов о вкусах и привычках.",prompt:"Выбери, что тебе ближе.",rounds:[{question:"Идеальный вечер?",options:["🏕️ Ночь под звёздами","🎬 Домашний кино-марафон"],answer:0,explanation:"У каждого свой идеальный вечер."},{question:"Отпуск мечты?",options:["🌊 Море и пляж","🏔️ Горы и поход"],answer:1,explanation:"Главное — отдыхать так, как нравится."},{question:"Свидание?",options:["🍽️ Ужин","🌃 Ночная прогулка"],answer:0,explanation:"Важны внимание и атмосфера."},{question:"Выходной?",options:["🛋️ Дома","🚗 Спонтанно уехать"],answer:1,explanation:"Небольшое приключение может запомниться."},{question:"Подарок?",options:["💐 Цветы","✍️ Личное письмо"],answer:1,explanation:"Личное письмо хранит чувства."}]},

 logic:{title:"🧠 Дуэль интеллекта",description:"Логические задачи на внимательность.",prompt:"Реши логическую задачу.",rounds:[
 {question:"У Маши было 5 яблок. Она отдала все, кроме двух. Сколько осталось?",options:["2","3","5","0"],answer:0,explanation:"Все, кроме двух — значит, две яблока и осталось."},
 {question:"Продолжи ряд: 2, 4, 8, 16, …",options:["18","24","30","32"],answer:3,explanation:"Каждое число умножается на два."},
 {question:"У квадратного стола отпилили один угол. Сколько углов стало?",options:["3","4","5","6"],answer:2,explanation:"Один угол заменился двумя новыми: стало пять."},
 {question:"Что тяжелее: килограмм железа или килограмм ваты?",options:["Железо","Вата","Одинаково","Зависит от объёма"],answer:2,explanation:"Оба весят ровно килограмм."},
 {question:"В семье 2 отца и 2 сына, но всего 3 человека. Как это возможно?",options:["Близнецы","Дед, отец и сын","Ошибка","Два брата и отец"],answer:1,explanation:"Это три поколения: дедушка, его сын и внук."}]},
 truth:{title:"🎯 Правда или вымысел",description:"Отличи факт от выдумки.",prompt:"Как думаешь, это правда или вымысел?",rounds:[
 {question:"У осьминога три сердца.",options:["Правда","Вымысел"],answer:0,explanation:"У осьминога действительно три сердца."},
 {question:"Молния никогда не бьёт в одно место дважды.",options:["Правда","Вымысел"],answer:1,explanation:"Молния может многократно попадать в одно место."},
 {question:"Банан — ягода с ботанической точки зрения.",options:["Правда","Вымысел"],answer:0,explanation:"Ботанически банан относится к ягодам."},
 {question:"Золото можно растворить в обычной воде.",options:["Правда","Вымысел"],answer:1,explanation:"Вода сама по себе золото не растворяет."},
 {question:"У акул скелет состоит преимущественно из хряща.",options:["Правда","Вымысел"],answer:0,explanation:"У акул хрящевой, а не костный скелет."}]},
 code:{title:"🔐 Взломай код",description:"Найди правильную комбинацию по подсказкам.",prompt:"Выбери код, который подходит под все условия.",rounds:[
 {question:"Код состоит из трёх цифр. Первая — 4, вторая вдвое меньше первой, третья на 1 больше второй.",options:["423","421","432","243"],answer:0,explanation:"4, 2 и 3 удовлетворяют всем условиям."},
 {question:"Код: сумма цифр равна 9, первая цифра 2, последняя на 1 больше первой.",options:["234","243","252","261"],answer:1,explanation:"2 + 4 + 3 = 9, последняя цифра на 1 больше первой."},
 {question:"Число двузначное, цифры одинаковые, сумма цифр равна 12.",options:["44","55","66","77"],answer:2,explanation:"6 + 6 = 12."},
 {question:"Код больше 50, меньше 60 и делится на 3.",options:["52","54","56","58"],answer:1,explanation:"54 делится на 3 и находится между 50 и 60."},
 {question:"Четырёхзначный код: первая цифра 1, вторая 0, третья 2, сумма цифр 8.",options:["1025","1205","2015","1106"],answer:0,explanation:"1 + 0 + 2 + 5 = 8."}]},
 association:{title:"🧩 Ассоциации",description:"Угадай слово по трём подсказкам.",prompt:"Какое слово объединяет подсказки?",rounds:[
 {question:"Подсказки: страницы, закладка, библиотека.",options:["Книга","Картина","Телефон","Чемодан"],answer:0,explanation:"Все подсказки связаны с книгой."},
 {question:"Подсказки: волны, песок, отпуск.",options:["Лес","Море","Город","Горы"],answer:1,explanation:"Волны, песок и отпуск часто ассоциируются с морем."},
 {question:"Подсказки: стрелки, циферблат, минута.",options:["Компас","Термометр","Часы","Календарь"],answer:2,explanation:"Это части и функции часов."},
 {question:"Подсказки: сцена, актёр, зрители.",options:["Театр","Магазин","Стадион","Школа"],answer:0,explanation:"Все три слова связаны с театром."},
 {question:"Подсказки: пароль, экран, приложение.",options:["Ключ","Смартфон","Книга","Чашка"],answer:1,explanation:"Это элементы использования смартфона."}]},
 character:{title:"🎭 Угадай персонажа",description:"Узнай героя по короткому описанию.",prompt:"Кто этот персонаж?",rounds:[
 {question:"Живёт в Готэме, носит плащ и борется с преступностью.",options:["Супермен","Бэтмен","Человек-паук","Железный человек"],answer:1,explanation:"Это Бэтмен — защитник Готэма."},
 {question:"Мальчик-волшебник со шрамом в форме молнии.",options:["Гарри Поттер","Перси Джексон","Питер Пэн","Фродо"],answer:0,explanation:"Это Гарри Поттер."},
 {question:"Жёлтая губка, живущая в ананасе под водой.",options:["Патрик","Сквидвард","Губка Боб","Гарфилд"],answer:2,explanation:"Это Губка Боб Квадратные Штаны."},
 {question:"Девочка из сказки, потерявшая хрустальную туфельку.",options:["Белоснежка","Золушка","Рапунцель","Ариэль"],answer:1,explanation:"Это Золушка."},
 {question:"Шерстяной детектив из сказок, который очень любит морковку.",options:["Кролик","Винни-Пух","Шрек","Пиноккио"],answer:0,explanation:"Подсказки ведут к кролику."}]}
});
function createState(){return{games:new Map(),pendingByUser:new Map()};}
function shuffled(a){const b=[...a];for(let i=b.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[b[i],b[j]]=[b[j],b[i]];}return b;}
function create(state,token,type,userId,mode="solo",partnerId="ai",difficulty="medium"){
 const def=CATALOG[type];if(!def||state.pendingByUser.has(userId)||(mode==="duo"&&state.pendingByUser.has(partnerId)))return{ok:false};
 const rounds=shuffled(def.rounds).slice(0,5).map(q=>(type==="coin"||type==="rps")?{...q,answer:Math.floor(Math.random()*q.options.length)}:{...q}),g={token,type,mode,status:mode==="duo"?"pending":"active",initiatorId:userId,recipientId:partnerId,difficulty,rounds,answers:{[userId]:[],[partnerId]:[]},createdAt:Date.now(),expiresAt:Date.now()+24*3600000};
 state.games.set(token,g);state.pendingByUser.set(userId,token);if(mode==="duo")state.pendingByUser.set(partnerId,token);return{ok:true,game:g};
}
function roundScores(g,i){
 const a=g.answers[g.initiatorId]?.[i],b=g.answers[g.recipientId]?.[i],q=g.rounds[i];
 if(a===undefined||b===undefined)return{initiator:0,recipient:0,result:"Ожидаем ответы обоих игроков."};
 if(g.type==="rps"){
  if(a===b)return{initiator:0,recipient:0,result:"Ничья в раунде."};
  const win=(a===0&&b===1)||(a===1&&b===2)||(a===2&&b===0);
  return win?{initiator:1,recipient:0,result:"Победил "+(g.initiatorId==="ai"?"ШИ":"первый игрок")+"."}:{initiator:0,recipient:1,result:"Победил "+(g.recipientId==="ai"?"ШИ":"второй игрок")+"."};
 }
 if(g.type==="vibe")return a===b?{initiator:1,recipient:1,result:"Вы на одной волне! ❤️"}:{initiator:0,recipient:0,result:"В этот раз мнения разошлись."};
 return{initiator:a===q.answer?1:0,recipient:b===q.answer?1:0,result:null};
}
function scoreFor(g,userId){
 let score=0;for(let i=0;i<g.rounds.length;i++){const r=roundScores(g,i);score+=userId===g.initiatorId?r.initiator:r.recipient;}return score;
}
function view(g,userId){
 const partnerId=userId===g.initiatorId?g.recipientId:g.initiatorId,answers=g.answers[userId]||[],done=answers.length===g.rounds.length,finished=g.status==="finished";
 const v={status:g.status,mode:g.mode,type:g.type,title:CATALOG[g.type].title,prompt:CATALOG[g.type].prompt,round:Math.min(answers.length+1,5),totalRounds:5,answered:answers.length,completed:done,partnerCompleted:g.mode==="solo"||((g.answers[partnerId]||[]).length===5),question:done?null:g.rounds[answers.length].question,options:done?[]:g.rounds[answers.length].options,scores:{me:scoreFor(g,userId),partner:finished?scoreFor(g,partnerId):"—"}};
 if(finished)v.history=g.rounds.map((q,i)=>{const a=g.answers[g.initiatorId][i],b=g.answers[g.recipientId][i],r=roundScores(g,i);return{round:i+1,question:q.question,options:q.options,myChoice:g.answers[userId][i],partnerChoice:g.answers[partnerId][i],answer:q.answer,myCorrect:g.type==="rps"||g.type==="vibe"?null:g.answers[userId][i]===q.answer,partnerCorrect:g.type==="rps"||g.type==="vibe"?null:g.answers[partnerId][i]===q.answer,result:r.result,explanation:q.explanation};});
 return v;
}
function answer(state,token,userId,index,aiIndex,expectedRound){
 const g=state.games.get(token);if(!g||g.status!=="active"||![g.initiatorId,g.recipientId].includes(userId))return{ok:false};
 const arr=g.answers[userId];if(arr.length>=5||expectedRound!==undefined&&expectedRound!==arr.length)return{ok:false};const q=g.rounds[arr.length];if(!Number.isInteger(index)||index<0||index>=q.options.length)return{ok:false};
 if(g.mode==="solo"){if(!Number.isInteger(aiIndex)||aiIndex<0||aiIndex>=q.options.length)return{ok:false};g.answers[g.initiatorId].push(index);g.answers.ai.push(aiIndex);}
 else g.answers[userId].push(index);
 const finished=(g.answers[g.initiatorId]||[]).length===5&&(g.answers[g.recipientId]||[]).length===5;
 if(finished){g.status="finished";state.pendingByUser.delete(g.initiatorId);state.pendingByUser.delete(g.recipientId);}
 return{ok:true,finished,view:view(g,userId)};
}
function release(state,g){state.pendingByUser.delete(g.initiatorId);state.pendingByUser.delete(g.recipientId);}
module.exports={CATALOG,createState,create,view,answer,release};
