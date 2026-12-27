const tg = window.Telegram?.WebApp;
if (tg) { tg.ready(); tg.expand(); }

const intro = document.getElementById("intro");
const stage = document.getElementById("stage");
const heart = document.getElementById("heartStage");
let started = false;
let frame = 0;

const phrases = [
  "Я тебя люблю","I love you","Te amo","Je t'aime","Ich liebe dich",
  "Ti amo","愛してる","사랑해","Seni seviyorum","Anh yêu em",
  "Я тебе кохаю","Kocham cię","Ik hou van jou","Eu te amo",
  "Jag älskar dig","Aku cinta kamu","愛してるよ","Σ' αγαπώ",
  "ฉันรักเธอ","我爱你","Люблю тебя","Моє сонце"
];

function heartEquation(x, y) {
  const X = (x - 0.5) * 2.2;
  const Y = (y - 0.49) * 2.2;
  return Math.pow(X*X + Y*Y - 1, 3) - X*X*Math.pow(Y, 3) <= 0;
}

function startHeart() {
  if (started) return;
  started = true;
  intro.classList.add("hide");
  heart.classList.add("show");
  requestAnimationFrame(drawHeart);
}

function drawHeart() {
  heart.innerHTML = "";
  const canvas = document.createElement("canvas");
  canvas.className = "heart-canvas";
  heart.appendChild(canvas);

  const width = heart.clientWidth;
  const height = heart.clientHeight;
  if (!width || !height) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width*dpr);
  canvas.height = Math.round(height*dpr);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);

  const points = [];
  const stepX = 0.027;
  const stepY = 0.027;
  for (let y = 0.045; y <= 0.94; y += stepY) {
    for (let x = 0.025; x <= 0.975; x += stepX) {
      if (heartEquation(x, y)) points.push({x:x*width, y:y*height});
    }
  }

  // Arrange the words in horizontal rows so the outline remains a clean heart.
  const rows = new Map();
  for (const p of points) {
    const row = Math.round(p.y / 9);
    if (!rows.has(row)) rows.set(row, []);
    rows.get(row).push(p);
  }

  const words = [];
  let index = 0;
  for (const row of rows.values()) {
    row.sort((a,b)=>a.x-b.x);
    const y = row[0].y;
    const left = row[0].x;
    const right = row[row.length-1].x;
    const span = right-left;
    const count = Math.max(1, Math.floor(span/58));
    for (let i=0; i<count; i++) {
      const x = left + (i+0.12)*(span/Math.max(count,1));
      words.push({x,y,text:phrases[index%phrases.length],index});
      index++;
    }
  }

  const fontSize = Math.max(7, Math.min(11, width/36));
  ctx.font = `600 ${fontSize}px ui-monospace, monospace`;
  const start = performance.now();
  const stagger = 24;
  const fade = 520;
  const totalDuration = words.length*stagger + fade;

  function animate(now) {
    ctx.clearRect(0,0,width,height);
    const elapsed = now-start;
    for (const word of words) {
      const alpha = Math.max(0, Math.min(1, (elapsed-word.index*stagger)/fade));
      if (!alpha) continue;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = word.index%6===0 ? "#f4dce3" : "#ed6b86";
      ctx.shadowColor = "#ff315d";
      ctx.shadowBlur = 6;
      ctx.fillText(word.text, word.x, word.y);
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    if (elapsed < totalDuration) frame = requestAnimationFrame(animate);
  }
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(animate);
}

document.getElementById("secret").addEventListener("click", startHeart);
stage.addEventListener("click", startHeart);
stage.addEventListener("touchstart", startHeart, {passive:true});
window.addEventListener("resize", () => {
  if (started) drawHeart();
});