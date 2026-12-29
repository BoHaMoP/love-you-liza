"use strict";

function decodeHtmlEntities(value) {
  return String(value).replace(/&(#(?:x[0-9a-f]+|[0-9]+)|amp|lt|gt|quot|apos);/gi, (entity, code) => {
    const lower = code.toLowerCase();
    if (lower === "amp") return "&";
    if (lower === "lt") return "<";
    if (lower === "gt") return ">";
    if (lower === "quot") return '"';
    if (lower === "apos") return "'";
    if (code[0] === "#") {
      const hex = code[1]?.toLowerCase() === "x";
      const number = Number.parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
      if (Number.isInteger(number) && number >= 0 && number <= 0x10ffff && !(number >= 0xd800 && number <= 0xdfff)) {
        return String.fromCodePoint(number);
      }
    }
    return entity;
  });
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function prepareTelegramHtml(input) {
  let text = decodeHtmlEntities(input ?? "")
    .replace(/\\r\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\n")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const protectedParts = [];
  const protect = html => {
    const token = `\u0000${protectedParts.length}\u0000`;
    protectedParts.push(html);
    return token;
  };

  // Fenced code blocks and inline code are protected before other Markdown rules.
  text = text.replace(/```[^\n]*\n([\s\S]*?)\n?```/g, (_match, code) =>
    protect(`<pre><code>${escapeHtml(code)}</code></pre>`));
  text = text.replace(/`([^\n`]+)`/g, (_match, code) =>
    protect(`<code>${escapeHtml(code)}</code>`));

  // Convert Markdown links only when the destination is a safe web URL.
  text = text.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (_match, label, url) =>
    protect(`<a href="${escapeHtml(url)}">${escapeHtml(label)}</a>`));

  const lines = text.split("\n").map(line => {
    const heading = line.match(/^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/);
    if (heading) return `**${heading[1]}**`;
    const bullet = line.match(/^\s*[-*+]\s+(.+)$/);
    if (bullet) return `• ${bullet[1]}`;
    const numbered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (numbered) return `• ${numbered[1]}`;
    return line;
  });
  text = lines.join("\n");

  // Use placeholders so HTML tags are never escaped by the plain-text pass.
  text = text
    .replace(/\*\*([^*\n]+)\*\*/g, (_m, value) => protect(`<b>${escapeHtml(value)}</b>`))
    .replace(/__([^_\n]+)__/g, (_m, value) => protect(`<b>${escapeHtml(value)}</b>`))
    .replace(/~~([^~\n]+)~~/g, (_m, value) => protect(`<s>${escapeHtml(value)}</s>`))
    .replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, (_m, value) => protect(`<i>${escapeHtml(value)}</i>`))
    .replace(/(?<![\p{L}\p{N}_])_([^_\n]+)_(?![\p{L}\p{N}_])/gu, (_m, value) => protect(`<i>${escapeHtml(value)}</i>`));

  let html = escapeHtml(text);
  html = html.replace(/\u0000(\d+)\u0000/g, (_match, index) => protectedParts[Number(index)] ?? "");
  return html;
}

module.exports = { prepareTelegramHtml, escapeHtml, decodeHtmlEntities };
