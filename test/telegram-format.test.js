"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { prepareTelegramHtml } = require("../lib/telegram-format");

test("converts Gemini bold Markdown to Telegram HTML", () => {
  assert.equal(prepareTelegramHtml("**Общая атмосфера дня:**"), "<b>Общая атмосфера дня:</b>");
});

test("normalizes literal and real line breaks while preserving paragraph spacing", () => {
  assert.equal(prepareTelegramHtml("Первая строка\\n\\nВторая строка"), "Первая строка\n\nВторая строка");
  assert.equal(prepareTelegramHtml("Первая строка\n\nВторая строка"), "Первая строка\n\nВторая строка");
  assert.equal(prepareTelegramHtml("A\\n\\n\\nB"), "A\n\nB");
});

test("supports bold, italic, strike-through, inline code and fenced code", () => {
  assert.equal(
    prepareTelegramHtml("**bold** and *italic* and ~~removed~~ and `x < y`"),
    "<b>bold</b> and <i>italic</i> and <s>removed</s> and <code>x &lt; y</code>"
  );
  assert.equal(prepareTelegramHtml("```js\nconst x = 1;\n```"), "<pre><code>const x = 1;</code></pre>");
});

test("converts headings and lists without emitting unsupported HTML", () => {
  assert.equal(
    prepareTelegramHtml("# Heading\n- first\n- second\n1. third"),
    "<b>Heading</b>\n• first\n• second\n• third"
  );
});

test("escapes HTML and decodes already escaped entities exactly once", () => {
  assert.equal(prepareTelegramHtml("A < B & C > D"), "A &lt; B &amp; C &gt; D");
  assert.equal(prepareTelegramHtml("Already &amp; escaped &lt;tag&gt;"), "Already &amp; escaped &lt;tag&gt;");
  assert.equal(prepareTelegramHtml("&quot;quoted&quot; &#39;ok&#39;"), "&quot;quoted&quot; 'ok'");
});

test("allows only safe HTTPS/HTTP Markdown links", () => {
  assert.equal(prepareTelegramHtml("[site](https://example.com?a=1&b=2)"), '<a href="https://example.com?a=1&amp;b=2">site</a>');
  assert.equal(prepareTelegramHtml("[bad](javascript:alert(1))"), "[bad](javascript:alert(1))");
});

test("does not treat underscores inside ordinary words as Markdown", () => {
  assert.equal(prepareTelegramHtml("variable_name and слово_внутри_текста"), "variable_name and слово_внутри_текста");
  assert.equal(prepareTelegramHtml("_курсив_"), "<i>курсив</i>");
});

test("keeps plain text and emoji unchanged", () => {
  assert.equal(prepareTelegramHtml("Привет ❤️ 🔥"), "Привет ❤️ 🔥");
});
