"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const server = fs.readFileSync(path.join(__dirname, "../server.js"), "utf8");

test("Gemini chat and image replies use the shared Telegram formatter", () => {
  assert.ok(server.includes('require("./lib/telegram-format")'));
  assert.ok(server.includes("function replyWithGeminiText(ctx, text, extra = {})"));
  assert.ok(server.includes('ctx.reply(prepareTelegramHtml(text), { ...extra, parse_mode: "HTML" })'));
  assert.ok(!server.includes("ctx.reply(answer)"));
});

test("letters, horoscopes and interactive Gemini replies use HTML parse mode", () => {
  assert.ok(server.includes('prepareTelegramHtml(formatMessage(text)), { ...(extra || {}), parse_mode: "HTML" }'));
});

test("weekly surprise keeps its inline keyboard while formatting generated text", () => {
  assert.ok(server.includes("prepareTelegramHtml(`🎁 ${initiator.name} предлагает тебе еженедельный сюрприз:"));
  assert.ok(server.includes('Markup.inlineKeyboard([[\n          Markup.button.callback("❤️ Принять"'));
  assert.ok(server.includes('parse_mode: "HTML" }'));
});

test("weekly notices escape dynamic text safely", () => {
  assert.ok(server.includes('sendMessage(chatId, prepareTelegramHtml(text), { parse_mode: "HTML" })'));
});
