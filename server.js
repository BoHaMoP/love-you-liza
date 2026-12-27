const express = require("express");
const { Telegraf, Markup } = require("telegraf");

const BOT_TOKEN = process.env.BOT_TOKEN;
const WEBAPP_URL = process.env.WEBAPP_URL;
const PORT = process.env.PORT || 3000;

if (!BOT_TOKEN || !WEBAPP_URL) {
  console.error("Set BOT_TOKEN and WEBAPP_URL environment variables.");
  process.exit(1);
}

const app = express();
app.use(express.static("public"));
app.get("/health", (_req, res) => res.status(200).send("ok"));

const bot = new Telegraf(BOT_TOKEN);

// Keep the Telegram bot display name in sync with the project.
bot.telegram.setMyName("Елизавета").catch((err) => {
  console.error("Could not update Telegram bot name:", err.message);
});

bot.start(async (ctx) => {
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

app.listen(PORT, () => console.log(`Server listening on ${PORT}`));

bot.launch().then(() => console.log("Telegram bot is running"));
process.once("SIGINT", () => bot.stop("SIGINT"));
process.once("SIGTERM", () => bot.stop("SIGTERM"));
