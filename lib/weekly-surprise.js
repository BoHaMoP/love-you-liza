"use strict";

const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;
const RESOLVED_TOKEN_LIMIT = 32;

function getKyivWeekKey(at = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Kyiv", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(at);
  const value = Object.fromEntries(parts.map(part => [part.type, Number(part.value)]));
  const day = new Date(Date.UTC(value.year, value.month - 1, value.day));
  const weekday = day.getUTCDay() || 7;
  day.setUTCDate(day.getUTCDate() - weekday + 1);
  return `${day.getUTCFullYear()}-${String(day.getUTCMonth() + 1).padStart(2, "0")}-${String(day.getUTCDate()).padStart(2, "0")}`;
}

function createWeeklySurpriseState() {
  return { active: null, acceptedWeekKey: null, resolvedTokens: new Map() };
}

function expirePendingProposal(state, now = Date.now()) {
  if (!state.active || state.active.expiresAt > now) return null;
  const expired = state.active;
  state.active = null;
  rememberResolved(state, expired.token, "expired");
  return expired;
}

function getWeeklyAvailability(state, now = Date.now()) {
  expirePendingProposal(state, now);
  if (state.active) return { available: false, reason: "pending", proposal: state.active };
  const weekKey = getKyivWeekKey(new Date(now));
  if (state.acceptedWeekKey === weekKey) return { available: false, reason: "weekly_limit", weekKey };
  return { available: true, reason: null, weekKey };
}

function startWeeklyProposal(state, proposal, now = Date.now()) {
  const availability = getWeeklyAvailability(state, now);
  if (!availability.available) return { started: false, ...availability };
  if (!proposal?.token || !proposal.initiatorId || !proposal.recipientId || proposal.initiatorId === proposal.recipientId) {
    throw new TypeError("A valid two-user proposal is required");
  }
  state.active = {
    ...proposal,
    weekKey: availability.weekKey,
    createdAt: now,
    expiresAt: now + DEFAULT_TTL_MS
  };
  return { started: true, proposal: state.active };
}

function resolveWeeklyProposal(state, token, actorId, decision, now = Date.now()) {
  if (state.resolvedTokens.has(token)) return { resolved: false, reason: "already_resolved" };
  const proposal = state.active;
  if (!proposal || proposal.token !== token) return { resolved: false, reason: "stale" };
  if (String(actorId) !== String(proposal.recipientId)) return { resolved: false, reason: "not_recipient" };
  if (proposal.expiresAt <= now || proposal.weekKey !== getKyivWeekKey(new Date(now))) {
    state.active = null;
    rememberResolved(state, token, "expired");
    return { resolved: false, reason: "expired", proposal };
  }
  if (decision !== "accept" && decision !== "decline") throw new TypeError("Unknown proposal decision");

  state.active = null;
  rememberResolved(state, token, decision);
  if (decision === "accept") state.acceptedWeekKey = proposal.weekKey;
  return { resolved: true, decision, proposal };
}

function rememberResolved(state, token, result) {
  state.resolvedTokens.set(token, result);
  while (state.resolvedTokens.size > RESOLVED_TOKEN_LIMIT) {
    state.resolvedTokens.delete(state.resolvedTokens.keys().next().value);
  }
}

function buildWeeklyResolutionMessages(initiator, recipient, decision) {
  if (!initiator || !recipient || initiator.id === recipient.id) {
    throw new TypeError("Two different known profiles are required");
  }
  if (decision === "accept") {
    const verb = recipient.id === "476515161" ? "согласился" : "согласилась";
    return {
      initiator: `❤️ Отличные новости! ${recipient.name} ${verb} исполнить твой сюрприз. Ожидайте!`,
      recipient: `❤️ Ты ${verb} принять предложенный сюрприз. Недельный сюрприз пары принят!`
    };
  }
  if (decision === "decline") {
    const verb = recipient.id === "476515161" ? "отклонил" : "отклонила";
    const pronoun = recipient.id === "476515161" ? "ему" : "ей";
    return {
      initiator: `😅 ${recipient.name} пока ${verb} предложение. Ничего страшного! Попробуй предложить ${pronoun} что-нибудь ещё!`,
      recipient: "Ответ отправлен. Недельный лимит не расходуется, и можно получить новое предложение ❤️"
    };
  }
  throw new TypeError("Unknown proposal decision");
}

module.exports = {
  DEFAULT_TTL_MS,
  getKyivWeekKey,
  createWeeklySurpriseState,
  expirePendingProposal,
  getWeeklyAvailability,
  startWeeklyProposal,
  resolveWeeklyProposal,
  buildWeeklyResolutionMessages
};
