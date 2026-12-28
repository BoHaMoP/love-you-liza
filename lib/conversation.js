"use strict";

const MAX_MESSAGE_LENGTH = 2000;
const MAX_HISTORY_MESSAGES = 12;
const RATE_LIMIT_COUNT = 8;
const RATE_LIMIT_WINDOW_MS = 60_000;

function buildConversationInstruction(profile) {
  if (!profile) throw new TypeError("A known user profile is required");
  return `Ты — тёплый, доброжелательный, романтичный собеседник с мягким чувством юмора. Ты общаешься с ${profile.name}. Поддерживай живой разговор и отвечай естественно по-русски. Кирилла можно иногда ласково и беззлобно поддразнить; если человеку грустно — сначала бережно поддержи. Не выдумывай факты об их отношениях и не выдавай себя за реального человека. Отвечай кратко, обычно до 5 предложений.`;
}

function buildChatContents(history, userText) {
  return [
    ...history.slice(-MAX_HISTORY_MESSAGES).map(({ role, text }) => ({
      role,
      parts: [{ text }]
    })),
    { role: "user", parts: [{ text: userText }] }
  ];
}

function isMessageTooLong(text) {
  return String(text || "").length > MAX_MESSAGE_LENGTH;
}

function allowRequest(rateLimits, userId, now = Date.now()) {
  const key = String(userId);
  const recent = (rateLimits.get(key) || []).filter(time => now - time < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_COUNT) {
    rateLimits.set(key, recent);
    return { allowed: false, retryAfterMs: RATE_LIMIT_WINDOW_MS - (now - recent[0]) };
  }
  recent.push(now);
  rateLimits.set(key, recent);
  return { allowed: true, retryAfterMs: 0 };
}

function appendExchange(historyByUser, userId, userText, modelText) {
  const history = historyByUser.get(String(userId)) || [];
  historyByUser.set(String(userId), [
    ...history,
    { role: "user", text: userText },
    { role: "model", text: modelText }
  ].slice(-MAX_HISTORY_MESSAGES));
}

module.exports = {
  MAX_MESSAGE_LENGTH,
  MAX_HISTORY_MESSAGES,
  buildConversationInstruction,
  buildChatContents,
  isMessageTooLong,
  allowRequest,
  appendExchange
};
