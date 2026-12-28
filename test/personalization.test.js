"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  USER_PROFILES,
  getUserProfile,
  isAllowedPrivateUser,
  getAge,
  buildProfileContext,
  getDailyRecipients,
  buildLetterPrompt,
  buildHoroscopePrompt,
  rememberUnique
} = require("../lib/personalization");

test("profiles resolve numeric and string Telegram IDs independently", () => {
  assert.equal(getUserProfile(476515161), USER_PROFILES["476515161"]);
  assert.equal(getUserProfile("2018997626"), USER_PROFILES["2018997626"]);
  assert.equal(getUserProfile("999"), undefined);
  assert.notEqual(USER_PROFILES["476515161"], USER_PROFILES["2018997626"]);
});

test("only Kirill and Liza can use the bot in private chats", () => {
  assert.equal(isAllowedPrivateUser("476515161", "private"), true);
  assert.equal(isAllowedPrivateUser("2018997626", "private"), true);
  assert.equal(isAllowedPrivateUser("123456789", "private"), false);
  assert.equal(isAllowedPrivateUser("476515161", "group"), false);
  assert.equal(isAllowedPrivateUser(undefined, "private"), false);
});

test("profiles include exact birth dates and calculate age against Kyiv calendar day", () => {
  const kirill = getUserProfile("476515161");
  const lisa = getUserProfile("2018997626");
  assert.deepEqual(kirill.birthDate, { year: 2002, month: 8, day: 13 });
  assert.deepEqual(lisa.birthDate, { year: 2005, month: 8, day: 26 });
  assert.equal(getAge(kirill, new Date("2026-08-12T12:00:00Z")), 23);
  assert.equal(getAge(kirill, new Date("2026-08-13T12:00:00Z")), 24);
  assert.equal(getAge(lisa, new Date("2026-08-25T12:00:00Z")), 20);
  assert.equal(getAge(lisa, new Date("2026-08-26T12:00:00Z")), 21);
  assert.match(buildProfileContext(kirill, new Date("2026-08-13T12:00:00Z")), /Кирилл.*13\.08\.2002.*Лев.*24 лет/);
  assert.doesNotMatch(buildProfileContext(kirill), /Дева|Лиза/);
});

test("letter prompts address the selected user and name the other only as sender", () => {
  const kirill = buildLetterPrompt(getUserProfile("476515161"));
  const lisa = buildLetterPrompt(getUserProfile("2018997626"));
  assert.match(kirill, /мужчине по имени Кирилл/);
  assert.match(kirill, /от его любимой Лизы/);
  assert.doesNotMatch(kirill, /девушке по имени Лиза/);
  assert.match(lisa, /девушке по имени Лиза/);
  assert.match(lisa, /от её любимого Кирилла/);
  assert.doesNotMatch(lisa, /мужчине по имени Кирилл/);
});

test("horoscope prompts include only the selected profile and all requested sections", () => {
  const kirill = buildHoroscopePrompt(getUserProfile("476515161"), "понедельник, 28 декабря");
  const lisa = buildHoroscopePrompt(getUserProfile("2018997626"), "понедельник, 28 декабря");
  for (const section of ["общая атмосфера", "любовь и отношения", "работа и дела", "финансы", "настроение и энергия", "совет на день"]) {
    assert.ok(kirill.includes(section), `missing section: ${section}`);
  }
  assert.match(kirill, /13\.08\.2002/);
  assert.match(kirill, /Лев/);
  assert.doesNotMatch(kirill, /26\.08\.2005|Дева/);
  assert.match(lisa, /26\.08\.2005/);
  assert.match(lisa, /Дева/);
  assert.doesNotMatch(lisa, /13\.08\.2002|Лев/);
  assert.match(kirill, /развлекательный/);
});

test("daily recipients preserve Liza CHAT_ID and route Kirill to his private chat", () => {
  assert.deepEqual(getDailyRecipients("custom-liza-chat"), [
    { profile: USER_PROFILES["2018997626"], chatId: "custom-liza-chat" },
    { profile: USER_PROFILES["476515161"], chatId: "476515161" }
  ]);
});

test("recent generated text is unique across users in process memory", () => {
  const history = new Map();
  assert.equal(rememberUnique(history, getUserProfile("476515161"), "Солнце сегодня рядом!"), true);
  assert.equal(rememberUnique(history, getUserProfile("2018997626"), "Солнце сегодня рядом!"), false);
  assert.equal(rememberUnique(history, getUserProfile("2018997626"), "Для Лизы будет добрый день"), true);
  assert.equal(history.get("476515161").length, 1);
  assert.equal(history.get("2018997626").length, 1);
});
