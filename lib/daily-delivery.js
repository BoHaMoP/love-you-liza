"use strict";

function getDailyDeliveryState(deliveriesByUser, userId, kyivDate) {
  const key = String(userId);
  let state = deliveriesByUser.get(key);
  if (!state || state.date !== kyivDate) {
    state = { date: kyivDate, letterSent: false, horoscopeSent: false };
    deliveriesByUser.set(key, state);
  }
  return state;
}

async function deliverDailyForRecipient(deliveriesByUser, userId, kyivDate, deliverItem) {
  const state = getDailyDeliveryState(deliveriesByUser, userId, kyivDate);
  for (const item of ["letter", "horoscope"]) {
    const sentKey = `${item}Sent`;
    if (state[sentKey]) continue;
    try {
      state[sentKey] = Boolean(await deliverItem(item));
    } catch {
      state[sentKey] = false;
    }
  }
  return { ...state, complete: state.letterSent && state.horoscopeSent };
}

module.exports = { getDailyDeliveryState, deliverDailyForRecipient };
