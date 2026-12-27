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
const soundtrack = new Audio("/angel.mp3.mp3");
soundtrack.preload = "auto";
soundtrack.volume = 0;
let soundtrackStarted = false;

async function startSoundtrack(){
  if(soundtrackStarted)return;
  soundtrackStarted = true;
  try{
    soundtrack.currentTime = 170; // 02:50
    await soundtrack.play();
  }catch(error){
    soundtrackStarted = false;
    console.warn("Soundtrack could not start:", error);
  }
}
soundtrack.addEventListener("timeupdate",()=>{
  const t=soundtrack.currentTime;
  if(t>=230){ // stop at 03:50
    soundtrack.pause();
    soundtrack.currentTime=230;
    soundtrack.volume=0;
    return;
  }
  if(t<172) soundtrack.volume=Math.min(1,(t-170)/2);
  else if(t>226) soundtrack.volume=Math.max(0,(230-t)/4);
  else soundtrack.volume=1;
});

document.getElementById("unlock").addEventListener("click",()=>{
  show("message");
  startSoundtrack();
});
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
  canvas.width=Math.round(width*dpr);
  canvas.height=Math.round(height*dpr);
  const ctx=canvas.getContext("2d");
  ctx.scale(dpr,dpr);

  // A true parametric heart contour, fitted proportionally into the canvas.
  const contour=[];
  for(let i=0;i<=900;i++){
    const t=(i/900)*Math.PI*2;
    const x=16*Math.pow(Math.sin(t),3);
    const y=13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t);
    contour.push({x,y});
  }
  const xs=contour.map(p=>p.x),ys=contour.map(p=>p.y);
  const minX=Math.min(...xs),maxX=Math.max(...xs);
  const minY=Math.min(...ys),maxY=Math.max(...ys);
  const scale=Math.min((width-24)/(maxX-minX),(height-22)/(maxY-minY));
  const cx=width/2,cy=height/2;
  const polygon=contour.map(p=>({
    x:cx+p.x*scale,
    y:cy-p.y*scale
  }));
  const top=Math.min(...polygon.map(p=>p.y));
  const bottom=Math.max(...polygon.map(p=>p.y));

  // Lay the phrases on diagonal baselines, but only keep words whose
  // complete rotated text box fits inside the heart polygon.
  const fontSize=Math.max(8,Math.min(11,width/34));
  ctx.font=`600 ${fontSize}px Arial, sans-serif`;
  ctx.textAlign="center";
  ctx.textBaseline="middle";
  const words=[];
  const angle=-22*Math.PI/180;
  const ux=Math.cos(angle),uy=Math.sin(angle);
  const vx=-Math.sin(angle),vy=Math.cos(angle);
  const pointInside=(x,y)=>{
    let inside=false;
    for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
      const a=polygon[i],b=polygon[j];
      if(((a.y>y)!==(b.y>y))&&(x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x))inside=!inside;
    }
    return inside;
  };
  const fits=(x,y,w,h)=>{
    for(const sx of [-1,1])for(const sy of [-1,1]){
      const lx=sx*w/2,ly=sy*h/2;
      const px=x+lx*ux+ly*vx;
      const py=y+lx*uy+ly*vy;
      if(!pointInside(px,py))return false;
    }
    return pointInside(x,y);
  };

  const cellW=Math.max(58,width*.19);
  const rowGap=fontSize*1.65;
  let phraseIndex=0,row=0;
  for(let v=-height*.44;v<=height*.44;v+=rowGap,row++){
    const offset=(row%2)*cellW*.48;
    for(let u=-width*.48+offset;u<=width*.48;u+=cellW){
      const x=cx+u*ux+v*vx;
      const y=cy+u*uy+v*vy;
      let text=phrases[phraseIndex++%phrases.length];
      let textWidth=ctx.measureText(text).width;
      // Narrow edge cells are skipped rather than clipped by the heart outline.
      if(textWidth>cellW*.94)continue;
      if(!fits(x,y,textWidth+4,fontSize*1.45))continue;
      const dx=(x-cx)/(width*.48),dy=(y-cy)/(height*.48);
      words.push({x,y,text,radius:Math.sqrt(dx*dx+dy*dy)});
    }
  }

  // The outline is drawn as an actual growing stroke, not shown all at once.
  const outlineDuration=5200;
  const outlineStart=performance.now();
  const fillWords=words.sort((a,b)=>a.radius-b.radius);
  const fadeDuration=1800;
  const ringDelay=2900;
  const maxRadius=Math.max(...fillWords.map(w=>w.radius),1);
  const fillStartDelay=650;
  const total=outlineDuration+fillStartDelay+maxRadius*ringDelay+fadeDuration;
  const pale=[255,250,252],red=[239,55,103];

  function animate(now){
    ctx.clearRect(0,0,width,height);
    const elapsed=now-outlineStart;
    const progress=Math.min(1,elapsed/outlineDuration);
    const visibleSegments=Math.max(1,Math.floor(progress*(polygon.length-1)));

    // Start at the top-center cleft and trace the heart clockwise.
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(polygon[0].x,polygon[0].y);
    for(let i=1;i<=visibleSegments;i++)ctx.lineTo(polygon[i].x,polygon[i].y);
    ctx.strokeStyle="#ff668d";
    ctx.lineWidth=1.35;
    ctx.lineCap="round";
    ctx.lineJoin="round";
    ctx.shadowColor="#ff315d";
    ctx.shadowBlur=13;
    ctx.stroke();
    ctx.restore();

    // Only after the contour is complete, the angled words bloom from the
    // center outwards. A polygon clip is an extra safety net against overflow.
    const fillElapsed=elapsed-outlineDuration-fillStartDelay;
    if(fillElapsed>0){
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(polygon[0].x,polygon[0].y);
      for(let i=1;i<polygon.length;i++)ctx.lineTo(polygon[i].x,polygon[i].y);
      ctx.closePath();
      ctx.clip();
      for(const word of fillWords){
        const local=fillElapsed-word.radius*ringDelay;
        if(local<=0)continue;
        const alpha=Math.min(1,local/fadeDuration);
        const mix=Math.max(0,Math.min(1,(local-200)/2600));
        const eased=mix*mix*(3-2*mix);
        const rgb=pale.map((v,i)=>Math.round(v+(red[i]-v)*eased));
        ctx.globalAlpha=alpha;
        ctx.fillStyle=`rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
        ctx.shadowColor="#ff315d";
        ctx.shadowBlur=5+eased*5;
        ctx.save();
        ctx.translate(word.x,word.y);
        ctx.rotate(angle);
        ctx.fillText(word.text,0,0);
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.globalAlpha=1;
    ctx.shadowBlur=0;
    if(elapsed<total)animationFrame=requestAnimationFrame(animate);
  }
  cancelAnimationFrame(animationFrame);
  animationFrame=requestAnimationFrame(animate);
}
window.addEventListener("resize",()=>{
  if(document.getElementById("heartScreen").classList.contains("active"))buildHeart();
});
