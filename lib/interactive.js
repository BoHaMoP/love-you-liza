"use strict";

const INTERACTIVE_PROMPTS = Object.freeze({
  envelope: profile => `Создай короткое личное романтическое послание в секретном конверте для ${profile.name}. Каждый раз выбирай один вариант: комплимент, признание, доброе пожелание или милый неожиданный сюрприз. Не выдумывай общие события. До 3 предложений, русский язык, немного эмодзи.`,
  game: profile => `Придумай для ${profile.name} и ${profile.partnerName} короткую игру на двоих без баллов и сохранения прогресса: мини-викторина, выбор между вариантами или лёгкий игровой сценарий. Дай правила, которые можно сразу переслать партнёру, за 2–4 предложения.`,
  weeklySurprise: (initiator, recipient) => `Сгенерируй одно конкретное, доброе и реалистичное предложение еженедельного сюрприза: ${initiator.name} предлагает его ${recipient.name}. Сюрприз должен быть небольшим, недорогим или бесплатным, безопасным и выполнимым обоими вместе. Выбирай разнообразные идеи — совместный вечер, прогулка, милая записка, небольшое приключение, приятный жест. Не обещай, что это уже выполнено. Напиши только предложение напрямую получателю, 1–3 предложения, русский язык.`
});

function buildInteractivePrompt(type, profile, mood) {
  if (!profile) throw new TypeError("A known user profile is required");
  const build = INTERACTIVE_PROMPTS[type];
  if (!build) throw new TypeError("Unknown interactive feature");
  return build(profile, mood);
}

function buildWeeklySurprisePrompt(initiator, recipient) {
  if (!initiator || !recipient || initiator.id === recipient.id) {
    throw new TypeError("Two different known profiles are required");
  }
  return INTERACTIVE_PROMPTS.weeklySurprise(initiator, recipient);
}

module.exports = { INTERACTIVE_PROMPTS, buildInteractivePrompt, buildWeeklySurprisePrompt };
