const tg = window.Telegram?.WebApp;
if (tg) { tg.ready(); tg.expand(); }

const screens = ["intro", "message", "heartScreen"].map(id => document.getElementById(id));
function show(id) {
  screens.forEach(s => s.classList.toggle("active", s.id === id));
  if (tg?.BackButton) {
    if (id === "intro") tg.BackButton.hide();
    else {
      tg.BackButton.show();
      tg.BackButton.onClick(() => show(id === "heartScreen" ? "message" : "intro"));
    }
  }
}
document.getElementById("unlock").addEventListener("click", () => show("message"));
document.getElementById("showHeart").addEventListener("click", () => {
  show("heartScreen");
  buildHeart();
});
document.getElementById("again").addEventListener("click", buildHeart);

const phrases = [
  "Я тебя люблю", "I love you", "Je t’aime", "Te amo", "Ti amo",
  "Ich liebe dich", "愛してる", "사랑해", "Я кохаю тебе", "Люблю тебя",
  "Miłość", "Ik hou van jou", "Te quiero", "Seni seviyorum",
  "You are my favorite", "Ты моё счастье", "Моє сонце", "Meu amor",
  "愛してるよ", "Forever yours"
];

// In screen coordinates Y grows downward, so invert it to keep
// the heart's lobes at the top and its point at the bottom.
function insideHeart(x, y) {
  const X = (x - 0.5) * 2.25;
  const Y = (0.48 - y) * 2.25;
  return Math.pow(X * X + Y * Y - 1, 3) - X * X * Math.pow(Y, 3) <= 0;
}

function buildHeart() {
  const root = document.getElementById("heart");
  root.innerHTML = "";
  const w = root.clientWidth;
  const h = root.clientHeight;
  const points = [];

  for (let y = 0.04; y < 0.96; y += 0.035) {
    for (let x = 0.025; x < 0.98; x += 0.035) {
      if (insideHeart(x, y)) points.push({ x: x * w, y: y * h });
    }
  }

  points.sort((a, b) => a.y - b.y || a.x - b.x);
  points.forEach((p, i) => {
    const el = document.createElement("span");
    el.className = "word";
    el.textContent = phrases[i % phrases.length];
    el.style.left = `${p.x}px`;
    el.style.top = `${p.y}px`;
    el.style.animationDelay = `${(i % 45) * 14}ms`;
    el.style.opacity = 0.78 + Math.random() * 0.22;
    root.appendChild(el);
  });
}

window.addEventListener("resize", () => {
  if (document.getElementById("heartScreen").classList.contains("active")) buildHeart();
});
