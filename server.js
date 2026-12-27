const express = require("express");
const { Telegraf, Markup } = require("telegraf");
const cron = require("node-cron");

const BOT_TOKEN = process.env.BOT_TOKEN;
const WEBAPP_URL = process.env.WEBAPP_URL;
const CHAT_ID = process.env.CHAT_ID;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const UPSTASH_REDIS_REST_URL = process.env.UPSTASH_REDIS_REST_URL;
const UPSTASH_REDIS_REST_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
const PORT = process.env.PORT || 3000;

if (!BOT_TOKEN || !WEBAPP_URL) {
  console.error("Set BOT_TOKEN and WEBAPP_URL environment variables.");
  process.exit(1);
}

const app = express();
app.use(express.static("public"));
app.get("/health", (_req, res) => res.status(200).send("ok"));

const bot = new Telegraf(BOT_TOKEN);
const { fallbackLetters, fallbackPredictions } = require("./fallback-content");

async function getFallback(type) {
  if (!UPSTASH_REDIS_REST_URL || !UPSTASH_REDIS_REST_TOKEN) {
    throw new Error("Upstash Redis is not configured; refusing to reuse an untracked fallback.");
  }
  const key = `love-you-liza:fallback:${type}:used`;
  const response = await fetch(`${(UPSTASH_REDIS_REST_URL.endsWith("/") ? UPSTASH_REDIS_REST_URL.slice(0, -1) : UPSTASH_REDIS_REST_URL)}/incr/${encodeURIComponent(key)}`, {
    headers: { Authorization: `Bearer ${UPSTASH_REDIS_REST_TOKEN}` }
  });
  if (!response.ok) throw new Error(`Fallback counter storage error: ${response.status}`);
  const data = await response.json();
  const number = Number(data.result);
  const list = type === "letter" ? fallbackLetters : fallbackPredictions;
  if (!Number.isInteger(number) || number < 1) throw new Error("Invalid fallback counter response");
  if (number > list.length) throw new Error(`All ${list.length} fallback ${type}s have already been used`);
  return list[number - 1];
}

bot.telegram.setMyName("Елизавета").catch((err) => {
  console.error("Could not update Telegram bot name:", err.message);
});

bot.start(async (ctx) => {
  console.log("Telegram chat ID (set this as CHAT_ID in Render):", ctx.chat.id);
  await ctx.reply(
    "Елизавета, Кирилл старался для тебя! 🥹❤️\n\n💌 Для тебя есть кое-что особенное.\nНажми кнопку ниже, чтобы открыть секретное послание.",
    Markup.inlineKeyboard([
      Markup.button.webApp("❤️ Открыть секрет", WEBAPP_URL)
    ])
  );
});

bot.command("help", (ctx) =>
  ctx.reply("Отправь /start, чтобы получить кнопку с секретным посланием ❤️")
);

bot.command("testletter", async (ctx) => {
  if (!CHAT_ID) {
    await ctx.reply("Не задан CHAT_ID в настройках Render.");
    return;
  }

  await ctx.reply("Готовлю тестовое письмо для Лизы… 💌");

  let letter;
  let prediction;
  try {
    letter = await generateLetter();
  } catch (err) {
    console.error("Test letter generation failed; using fallback:", err.message);
    letter = "💌 Почта любви\n\n" + await getFallback("letter");
  }

  try {
    prediction = await generatePrediction();
  } catch (err) {
    console.error("Test prediction generation failed; using fallback:", err.message);
    prediction = await getFallback("prediction");
  }

  try {
    await bot.telegram.sendMessage(ctx.chat.id, "🧪 Тестовое письмо\n" + letter);
    await bot.telegram.sendMessage(ctx.chat.id, "🔮 Предсказание на сегодня\n" + prediction);
    await ctx.reply("Тестовое письмо отправлено тебе! ❤️");
  } catch (err) {
    console.error("Test letter delivery failed:", err.message);
    await ctx.reply("Не удалось отправить письмо. Проверь CHAT_ID и логи Render.");
  }
});

async function generateLetter() {
  if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not configured");

  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + encodeURIComponent(GEMINI_API_KEY),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: "Напиши одно короткое, искреннее и непохожее на шаблон романтическое письмо для девушки по имени Лиза от её любимого Кирилла. Язык: русский. 2–4 предложения. Каждый раз выбирай новое настроение или тему: нежность, благодарность, лёгкий юмор, поддержка, воспоминание, восхищение или уют. Не выдумывай конкретные общие события, которых тебе не сообщали. Без заголовка и без кавычек. Только текст письма."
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


async function generatePrediction() {
  if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not configured");

  const today = new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Europe/Kyiv",
    weekday: "long",
    day: "numeric",
    month: "long"
  }).format(new Date());

  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + encodeURIComponent(GEMINI_API_KEY),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: "Составь одно короткое позитивное развлекательное предсказание для девушки по имени Лиза на текущий день (" + today + "). Язык: русский. 1–2 предложения. Каждый раз выбирай новую тему и формулировку: приятная неожиданность, удача в небольшом деле, хорошее настроение, интересная встреча, вдохновение, отдых или маленькая радость. Предсказание должно звучать естественно, тепло и конкретно, но не обещать гарантированных событий и не касаться здоровья, денег, опасностей или серьёзных жизненных решений. Никаких подсказок, пояснений, обращений от имени Кирилла или дополнительных комментариев. Без заголовка и кавычек. Только текст предсказания."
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
  return text;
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

  let letter;
  let prediction;
  try {
    letter = await generateLetter();
    console.log("Generated a fresh letter with Gemini.");
  } catch (err) {
    console.error("AI letter generation failed; using a fallback:", err.message);
    letter = "💌 Почта любви\n\n" + await getFallback("letter");
  }

  try {
    prediction = await generatePrediction();
    console.log("Generated today's prediction with Gemini.");
  } catch (err) {
    console.error("AI prediction generation failed; using a fallback:", err.message);
    prediction = await getFallback("prediction");
  }

  try {
    await bot.telegram.sendMessage(CHAT_ID, letter);
    await bot.telegram.sendMessage(CHAT_ID, "🔮 Предсказание на сегодня\n" + prediction);
    lastSentDate = kyivDate;
    console.log("Daily love letter sent for", kyivDate);
  } catch (err) {
    console.error("Could not send daily love letter:", err.message);
  }
}

// Every day at midnight in Kyiv. Render must keep this service running.
cron.schedule("0 0 * * *", sendDailyLetter, { timezone: "Europe/Kyiv" });

app.listen(PORT, () => console.log(`Server listening on ${PORT}`));

bot.launch().then(() => console.log("Telegram bot is running"));
process.once("SIGINT", () => bot.stop("SIGINT"));
process.once("SIGTERM", () => bot.stop("SIGTERM"));
