const express = require("express");
const { Telegraf, Markup } = require("telegraf");
const cron = require("node-cron");
const crypto = require("crypto");
const {
  getUserProfile,
  isAllowedPrivateUser,
  getDailyRecipients,
  buildLetterPrompt,
  buildHoroscopePrompt,
  rememberUnique
} = require("./lib/personalization");
const {
  MAX_MESSAGE_LENGTH,
  VOICE_MAX_BYTES,
  IMAGE_MAX_BYTES,
  SECURITY_REFUSAL,
  createImageChatPayload,
  createChatPayload,
  createTranscriptionPayload,
  isRestrictedControlRequest,
  containsSensitiveMaterial,
  getVoiceRejection,
  getVoiceMimeType,
  isMessageTooLong,
  allowRequest,
  appendExchange,
  appendImageExchange
} = require("./lib/conversation");
const { buildInteractivePrompt, buildWeeklySurprisePrompt } = require("./lib/interactive");
const { readResponseWithLimit } = require("./lib/voice");
const {
  createWeeklySurpriseState,
  getWeeklyAvailability,
  startWeeklyProposal,
  resolveWeeklyProposal,
  expirePendingProposal,
  buildWeeklyResolutionMessages
} = require("./lib/weekly-surprise");
const { MAIN_MENU_ACTIONS } = require("./lib/main-menu");
const coupleGames = require("./lib/couple-games");
const extraGames = require("./lib/extra-games");
const extraGamesState = extraGames.createState();
const {
  createTicTacToeState,
  createTicTacToeInvite,
  createSoloTicTacToeGame,
  makeSoloTicTacToeMove,
  acceptTicTacToeInvite,
  declineTicTacToeInvite,
  cancelTicTacToeInvite,
  makeTicTacToeMove,
  timeoutTicTacToeTurn,
  resignTicTacToe,
  renderTicTacToeBoard
} = require("./lib/tic-tac-toe");

const { deliverDailyForRecipient } = require("./lib/daily-delivery");

const BOT_TOKEN = process.env.BOT_TOKEN;
const WEBAPP_URL = process.env.WEBAPP_URL;
const CHAT_ID = process.env.CHAT_ID;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const PORT = process.env.PORT || 3000;
const RENDER_EXTERNAL_URL = process.env.RENDER_EXTERNAL_URL;
const WEBHOOK_PATH = "/telegram/webhook";
const WEBHOOK_SECRET = crypto.createHash("sha256").update(BOT_TOKEN || "").digest("hex");
const { validateTelegramWebAppInitData, extractTelegramWebAppInitData } = require("./lib/telegram-webapp-auth");

if (!BOT_TOKEN || !WEBAPP_URL) {
  console.error("Set BOT_TOKEN and WEBAPP_URL environment variables.");
  process.exit(1);
}

const app = express();
app.use(express.json());
app.use(express.static("public"));
app.get("/health", (_req, res) => res.status(200).send("ok"));
app.get("/api/miniapp/word/:token",(req,res)=>{
 const auth=validateTelegramWebAppInitData(extractTelegramWebAppInitData(req.get("Authorization")),BOT_TOKEN);if(!auth.ok)return res.status(401).json({error:"Не удалось подтвердить Telegram."});
 const game=coupleGamesState.games.get(req.params.token),userId=String(auth.user.id);if(!game||game.type!=="word"||![game.initiatorId,game.recipientId].includes(userId))return res.status(404).json({error:"Игра не найдена или это не твоя игра."});
 if(game.status==="pending")return res.status(409).json({error:"Второй игрок ещё не принял приглашение."});
 if(game.type==="word"&&!game.solo&&game.status==="active"&&game.expiresAt&&Date.now()>game.expiresAt){game.status="expired";coupleGamesState.pendingByUser.delete(game.initiatorId);coupleGamesState.pendingByUser.delete(game.recipientId);return res.status(410).json({error:"Срок этой игры истёк. Создайте новую партию ❤️"});}
 if(game.status!=="active"&&game.status!=="finished")return res.status(410).json({error:"Эта игра уже завершена или отменена."});
 if(!game.solo)return res.json(coupleGames.getWordPlayerView(game,userId,getUserProfile(userId===game.initiatorId?game.recipientId:game.initiatorId).name));
 const question=game.status==="active"?game.rounds[game.round]:null,last=game.history.at(-1);
 const result={status:game.status,mode:"solo",opponentName:"ШИ",round:game.round+1,totalRounds:game.rounds.length,answered:game.round,completed:game.status==="finished",partnerCompleted:game.status==="finished",question:question?.riddle||null,image:question?.image||null,options:question?.options||[],myChoice:null,scores:{me:game.scores[userId],partner:game.scores.ai},lastRound:last?{round:last.round}:null};
 if(game.status==="finished")result.history=game.history.map((round,index)=>{const item=game.rounds[index];return{round:index+1,riddle:item.riddle,image:item.image,options:item.options,myChoice:round.initiatorChoice,partnerChoice:round.recipientChoice,answer:item.answer,myCorrect:round.initiatorCorrect,partnerCorrect:round.recipientCorrect,explanation:item.explanation};});
 return res.json(result);
});
app.post("/api/miniapp/word/:token/answer",async(req,res)=>{
 const auth=validateTelegramWebAppInitData(extractTelegramWebAppInitData(req.get("Authorization")),BOT_TOKEN);if(!auth.ok)return res.status(401).json({error:"Не удалось подтвердить Telegram."});
 const token=req.params.token,game=coupleGamesState.games.get(token),userId=String(auth.user.id);if(!game||game.type!=="word"||![game.initiatorId,game.recipientId].includes(userId))return res.status(404).json({error:"Игра не найдена."});
 const choice=Number(req.body?.choice),expectedRound=Number(req.body?.round);const currentRound=game.solo?game.round:(game.answers?.[userId]?.length||0);if(!Number.isInteger(choice))return res.status(400).json({error:"Выбери один из вариантов."});if(!Number.isInteger(expectedRound)||expectedRound!==currentRound)return res.status(409).json({error:"Этот раунд уже отправлен или изменился. Обновляем игру ❤️"});
 if(!game.solo){const result=coupleGames.submitWordAnswer(coupleGamesState,token,userId,choice);if(!result.ok)return res.status(409).json({error:result.reason==="completed"?"Ты уже ответил на все вопросы ❤️":"Этот ответ уже недоступен."});return res.json({ok:true,completed:result.completed,finished:result.finished,answered:result.answered});}
 if(wordAiInFlight.has(token))return res.status(409).json({error:"ШИ уже готовит ответ на этот раунд ❤️"});
 wordAiInFlight.add(token);
 try{
  const r=game.rounds[game.round];if(!r)return res.status(409).json({error:"Раунд уже завершён."});if(choice<0||choice>=r.options.length)return res.status(400).json({error:"Недопустимый вариант."});
  const difficultyPrompt=game.difficulty==="easy"?"Играй на лёгком уровне: отвечай быстро, иногда допускай ошибку.":game.difficulty==="hard"?"Играй на сложном уровне: тщательно сравни варианты и выбери наиболее точный ответ.":"Играй на среднем уровне: реши загадку самостоятельно.";const raw=await generateGeminiText("Ты участник игры в загадки. "+difficultyPrompt+" Самостоятельно реши загадку и выбери самый подходящий вариант. Не подстраивайся под игрока.\\nЗагадка: "+r.riddle+"\\nВарианты:\\n"+r.options.map((x,i)=>i+": "+x).join("\\n")+"\\nОтветь строго одной цифрой от 0 до "+(r.options.length-1)+".",40,"Word game AI move");
  const match=raw.trim().match(/^([0-3])(?:[.)])?$/);if(!match||Number(match[1])>=r.options.length)return res.status(502).json({error:"ШИ не смог выбрать ответ. Попробуй ещё раз ❤️"});
  let aiChoice=Number(match[1]);const mistakeChance=game.difficulty==="easy"?0.35:game.difficulty==="medium"?0.12:0;if(aiChoice===r.answer&&Math.random()<mistakeChance){const alternatives=r.options.map((_,i)=>i).filter(i=>i!==r.answer);aiChoice=alternatives[Math.floor(Math.random()*alternatives.length)];}const result=coupleGames.chooseSoloWord(coupleGamesState,token,userId,choice,aiChoice);if(!result.ok)return res.status(409).json({error:"Ответ уже отправлен."});
  return res.json({ok:true,finished:result.finished,answered:game.round});
 }catch(err){console.error("Word AI failed",err.message);return res.status(502).json({error:"ШИ временно не может ответить. Попробуй позже ❤️"});}
 finally{wordAiInFlight.delete(token);}
});
app.post("/api/miniapp/word/:token/hint", (req,res) => {
  const auth=validateTelegramWebAppInitData(extractTelegramWebAppInitData(req.get("Authorization")),BOT_TOKEN);
  if(!auth.ok)return res.status(401).json({error:"Не удалось подтвердить Telegram."});
  const game=coupleGamesState.games.get(req.params.token);
  if(!game||game.type!=="word"||game.status!=="active"||![game.initiatorId,game.recipientId].includes(String(auth.user.id)))return res.status(404).json({error:"Подсказка недоступна."});
  game.hints||={};const userId=String(auth.user.id),round=game.solo?game.round:(game.answers?.[userId]?.length||0),key=userId+":"+round;
  if(game.hints[key])return res.status(409).json({error:"Подсказка для этого раунда уже использована."});
  game.hints[key]=true;const question=game.rounds[round];return res.json({hint:question?.hint||"Подсказка уже недоступна."});
});



function miniAppAuth(req,res){const auth=validateTelegramWebAppInitData(extractTelegramWebAppInitData(req.get("Authorization")),BOT_TOKEN);if(!auth.ok){res.status(401).json({error:"Не удалось подтвердить Telegram."});return null;}if(!isAllowedPrivateUser(auth.user.id,"private")){res.status(403).json({error:"Этот Mini App доступен только участникам проекта ❤️"});return null;}return String(auth.user.id);}
function miniAppBase(){return (RENDER_EXTERNAL_URL||WEBAPP_URL).replace(/\/$/,"");}
app.get("/api/miniapp/games",(req,res)=>{const userId=miniAppAuth(req,res);if(!userId)return;res.json({games:[{id:"ttt",title:"⭕ Крестики-нолики",description:"Классическая стратегия против ШИ или вдвоём."},{id:"rps",title:"✊ Камень, ножницы, бумага",description:"Кто кого перехитрит?"},{id:"coin",title:"🪙 Орёл или решка",description:"Проверьте удачу."},{id:"vibe",title:"💞 На одной волне?",description:"Узнайте, насколько совпадают ваши вкусы."},{id:"word",title:"🔎 Угадай слово",description:"Загадки, иллюстрации и общий результат."},...Object.entries(extraGames.CATALOG).filter(([id])=>!["rps","coin","vibe"].includes(id)).map(([id,g])=>({id,title:g.title,description:g.description}))]});});
app.post("/api/miniapp/games/word/solo",(req,res)=>{const userId=miniAppAuth(req,res);if(!userId)return;const active=findActiveMiniGame(userId);if(active){if(active.kind==="couple"&&active.type==="word"&&active.mode==="solo")return res.json({token:active.token,resumed:true});return activeGameConflict(res,active);}const token=crypto.randomBytes(6).toString("hex"),difficulty=["easy","medium","hard"].includes(req.body?.difficulty)?req.body.difficulty:"medium",created=coupleGames.createSoloWordGame(coupleGamesState,token,userId,difficulty);if(!created.created)return res.status(409).json({error:"Сначала заверши текущую игру ❤️"});res.json({token,url:miniAppBase()+"/games/word/?token="+token});});
app.post("/api/miniapp/games/word/invite",async(req,res)=>{const userId=miniAppAuth(req,res);if(!userId)return;const active=findActiveMiniGame(userId);if(active)return activeGameConflict(res,active);const recipient=getPartnerProfile(getUserProfile(userId)),token=crypto.randomBytes(6).toString("hex"),created=coupleGames.createInvite(coupleGamesState,token,"word",userId,String(recipient.id));if(!created.created)return res.status(409).json({error:"У вас уже есть незавершённая игра ❤️"});try{const invite=await bot.telegram.sendMessage(recipient.id,getUserProfile(userId).name+" приглашает тебя в «Угадай слово» ❤️",Markup.inlineKeyboard([[Markup.button.callback("❤️ Принять","cg:accept:"+token),Markup.button.callback("Не сейчас","cg:decline:"+token)]]));created.game.inviteMessageId=invite.message_id;const timer=setTimeout(async()=>{const g=coupleGamesState.games.get(token);if(!g||g.status!=="pending")return;g.status="expired";coupleGamesState.pendingByUser.delete(g.initiatorId);coupleGamesState.pendingByUser.delete(g.recipientId);await sendWeeklyNotice(userId,"⌛ Приглашение истекло. Можно попробовать ещё раз ❤️");},60000);timer.unref?.();res.json({ok:true,message:"Приглашение отправлено ❤️"});}catch(err){coupleGamesState.games.delete(token);coupleGamesState.pendingByUser.delete(userId);coupleGamesState.pendingByUser.delete(String(recipient.id));res.status(502).json({error:"Не удалось отправить приглашение."});}});
app.post("/api/miniapp/games/ttt/solo",(req,res)=>{const userId=miniAppAuth(req,res);if(!userId)return;const active=findActiveMiniGame(userId);if(active){if(active.kind==="ttt"&&active.mode==="solo")return res.json({token:active.token,resumed:true});return activeGameConflict(res,active);}const token=crypto.randomBytes(6).toString("hex"),difficulty=["easy","medium","hard"].includes(req.body?.difficulty)?req.body.difficulty:"hard",created=createSoloTicTacToeGame(ticTacToeState,token,userId,difficulty);if(!created.created)return res.status(409).json({error:"Сначала заверши текущую игру ❤️"});res.json({token});});
app.post("/api/miniapp/games/ttt/invite",async(req,res)=>{const userId=miniAppAuth(req,res);if(!userId)return;const active=findActiveMiniGame(userId);if(active)return activeGameConflict(res,active);const actor=getUserProfile(userId),recipient=getPartnerProfile(actor),token=crypto.randomBytes(6).toString("hex"),created=createTicTacToeInvite(ticTacToeState,token,userId,String(recipient.id));if(!created.created)return res.status(409).json({error:"У вас уже есть незавершённая игра ❤️"});try{const invite=await bot.telegram.sendMessage(recipient.id,actor.name+" приглашает тебя в крестики-нолики ❤️",Markup.inlineKeyboard([[Markup.button.callback("❤️ Принять","ttt:accept:"+token),Markup.button.callback("Не сейчас","ttt:decline:"+token)]]));created.game.inviteMessageId=invite.message_id;const timer=setTimeout(async()=>{const g=ticTacToeState.games.get(token);if(!g||g.status!=="pending")return;g.status="expired";ticTacToeState.pendingByUser.delete(g.initiatorId);ticTacToeState.pendingByUser.delete(g.recipientId);clearTicTacToeTimers(token);await sendWeeklyNotice(userId,"⌛ Приглашение в крестики-нолики истекло ❤️");},60000);timer.unref?.();setTicTacToeTimer(token,"invite",timer);res.json({ok:true,message:"Приглашение отправлено ❤️"});}catch(err){ticTacToeState.games.delete(token);ticTacToeState.pendingByUser.delete(userId);ticTacToeState.pendingByUser.delete(String(recipient.id));res.status(502).json({error:"Не удалось отправить приглашение."});}});
app.get("/api/miniapp/ttt/:token",(req,res)=>{const userId=miniAppAuth(req,res);if(!userId)return;const g=ticTacToeState.games.get(req.params.token);if(!g||![g.initiatorId,g.recipientId].includes(userId))return res.status(404).json({error:"Игра не найдена."});res.json({token:g.token,status:g.status,mode:g.mode||"duo",board:g.board,symbol:g.symbolByPlayer?.[userId]||"X",yourTurn:g.currentPlayerId===userId,opponentName:g.mode==="solo"?"ШИ":getUserProfile(userId===g.initiatorId?g.recipientId:g.initiatorId).name,winnerId:g.winnerId,won:g.winnerId===userId,lost:g.winnerId!==null&&g.winnerId!==userId,finishReason:g.finishReason});});
app.post("/api/miniapp/ttt/:token/move",(req,res)=>{
 const userId=miniAppAuth(req,res);if(!userId)return;const g=ticTacToeState.games.get(req.params.token);if(!g||![g.initiatorId,g.recipientId].includes(userId))return res.status(404).json({error:"Игра не найдена."});
 const result=g.mode==="solo"?makeSoloTicTacToeMove(ticTacToeState,req.params.token,userId,Number(req.body?.index)):makeTicTacToeMove(ticTacToeState,req.params.token,userId,Number(req.body?.index));
 if(!result.moved)return res.status(409).json({error:"Этот ход сейчас недоступен."});
 if(g.status==="active"&&g.mode!=="solo"){const timers=ticTacToeTimers.get(g.token);if(timers?.turn)clearTimeout(timers.turn);scheduleTicTacToeTurnTimeout(g);}
 else if(g.status!=="active")clearTicTacToeTimers(g.token);
 return res.json({ok:true,aiMoved:!!result.aiMoved,status:g.status});
});
app.post("/api/miniapp/ttt/:token/resign",(req,res)=>{const userId=miniAppAuth(req,res);if(!userId)return;const result=resignTicTacToe(ticTacToeState,req.params.token,userId);if(!result.resigned)return res.status(409).json({error:"Нельзя завершить эту игру."});clearTicTacToeTimers(req.params.token);res.json({ok:true});});
app.post("/api/miniapp/games/:type/invite",async(req,res)=>{
 const userId=miniAppAuth(req,res);if(!userId)return;const type=req.params.type;if(!["rps","coin","vibe"].includes(type))return res.status(400).json({error:"Неизвестная игра."});
 const active=findActiveMiniGame(userId);if(active)return activeGameConflict(res,active);const actor=getUserProfile(userId),recipient=getPartnerProfile(actor),token=crypto.randomBytes(6).toString("hex"),created=coupleGames.createInvite(coupleGamesState,token,type,userId,String(recipient.id));if(!created.created)return res.status(409).json({error:"У вас уже есть незавершённая игра ❤️"});
 try{await bot.telegram.sendMessage(recipient.id,actor.name+" приглашает тебя: "+coupleGames.CATALOG[type].title+" ❤️",Markup.inlineKeyboard([[Markup.button.callback("❤️ Принять","cg:accept:"+token),Markup.button.callback("Не сейчас","cg:decline:"+token)]]));const timer=setTimeout(async()=>{const g=coupleGamesState.games.get(token);if(!g||g.status!=="pending")return;g.status="expired";coupleGamesState.pendingByUser.delete(g.initiatorId);coupleGamesState.pendingByUser.delete(g.recipientId);await sendWeeklyNotice(userId,"⌛ Приглашение истекло. Можно попробовать ещё раз ❤️");},60000);timer.unref?.();return res.json({ok:true,message:"Приглашение отправлено ❤️"});}
 catch(err){coupleGamesState.games.delete(token);coupleGamesState.pendingByUser.delete(userId);coupleGamesState.pendingByUser.delete(String(recipient.id));return res.status(502).json({error:"Не удалось отправить приглашение."});}
});
app.get("/api/miniapp/couple/:token",(req,res)=>{
 const userId=miniAppAuth(req,res);if(!userId)return;const g=coupleGamesState.games.get(req.params.token);if(!g||!["rps","coin","vibe"].includes(g.type)||![g.initiatorId,g.recipientId].includes(userId))return res.status(404).json({error:"Игра не найдена."});
 if(g.status!=="active"&&g.status!=="finished")return res.status(410).json({error:"Эта игра уже завершена."});
 if(g.status==="finished"&&!g.finalOutcome)g.finalOutcome=coupleGames.outcome(g);
 const catalog=coupleGames.CATALOG[g.type];return res.json({status:g.status,type:g.type,title:catalog.title,prompt:g.question?.question||catalog.prompt,options:g.options,myChoice:g.choices[userId]===undefined?null:g.choices[userId],partnerChosen:g.choices[userId===g.initiatorId?g.recipientId:g.initiatorId]!==undefined,result:g.finalOutcome||null});
});
app.post("/api/miniapp/couple/:token/choose",(req,res)=>{
 const userId=miniAppAuth(req,res);if(!userId)return;const result=coupleGames.choose(coupleGamesState,req.params.token,userId,Number(req.body?.choice));if(!result.ok)return res.status(409).json({error:"Этот выбор уже недоступен."});
 if(result.finished)result.game.finalOutcome=coupleGames.outcome(result.game);
 return res.json({ok:true,finished:result.finished});
});


app.post("/api/miniapp/extra/:type/solo",(req,res)=>{const userId=miniAppAuth(req,res);if(!userId)return;const active=findActiveMiniGame(userId);if(active){if(active.kind==="extra"&&active.mode==="solo"&&active.type===req.params.type)return res.json({token:active.token,resumed:true,difficulty:extraGamesState.games.get(active.token).difficulty||"medium"});return activeGameConflict(res,active);}const token=crypto.randomBytes(8).toString("hex"),difficulty=["easy","medium","hard"].includes(req.body?.difficulty)?req.body.difficulty:"medium",r=extraGames.create(extraGamesState,token,req.params.type,userId,"solo","ai",difficulty);if(!r.ok)return res.status(409).json({error:"Не удалось начать игру. Попробуй ещё раз ❤️"});res.json({token,difficulty});});app.post("/api/miniapp/extra/:type/invite",async(req,res)=>{const userId=miniAppAuth(req,res);if(!userId)return;const active=findActiveMiniGame(userId);if(active)return activeGameConflict(res,active);const recipient=getPartnerProfile(getUserProfile(userId)),token=crypto.randomBytes(8).toString("hex"),r=extraGames.create(extraGamesState,token,req.params.type,userId,"duo",String(recipient.id));if(!r.ok)return res.status(409).json({error:"У вас уже есть незавершённая игра ❤️"});try{await bot.telegram.sendMessage(recipient.id,getUserProfile(userId).name+" приглашает тебя в "+extraGames.CATALOG[req.params.type].title+" ❤️",Markup.inlineKeyboard([[Markup.button.callback("❤️ Принять","eg:accept:"+token),Markup.button.callback("Не сейчас","eg:decline:"+token)]]));const inviteTimer=setTimeout(()=>{const current=extraGamesState.games.get(token);if(current?.status==="pending"){current.status="expired";extraGames.release(extraGamesState,current);sendWeeklyNotice(userId,"⌛ Приглашение истекло. Можно попробовать ещё раз ❤️");}},60000);inviteTimer.unref?.();res.json({ok:true,message:"Приглашение отправлено ❤️"});}catch(e){extraGamesState.games.delete(token);extraGames.release(extraGamesState,r.game);res.status(502).json({error:"Не удалось отправить приглашение."});}});
app.post("/api/miniapp/active/abandon",(req,res)=>{const userId=miniAppAuth(req,res);if(!userId)return;const result=abandonMiniGame(userId);if(!result.ok)return res.status(404).json({error:"Активная игра не найдена."});res.json({ok:true,abandoned:result.game});});
app.get("/api/miniapp/extra/:token",(req,res)=>{const userId=miniAppAuth(req,res);if(!userId)return;const g=extraGamesState.games.get(req.params.token);if(!g||![g.initiatorId,g.recipientId].includes(userId))return res.status(404).json({error:"Игра не найдена."});if(g.expiresAt&&Date.now()>g.expiresAt&&g.status==="active"){g.status="expired";extraGames.release(extraGamesState,g);}if(g.status!=="active"&&g.status!=="finished")return res.status(410).json({error:"Игра завершена или отменена."});res.json(extraGames.view(g,userId));});
app.post("/api/miniapp/extra/:token/answer",(req,res)=>{const userId=miniAppAuth(req,res);if(!userId)return;const g=extraGamesState.games.get(req.params.token);if(!g||![g.initiatorId,g.recipientId].includes(userId))return res.status(404).json({error:"Игра не найдена."});const index=Number(req.body?.choice),round=(g.answers[userId]||[]).length,q=g.rounds[round];if(!q)return res.status(409).json({error:"Ты уже ответил на все вопросы."});let aiIndex;if(g.mode==="solo"){const accuracy={easy:0.45,medium:0.7,hard:0.92}[g.difficulty||"medium"];aiIndex=Math.random()<accuracy?q.answer:Math.floor(Math.random()*q.options.length);if(g.type==="rps"||g.type==="coin"||g.type==="vibe")aiIndex=Math.floor(Math.random()*q.options.length);}const r=extraGames.answer(extraGamesState,req.params.token,userId,index,aiIndex,Number(req.body?.round));if(!r.ok)return res.status(409).json({error:"Ответ уже отправлен или недопустим."});res.json({ok:true,finished:r.finished});});

const bot = new Telegraf(BOT_TOKEN);

bot.use(async (ctx, next) => {
  const profile = getUserProfile(ctx.from?.id);
  if (!profile) {
    if (ctx.callbackQuery) {
      await ctx.answerCbQuery("Этот бот доступен только Кириллу и Лизе ❤️").catch(() => {});
    } else if (ctx.chat?.type === "private" && ctx.from) {
      await ctx.reply("Извини, этот бот доступен только Кириллу и Лизе ❤️");
    }
    return;
  }

  if (!isAllowedPrivateUser(ctx.from?.id, ctx.chat?.type)) {
    if (ctx.callbackQuery) {
      await ctx.answerCbQuery("Используй бота в личном чате ❤️").catch(() => {});
    }
    return;
  }

  ctx.state.profile = profile;
  if (ctx.message) console.info(`Telegram update accepted: ${ctx.message.photo ? "photo" : ctx.message.document ? "document" : ctx.message.voice ? "voice" : ctx.message.text ? "text" : "other"} for ${profile.name}`);
  return next();
});

app.post(WEBHOOK_PATH, async (req, res) => {
  const update = req.body || {};
  const updateType = update.message?.photo ? "photo" : update.message?.document ? "document" : update.message?.voice ? "voice" : update.message?.text ? "text" : Object.keys(update).join(",") || "empty";
  console.info(`Telegram webhook received: ${updateType}; update_id=${update.update_id ?? "unknown"}`);
  if (req.get("X-Telegram-Bot-Api-Secret-Token") !== WEBHOOK_SECRET) {
    console.error("Telegram webhook rejected: secret token mismatch");
    return res.sendStatus(403);
  }

  try {
    await bot.handleUpdate(update);
    return res.sendStatus(200);
  } catch (err) {
    console.error("Telegram webhook update failed:", err);
    return res.sendStatus(500);
  }
});

bot.catch((err, ctx) => {
  console.error(`Unhandled Telegram handler error (update ${ctx.update?.update_id ?? "unknown"}):`, err);
});

bot.telegram.setMyCommands([
  { command: "menu", description: "Открыть главное меню ❤️" }
]).catch((err) => {
  console.error("Could not register bot menu commands:", err.message);
});

bot.telegram.setChatMenuButton({ menuButton: { type: "commands" } }).catch((err) => {
  console.error("Could not configure Telegram menu button:", err.message);
});

bot.command("help", (ctx) =>
  ctx.reply("Просто напиши мне или отправь голосовое — и поболтаем ❤️\n/newletter — письмо\n/prediction — гороскоп\n/menu — показать меню")
);

const conversationsByUser = new Map();
const chatRateLimits = new Map();
const recentInteractiveByType = new Map();
const weeklySurpriseState = createWeeklySurpriseState();
const ticTacToeState = createTicTacToeState();
const coupleGamesState = coupleGames.createState();
function findActiveMiniGame(userId){
 const id=String(userId);
 const look=(state,kind,titleFor,modeFor)=>{const token=state?.pendingByUser?.get(id);if(!token)return null;const game=state.games.get(token);if(!game||!["active","pending"].includes(game.status))return null;return{token,kind,type:game.type||"ttt",title:titleFor(game),mode:modeFor(game),status:game.status};};
 return look(extraGamesState,"extra",g=>extraGames.CATALOG[g.type]?.title||g.type,g=>g.mode)
  ||look(coupleGamesState,"couple",g=>coupleGames.CATALOG[g.type]?.title||g.type,g=>g.solo?"solo":"duo")
  ||look(ticTacToeState,"ttt",()=>"⭕ Крестики-нолики",g=>g.mode||"duo");
}
function activeGameConflict(res,active){
 return res.status(409).json({error:"У тебя уже есть незавершённая игра. Продолжи её или заверши партию ❤️",activeGame:active});
}
function abandonMiniGame(userId){
 const active=findActiveMiniGame(userId);if(!active)return{ok:false};
 if(active.kind==="extra"){const g=extraGamesState.games.get(active.token);g.status="abandoned";extraGames.release(extraGamesState,g);}
 else if(active.kind==="couple"){const g=coupleGamesState.games.get(active.token);g.status="abandoned";coupleGamesState.pendingByUser.delete(g.initiatorId);coupleGamesState.pendingByUser.delete(g.recipientId);}
 else{const g=ticTacToeState.games.get(active.token);if(g.status==="active")resignTicTacToe(ticTacToeState,active.token,String(userId));else{g.status="cancelled";ticTacToeState.pendingByUser.delete(g.initiatorId);ticTacToeState.pendingByUser.delete(g.recipientId);}clearTicTacToeTimers(active.token);}
 return{ok:true,game:active};
}
const wordAiInFlight = new Set();
const ticTacToeTimers = new Map();
const weeklySurpriseTimers = new Map();
let weeklyProposalGenerationInFlight = false;
bot.action("fun:envelope", async ctx => {
  await ctx.answerCbQuery("Открываю секретный конверт… ❤️");
  await sendInteractiveReply(ctx, "envelope");
});

bot.action("fun:game", async ctx => {
  await ctx.answerCbQuery();
  await ctx.editMessageText(
    "🎮 Игры для двоих\n\nВыбери игру, в которую хотите сыграть вместе:",
    Markup.inlineKeyboard([
      [Markup.button.callback("⭕ Крестики-нолики", "ttt:new")],
      [Markup.button.callback("✊ Камень, ножницы, бумага", "cg:new:rps")],
      [Markup.button.callback("🪙 Орёл или решка", "cg:new:coin")],
      [Markup.button.callback("💞 На одной волне?", "cg:new:vibe")],
      [Markup.button.callback("🔎 Угадай слово", "cg:new:word")],
      [Markup.button.callback("⬅️ Назад в меню", "main_menu")]
    ])
  ).catch(err => console.error("Could not open games submenu:", err.message));
});

bot.action("main_menu", async ctx => {
  await ctx.answerCbQuery();
  await ctx.editMessageText(
    "Выбери, что хочешь ❤️",
    Markup.inlineKeyboard(MAIN_MENU_ACTIONS.map(action => {
      const button = {
        newletter: () => Markup.button.callback("💌 Получить новое письмо", "get_new_letter"),
        prediction: () => Markup.button.callback("🔮 Получить предсказание", "get_prediction"),
        envelope: () => Markup.button.callback("💌 Секретный конверт", "fun:envelope"),
        game: () => Markup.button.webApp("🎲 Игры для двоих", miniAppBase() + "/games/"),
        weeklySurprise: () => Markup.button.callback("🎁 Еженедельный сюрприз", "weekly_surprise"),
      }[action];
      return [button()];
    }))
  ).catch(err => console.error("Could not return to main menu:", err.message));
});


bot.action("cg:new:word",async ctx=>{
  await ctx.answerCbQuery();
  await ctx.editMessageText("🔎 Угадай слово\n\nКак сыграем?",Markup.inlineKeyboard([
    [Markup.button.callback("👤 Пригласить игрока","cg:word:invite")],
    [Markup.button.callback("🤖 Сыграть самому с ШИ","cg:word:solo")],
    [Markup.button.callback("⬅️ Назад к играм","fun:game")]
  ]));
});
bot.action("cg:word:invite",async ctx=>{await ctx.answerCbQuery("Отправляю приглашение…");await createCoupleGameInvitation(ctx,"word");});
bot.action("cg:word:solo",async ctx=>{
  const user=ctx.state.profile,token=crypto.randomBytes(6).toString("hex");
  const result=coupleGames.createSoloWordGame(coupleGamesState,token,String(user.id));
  if(!result.created)return ctx.answerCbQuery("Сначала закончи текущую игру ❤️",{show_alert:true});
  const baseUrl=(RENDER_EXTERNAL_URL||WEBAPP_URL).replace(/\/$/,"");
  const url=baseUrl+"/games/word/?token="+encodeURIComponent(token);
  await ctx.answerCbQuery("Запускаю игру с ШИ 🤖");
  await ctx.reply("🤖 Твой соперник — ШИ! Пять загадок, общий счёт и разбор ответов в конце. Удачи ❤️",Markup.inlineKeyboard([[Markup.button.webApp("🎮 Начать игру с ШИ",url)]]));
});
bot.action(/^cg:new:(rps|coin|vibe)$/, async ctx => {
  const type = ctx.match[1];
  await ctx.answerCbQuery("Готовлю игру… 🎮");
  await createCoupleGameInvitation(ctx, type);
});
bot.action(/^eg:(accept|decline):([a-f0-9]{16})$/,async ctx=>{const action=ctx.match[1],token=ctx.match[2],actor=ctx.state.profile,g=extraGamesState.games.get(token);if(!g||g.status!=="pending"||g.recipientId!==String(actor.id)){await ctx.answerCbQuery("Приглашение недействительно.");return;}if(action==="decline"){g.status="declined";extraGames.release(extraGamesState,g);await ctx.answerCbQuery("Приглашение отклонено.");await ctx.editMessageReplyMarkup({inline_keyboard:[]}).catch(()=>{});await sendWeeklyNotice(g.initiatorId,actor.name+" пока не хочет играть.");return;}g.status="active";await ctx.answerCbQuery("Начинаем! ❤️");await ctx.editMessageReplyMarkup({inline_keyboard:[]}).catch(()=>{});const kb=Markup.inlineKeyboard([[Markup.button.webApp("🎮 Открыть игру",miniAppBase()+"/games/?extra="+token)]]);await bot.telegram.sendMessage(g.initiatorId,"Игра готова ❤️",kb);await bot.telegram.sendMessage(g.recipientId,"Игра готова ❤️",kb);});
bot.action(/^cg:(accept|decline|cancel):([a-f0-9]{12})$/, async ctx => {
  const action = ctx.match[1], token = ctx.match[2], actor = ctx.state.profile;
  if (action === "cancel") {
    const result = coupleGames.cancel(coupleGamesState, token, actor.id);
    if (!result.ok) return ctx.answerCbQuery("Приглашение уже недействительно.");
    await ctx.answerCbQuery("Приглашение отменено.");
    await ctx.editMessageReplyMarkup({inline_keyboard:[]}).catch(()=>{});
    await sendWeeklyNotice(result.game.recipientId, "Приглашение отменено. В другой раз сыграете ❤️");
    return;
  }
  const result = coupleGames.resolveInvite(coupleGamesState, token, actor.id, action);
  if (!result.ok) {
    await ctx.answerCbQuery(result.reason === "not_recipient" ? "Это приглашение предназначено другому игроку." : "Приглашение уже недействительно.", {show_alert: result.reason === "not_recipient"});
    return;
  }
  await ctx.answerCbQuery(action === "accept" ? "Начинаем! ❤️" : "Ответ отправлен");
  await ctx.editMessageReplyMarkup({inline_keyboard:[]}).catch(()=>{});
  if (action === "decline") {
    await sendWeeklyNotice(result.game.initiatorId, actor.name + " пока не хочет играть. Можно попробовать позже ❤️");
    return;
  }
  if(result.game.type==="word"){await sendCoupleGameChoices(result.game);return;}
  const launchUrl=miniAppBase()+"/games/?token="+encodeURIComponent(token);
  const launchKeyboard=Markup.inlineKeyboard([[Markup.button.webApp("🎮 Открыть игру ❤️",launchUrl)]]);
  await bot.telegram.sendMessage(result.game.initiatorId,"Игра готова! Открой Mini App ❤️",launchKeyboard);
  await bot.telegram.sendMessage(result.game.recipientId,"Игра готова! Открой Mini App ❤️",launchKeyboard);
});
bot.action(/^cg:pick:([a-f0-9]{12}):(\d)$/, async ctx => {
  const token=ctx.match[1], index=Number(ctx.match[2]), actor=ctx.state.profile;
  const result=coupleGames.choose(coupleGamesState,token,actor.id,index);
  if(!result.ok) return ctx.answerCbQuery("Этот выбор уже недоступен.");
  await ctx.answerCbQuery(result.roundFinished ? "Раунд завершён! ❤️" : "Выбор сохранён тайно ❤️");
  await ctx.editMessageReplyMarkup({inline_keyboard:[]}).catch(()=>{});
  const game=result.game, catalog=coupleGames.CATALOG[game.type];
  const first=getUserProfile(game.initiatorId), second=getUserProfile(game.recipientId);
  if(game.type==="word" && result.roundFinished){
    if(result.finished){
      const summary=coupleGames.formatWordFinalSummary(game,first.name,second.name);
      await sendWeeklyNotice(first.id,summary); await sendWeeklyNotice(second.id,summary);
    } else {
      const roundText=coupleGames.formatWordRound(game,result.roundResult,first.name,second.name);
      await sendWeeklyNotice(first.id,roundText); await sendWeeklyNotice(second.id,roundText);
      await sendCoupleGameChoices(game);
    }
  } else if(result.finished){
    const text=`🎮 ${catalog.title}\n\n${game.question?.question || ""}\n${first.name}: ${game.options[game.choices[game.initiatorId]]}\n${second.name}: ${game.options[game.choices[game.recipientId]]}\n\n${coupleGames.outcome(game)}`;
    await sendWeeklyNotice(first.id,text); await sendWeeklyNotice(second.id,text);
  }
});
bot.action(/^cg:hint:([a-f0-9]{12}):(\d)$/, async ctx => {
  const game=coupleGamesState.games.get(ctx.match[1]);
  if(!game || game.type!=="word" || game.status!=="active" || Number(ctx.match[2])!==game.round) return ctx.answerCbQuery("Подсказка уже недоступна.");
  if(ctx.state.profile.id!==game.initiatorId && ctx.state.profile.id!==game.recipientId) return ctx.answerCbQuery("Это не твоя игра.");
  await ctx.answerCbQuery(coupleGames.getWordHint(game),{show_alert:true});
});

bot.action("ttt:new", async ctx => {
  await ctx.answerCbQuery("Отправляю приглашение… 🎮");
  await createTicTacToeInvitation(ctx);
});

bot.action(/^ttt:(accept|decline|cancel):([a-f0-9]{12})$/, async ctx => {
  await handleTicTacToeInvite(ctx, ctx.match[1], ctx.match[2]);
});

bot.action("ttt:noop", async ctx => ctx.answerCbQuery("Эта клетка уже занята."));

bot.action(/^ttt:resign:([a-f0-9]{12})$/, async ctx => {
  await handleTicTacToeResign(ctx, ctx.match[1]);
});

bot.action(/^ttt:move:([a-f0-9]{12}):([0-8])$/, async ctx => {
  await handleTicTacToeMove(ctx, ctx.match[1], Number(ctx.match[2]));
});

bot.action("weekly_surprise", async ctx => {
  await ctx.answerCbQuery("Проверяю, свободен ли сюрприз этой недели…");
  await createWeeklySurprise(ctx);
});

bot.action(/^weekly:(accept|decline):([a-f0-9]{12}):(\d{7,12})$/, async ctx => {
  await resolveWeeklySurpriseAction(ctx, ctx.match[1], ctx.match[2], ctx.match[3]);
});


async function createCoupleGameInvitation(ctx, type) {
  const initiator=ctx.state.profile, recipient=getPartnerProfile(initiator), token=crypto.randomBytes(6).toString("hex");
  const result=coupleGames.createInvite(coupleGamesState,token,type,initiator.id,recipient.id);
  if(!result.created){ await ctx.reply("У вас уже есть незавершённая игра или приглашение. Сначала закончите её ❤️"); return; }
  const game=coupleGames.CATALOG[type];
  try {
    const invite=await bot.telegram.sendMessage(recipient.id,`🎮 ${initiator.name} приглашает тебя: ${game.title}!\n\n${game.prompt}\n\nНа ответ есть 1 минута ❤️`,
      Markup.inlineKeyboard([[Markup.button.callback("❤️ Играть",`cg:accept:${token}`),Markup.button.callback("Не сейчас",`cg:decline:${token}`)]]));
    result.game.inviteMessageId=invite.message_id;
    const cancel=Markup.inlineKeyboard([[Markup.button.callback("Отменить приглашение",`cg:cancel:${token}`)]]);
    if(ctx.callbackQuery?.message) await ctx.editMessageText(`Приглашение на игру «${game.title}» отправлено ${recipient.name}! ❤️`,cancel).catch(()=>ctx.reply("Приглашение отправлено ❤️",cancel));
    else await ctx.reply("Приглашение отправлено ❤️",cancel);
    const timer=setTimeout(async()=>{
      const g=coupleGamesState.games.get(token); if(!g||g.status!=="pending")return;
      g.status="expired"; coupleGamesState.pendingByUser.delete(g.initiatorId); coupleGamesState.pendingByUser.delete(g.recipientId);
      await bot.telegram.editMessageReplyMarkup(recipient.id,invite.message_id,undefined,{inline_keyboard:[]}).catch(()=>{});
      await sendWeeklyNotice(initiator.id,"⌛ Приглашение истекло. Можно попробовать ещё раз ❤️");
    },60_000); timer.unref?.();
  } catch(err) {
    coupleGamesState.games.delete(token); coupleGamesState.pendingByUser.delete(initiator.id); coupleGamesState.pendingByUser.delete(recipient.id);
    console.error("Couple game invitation failed:",err.message); await ctx.reply("Не получилось отправить приглашение. Попробуй позже ❤️");
  }
}
async function sendCoupleGameChoices(game) {
  const catalog=coupleGames.CATALOG[game.type];
  if(game.type==="word"){
    const baseUrl=(RENDER_EXTERNAL_URL||WEBAPP_URL).replace(/\/$/,"");
    const launchUrl=`${baseUrl}/games/word/?token=${encodeURIComponent(game.token)}`;
    const keyboard=Markup.inlineKeyboard([[Markup.button.webApp("Открыть игру ❤️",launchUrl)]]);
    await bot.telegram.sendMessage(game.initiatorId,"🔎 Игра «Угадай слово» готова! Открой игровое поле ❤️",keyboard);
    await bot.telegram.sendMessage(game.recipientId,"🔎 Игра «Угадай слово» готова! Открой игровое поле ❤️",keyboard);
    return;
  }
  const question=game.type==="word" ? game.rounds[game.round] : game.question;
  const options=game.type==="word" ? question.options : game.options;
  for(const id of [game.initiatorId,game.recipientId]){
    const buttons=options.map((option,index)=>[Markup.button.callback(option,`cg:pick:${game.token}:${index}`)]);
    if(game.type==="word") buttons.push([Markup.button.callback("💡 Подсказка",`cg:hint:${game.token}:${game.round}`)]);
    const heading=game.type==="word" ? `Раунд ${game.round+1}/5\n\n` : "";
    const prompt=game.type==="word" ? question.riddle : (question?.question || catalog.prompt);
    const caption=`🎮 ${catalog.title}\n\n${heading}${prompt}\n\nВыбери ответ тайно ❤️`;
    if(game.type==="word"){
      const sourceUrl=`${RENDER_EXTERNAL_URL.replace(/\/$/,"")}/game-images/${question.image}.svg`;
      const imageUrl=`https://images.weserv.nl/?url=${encodeURIComponent(sourceUrl)}&output=png`;
      await bot.telegram.sendPhoto(id,imageUrl,{caption,reply_markup:Markup.inlineKeyboard(buttons).reply_markup});
    } else {
      await bot.telegram.sendMessage(id,caption,Markup.inlineKeyboard(buttons));
    }
  }
}

function clearTicTacToeTimers(token) {
  const timers = ticTacToeTimers.get(token);
  if (timers) {
    if (timers.invite) clearTimeout(timers.invite);
    if (timers.turn) clearTimeout(timers.turn);
  }
  ticTacToeTimers.delete(token);
}

function setTicTacToeTimer(token, type, timer) {
  const timers = ticTacToeTimers.get(token) || {};
  if (timers[type]) clearTimeout(timers[type]);
  timers[type] = timer;
  ticTacToeTimers.set(token, timers);
}

async function finishTicTacToeAndNotify(game, message) {
  clearTicTacToeTimers(game.token);
  await sendTicTacToeBoards(game);
  await sendWeeklyNotice(game.initiatorId, message);
  await sendWeeklyNotice(game.recipientId, message);
}

async function createTicTacToeInvitation(ctx) {
  const initiator = ctx.state.profile;
  const recipient = getPartnerProfile(initiator);
  const token = crypto.randomBytes(6).toString("hex");
  const result = createTicTacToeInvite(ticTacToeState, token, initiator.id, recipient.id);
  if (!result.created) {
    await ctx.reply("У вас уже есть незавершённая игра или приглашение. Сначала закончите её ❤️");
    return;
  }
  try {
    const invite = await bot.telegram.sendMessage(
      recipient.id,
      `🎮 ${initiator.name} приглашает тебя сыграть в крестики-нолики!\n\nНа ответ есть 1 минута. Кому достанутся ❌ и ⭕ и кто будет ходить первым — решится случайно после принятия. ❤️`,
      Markup.inlineKeyboard([[
        Markup.button.callback("❤️ Играть", `ttt:accept:${token}`),
        Markup.button.callback("❌ Не сейчас", `ttt:decline:${token}`)
      ]])
    );
    result.game.inviteMessageId = invite.message_id;
    const confirmation = `Приглашение отправлено ${recipient.name}! Если передумаешь, можешь отменить его здесь. ❤️`;
    const cancelKeyboard = Markup.inlineKeyboard([[Markup.button.callback("Отменить приглашение", `ttt:cancel:${token}`)]]);
    if (ctx.callbackQuery?.message) {
      await ctx.editMessageText(confirmation, cancelKeyboard).catch(async () => {
        await ctx.reply(confirmation, cancelKeyboard);
      });
    } else {
      await ctx.reply(confirmation, cancelKeyboard);
    }
    const timer = setTimeout(async () => {
      const game = ticTacToeState.games.get(token);
      if (!game || game.status !== "pending") return;
      game.status = "expired";
      ticTacToeState.pendingByUser.delete(game.initiatorId);
      ticTacToeState.pendingByUser.delete(game.recipientId);
      clearTicTacToeTimers(token);
      await bot.telegram.editMessageReplyMarkup(recipient.id, invite.message_id, undefined, { inline_keyboard: [] }).catch(() => {});
      await sendWeeklyNotice(initiator.id, "К сожалению, ваша вторая половинка сейчас очень сильно занята и не может сыграть с вами");
    }, 60_000);
    timer.unref?.();
    setTicTacToeTimer(token, "invite", timer);
  } catch (err) {
    clearTicTacToeTimers(token);
    ticTacToeState.games.delete(token);
    ticTacToeState.pendingByUser.delete(initiator.id);
    ticTacToeState.pendingByUser.delete(recipient.id);
    console.error("Tic-tac-toe invitation failed:", err.message);
    await ctx.reply("Не получилось отправить приглашение. Попробуй ещё раз позже ❤️");
  }
}

function ticTacToeKeyboard(game, viewerId) {
  const rows = [];
  for (let row = 0; row < 3; row++) {
    rows.push([0,1,2].map(offset => {
      const index = row * 3 + offset;
      if (game.board[index] !== null) return Markup.button.callback(game.board[index] === "X" ? "❌" : "⭕", "ttt:noop");
      if (game.currentPlayerId !== viewerId) return Markup.button.callback("·", "ttt:noop");
      return Markup.button.callback(String(index + 1), `ttt:move:${game.token}:${index}`);
    }));
  }
  rows.push([Markup.button.callback("🏳️ Сдаться", `ttt:resign:${game.token}`)]);
  return Markup.inlineKeyboard(rows);
}

async function sendTicTacToeBoards(game) {
  const players = [game.initiatorId, game.recipientId];
  for (const playerId of players) {
    const text = renderTicTacToeBoard(game, playerId);
    const keyboard = game.status === "active" ? ticTacToeKeyboard(game, playerId) : Markup.inlineKeyboard([]);
    const messageId = game.messages[playerId];
    if (messageId) {
      await bot.telegram.editMessageText(playerId, messageId, undefined, text, keyboard).catch(err => {
        console.error("Could not update tic-tac-toe board:", err.message);
      });
    } else {
      const sent = await bot.telegram.sendMessage(playerId, text, keyboard);
      game.messages[playerId] = sent.message_id;
    }
  }
}

function scheduleTicTacToeTurnTimeout(game) {
  const expectedPlayerId = game.currentPlayerId;
  const timer = setTimeout(async () => {
    const result = timeoutTicTacToeTurn(ticTacToeState, game.token, expectedPlayerId);
    if (!result.finished) return;
    const loser = getUserProfile(expectedPlayerId);
    const winner = getUserProfile(result.game.winnerId);
    await finishTicTacToeAndNotify(result.game, `⌛ ${loser.name} не сделал(а) ход за 30 секунд. ${winner.name} победил(а)!`);
  }, 30_000);
  timer.unref?.();
  setTicTacToeTimer(game.token, "turn", timer);
}

async function handleTicTacToeInvite(ctx, action, token) {
  const actor = ctx.state.profile;
  if (action === "cancel") {
    const result = cancelTicTacToeInvite(ticTacToeState, token, actor.id);
    if (result.reason === "not_initiator") {
      await ctx.answerCbQuery("Отменить приглашение может только тот, кто его отправил.", { show_alert: true });
      return;
    }
    if (!result.cancelled) {
      await ctx.answerCbQuery("Приглашение уже недействительно.");
      await ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {});
      return;
    }
    clearTicTacToeTimers(token);
    await ctx.answerCbQuery("Приглашение отменено.");
    await ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {});
    const game = result.game;
    const recipient = game.recipientId;
    const recipientMessageId = game.inviteMessageId;
    if (recipientMessageId) await bot.telegram.editMessageReplyMarkup(recipient, recipientMessageId, undefined, { inline_keyboard: [] }).catch(() => {});
    await sendWeeklyNotice(recipient, `${actor.name} отменил(а) приглашение. В другой раз сыграете ❤️`);
    return;
  }
  const result = action === "accept"
    ? acceptTicTacToeInvite(ticTacToeState, token, actor.id)
    : declineTicTacToeInvite(ticTacToeState, token, actor.id);
  if (result.reason === "not_recipient") {
    await ctx.answerCbQuery("Это приглашение предназначено другому игроку.", { show_alert: true });
    return;
  }
  if (!result[action === "accept" ? "accepted" : "declined"]) {
    await ctx.answerCbQuery("Это приглашение уже недействительно.");
    await ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {});
    return;
  }
  clearTicTacToeTimers(token);
  const game = result.game;
  await ctx.answerCbQuery(action === "accept" ? "Игра начинается! 🎮" : "Приглашение отклонено");
  await ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {});
  if (action === "decline") {
    await sendWeeklyNotice(game.initiatorId, `${actor.name} пока не хочет играть. Можно попробовать позже ❤️`);
    return;
  }
  const launchUrl=miniAppBase()+"/games/ttt/?token="+encodeURIComponent(token);
  const launchKeyboard=Markup.inlineKeyboard([[Markup.button.webApp("⭕ Открыть крестики-нолики",launchUrl)]]);
  await bot.telegram.sendMessage(game.initiatorId,"⭕ Партия началась! Открой игровое поле ❤️",launchKeyboard);
  await bot.telegram.sendMessage(game.recipientId,"⭕ Партия началась! Открой игровое поле ❤️",launchKeyboard);
  scheduleTicTacToeTurnTimeout(game);
}

async function handleTicTacToeMove(ctx, token, index) {
  const actor = ctx.state.profile;
  const result = makeTicTacToeMove(ticTacToeState, token, actor.id, index);
  if (result.reason === "not_turn") {
    await ctx.answerCbQuery("Сейчас ход соперника.");
    return;
  }
  if (!result.moved) {
    await ctx.answerCbQuery("Этот ход уже недоступен.");
    return;
  }
  await ctx.answerCbQuery("Ход принят!");
  const game = result.game;
  if (game.status === "active") {
    const timers = ticTacToeTimers.get(token);
    if (timers?.turn) clearTimeout(timers.turn);
    scheduleTicTacToeTurnTimeout(game);
    await sendTicTacToeBoards(game);
  } else {
    await finishTicTacToeAndNotify(game, game.status === "draw"
      ? "🤝 Партия завершилась вничью!"
      : `🏆 ${getUserProfile(game.winnerId).name} победил(а)!`);
  }
}

async function handleTicTacToeResign(ctx, token) {
  const actor = ctx.state.profile;
  const result = resignTicTacToe(ticTacToeState, token, actor.id);
  if (!result.resigned) {
    await ctx.answerCbQuery("Игра уже завершена.");
    return;
  }
  await ctx.answerCbQuery("Ты сдался(ась). Победа сопернику.");
  const winner = getUserProfile(result.game.winnerId);
  await finishTicTacToeAndNotify(result.game, `🏳️ ${actor.name} сдался(ась). ${winner.name} победил(а)!`);
}

async function sendInteractiveReply(ctx, type, mood) {
  const profile = ctx.state.profile;
  const options = type === "envelope"
    ? Markup.inlineKeyboard([Markup.button.webApp("❤️ Открыть секретное Mini App", WEBAPP_URL)])
    : undefined;
  const text = await generateAndSendWithRetry(
    () => generateInteractive(profile, type, mood),
    value => value,
    ctx.chat.id,
    `${profile.name} interactive ${type}`,
    options
  );
  if (!text) await ctx.reply("Не получилось придумать ответ. Попробуй ещё раз чуть позже ❤️");
}

function getPartnerProfile(profile) {
  return getUserProfile(profile.id === "476515161" ? "2018997626" : "476515161");
}

async function sendWeeklyNotice(chatId, text) {
  try {
    await bot.telegram.sendMessage(chatId, text);
  } catch (err) {
    console.error("Weekly surprise notification failed:", err.message);
  }
}

async function expireWeeklyProposalIfNeeded(now = Date.now()) {
  const expired = expirePendingProposal(weeklySurpriseState, now);
  if (!expired) return;
  const timer = weeklySurpriseTimers.get(expired.token);
  if (timer) clearTimeout(timer);
  weeklySurpriseTimers.delete(expired.token);
  await sendWeeklyNotice(expired.initiatorId, "⌛ Предложение больше не действует: ответа не поступило. Можно попробовать снова!");
}

function scheduleWeeklyProposalExpiry(proposal) {
  const timer = setTimeout(async () => {
    const expired = expirePendingProposal(weeklySurpriseState, Date.now());
    weeklySurpriseTimers.delete(proposal.token);
    if (expired?.token === proposal.token) {
      await sendWeeklyNotice(proposal.initiatorId, "⌛ Предложение больше не действует: ответа не поступило. Можно попробовать снова!");
    }
  }, Math.max(0, proposal.expiresAt - Date.now()));
  timer.unref?.();
  weeklySurpriseTimers.set(proposal.token, timer);
}

async function createWeeklySurprise(ctx) {
  const initiator = ctx.state.profile;
  const recipient = getPartnerProfile(initiator);
  await expireWeeklyProposalIfNeeded();
  const availability = getWeeklyAvailability(weeklySurpriseState);
  if (!availability.available) {
    const message = availability.reason === "pending"
      ? "У пары уже есть ожидающее предложение. Дождитесь ответа на него ❤️"
      : "На этой неделе сюрприз уже принят. Следующая возможность появится в понедельник по Киеву ❤️";
    await ctx.reply(message);
    return;
  }
  if (weeklyProposalGenerationInFlight) {
    await ctx.reply("Сюрприз уже придумывается. Подожди немного ❤️");
    return;
  }

  weeklyProposalGenerationInFlight = true;
  try {
    const text = await generateGeminiText(
      buildWeeklySurprisePrompt(initiator, recipient),
      220,
      "Gemini weekly surprise"
    );
    if (!rememberUnique(recentInteractiveByType, initiator, text)) {
      throw new Error("Gemini repeated a recent surprise idea");
    }
    const token = crypto.randomBytes(6).toString("hex");
    const started = startWeeklyProposal(weeklySurpriseState, {
      token,
      initiatorId: initiator.id,
      recipientId: recipient.id,
      text
    });
    if (!started.started) {
      await ctx.reply(started.reason === "pending"
        ? "Уже есть предложение, которое ждёт ответа ❤️"
        : "Сюрприз этой недели уже принят ❤️");
      return;
    }

    scheduleWeeklyProposalExpiry(started.proposal);
    try {
      await bot.telegram.sendMessage(
        recipient.id,
        `🎁 ${initiator.name} предлагает тебе еженедельный сюрприз:\n\n${text}\n\nПримешь предложение?`,
        Markup.inlineKeyboard([[
          Markup.button.callback("❤️ Принять", `weekly:accept:${token}:${initiator.id}`),
          Markup.button.callback("❌ Отклонить", `weekly:decline:${token}:${initiator.id}`)
        ]])
      );
      await ctx.reply(`Предложение отправлено ${recipient.name}. Ждём ответ ❤️`);
    } catch (err) {
      const timer = weeklySurpriseTimers.get(token);
      if (timer) clearTimeout(timer);
      weeklySurpriseTimers.delete(token);
      if (weeklySurpriseState.active?.token === token) weeklySurpriseState.active = null;
      console.error("Could not deliver weekly surprise proposal:", err.message);
      await ctx.reply(`Не получилось отправить предложение ${recipient.name}. Попробуй ещё раз позже ❤️`);
    }
  } catch (err) {
    console.error("Weekly surprise generation failed:", err.message);
    await ctx.reply("Не получилось придумать сюрприз. Попробуй ещё раз позже ❤️");
  } finally {
    weeklyProposalGenerationInFlight = false;
  }
}

async function resolveWeeklySurpriseAction(ctx, decision, token, initiatorId) {
  const actor = ctx.state.profile;
  const initiator = getUserProfile(initiatorId);
  if (!initiator || initiator.id === actor.id || getPartnerProfile(initiator).id !== actor.id) {
    await ctx.answerCbQuery("Эта кнопка предназначена другому получателю.", { show_alert: true });
    return;
  }
  const result = resolveWeeklyProposal(
    weeklySurpriseState,
    token,
    actor.id,
    decision === "accept" ? "accept" : "decline"
  );

  if (result.reason === "already_resolved") {
    await ctx.answerCbQuery("Это предложение уже обработано.");
    await ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {});
    return;
  }
  if (result.reason === "stale" || result.reason === "expired") {
    const timer = weeklySurpriseTimers.get(token);
    if (timer) clearTimeout(timer);
    weeklySurpriseTimers.delete(token);
    await ctx.answerCbQuery("Предложение больше не действует.");
    await ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {});
    await ctx.reply("⌛ Предложение больше не действует. Возможно, оно истекло или состояние сбросилось при перезапуске. Можно предложить новый сюрприз ❤️");
    await sendWeeklyNotice(initiator.id, "⌛ Предложение больше не действует: ответа не поступило. Можно попробовать снова!");
    return;
  }
  if (result.reason === "not_recipient") {
    await ctx.answerCbQuery("Эта кнопка предназначена другому получателю.", { show_alert: true });
    return;
  }
  if (!result.resolved) {
    await ctx.answerCbQuery("Не получилось обработать ответ. Попробуй снова.", { show_alert: true });
    return;
  }

  const timer = weeklySurpriseTimers.get(token);
  if (timer) clearTimeout(timer);
  weeklySurpriseTimers.delete(token);
  await ctx.answerCbQuery(decision === "accept" ? "Сюрприз принят ❤️" : "Ответ отправлен");
  await ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {});

  const messages = buildWeeklyResolutionMessages(initiator, actor, decision);
  await sendWeeklyNotice(initiator.id, messages.initiator);
  await sendWeeklyNotice(actor.id, messages.recipient);
}

bot.command("menu", async (ctx) => {
  await ctx.reply(
    "Выбери, что хочешь ❤️",
    Markup.inlineKeyboard(MAIN_MENU_ACTIONS.map(action => {
      const button = {
        newletter: () => Markup.button.callback("💌 Получить новое письмо", "get_new_letter"),
        prediction: () => Markup.button.callback("🔮 Получить предсказание", "get_prediction"),
        envelope: () => Markup.button.callback("💌 Секретный конверт", "fun:envelope"),
        game: () => Markup.button.webApp("🎲 Игры для двоих", miniAppBase() + "/games/"),
        weeklySurprise: () => Markup.button.callback("🎁 Еженедельный сюрприз", "weekly_surprise"),
      }[action];
      return [button()];
    }))
  );
});

bot.start(async (ctx) => {
  const profile = ctx.state.profile;
  const greeting = profile.id === "2018997626"
    ? "Елизавета, Кирилл старался для тебя! 🥹❤️\n\n💌 Для тебя есть кое-что особенное.\nНажми кнопку ниже, чтобы открыть секретное послание."
    : "Кирилл, Лиза приготовила для тебя кое-что особенное ❤️\n\nНажми кнопку ниже, чтобы открыть ваше послание.";
  await ctx.reply(
    greeting,
    Markup.inlineKeyboard([
      [Markup.button.callback("💌 Секретный конверт", "fun:envelope")]
    ])
  );
});

bot.on("text", async ctx => {
  const userText = ctx.message.text;
  if (userText.startsWith("/")) return;
  await handleChatMessage(ctx, userText);
});

bot.on("photo", async ctx => {
  const photos = ctx.message.photo || [];
  const photo = photos[photos.length - 1];
  await handleImageMessage(ctx, photo, "image/jpeg", ctx.message.caption || "");
});

bot.on("document", async ctx => {
  const document = ctx.message.document;
  const mimeType = String(document?.mime_type || "").toLowerCase();
  if (!["image/jpeg", "image/png", "image/webp"].includes(mimeType)) return;
  await handleImageMessage(ctx, document, mimeType, ctx.message.caption || "");
});

async function handleImageMessage(ctx, image, mimeType, caption) {
  const profile = ctx.state.profile;
  if (!image?.file_id) return;
  if (Number.isFinite(image.file_size) && image.file_size > IMAGE_MAX_BYTES) {
    await ctx.reply("Изображение слишком большое. Отправь, пожалуйста, картинку до 8 МБ ❤️");
    return;
  }
  const limit = allowRequest(chatRateLimits, profile.id);
  if (!limit.allowed) {
    await ctx.reply("Давай чуть помедленнее ❤️ Попробуй отправить изображение через минутку.");
    return;
  }

  await ctx.sendChatAction("typing");
  try {
    const fileUrl = await ctx.telegram.getFileLink(image.file_id);
    const imageResponse = await fetch(fileUrl, { signal: AbortSignal.timeout(15_000) });
    const imageBytes = await readResponseWithLimit(imageResponse, IMAGE_MAX_BYTES);
    const userText = caption.trim() || "Посмотри на это изображение и помоги мне разобраться, что здесь происходит.";
    const history = conversationsByUser.get(profile.id) || [];
    const answer = await requestGemini(
      createImageChatPayload(profile, history, userText, imageBytes.toString("base64"), mimeType),
      "Gemini image conversation",
      60_000
    );
    if (containsSensitiveMaterial(answer, [BOT_TOKEN, GEMINI_API_KEY])) {
      console.error(`Sensitive image output blocked for ${profile.name}`);
      await ctx.reply(SECURITY_REFUSAL);
      return;
    }
    appendImageExchange(conversationsByUser, profile.id, userText, answer, imageBytes.toString("base64"), mimeType);
    await ctx.reply(answer);
  } catch (err) {
    console.error(`Image message processing failed for ${profile.name}:`, err.message);
    await ctx.reply("Не получилось разобрать изображение. Попробуй отправить его ещё раз ❤️");
  }
}

bot.on("voice", async ctx => {
  const voice = ctx.message.voice;
  const rejection = getVoiceRejection(voice);
  if (rejection) {
    await ctx.reply(rejection);
    return;
  }

  const profile = ctx.state.profile;
  const limit = allowRequest(chatRateLimits, profile.id);
  if (!limit.allowed) {
    await ctx.reply("Давай чуть помедленнее ❤️ Попробуй написать через минутку.");
    return;
  }

  await ctx.sendChatAction("record_voice");
  try {
    const fileUrl = await ctx.telegram.getFileLink(voice.file_id);
    const audioResponse = await fetch(fileUrl, { signal: AbortSignal.timeout(12_000) });
    const audioBytes = await readResponseWithLimit(audioResponse, VOICE_MAX_BYTES);
    const transcription = await requestGemini(
      createTranscriptionPayload(audioBytes.toString("base64"), getVoiceMimeType(voice)),
      "Gemini voice transcription",
      15_000
    );
    const spokenText = transcription.trim();
    if (!spokenText) {
      await ctx.reply("Не получилось разобрать речь. Попробуй отправить голосовое ещё раз, пожалуйста ❤️");
      return;
    }
    await handleChatMessage(ctx, spokenText, { rateLimitChecked: true });
  } catch (err) {
    console.error(`Voice message processing failed for ${profile.name}:`, err.message);
    await ctx.reply("Не получилось распознать голосовое. Попробуй отправить его ещё раз ❤️");
  }
});

async function handleChatMessage(ctx, userText, { rateLimitChecked = false } = {}) {
  const profile = ctx.state.profile;
  if (isMessageTooLong(userText)) {
    await ctx.reply(`Сообщение длинновато для меня. Пришли, пожалуйста, не больше ${MAX_MESSAGE_LENGTH} символов.`);
    return;
  }
  if (isRestrictedControlRequest(userText)) {
    await ctx.reply(SECURITY_REFUSAL);
    return;
  }
  if (!rateLimitChecked) {
    const limit = allowRequest(chatRateLimits, profile.id);
    if (!limit.allowed) {
      await ctx.reply("Давай чуть помедленнее ❤️ Попробуй написать через минутку.");
      return;
    }
  }

  await ctx.sendChatAction("typing");
  try {
    const history = conversationsByUser.get(profile.id) || [];
    const answer = await generateChatReply(profile, history, userText);
    if (containsSensitiveMaterial(answer, [BOT_TOKEN, GEMINI_API_KEY])) {
      console.error(`Sensitive output blocked for ${profile.name}`);
      await ctx.reply(SECURITY_REFUSAL);
      return;
    }
    appendExchange(conversationsByUser, profile.id, userText, answer);
    await ctx.reply(answer);
  } catch (err) {
    console.error(`AI conversation failed for ${profile.name}:`, err.message);
    if (err.status === 429 && /quota|billing|exceeded your current quota/i.test(err.message)) {
      await ctx.reply("Сейчас не могу выполнить запрос: Google AI исчерпал доступную квоту API (HTTP 429). Нужно проверить лимиты и billing в Google AI Studio. Я не буду повторять запрос впустую.");
      return;
    }
    await ctx.reply("Я немного запутался и не смог ответить. Попробуй ещё раз чуть позже ❤️");
  }
}


bot.command("newletter", async (ctx) => {
  await ctx.reply("Готовлю для тебя новое письмо… 💌");
  const sent = await generateAndSendWithRetry(
    () => generateLetter(ctx.state.profile),
    (text) => text,
    ctx.chat.id,
    `${ctx.state.profile.name} on-demand love letter`
  );
  if (!sent) await ctx.reply("Не получилось подготовить письмо. Попробуй ещё раз ❤️");
});

bot.command("prediction", async (ctx) => {
  await ctx.reply("Готовлю твой персональный гороскоп… 🔮");
  const sent = await generateAndSendWithRetry(
    () => generateHoroscope(ctx.state.profile),
    (text) => "🔮 Твой гороскоп на сегодня\n\n" + text,
    ctx.chat.id,
    `${ctx.state.profile.name} on-demand horoscope`
  );
  if (!sent) await ctx.reply("Не получилось подготовить гороскоп. Попробуй ещё раз ✨");
});

bot.action("get_new_letter", async (ctx) => {
  await ctx.answerCbQuery("Готовлю для тебя новое письмо… 💌");
  const sent = await generateAndSendWithRetry(
    () => generateLetter(ctx.state.profile),
    (text) => text,
    ctx.chat.id,
    `${ctx.state.profile.name} button love letter`
  );
  if (!sent) {
    await ctx.reply("Не получилось подготовить письмо. Попробуй нажать кнопку ещё раз ❤️");
  }
});

bot.action("get_prediction", async (ctx) => {
  await ctx.answerCbQuery("Заглядываю в твоё предсказание… 🔮");
  const sent = await generateAndSendWithRetry(
    () => generateHoroscope(ctx.state.profile),
    (text) => "🔮 Твой гороскоп на сегодня\n\n" + text,
    ctx.chat.id,
    `${ctx.state.profile.name} button horoscope`
  );
  if (!sent) {
    await ctx.reply("Не получилось подготовить гороскоп. Попробуй нажать кнопку ещё раз ✨");
  }
});

const recentLettersByUser = new Map();
const recentHoroscopesByUser = new Map();

function getTodayInKyiv() {
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Europe/Kyiv",
    weekday: "long",
    day: "numeric",
    month: "long"
  }).format(new Date());
}

async function generateGeminiText(prompt, maxOutputTokens, label) {
  return requestGemini({
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { temperature: 1.0, maxOutputTokens }
  }, label);
}

async function requestGemini(payload, label, timeoutMs = 40_000) {
  if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not configured");

  const retryDelays = [2000, 5000, 10000];
  const retryableStatuses = new Set([429, 500, 502, 503, 504]);

  for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
    try {
      const response = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" + encodeURIComponent(GEMINI_API_KEY),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(timeoutMs)
        }
      );

      if (!response.ok) {
        const rawDetails = await response.text();
        let parsedDetails;
        try {
          parsedDetails = JSON.parse(rawDetails);
        } catch {
          parsedDetails = null;
        }

        // Keep Google error details for diagnosis without exposing the API key.
        const diagnosticDetails = (parsedDetails ? JSON.stringify(parsedDetails) : rawDetails)
          .replaceAll(GEMINI_API_KEY, "[REDACTED_API_KEY]")
          .replaceAll("?key=" + GEMINI_API_KEY, "?key=[REDACTED]");
        const error = new Error(`${label} API error ${response.status}: ${diagnosticDetails.slice(0, 6000)}`);
        error.status = response.status;
        error.apiDetails = parsedDetails?.error || parsedDetails;
        console.error(`${label} Google API response (HTTP ${response.status}):`, diagnosticDetails.slice(0, 6000));
        throw error;
      }

      const data = await response.json();
      const candidate = data.candidates?.[0];
      const text = candidate?.content?.parts?.map(part => part.text || "").join("").trim();
      if (!text) throw new Error(`${label} returned empty content`);

      return text;
    } catch (err) {
      const isTimeout = err.name === "TimeoutError" || err.name === "AbortError";
      const isNetworkError = err instanceof TypeError;
      const isQuotaExceeded = /quota|billing|exceeded your current quota/i.test(err.message);
      const shouldRetry = !isQuotaExceeded && (retryableStatuses.has(err.status) || isTimeout || isNetworkError);

      if (!shouldRetry || attempt === retryDelays.length) {
        throw err;
      }

      const delay = retryDelays[attempt];
      console.warn(
        `${label} temporary failure (attempt ${attempt + 1}/${retryDelays.length + 1}); retrying in ${delay / 1000}s:`,
        err.message
      );
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }

  throw new Error(`${label} failed after all retry attempts`);
}

async function generateChatReply(profile, history, userText) {
  const text = await requestGemini(createChatPayload(profile, history, userText), "Gemini conversation");
  return text.slice(0, 3500);
}

async function generateInteractive(profile, type, mood) {
  const text = await generateGeminiText(buildInteractivePrompt(type, profile, mood), 220, `Gemini ${type}`);
  if (!rememberUnique(recentInteractiveByType, profile, text)) {
    throw new Error(`Gemini generated a repeated ${type}; requesting a fresh one`);
  }
  return text;
}

async function generateLetter(profile) {
  if (!profile) throw new Error("Known user profile is required");
  const text = await generateGeminiText(buildLetterPrompt(profile), 180, "Gemini letter");
  if (!rememberUnique(recentLettersByUser, profile, text)) {
    throw new Error("Gemini generated a repeated letter; requesting a fresh one");
  }
  return "💌 Почта любви\n\n" + text;
}

async function generateHoroscope(profile) {
  if (!profile) throw new Error("Known user profile is required");
  const text = await generateGeminiText(
    buildHoroscopePrompt(profile, getTodayInKyiv()),
    300,
    "Gemini horoscope"
  );
  if (!rememberUnique(recentHoroscopesByUser, profile, text)) {
    throw new Error("Gemini generated a repeated horoscope; requesting a fresh one");
  }
  return text;
}
async function generateAndSendWithRetry(generator, formatMessage, chatId, label, extra) {
  const delays = [0, 5000, 15000];
  for (let attempt = 0; attempt < delays.length; attempt++) {
    if (delays[attempt]) await new Promise(resolve => setTimeout(resolve, delays[attempt]));
    try {
      // Generate fresh content for each attempt; never resend the previous text.
      const text = await generator();
      const sent = await bot.telegram.sendMessage(chatId, formatMessage(text), extra);
      if (!sent || !sent.message_id) throw new Error("Telegram did not return a message_id");
      console.log(`${label} accepted by Telegram; message_id=${sent.message_id}; attempt=${attempt + 1}`);
      return true;
    } catch (err) {
      console.error(`${label} attempt ${attempt + 1}/${delays.length} failed:`, err.message);
    }
  }
  console.error(`${label} was not confirmed by Telegram after all retry attempts.`);
  return false;
}

const dailyDeliveryByUser = new Map();
let dailySendInFlight = false;

async function sendDailyContent() {
  if (dailySendInFlight) return;
  dailySendInFlight = true;
  const kyivDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Kyiv",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());

  try {
    await Promise.all(getDailyRecipients(CHAT_ID).map(async ({ profile, chatId }) => {
      const delivery = await deliverDailyForRecipient(
        dailyDeliveryByUser,
        profile.id,
        kyivDate,
        item => item === "letter"
          ? generateAndSendWithRetry(
            () => generateLetter(profile),
            text => text,
            chatId,
            `${profile.name} daily love letter`
          )
          : generateAndSendWithRetry(
            () => generateHoroscope(profile),
            text => `🔮 Гороскоп для ${profile.name} на сегодня\n\n${text}`,
            chatId,
            `${profile.name} daily horoscope`
          )
      );
      if (delivery.complete) {
        console.log(`Daily letter and horoscope confirmed for ${profile.name} on ${kyivDate}`);
      }
    }));
  } finally {
    dailySendInFlight = false;
  }
}
// Every day at midnight in Kyiv. Render must keep this service running.
cron.schedule("0 0 * * *", sendDailyContent, { timezone: "Europe/Kyiv" });

// One-time catch-up for Liza: the service restarted after Kyiv midnight.
setTimeout(async () => {
  const liza = getDailyRecipients(CHAT_ID).find(({ profile }) => String(profile.id) === "2018997626");
  if (!liza) {
    console.error("Daily catch-up skipped: Liza profile was not found.");
    return;
  }
  const kyivDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Kyiv", year: "numeric", month: "2-digit", day: "2-digit"
  }).format(new Date());
  const result = await deliverDailyForRecipient(dailyDeliveryByUser, liza.profile.id, kyivDate, item =>
    item === "letter"
      ? generateAndSendWithRetry(() => generateLetter(liza.profile), text => text, liza.chatId, "Liza manual daily catch-up letter")
      : generateAndSendWithRetry(() => generateHoroscope(liza.profile), text => "🔮 Гороскоп для Лизы на сегодня\\n\\n" + text, liza.chatId, "Liza manual daily catch-up horoscope")
  );
  console.log("Liza daily catch-up result:", JSON.stringify({ date: kyivDate, letterSent: result.letterSent, horoscopeSent: result.horoscopeSent }));
}, 5000).unref?.();

const server = app.listen(PORT, () => {
  console.log(`Server listening on ${PORT}`);

  if (!RENDER_EXTERNAL_URL) {
    console.error("RENDER_EXTERNAL_URL is missing; cannot configure Telegram webhook.");
    return;
  }

  const webhookUrl = RENDER_EXTERNAL_URL.replace(/\/$/, "") + WEBHOOK_PATH;
  bot.telegram.setWebhook(webhookUrl, { secret_token: WEBHOOK_SECRET })
    .then(() => console.log("Telegram webhook configured:", webhookUrl))
    .catch((err) => console.error("Could not configure Telegram webhook:", err));
});

process.once("SIGINT", () => server.close(() => process.exit(0)));
process.once("SIGTERM", () => server.close(() => process.exit(0)));
