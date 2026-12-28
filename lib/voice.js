"use strict";

async function readResponseWithLimit(response, maxBytes) {
  if (!response?.ok) throw new Error("Telegram audio download failed");
  if (!response.body) throw new Error("Telegram returned an empty audio file");
  const declaredLength = Number(response.headers?.get?.("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    await response.body.cancel().catch(() => {});
    throw new RangeError("Audio file exceeds the download limit");
  }

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new RangeError("Audio file exceeds the download limit");
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  if (!total) throw new Error("Telegram returned an empty audio file");
  return Buffer.concat(chunks, total);
}

module.exports = { readResponseWithLimit };
