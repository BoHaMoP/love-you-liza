"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { getUserProfile } = require("../lib/personalization");
const {
  MAX_MESSAGE_LENGTH,
  buildConversationInstruction,
  buildChatContents,
  isMessageTooLong,
  allowRequest,
  appendExchange
} = require("../lib/conversation");
const { buildInteractivePrompt } = require("../lib/interactive");

test("conversation instruction identifies only the selected user", () => {
  assert.match(buildConversationInstruction(getUserProfile(476515161)), /общаешься с Кирилл/);
  assert.match(buildConversationInstruction(getUserProfile(2018997626)), /общаешься с Лиза/);
});

test("chat contents keep bounded role history and append the current message", () => {
  const history = Array.from({ length: 20 }, (_, index) => ({ role: "user", text: `m${index}` }));
  const contents = buildChatContents(history, "сейчас");
  assert.equal(contents.length, 13);
  assert.equal(contents.at(-1).parts[0].text, "сейчас");
  assert.equal(contents[0].parts[0].text, "m8");
});

test("conversations remain separate and keep only six exchanges", () => {
  const histories = new Map();
  appendExchange(histories, "476515161", "привет", "привет!");
  appendExchange(histories, "2018997626", "привет", "здравствуй!");
  for (let i = 0; i < 8; i++) appendExchange(histories, "476515161", `вопрос ${i}`, `ответ ${i}`);
  assert.equal(histories.get("476515161").length, 12);
  assert.equal(histories.get("2018997626").length, 2);
  assert.match(histories.get("2018997626")[1].text, /здравствуй/);
});

test("message limit and per-user rate limit are enforced independently", () => {
  assert.equal(isMessageTooLong("a".repeat(MAX_MESSAGE_LENGTH)), false);
  assert.equal(isMessageTooLong("a".repeat(MAX_MESSAGE_LENGTH + 1)), true);
  const limits = new Map();
  for (let i = 0; i < 8; i++) assert.equal(allowRequest(limits, "476515161", 1000 + i).allowed, true);
  assert.equal(allowRequest(limits, "476515161", 1010).allowed, false);
  assert.equal(allowRequest(limits, "2018997626", 1010).allowed, true);
});

test("interactive prompts include user and selected mood, without a progress system", () => {
  const kirill = getUserProfile(476515161);
  assert.match(buildInteractivePrompt("mood", kirill, "грустное"), /Кирилл.*грустное/);
  assert.match(buildInteractivePrompt("game", kirill), /Кирилл/);
  assert.throws(() => buildInteractivePrompt("unknown", kirill), /Unknown/);
});
