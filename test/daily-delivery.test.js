"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { deliverDailyForRecipient } = require("../lib/daily-delivery");

test("daily items are marked independently per user and date", async () => {
  const states = new Map();
  const kirillCalls = [];
  const lisaCalls = [];
  const [kirill, lisa] = await Promise.all([
    deliverDailyForRecipient(states, "476515161", "2026-12-28", async item => { kirillCalls.push(item); return true; }),
    deliverDailyForRecipient(states, "2018997626", "2026-12-28", async item => { lisaCalls.push(item); return true; })
  ]);
  assert.equal(kirill.complete, true);
  assert.equal(lisa.complete, true);
  assert.deepEqual(kirillCalls, ["letter", "horoscope"]);
  assert.deepEqual(lisaCalls, ["letter", "horoscope"]);
  assert.notEqual(states.get("476515161"), states.get("2018997626"));
});

test("one failed user's delivery does not prevent the other user and successful item is not repeated", async () => {
  const states = new Map();
  const calls = [];
  const first = await deliverDailyForRecipient(states, "2018997626", "2026-12-28", async item => {
    calls.push(`liza:${item}`);
    return item === "horoscope";
  });
  const second = await deliverDailyForRecipient(states, "476515161", "2026-12-28", async item => {
    calls.push(`kirill:${item}`);
    return true;
  });
  assert.equal(first.complete, false);
  assert.equal(second.complete, true);
  await deliverDailyForRecipient(states, "2018997626", "2026-12-28", async item => {
    calls.push(`liza-retry:${item}`);
    return true;
  });
  assert.ok(calls.includes("liza-retry:letter"));
  assert.equal(calls.includes("liza-retry:horoscope"), false);
});

test("new Kyiv calendar day resets only that user's daily markers", async () => {
  const states = new Map();
  await deliverDailyForRecipient(states, "476515161", "2026-12-28", async () => true);
  await deliverDailyForRecipient(states, "2018997626", "2026-12-28", async () => true);
  const lisaState = states.get("2018997626");
  const nextDay = await deliverDailyForRecipient(states, "476515161", "2026-12-29", async () => true);
  assert.equal(nextDay.date, "2026-12-29");
  assert.equal(states.get("2018997626"), lisaState);
  assert.equal(states.get("2018997626").date, "2026-12-28");
});
