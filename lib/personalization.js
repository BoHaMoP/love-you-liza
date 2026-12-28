"use strict";

const USER_PROFILES = Object.freeze({
  "476515161": Object.freeze({
    id: "476515161",
    name: "Кирилл",
    birthday: "13.08.2002",
    zodiacSign: "Лев",
    letterDescription: "мужчине по имени Кирилл",
    letterRelation: "от его любимой Лизы"
  }),
  "2018997626": Object.freeze({
    id: "2018997626",
    name: "Лиза",
    birthday: "26.08.2005",
    zodiacSign: "Дева",
    letterDescription: "девушке по имени Лиза",
    letterRelation: "от её любимого Кирилла"
  })
});

function getUserProfile(userId) {
  return USER_PROFILES[String(userId)];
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
  getDailyRecipients,
  buildLetterPrompt,
  buildHoroscopePrompt,
  rememberUnique
};
