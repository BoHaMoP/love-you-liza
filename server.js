const express = require("express");
const { Telegraf, Markup } = require("telegraf");
const cron = require("node-cron");
const crypto = require("crypto");
const {
  getUserProfile,
  getDailyRecipients,
  buildLetterPrompt,
  buildHoroscopePrompt,
  rememberUnique
} = require("./lib/personalization");
const {
  MAX_MESSAGE_LENGTH,
  VOICE_MAX_BYTES,
  SECURITY_REFUSAL,
  createChatPayload,
  createTranscriptionPayload,
  isRestrictedControlRequest,
  containsSensitiveMaterial,
  getVoiceRejection,
  getVoiceMimeType,
  isMessageTooLong,
  allowRequest,
  appendExchange
} = require("./lib/conversation");
const { buildInteractivePrompt } = require("./lib/interactive");
const { readResponseWithLimit } = require("./lib/voice");

const BOT_TOKEN = process.env.BOT_TOKEN;
const WEBAPP_URL = process.env.WEBAPP_URL;
const CHAT_ID = process.env.CHAT_ID;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const PORT = process.env.PORT || 3000;
const RENDER_EXTERNAL_URL = process.env.RENDER_EXTERNAL_URL;
const WEBHOOK_PATH = "/telegram/webhook";
const WEBHOOK_SECRET = crypto.createHash("sha256").update(BOT_TOKEN || "").digest("hex");

if (!BOT_TOKEN || !WEBAPP_URL) {
  console.error("Set BOT_TOKEN and WEBAPP_URL environment variables.");
  process.exit(1);
}

const app = express();
app.use(express.json());
app.use(express.static("public"));
app.get("/health", (_req, res) => res.status(200).send("ok"));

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

  if (ctx.chat?.type !== "private") {
    if (ctx.callbackQuery) {
      await ctx.answerCbQuery("Используй бота в личном чате ❤️").catch(() => {});
    }
    return;
  }

  ctx.state.profile = profile;
  return next();
});

app.post(WEBHOOK_PATH, async (req, res) => {
  if (req.get("X-Telegram-Bot-Api-Secret-Token") !== WEBHOOK_SECRET) {
    return res.sendStatus(403);
  }

  try {
    await bot.handleUpdate(req.body);
    return res.sendStatus(200);
  } catch (err) {
    console.error("Telegram webhook update failed:", err);
    return res.sendStatus(500);
  }
});
bot.telegram.setMyName("Почта любви").catch((err) => {
  console.error("Could not update Telegram bot name:", err.message);
});

bot.telegram.setMyCommands([
  { command: "start", description: "Открыть главное меню ❤️" },
  { command: "newletter", description: "Получить новое письмо 💌" },
  { command: "prediction", description: "Получить гороскоп 🔮" },
  { command: "clear", description: "Очистить память беседы 🧹" },
  { command: "surprises_on", description: "Включить дневные сюрпризы 🎁" },
  { command: "surprises_off", description: "Выключить дневные сюрпризы 🔕" },
]).catch((err) => {
  console.error("Could not register bot menu commands:", err.message);
});

bot.start(async (ctx) => {
  const profile = ctx.state.profile;
  const greeting = profile.id === "2018997626"
    ? "Елизавета, Кирилл старался для тебя! 🥹❤️\n\n💌 Для тебя есть кое-что особенное.\nНажми кнопку ниже, чтобы открыть секретное послание."
    : "Кирилл, Лиза приготовила для тебя кое-что особенное ❤️\n\nНажми кнопку ниже, чтобы открыть ваше послание.";
  await ctx.reply(
    greeting,
    Markup.inlineKeyboard([
      [Markup.button.webApp("❤️ Открыть секрет", WEBAPP_URL)],
      [Markup.button.callback("💌 Получить новое письмо", "get_new_letter")],
      [Markup.button.callback("🔮 Получить предсказание", "get_prediction")],
      [Markup.button.callback("💌 Секретный конверт", "fun:envelope")],
      [Markup.button.callback("🌈 Моё настроение", "fun:mood")],
      [Markup.button.callback("✨ Комплимент дня", "fun:compliment")],
      [Markup.button.callback("💬 Случайный вопрос", "fun:question")],
      [Markup.button.callback("🎁 Коробка сюрпризов", "fun:surprise")],
      [Markup.button.callback("🎲 Игра для двоих", "fun:game")]
    ])
  );
});

bot.command("help", (ctx) =>
  ctx.reply("Просто напиши мне — и поболтаем ❤️\n/newletter — письмо\n/prediction — гороскоп\n/clear — очистить память беседы\n/surprises_on и /surprises_off — дневные сюрпризы\n/start — показать все кнопки")
);

const conversationsByUser = new Map();
const chatRateLimits = new Map();
const recentInteractiveByType = new Map();
const surpriseEnabledByUser = new Map();

bot.command("clear", async ctx => {
  conversationsByUser.delete(ctx.state.profile.id);
  await ctx.reply("Память нашей беседы очищена. Начинаем с чистого листа ❤️\nУчти: история хранится только в памяти процесса и сбросится при его перезапуске.");
});

bot.command("surprises_on", async ctx => {
  surpriseEnabledByUser.set(ctx.state.profile.id, true);
  await ctx.reply("Сюрпризы включены. Я могу присылать не больше одного небольшого сюрприза в день и только с 09:00 до 21:00 по Киеву. Настройка сбросится при перезапуске.");
});

bot.command("surprises_off", async ctx => {
  surpriseEnabledByUser.set(ctx.state.profile.id, false);
  await ctx.reply("Автоматические сюрпризы выключены ❤️");
});

bot.action("fun:mood", async ctx => {
  await ctx.answerCbQuery();
  await ctx.reply("Какое у тебя сейчас настроение?", Markup.inlineKeyboard([
    [Markup.button.callback("🥰 Влюблённое", "mood:влюблённое"), Markup.button.callback("😊 Хорошее", "mood:хорошее")],
    [Markup.button.callback("😔 Грустное", "mood:грустное"), Markup.button.callback("😡 Злое", "mood:злое")],
    [Markup.button.callback("😴 Уставшее", "mood:уставшее"), Markup.button.callback("❤️ Хочу внимания", "mood:хочу внимания")]
  ]));
});

bot.action(/^mood:(.+)$/, async ctx => {
  const mood = ctx.match[1];
  await ctx.answerCbQuery("Подбираю тёплые слова…");
  await sendInteractiveReply(ctx, "mood", mood);
});

bot.action(/^fun:(envelope|compliment|question|surprise|game)$/, async ctx => {
  const type = ctx.match[1];
  await ctx.answerCbQuery("Придумываю кое-что для тебя…");
  await sendInteractiveReply(ctx, type);
});

async function sendInteractiveReply(ctx, type, mood) {
  const profile = ctx.state.profile;
  const text = await generateAndSendWithRetry(
    () => generateInteractive(profile, type, mood),
    value => value,
    ctx.chat.id,
    `${profile.name} interactive ${type}`
  );
  if (!text) await ctx.reply("Не получилось придумать ответ. Попробуй ещё раз чуть позже ❤️");
}

bot.on("text", async ctx => {
  const userText = ctx.message.text;
  if (userText.startsWith("/")) return;
  await handleChatMessage(ctx, userText);
});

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
  if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not configured");
  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" + encodeURIComponent(GEMINI_API_KEY),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 1.0, maxOutputTokens }
      })
    }
  );
  if (!response.ok) {
    const details = await response.text();
    throw new Error(`${label} API error ${response.status}: ${details.slice(0, 400)}`);
  }
  const data = await response.json();
  const text = data.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
  if (!text) throw new Error(`${label} returned empty content`);
  return text;
}

async function requestGemini(payload, label, timeoutMs = 20_000) {
  if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not configured");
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
    const details = await response.text();
    throw new Error(`${label} API error ${response.status}: ${details.slice(0, 300)}`);
  }
  const data = await response.json();
  const text = data.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
  if (!text) throw new Error(`${label} returned empty content`);
  return text;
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
async function generateAndSendWithRetry(generator, formatMessage, chatId, label) {
  const delays = [0, 5000, 15000];
  for (let attempt = 0; attempt < delays.length; attempt++) {
    if (delays[attempt]) await new Promise(resolve => setTimeout(resolve, delays[attempt]));
    try {
      // Generate fresh content for each attempt; never resend the previous text.
      const text = await generator();
      const sent = await bot.telegram.sendMessage(chatId, formatMessage(text));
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

const lastSentDateByUser = new Map();

async function sendDailyContent() {
  const kyivDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Kyiv",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());

  for (const { profile, chatId } of getDailyRecipients(CHAT_ID)) {
    if (lastSentDateByUser.get(profile.id) === kyivDate) continue;

    const letterSent = await generateAndSendWithRetry(
      () => generateLetter(profile),
      text => text,
      chatId,
      `${profile.name} daily love letter`
    );
    const horoscopeSent = await generateAndSendWithRetry(
      () => generateHoroscope(profile),
      text => `🔮 Гороскоп для ${profile.name} на сегодня\n\n${text}`,
      chatId,
      `${profile.name} daily horoscope`
    );

    if (letterSent && horoscopeSent) {
      lastSentDateByUser.set(profile.id, kyivDate);
      console.log(`Daily letter and horoscope confirmed for ${profile.name} on ${kyivDate}`);
    }
  }
}
// Every day at midnight in Kyiv. Render must keep this service running.
cron.schedule("0 0 * * *", sendDailyContent, { timezone: "Europe/Kyiv" });

const lastSurpriseDateByUser = new Map();
cron.schedule("0 12 * * *", async () => {
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Kyiv", year: "numeric", month: "2-digit", day: "2-digit"
  }).format(new Date());
  for (const { profile, chatId } of getDailyRecipients(CHAT_ID)) {
    if (!surpriseEnabledByUser.get(profile.id) || lastSurpriseDateByUser.get(profile.id) === date) continue;
    const sent = await generateAndSendWithRetry(
      () => generateInteractive(profile, "surprise"),
      text => `🎁 Маленький сюрприз для тебя\n\n${text}`,
      chatId,
      `${profile.name} optional daily surprise`
    );
    if (sent) lastSurpriseDateByUser.set(profile.id, date);
  }
}, { timezone: "Europe/Kyiv" });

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
