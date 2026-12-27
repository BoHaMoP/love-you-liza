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
  const audio = document.getElementById("soundtrack");
  if (audio && audio.querySelector("source")?.getAttribute("src")) {
    audio.currentTime = 0;
    audio.play().catch(() => {});
  }
  requestAnimationFrame(buildHeart);
});
document.getElementById("again").addEventListener("click", () => {
  const audio = document.getElementById("soundtrack");
  if (audio) { audio.pause(); audio.currentTime = 0; }
  buildHeart();
});

const phrases = [
  "Я тебя люблю", "I love you", "Je t’aime", "Te amo", "Ti amo",
  "Люблю тебя", "愛してる", "사랑해", "Я кохаю", "Miłość",
  "Te quiero", "Seni seviyorum", "Meu amor", "Моє сонце",
  "Ich liebe dich", "我爱你", "أحبك", "אני אוהב אותך"
];

function heartPolygon() {
  const points = [];
  for (let i = 0; i <= 720; i++) {
    const t = (Math.PI * 2 * i) / 720;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = 13 * Math.cos(t) - 5 * Math.cos(2*t) - 2 * Math.cos(3*t) - Math.cos(4*t);
    points.push({x, y});
  }
  return points;
}
function insidePolygon(x, y, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if (((a.y > y) !== (b.y > y)) &&
      x < (b.x-a.x)*(y-a.y)/((b.y-a.y)||1e-9)+a.x) inside = !inside;
  }
  return inside;
}

let heartFrame = 0;
function buildHeart() {
  const root = document.getElementById("heart");
  if (!root) return;
  root.innerHTML = "";
  const canvas = document.createElement("canvas");
  canvas.className = "heart-canvas";
  canvas.setAttribute("aria-label", "Сердце постепенно появляется из слов «Я тебя люблю» на разных языках");
  root.appendChild(canvas);

  const w = root.clientWidth, h = root.clientHeight;
  if (!w || !h) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w*dpr);
  canvas.height = Math.round(h*dpr);
  canvas.style.width = w + "px";
  canvas.style.height = h + "px";
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr,dpr);

  const polygon = heartPolygon();
  const scale = Math.min((w-24)/32, (h-24)/30);
  const cx = w/2, cy = h/2 + scale*2;
  const rows = [];
  const stepY = 1.12;
  let wordIndex = 0;
  ctx.font = "600 8px ui-monospace, monospace";

  for (let py = 16.5; py >= -17; py -= stepY) {
    const xs = [];
    for (let px=-16; px<=16; px+=0.12) {
      if (insidePolygon(px,py,polygon)) xs.push(px);
    }
    if (!xs.length) continue;
    const left = cx + Math.min(...xs)*scale;
    const right = cx + Math.max(...xs)*scale;
    const available = right-left;
    const words = [];
    let cursor = left + 2;
    while (cursor < right-16) {
      const phrase = phrases[wordIndex % phrases.length];
      const width = ctx.measureText(phrase).width;
      if (cursor + width > right-2) break;
      words.push({text:phrase,x:cursor,y:cy-py*scale,index:wordIndex});
      cursor += width + 7;
      wordIndex++;
    }
    if (words.length) rows.push(words);
  }

  const total = wordIndex;
  const duration = Math.max(4200, total*38);
  const started = performance.now();
  cancelAnimationFrame(heartFrame);
  function draw(now) {
    ctx.clearRect(0,0,w,h);
    const elapsed = now-started;
    for (const row of rows) for (const word of row) {
      const progress = Math.max(0, Math.min(1, (elapsed-word.index*38)/520));
      if (progress <= 0) continue;
      ctx.globalAlpha = progress;
      ctx.fillStyle = "#ff8ba8";
      ctx.shadowColor = "#ff315d";
      ctx.shadowBlur = 7;
      ctx.fillText(word.text,word.x,word.y);
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    if (elapsed < duration) heartFrame = requestAnimationFrame(draw);
  }
  heartFrame = requestAnimationFrame(draw);
}
window.addEventListener("resize", () => {
  if (document.getElementById("heartScreen").classList.contains("active")) buildHeart();
});
