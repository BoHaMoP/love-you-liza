"use strict";

const USER_PROFILES = Object.freeze({
  "476515161": Object.freeze({
    id: "476515161",
    name: "Кирилл",
    birthday: "13.08.2002",
    birthDate: Object.freeze({ year: 2002, month: 8, day: 13 }),
    zodiacSign: "Лев",
    partnerName: "Лиза",
    letterDescription: "мужчине по имени Кирилл",
    letterRelation: "от его любимой Лизы"
  }),
  "2018997626": Object.freeze({
    id: "2018997626",
    name: "Лиза",
    birthday: "26.08.2005",
    birthDate: Object.freeze({ year: 2005, month: 8, day: 26 }),
    zodiacSign: "Дева",
    partnerName: "Кирилл",
    letterDescription: "девушке по имени Лиза",
    letterRelation: "от её любимого Кирилла"
  })
});

function getUserProfile(userId) {
  return USER_PROFILES[String(userId)];
}

function isAllowedPrivateUser(userId, chatType) {
  return chatType === "private" && Boolean(getUserProfile(userId));
}

function getAge(profile, at = new Date()) {
  if (!profile?.birthDate) throw new TypeError("A profile with a birth date is required");
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Kyiv", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(at);
  const today = Object.fromEntries(parts.map(part => [part.type, Number(part.value)]));
  const birthdayPassed = today.month > profile.birthDate.month ||
    (today.month === profile.birthDate.month && today.day >= profile.birthDate.day);
  return today.year - profile.birthDate.year - (birthdayPassed ? 0 : 1);
}

function buildProfileContext(profile, at = new Date()) {
  if (!profile) throw new TypeError("A known user profile is required");
  return `Профиль собеседника: ${profile.name}. Дата рождения: ${profile.birthday}. Знак зодиака: ${profile.zodiacSign}. Возраст на текущую дату по Europe/Kyiv: ${getAge(profile, at)} лет. При вопросах о дне рождения, возрасте или знаке отвечай этими данными. Не подменяй профиль сведениями второго пользователя.`;
}

function getDailyRecipients(lizaChatId) {
  const lisa = USER_PROFILES["2018997626"];
  const kirill = USER_PROFILES["476515161"];
  return [
    { profile: lisa, chatId: String(lizaChatId || lisa.id) },
    { profile: kirill, chatId: kirill.id }
  ];
}

function buildLetterPrompt(profile) {
  if (!profile) throw new TypeError("A known user profile is required");
  return `Напиши короткое, искреннее и непохожее на шаблон романтическое письмо ${profile.letterDescription} ${profile.letterRelation}. Язык: русский. 2–4 предложения. Используй имя только этого получателя и не обращайся к другому человеку. Не выдумывай конкретные общие события. Выбирай новое настроение или тему: нежность, благодарность, лёгкий юмор, поддержка, восхищение или уют. Добавь 1–3 уместных эмодзи. Без заголовка и кавычек. Только текст письма.`;
}

function buildHoroscopePrompt(profile, dateLabel) {
  if (!profile) throw new TypeError("A known user profile is required");
  if (!dateLabel) throw new TypeError("A date label is required");
  return `Составь персональный развлекательный гороскоп для ${profile.name} на ${dateLabel}. Дата рождения: ${profile.birthday}. Знак зодиака: ${profile.zodiacSign}. Напиши по-русски, тепло и разнообразно. Разделы: общая атмосфера дня; любовь и отношения; работа и дела; финансы; настроение и энергия; небольшой совет на день. По 1 короткому предложению на раздел. Используй имя и знак именно этого пользователя, не смешивай сведения с другим человеком. Это развлекательный текст, а не научное предсказание; не давай финансовых, медицинских или иных важных решений как совет. Добавь немного подходящих эмодзи, не перегружай. Только гороскоп.`;
}

function normalizeText(text) {
  return String(text).toLocaleLowerCase("ru-RU").replace(/[^\p{L}\p{N}\s]/gu, "").replace(/\s+/g, " ").trim();
}

function rememberUnique(historyByUser, profile, text, limit = 20) {
  if (!profile || !text) return false;
  const normalized = normalizeText(text);
  if (!normalized) return false;
  for (const [userId, history] of historyByUser) {
    if (history.includes(normalized)) return false;
  }
  const history = historyByUser.get(profile.id) || [];
  historyByUser.set(profile.id, [normalized, ...history].slice(0, limit));
  return true;
}

module.exports = {
  USER_PROFILES,
  getUserProfile,
  isAllowedPrivateUser,
  getAge,
  buildProfileContext,
  getDailyRecipients,
  buildLetterPrompt,
  buildHoroscopePrompt,
  rememberUnique
};
