const express = require("express");
const { Telegraf, Markup } = require("telegraf");
const cron = require("node-cron");
const crypto = require("crypto");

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

const TASKS_API_URL = (process.env.TASKS_API_URL || "").replace(/\/$/, "");
const TASKS_API_KEY = process.env.TASKS_API_KEY || "";
const ALLOWED_USERS = {
  "2018997626": { name: "Лиза" },
  "476515161": { name: "Кирилл" }
};
const pendingTaskAssignments = new Map();

function isAllowedUser(ctx) {
  return Boolean(ALLOWED_USERS[String(ctx.from?.id)]);
}

// Global access control: only Kirill and Liza may use the bot, and only in private chats.
bot.use(async (ctx, next) => {
  if (!isAllowedUser(ctx)) {
    if (ctx.callbackQuery) {
      await ctx.answerCbQuery("Этот бот доступен только Кириллу и Лизе ❤️").catch(() => {});
    } else if (ctx.chat?.type === "private" && ctx.from) {
      await ctx.reply("Извини, этот бот приватный ❤️");
    }
    return;
  }

  if (ctx.chat?.type !== "private") {
    if (ctx.callbackQuery) {
      await ctx.answerCbQuery("Используй бота в личном чате ❤️").catch(() => {});
    }
    return;
  }

  return next();
});

async function tasksRequest(path, options = {}) {
  if (!TASKS_API_URL || !TASKS_API_KEY) throw new Error("Tasks API is not configured");
  const response = await fetch(TASKS_API_URL + path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "X-Tasks-Key": TASKS_API_KEY,
      ...(options.headers || {})
    },
    signal: AbortSignal.timeout(8000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `Tasks API returned ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return data;
}

function tasksUnavailable(ctx) {
  return ctx.reply("Список задач временно недоступен, включи ноутбук!");
}

function tasksMenuKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback("📋 Задачи Лизы", "tasks_list_2018997626")],
    [Markup.button.callback("📋 Задачи Кирилла", "tasks_list_476515161")],
    [Markup.button.callback("➕ Поставить задачу", "tasks_add_menu")]
  ]);
}

function taskListKeyboard(tasks, viewerId) {
  return Markup.inlineKeyboard(tasks.filter(task => String(task.assignee_id) === viewerId).map(task => [
    Markup.button.callback("✅ Выполнено: " + task.text.slice(0, 35), "task_done_" + task.id)
  ]));
}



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
  { command: "prediction", description: "Получить предсказание 🔮" },
]).catch((err) => {
  console.error("Could not register bot menu commands:", err.message);
});

bot.start(async (ctx) => {
  console.log("Telegram chat ID (set this as CHAT_ID in Render):", ctx.chat.id);
  await ctx.reply(
    "Елизавета, Кирилл старался для тебя! 🥹❤️\n\n💌 Для тебя есть кое-что особенное.\nНажми кнопку ниже, чтобы открыть секретное послание.",
    Markup.inlineKeyboard([
      [Markup.button.webApp("❤️ Открыть секрет", WEBAPP_URL)],
      [Markup.button.callback("💌 Получить новое письмо", "get_new_letter")],
      [Markup.button.callback("🔮 Получить предсказание", "get_prediction")],
      [Markup.button.callback("📋 Наши задачи", "tasks_menu")]
    ])
  );
});

bot.command("help", (ctx) =>
  ctx.reply("Отправь /start, чтобы получить кнопку с секретным посланием ❤️")
);

bot.command("newletter", async (ctx) => {
  await ctx.reply("Готовлю для тебя новое письмо… 💌");
  const sent = await generateAndSendWithRetry(
    () => generateLetter(),
    (text) => text,
    ctx.chat.id,
    "menu love letter"
  );
  if (!sent) await ctx.reply("Не получилось подготовить письмо. Попробуй ещё раз ❤️");
});

bot.command("prediction", async (ctx) => {
  await ctx.reply("Готовлю твоё предсказание… 🔮");
  const sent = await generateAndSendWithRetry(
    () => generatePrediction(),
    (text) => "🔮 Предсказание на сегодня\n" + text,
    ctx.chat.id,
    "menu prediction"
  );
  if (!sent) await ctx.reply("Не получилось подготовить предсказание. Попробуй ещё раз ✨");
});

bot.action("get_new_letter", async (ctx) => {
  await ctx.answerCbQuery("Готовлю для тебя новое письмо… 💌");
  const sent = await generateAndSendWithRetry(
    () => generateLetter(),
    (text) => text,
    ctx.chat.id,
    "on-demand love letter"
  );
  if (!sent) {
    await ctx.reply("Не получилось подготовить письмо. Попробуй нажать кнопку ещё раз ❤️");
  }
});

bot.action("get_prediction", async (ctx) => {
  await ctx.answerCbQuery("Заглядываю в твоё предсказание… 🔮");
  const sent = await generateAndSendWithRetry(
    () => generatePrediction(),
    (text) => "🔮 Предсказание на сегодня\n" + text,
    ctx.chat.id,
    "on-demand prediction"
  );
  if (!sent) {
    await ctx.reply("Не получилось подготовить предсказание. Попробуй нажать кнопку ещё раз ✨");
  }
});


bot.action("tasks_menu", async (ctx) => {
  await ctx.answerCbQuery();
  if (!isAllowedUser(ctx)) return ctx.reply("Эта функция доступна только Кириллу и Лизе ❤️");
  await ctx.reply("Наши задачи ❤️\nВыбери, чьи задачи посмотреть, или поставь новую:", tasksMenuKeyboard());
});

bot.action("tasks_add_menu", async (ctx) => {
  await ctx.answerCbQuery();
  if (!isAllowedUser(ctx)) return ctx.reply("Эта функция доступна только Кириллу и Лизе ❤️");
  const me = String(ctx.from.id);
  const recipientId = me === "476515161" ? "2018997626" : "476515161";
  const recipient = ALLOWED_USERS[recipientId].name;
  pendingTaskAssignments.set(me, recipientId);
  await ctx.reply(`Что хочешь поручить ${recipient}? Напиши задачу одним сообщением.\n\nЧтобы отменить, отправь /cancel.`);
});

bot.action(/^tasks_list_(2018997626|476515161)$/, async (ctx) => {
  await ctx.answerCbQuery();
  if (!isAllowedUser(ctx)) return ctx.reply("Эта функция доступна только Кириллу и Лизе ❤️");
  const assigneeId = ctx.match[1];
  try {
    const data = await tasksRequest("/tasks?assignee_id=" + assigneeId);
    const assignee = ALLOWED_USERS[assigneeId].name;
    if (!data.tasks?.length) return ctx.reply(`У ${assignee} пока нет активных задач ❤️`, tasksMenuKeyboard());
    const lines = data.tasks.map((task, index) => `${index + 1}. ${task.text}\n   От: ${task.creator_name}`).join("\n\n");
    await ctx.reply(`📋 Активные задачи для ${assignee}:\n\n${lines}\n\nНажми «Выполнено», когда задача будет сделана.`, taskListKeyboard(data.tasks, String(ctx.from.id)));
  } catch (err) {
    console.error("Could not load tasks:", err.message);
    await tasksUnavailable(ctx);
  }
});

bot.action(/^task_done_(\d+)$/, async (ctx) => {
  await ctx.answerCbQuery();
  if (!isAllowedUser(ctx)) return ctx.reply("Эта функция доступна только Кириллу и Лизе ❤️");
  const taskId = Number(ctx.match[1]);
  try {
    const result = await tasksRequest("/tasks/" + taskId, {
      method: "DELETE",
      body: JSON.stringify({ actor_id: String(ctx.from.id) })
    });
    const task = result.task;
    await ctx.reply(`❤️ ${ALLOWED_USERS[String(ctx.from.id)].name} выполнил(а) задачу: ${task.text}`);
    await bot.telegram.sendMessage(task.creator_id, `${ALLOWED_USERS[String(ctx.from.id)].name} выполнил(а) твою задачу: ${task.text} ❤️`).catch(err => {
      console.error("Could not notify task creator:", err.message);
    });
  } catch (err) {
    console.error("Could not complete task:", err.message);
    if (err.status === 403) return ctx.reply("Отметить задачу выполненной может только тот, кому она поручена.");
    if (err.status === 404) return ctx.reply("Эта задача уже выполнена или удалена.");
    await tasksUnavailable(ctx);
  }
});

bot.command("cancel", async (ctx) => {
  pendingTaskAssignments.delete(String(ctx.from.id));
  await ctx.reply("Создание задачи отменено.");
});

bot.on("text", async (ctx, next) => {
  const userId = String(ctx.from.id);
  const assigneeId = pendingTaskAssignments.get(userId);
  if (!assigneeId) return next();
  if (!isAllowedUser(ctx)) {
    pendingTaskAssignments.delete(userId);
    return ctx.reply("Эта функция доступна только Кириллу и Лизе ❤️");
  }
  const text = String(ctx.message.text || "").trim();
  if (text.startsWith("/")) return next();
  if (!text || text.length > 500) {
    return ctx.reply("Напиши задачу длиной от 1 до 500 символов.");
  }
  pendingTaskAssignments.delete(userId);
  const creator = ALLOWED_USERS[userId];
  const assignee = ALLOWED_USERS[assigneeId];
  try {
    const data = await tasksRequest("/tasks", {
      method: "POST",
      body: JSON.stringify({
        text,
        creator_id: userId,
        creator_name: creator.name,
        assignee_id: assigneeId,
        assignee_name: assignee.name
      })
    });
    await ctx.reply(`Задача для ${assignee.name} добавлена ❤️\n\n«${data.task.text}»`);
    await bot.telegram.sendMessage(assigneeId, `💌 ${creator.name} поставил(а) тебе задачу:\n\n«${data.task.text}»`).catch(err => {
      console.error("Could not notify task assignee:", err.message);
    });
  } catch (err) {
    console.error("Could not create task:", err.message);
    await tasksUnavailable(ctx);
  }
});

async function generateLetter() {
  if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not configured");

  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" + encodeURIComponent(GEMINI_API_KEY),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: "Напиши одно короткое, искреннее и непохожее на шаблон романтическое письмо для девушки по имени Лиза от её любимого Кирилла. Язык: русский. 2–4 предложения. Каждый раз выбирай новое настроение или тему: нежность, благодарность, лёгкий юмор, поддержка, воспоминание, восхищение или уют. Не выдумывай конкретные общие события, которых тебе не сообщали. Добавь 1–3 уместных эмодзи прямо в текст, например ❤️ 🥰 😘 🌷 ✨ 🫶 💌, подбирая их под настроение письма; не перегружай текст. Без заголовка и без кавычек. Только текст письма."
          }]
        }],
        generationConfig: { temperature: 1.0, maxOutputTokens: 180 }
      })
    }
  );

  if (!response.ok) {
    const details = await response.text();
    throw new Error("Gemini API error " + response.status + ": " + details.slice(0, 400));
  }

  const data = await response.json();
  const text = data.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
  if (!text) throw new Error("Gemini returned an empty letter");
  return "💌 Почта любви\n\n" + text;
}


const recentPredictions = [];

function normalizePrediction(text) {
  return text.toLocaleLowerCase("ru-RU").replace(/[^\p{L}\p{N}\s]/gu, "").replace(/\s+/g, " ").trim();
}

async function generatePrediction() {
  if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not configured");

  const today = new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Europe/Kyiv",
    weekday: "long",
    day: "numeric",
    month: "long"
  }).format(new Date());

  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" + encodeURIComponent(GEMINI_API_KEY),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: "Составь одно короткое позитивное развлекательное предсказание в стиле лёгкого доброго гороскопа для девушки по имени Лиза на текущий день (" + today + "). Язык: русский. 1–2 предложения. Варьируй темы и чередуй их, не зацикливайся на утре, кофе и встречах: финансы и покупки (например, приятная экономия, удачный выбор, небольшой денежный бонус или выгодная находка — только как шуточный позитивный прогноз, без обещаний дохода и советов об инвестициях); работа и дела; отношения и общение; дом и уют; планы и поездки; вдохновение и творчество; отдых и настроение; маленькие случайные удачи и приятные сюрпризы. В каждом предсказании выбирай одну основную тему и новую формулировку. Не делай все прогнозы про утро или кофе; упоминай их редко и только если это действительно подходит. Предсказание должно звучать естественно, тепло, немного загадочно и конкретно, как персональный гороскоп, но не обещать гарантированных событий и не касаться здоровья, опасностей или серьёзных жизненных решений. Добавь 1–2 подходящих эмодзи, не перегружая текст. Никаких подсказок, пояснений, обращений от имени Кирилла или дополнительных комментариев. Без заголовка и кавычек. Только текст предсказания. ОБЯЗАТЕЛЬНО: придумай полностью новое предсказание, не повторяй и не перефразируй предыдущие варианты. Уже использованные предсказания: " + (recentPredictions.length ? recentPredictions.slice(0, 10).join(" | ") : "пока нет") + "."
          }]
        }],
        generationConfig: { temperature: 1.1, maxOutputTokens: 100 }
      })
    }
  );

  if (!response.ok) {
    const details = await response.text();
    throw new Error("Gemini prediction error " + response.status + ": " + details.slice(0, 400));
  }

  const data = await response.json();
  const text = data.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
  if (!text) throw new Error("Gemini returned an empty prediction");

  const normalized = normalizePrediction(text);
  if (recentPredictions.some(previous => normalizePrediction(previous) === normalized)) {
    throw new Error("Gemini generated a duplicate prediction; requesting a fresh one");
  }

  recentPredictions.unshift(text);
  if (recentPredictions.length > 20) recentPredictions.pop();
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

let lastSentDate = null;

async function sendDailyLetter() {
  if (!CHAT_ID) {
    console.error("Daily letter skipped: set CHAT_ID in Render environment variables.");
    return;
  }

  const kyivDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Kyiv",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());

  if (lastSentDate === kyivDate) return;

  const letterSent = await generateAndSendWithRetry(
    () => generateLetter(),
    (text) => text,
    CHAT_ID,
    "daily love letter"
  );
  if (!letterSent) return;

  const predictionSent = await generateAndSendWithRetry(
    () => generatePrediction(),
    (text) => "🔮 Предсказание на сегодня\n" + text,
    CHAT_ID,
    "daily prediction"
  );
  if (!predictionSent) return;

  lastSentDate = kyivDate;
  console.log("Daily letter and prediction confirmed by Telegram for", kyivDate);
}

// Every day at midnight in Kyiv. Render must keep this service running.
cron.schedule("0 0 * * *", sendDailyLetter, { timezone: "Europe/Kyiv" });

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
