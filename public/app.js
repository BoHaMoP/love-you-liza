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

  // Place phrases inside the exact heart silhouette, row by row.
  const fontSize=Math.max(7.5,Math.min(10.5,width/37));
  ctx.font=`600 ${fontSize}px Arial, sans-serif`;
  const words=[];
  let phraseIndex=0;
  const rowGap=fontSize*1.22;
  for(let y=top+fontSize;y<bottom-fontSize*.25;y+=rowGap){
    const intersections=[];
    for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
      const a=polygon[j],b=polygon[i];
      if((a.y<=y&&b.y>y)||(b.y<=y&&a.y>y)){
        intersections.push(a.x+(y-a.y)*(b.x-a.x)/(b.y-a.y));
      }
    }
    if(intersections.length<2)continue;
    intersections.sort((a,b)=>a-b);
    const left=intersections[0]+2,right=intersections[intersections.length-1]-2;
    const available=right-left;
    if(available<fontSize*4)continue;

    const line=[];
    let used=0,guard=0;
    while(used<available-fontSize*2&&guard<80){
      const text=phrases[phraseIndex++%phrases.length];
      const w=ctx.measureText(text).width;
      if(used+w>available)break;
      line.push({text,width:w});
      used+=w+fontSize*.72;
      guard++;
    }
    if(!line.length)continue;
    used-=fontSize*.72;
    let x=left+(available-used)/2;
    for(const item of line){
      const centerX=x+item.width/2;
      const dx=(centerX-cx)/(width*.46);
      const dy=(y-cy)/(height*.46);
      const radius=Math.sqrt(dx*dx+dy*dy);
      const angle=(Math.atan2(dy,dx)+Math.PI*2)%(Math.PI*2);
      words.push({x,y,text:item.text,radius,angle});
      x+=item.width+fontSize*.72;
    }
  }

  // First trace the heart's outline in one continuous clockwise motion,
  // starting at the top-center notch. Then let the words bloom from the
  // center in gentle expanding rings to fill the inside.
  const outlineDuration=2600;
  const outlineStart=performance.now();
  const outlineLength=polygon.reduce((sum,p,i)=>{
    const next=polygon[(i+1)%polygon.length];
    return sum+Math.hypot(next.x-p.x,next.y-p.y);
  },0);
  const fillWords=[...words].sort((a,b)=>{
    if(Math.abs(a.radius-b.radius)>.035)return a.radius-b.radius;
    return a.angle-b.angle;
  });
  const fadeDuration=1000;
  const ringDelay=1050;
  const maxRadius=Math.max(...fillWords.map(w=>w.radius),1);
  const fillDuration=maxRadius*ringDelay+fadeDuration;
  const total=outlineDuration+fillDuration;
  const pale=[255,249,251],red=[239,55,103];

  function animate(now){
    ctx.clearRect(0,0,width,height);
    const elapsed=now-outlineStart;

    // Draw a fine luminous contour, clockwise from the upper cleft.
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(polygon[0].x,polygon[0].y);
    for(let i=1;i<polygon.length;i++)ctx.lineTo(polygon[i].x,polygon[i].y);
    ctx.closePath();
    ctx.strokeStyle="#ff668d";
    ctx.lineWidth=1.15;
    ctx.shadowColor="#ff315d";
    ctx.shadowBlur=12;
    ctx.setLineDash([outlineLength,outlineLength]);
    ctx.lineDashOffset=outlineLength*(1-Math.min(1,elapsed/outlineDuration));
    ctx.stroke();
    ctx.restore();

    // Once the outline is complete, reveal the phrases in expanding rings.
    const fillElapsed=elapsed-outlineDuration;
    for(const word of fillWords){
      const local=fillElapsed-word.radius*ringDelay;
      if(local<=0)continue;
      const alpha=Math.min(1,local/fadeDuration);
      const mix=Math.max(0,Math.min(1,(local-120)/1900));
      const eased=mix*mix*(3-2*mix);
      const rgb=pale.map((v,i)=>Math.round(v+(red[i]-v)*eased));
      ctx.globalAlpha=alpha;
      ctx.fillStyle=`rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
      ctx.shadowColor="#ff315d";
      ctx.shadowBlur=4+eased*5;
      ctx.fillText(word.text,word.x,word.y);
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
