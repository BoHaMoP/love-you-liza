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
let musicStarted = false;
function startMusic() {
  if (musicStarted) return;
  const player = document.getElementById("musicPlayer");
  if (!player) return;
  const frame = document.createElement("iframe");
  frame.title = "Massive Attack — Angel";
  frame.src = "https://www.youtube-nocookie.com/embed/hbe3CQamF8k?start=110&autoplay=1&controls=1&playsinline=1&rel=0";
  frame.allow = "autoplay; encrypted-media; picture-in-picture";
  frame.allowFullscreen = true;
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  player.innerHTML = "";
  player.appendChild(frame);
  musicStarted = true;
}
document.getElementById("showHeart").addEventListener("click", () => {
  show("heartScreen");
  startMusic();
  requestAnimationFrame(buildHeart);
});
document.getElementById("again").addEventListener("click", buildHeart);

const phrases = [
  "Я тебя люблю", "I love you", "Je t’aime", "Te amo", "Ti amo",
  "Люблю тебя", "愛してる", "사랑해", "Я кохаю", "Miłość",
  "Te quiero", "Seni seviyorum", "Meu amor", "Моє сонце"
];

// A classic parametric heart outline: two rounded lobes and a bottom point.
function heartPolygon() {
  const points = [];
  for (let i = 0; i <= 240; i++) {
    const t = (Math.PI * 2 * i) / 240;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = 13 * Math.cos(t) - 5 * Math.cos(2*t) - 2 * Math.cos(3*t) - Math.cos(4*t);
    points.push({ x, y });
  }
  return points;
}

function pointInPolygon(x, y, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    const crosses = ((a.y > y) !== (b.y > y)) &&
      (x < (b.x - a.x) * (y - a.y) / ((b.y - a.y) || 1e-9) + a.x);
    if (crosses) inside = !inside;
  }
  return inside;
}

function buildHeart() {
  const root = document.getElementById("heart");
  if (!root) return;
  root.innerHTML = "";
  const w = root.clientWidth, h = root.clientHeight;
  if (!w || !h) return;

  const polygon = heartPolygon();
  const scale = Math.min((w - 18) / 32, (h - 18) / 29);
  const cx = w / 2, cy = h / 2 + scale * 2;
  const phraseWidth = 44;
  let row = 0;

  // Scan the actual heart silhouette in horizontal rows, then place
  // short love phrases only where the point-in-polygon test is true.
  for (let py = -16; py <= 12; py += 1.35) {
    const screenY = cy - py * scale;
    for (let px = -16; px <= 16; px += phraseWidth / scale) {
      if (!pointInPolygon(px, py, polygon)) continue;
      const el = document.createElement("span");
      el.className = "word";
      el.textContent = phrases[(row + Math.floor((px + 16) / (phraseWidth / scale))) % phrases.length];
      el.style.left = `${cx + px * scale}px`;
      el.style.top = `${screenY}px`;
      el.style.animationDelay = `${(row % 12) * 22}ms`;
      root.appendChild(el);
    }
    row++;
  }
}

window.addEventListener("resize", () => {
  if (document.getElementById("heartScreen").classList.contains("active")) buildHeart();
});
