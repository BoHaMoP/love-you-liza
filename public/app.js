const tg = window.Telegram?.WebApp;
if (tg) { tg.ready(); tg.expand(); }

const screens = ["intro", "message", "heartScreen"].map(id => document.getElementById(id));
function show(id) {
  screens.forEach(s => s.classList.toggle("active", s.id === id));
  if (tg?.BackButton) {
    if (id === "intro") tg.BackButton.hide();
    else { tg.BackButton.show(); tg.BackButton.onClick(() => show(id === "heartScreen" ? "message" : "intro")); }
  }
}
document.getElementById("unlock").addEventListener("click", () => show("message"));
document.getElementById("showHeart").addEventListener("click", () => { show("heartScreen"); buildHeart(); });
document.getElementById("again").addEventListener("click", buildHeart);

const phrases = ["Я тебя люблю","I love you","Je t’aime","Te amo","Ti amo","Ich liebe dich","愛してる","사랑해","Я кохаю тебе","Люблю тебя","Miłość","Ik hou van jou","Te quiero"," תמיד איתך","You are my favorite","Ты моё счастье","Моє сонце","Meu amor","愛してるよ","Seni seviyorum"];
function insideHeart(x,y) {
  const X = (x - .5) * 2.15, Y = (y - .48) * 2.15;
  return Math.pow(X*X + Y*Y - 1, 3) - X*X*Math.pow(Y,3) <= 0;
}
function buildHeart() {
  const root = document.getElementById("heart");
  root.innerHTML = "";
  const w = root.clientWidth, h = root.clientHeight;
  let points = [];
  for (let y=0.05; y<.94; y+=.035) {
    for (let x=.04; x<.96; x+=.045) {
      if (insideHeart(x,y)) points.push({x:x*w,y:y*h});
    }
  }
  points.sort((a,b) => a.y-b.y);
  points.forEach((p,i) => {
    const el = document.createElement("span");
    el.className = "word";
    el.textContent = phrases[i % phrases.length];
    el.style.left = `${p.x}px`; el.style.top = `${p.y}px`;
    el.style.animationDelay = `${(i%35)*18}ms`;
    el.style.opacity = .72 + Math.random()*.28;
    root.appendChild(el);
  });
}
