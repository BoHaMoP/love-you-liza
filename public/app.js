const tg = window.Telegram?.WebApp;
if (tg) { tg.ready(); tg.expand(); }

const screens = ["intro","message","heartScreen"].map(id=>document.getElementById(id));
function show(id){
  screens.forEach(s=>s.classList.toggle("active",s.id===id));
  if(tg?.BackButton){
    if(id==="intro") tg.BackButton.hide();
    else {
      tg.BackButton.show();
      tg.BackButton.onClick(()=>show(id==="heartScreen"?"message":"intro"));
    }
  }
}
document.getElementById("unlock").addEventListener("click",()=>show("message"));
document.getElementById("showHeart").addEventListener("click",()=>{
  show("heartScreen");
  requestAnimationFrame(buildHeart);
});
document.getElementById("again").addEventListener("click",buildHeart);

const phrases=[
  "Я тебя люблю","I love you","Te amo","Je t'aime","Ich liebe dich",
  "Ti amo","愛してる","사랑해","Seni seviyorum","Anh yêu em",
  "Я тебе кохаю","Kocham cię","Ik hou van jou","Eu te amo",
  "Jag älskar dig","Aku cinta kamu","愛してるよ","Σ' αγαπώ",
  "ฉันรักเธอ","我爱你","Люблю тебя","Моє сонце"
];

function heartEquation(x,y){
  const X=(x-.5)*2.2, Y=(y-.49)*2.2;
  return Math.pow(X*X+Y*Y-1,3)-X*X*Math.pow(Y,3)<=0;
}
let animationFrame=0;
function buildHeart(){
  const root=document.getElementById("heart");
  root.innerHTML="";
  const canvas=document.createElement("canvas");
  canvas.className="heart-canvas";
  root.appendChild(canvas);
  const width=root.clientWidth,height=root.clientHeight;
  if(!width||!height)return;
  const dpr=Math.min(window.devicePixelRatio||1,2);
  canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
  const ctx=canvas.getContext("2d");ctx.scale(dpr,dpr);

  const rows=new Map();
  for(let y=.045;y<=.94;y+=.027){
    for(let x=.025;x<=.975;x+=.027){
      if(heartEquation(x,y)){
        const py=y*height, row=Math.round(py/9);
        if(!rows.has(row))rows.set(row,[]);
        rows.get(row).push({x:x*width,y:py});
      }
    }
  }
  const words=[];let index=0;
  for(const row of rows.values()){
    row.sort((a,b)=>a.x-b.x);
    const y=row[0].y,left=row[0].x,right=row[row.length-1].x;
    const count=Math.max(1,Math.floor((right-left)/58));
    for(let i=0;i<count;i++){
      words.push({x:left+(i+.12)*((right-left)/count),y,text:phrases[index%phrases.length],index});
      index++;
    }
  }
  const fontSize=Math.max(7,Math.min(11,width/36));
  ctx.font=`600 ${fontSize}px ui-monospace,monospace`;
  const started=performance.now(),stagger=24,fade=520,total=words.length*stagger+fade;
  cancelAnimationFrame(animationFrame);
  function animate(now){
    ctx.clearRect(0,0,width,height);
    const elapsed=now-started;
    for(const word of words){
      const alpha=Math.max(0,Math.min(1,(elapsed-word.index*stagger)/fade));
      if(!alpha)continue;
      ctx.globalAlpha=alpha;
      ctx.fillStyle=word.index%6===0?"#f4dce3":"#ed6b86";
      ctx.shadowColor="#ff315d";ctx.shadowBlur=6;
      ctx.fillText(word.text,word.x,word.y);
    }
    ctx.globalAlpha=1;ctx.shadowBlur=0;
    if(elapsed<total)animationFrame=requestAnimationFrame(animate);
  }
  animationFrame=requestAnimationFrame(animate);
}
window.addEventListener("resize",()=>{
  if(document.getElementById("heartScreen").classList.contains("active"))buildHeart();
});
