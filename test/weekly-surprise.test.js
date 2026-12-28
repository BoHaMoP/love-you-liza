"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  DEFAULT_TTL_MS,
  getKyivWeekKey,
  createWeeklySurpriseState,
  expirePendingProposal,
  getWeeklyAvailability,
  startWeeklyProposal,
  resolveWeeklyProposal,
  buildWeeklyResolutionMessages
} = require("../lib/weekly-surprise");
const { getUserProfile } = require("../lib/personalization");
const { MAIN_MENU_ACTIONS } = require("../lib/main-menu");
const { INTERACTIVE_PROMPTS, buildInteractivePrompt, buildWeeklySurprisePrompt } = require("../lib/interactive");

const LIZA = getUserProfile("2018997626");
const KIRILL = getUserProfile("476515161");

function proposal(token = "aaaaaaaaaaaa", initiatorId = LIZA.id, recipientId = KIRILL.id) {
  return { token, initiatorId, recipientId, text: "Устроить домашний вечер с любимым фильмом." };
}

test("week keys use Monday boundaries in Europe/Kyiv", () => {
  assert.equal(getKyivWeekKey(new Date("2026-12-27T10:00:00Z")), "2026-12-21");
  assert.equal(getKyivWeekKey(new Date("2026-12-28T10:00:00Z")), "2026-12-28");
  assert.equal(getKyivWeekKey(new Date("2027-01-03T10:00:00Z")), "2026-12-28");
  assert.equal(getKyivWeekKey(new Date("2027-01-04T10:00:00Z")), "2027-01-04");
});

test("only one pending proposal exists and declined proposals release the pair", () => {
  const state = createWeeklySurpriseState();
  const now = Date.parse("2026-12-28T10:00:00Z");
  const started = startWeeklyProposal(state, proposal(), now);
  assert.equal(started.started, true);
  assert.equal(getWeeklyAvailability(state, now + 1).reason, "pending");
  assert.equal(startWeeklyProposal(state, proposal("bbbbbbbbbbbb", KIRILL.id, LIZA.id), now + 2).started, false);
  const result = resolveWeeklyProposal(state, "aaaaaaaaaaaa", KIRILL.id, "decline", now + 3);
  assert.equal(result.resolved, true);
  assert.equal(getWeeklyAvailability(state, now + 4).available, true);
  assert.equal(resolveWeeklyProposal(state, "aaaaaaaaaaaa", KIRILL.id, "accept", now + 5).reason, "already_resolved");
});

test("accepted proposal consumes a shared weekly limit until Monday Kyiv time", () => {
  const state = createWeeklySurpriseState();
  const now = Date.parse("2026-12-29T10:00:00Z");
  startWeeklyProposal(state, proposal(), now);
  assert.equal(resolveWeeklyProposal(state, "aaaaaaaaaaaa", KIRILL.id, "accept", now + 1).resolved, true);
  assert.equal(getWeeklyAvailability(state, now + 2).reason, "weekly_limit");
  assert.equal(getWeeklyAvailability(state, Date.parse("2027-01-04T10:00:00Z")).available, true);
});

test("simultaneous accept and decline resolve only once", () => {
  const state = createWeeklySurpriseState();
  const now = Date.parse("2026-12-29T10:00:00Z");
  startWeeklyProposal(state, proposal(), now);
  const results = [
    resolveWeeklyProposal(state, "aaaaaaaaaaaa", KIRILL.id, "accept", now + 1),
    resolveWeeklyProposal(state, "aaaaaaaaaaaa", KIRILL.id, "decline", now + 1)
  ];
  assert.equal(results.filter(result => result.resolved).length, 1);
  assert.equal(results.filter(result => result.reason === "already_resolved").length, 1);
  assert.equal(getWeeklyAvailability(state, now + 2).reason, "weekly_limit");
});

test("wrong user, stale controls, expiry and expired week cannot change state", () => {
  const state = createWeeklySurpriseState();
  const now = Date.parse("2026-12-28T10:00:00Z");
  startWeeklyProposal(state, proposal(), now);
  assert.equal(resolveWeeklyProposal(state, "aaaaaaaaaaaa", LIZA.id, "accept", now + 1).reason, "not_recipient");
  assert.equal(resolveWeeklyProposal(state, "bbbbbbbbbbbb", KIRILL.id, "accept", now + 1).reason, "stale");
  assert.equal(resolveWeeklyProposal(state, "aaaaaaaaaaaa", KIRILL.id, "accept", now + DEFAULT_TTL_MS + 1).reason, "expired");
  assert.equal(getWeeklyAvailability(state, now + DEFAULT_TTL_MS + 1).available, true);

  startWeeklyProposal(state, proposal("cccccccccccc"), now);
  assert.equal(resolveWeeklyProposal(state, "cccccccccccc", KIRILL.id, "accept", Date.parse("2027-01-04T10:00:00Z")).reason, "expired");
});

test("expired pending proposal is cleared exactly once", () => {
  const state = createWeeklySurpriseState();
  const now = Date.parse("2026-12-28T10:00:00Z");
  const active = startWeeklyProposal(state, proposal(), now).proposal;
  assert.equal(active.expiresAt, now + DEFAULT_TTL_MS);
  assert.equal(expirePendingProposal(state, now + DEFAULT_TTL_MS - 1), null);
  assert.equal(expirePendingProposal(state, now + DEFAULT_TTL_MS)?.token, active.token);
  assert.equal(expirePendingProposal(state, now + DEFAULT_TTL_MS + 1), null);
});

test("main interactive prompt set includes only approved buttons and weekly prompt names both people", () => {
  assert.deepEqual(MAIN_MENU_ACTIONS, ["newletter", "prediction", "envelope", "game", "weeklySurprise", "parts"]);
  assert.deepEqual(Object.keys(INTERACTIVE_PROMPTS).sort(), ["envelope", "game", "weeklySurprise"].sort());
  assert.match(buildInteractivePrompt("game", KIRILL), /Кирилл/);
  assert.match(buildInteractivePrompt("game", LIZA), /Лиза.*Кирилл/);
  assert.match(buildWeeklySurprisePrompt(LIZA, KIRILL), /Лиза.*Кирилл/);
  assert.throws(() => buildWeeklySurprisePrompt(LIZA, LIZA), /different known profiles/);
});

test("weekly outcomes use correct names, genders and exact initiator messages", () => {
  assert.deepEqual(buildWeeklyResolutionMessages(LIZA, KIRILL, "accept"), {
    initiator: "❤️ Отличные новости! Кирилл согласился исполнить твой сюрприз. Ожидайте!",
    recipient: "❤️ Ты согласился принять предложенный сюрприз. Недельный сюрприз пары принят!"
  });
  assert.deepEqual(buildWeeklyResolutionMessages(KIRILL, LIZA, "accept"), {
    initiator: "❤️ Отличные новости! Лиза согласилась исполнить твой сюрприз. Ожидайте!",
    recipient: "❤️ Ты согласилась принять предложенный сюрприз. Недельный сюрприз пары принят!"
  });
  assert.equal(
    buildWeeklyResolutionMessages(LIZA, KIRILL, "decline").initiator,
    "😅 Кирилл пока отклонил предложение. Ничего страшного! Попробуй предложить ему что-нибудь ещё!"
  );
  assert.equal(
    buildWeeklyResolutionMessages(KIRILL, LIZA, "decline").initiator,
    "😅 Лиза пока отклонила предложение. Ничего страшного! Попробуй предложить ей что-нибудь ещё!"
  );
});
