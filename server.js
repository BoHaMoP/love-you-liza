const express = require("express");
const { Telegraf, Markup } = require("telegraf");
const cron = require("node-cron");

const BOT_TOKEN = process.env.BOT_TOKEN;
const WEBAPP_URL = process.env.WEBAPP_URL;
const CHAT_ID = process.env.CHAT_ID;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const PORT = process.env.PORT || 3000;

if (!BOT_TOKEN || !WEBAPP_URL) {
  console.error("Set BOT_TOKEN and WEBAPP_URL environment variables.");
  process.exit(1);
}

const app = express();
app.use(express.static("public"));
app.get("/health", (_req, res) => res.status(200).send("ok"));

const bot = new Telegraf(BOT_TOKEN);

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
    const index = Math.floor(Math.random() * fallbackLetters.length);
    letter = "💌 Почта любви\n\n" + fallbackLetters[index];
  }

  try {
    prediction = await generatePrediction();
  } catch (err) {
    console.error("Test prediction generation failed; using fallback:", err.message);
    const index = Math.floor(Math.random() * fallbackPredictions.length);
    prediction = fallbackPredictions[index];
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

const fallbackLetters = [
  "Пусть эта ночь напомнит тебе: где бы я ни был, мои самые тёплые мысли всё равно находят дорогу к тебе. Спокойной ночи, Лиза. ❤️",
  "Если бы у меня была возможность сохранить один момент навсегда, я бы выбрал любой, в котором ты улыбаешься. Ты делаешь мой мир светлее. 💌",
  "Маленькое напоминание посреди ночи: ты невероятная. И я очень рад, что именно ты есть в моей жизни. ❤️",
  "Пусть тебе приснится что-нибудь доброе. А если вдруг во сне понадобится обнимашка — считай, что я уже рядом. 🫶",
  "Я не обещаю быть идеальным, но обещаю снова и снова выбирать тебя, заботиться о тебе и находить причины улыбаться вместе. Люблю. ❤️",
  "Знаешь, что у меня получается лучше всего? Находить новые причины влюбляться в тебя. И сегодня их снова достаточно. 😘",
  "Пусть завтра будет лёгким, день — добрым, а настроение — прекрасным. И помни: есть человек, который очень тобой дорожит. Это я. 💗"
];

const fallbackPredictions = [
  "Сегодня тебя ждёт приятный момент, который поднимет настроение. ❤️",
  "День принесёт хороший повод улыбнуться — не пропусти его.",
  "Сегодня всё сложится особенно удачно в одном маленьком, но важном для тебя деле.",
  "Тебя ждёт тёплый разговор или неожиданное приятное сообщение. 💌",
  "Сегодня отличный день, чтобы немного побаловать себя и никуда не спешить.",
  "В этот день рядом окажется человек, который сделает его чуточку лучше.",
  "Сегодняшний день подарит тебе повод гордиться собой. ✨",
  "Тебя ждёт маленькая радость, которая появится совсем неожиданно."
];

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
    const index = Math.floor(Math.random() * fallbackLetters.length);
    letter = "💌 Почта любви\n\n" + fallbackLetters[index];
  }

  try {
    prediction = await generatePrediction();
    console.log("Generated today's prediction with Gemini.");
  } catch (err) {
    console.error("AI prediction generation failed; using a fallback:", err.message);
    const index = Math.floor(Math.random() * fallbackPredictions.length);
    prediction = fallbackPredictions[index];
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
