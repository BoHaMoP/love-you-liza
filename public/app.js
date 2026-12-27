const tg = window.Telegram?.WebApp;
if (tg) { tg.ready(); tg.expand(); }

const screens = ["intro","message","heartScreen","historyScreen"].map(id=>document.getElementById(id));
function show(id){
  screens.forEach(s=>s.classList.toggle("active",s.id===id));
  try{
    if(tg?.BackButton){
      if(id==="intro") tg.BackButton.hide();
      else {
        tg.BackButton.show();
        tg.BackButton.offClick?.();
        tg.BackButton.onClick(()=>show(id==="historyScreen"?"heartScreen":id==="heartScreen"?"message":"intro"));
      }
    }
  }catch(error){ console.warn("Telegram back button:",error); }
}

const soundtrack = new Audio("/angel.mp3.mp3");
soundtrack.preload = "auto";
soundtrack.volume = 0;
let soundtrackStarted = false;
async function startSoundtrack(){
  if(soundtrackStarted)return;
  soundtrackStarted=true;
  try{
    soundtrack.currentTime=170;
    await soundtrack.play();
  }catch(error){
    soundtrackStarted=false;
    console.warn("Soundtrack could not start:",error);
  }
}
soundtrack.addEventListener("timeupdate",()=>{
  const t=soundtrack.currentTime;
  if(t>=230){
    soundtrack.pause();
    soundtrack.currentTime=230;
    soundtrack.volume=0;
  }else if(t<172)soundtrack.volume=Math.min(1,(t-170)/2);
  else if(t>226)soundtrack.volume=Math.max(0,(230-t)/4);
  else soundtrack.volume=1;
});

const unlockButton=document.getElementById("unlock");
if(unlockButton){
  unlockButton.addEventListener("click",(event)=>{
    event.preventDefault();
    show("message");
    startSoundtrack();
  });
}
document.getElementById("showHeart").addEventListener("click",()=>{
  show("heartScreen");
  requestAnimationFrame(buildHeart);
});
document.getElementById("again").addEventListener("click",buildHeart);

const photoGallery=document.getElementById("photoGallery");
let galleryBuilt=false;
function buildGallery(){
  if(galleryBuilt||!photoGallery)return;
  galleryBuilt=true;
  for(let i=1;i<=14;i++){
    const img=document.createElement("img");
    img.src=`/photos/${String(i).padStart(2,"0")}.jpg`;
    img.alt=`Наше воспоминание ${i}`;
    img.loading=i<=2?"eager":"lazy";
    img.decoding="async";
    img.style.animationDelay=`${(i-1)*0.65}s`;
    photoGallery.appendChild(img);
  }
}

document.getElementById("openHistory").addEventListener("click",()=>{buildGallery();show("historyScreen")});
document.getElementById("backToHeart").addEventListener("click",()=>show("heartScreen"));

// Photos are uploaded to public/photos/ as 01.jpg ... 14.jpg.
// The sequence is deliberately shuffled so moments from the same trip
// are interspersed instead of appearing as one consecutive group.
const storyPhotos = Array.from({length:14},(_,i)=>`/photos/${String(i+1).padStart(2,"0")}.jpg`);
let storyGalleryBuilt = false;
function buildStoryGallery(){
  if(storyGalleryBuilt)return;
  const gallery=document.getElementById("photoGallery");
  storyPhotos.forEach((src,index)=>{
    const img=document.createElement("img");
    img.src=src;
    img.alt="Наш общий момент";
    img.loading=index<3?"eager":"lazy";
    img.decoding="async";
    img.style.animationDelay=`${index*0.58}s`;
    gallery.appendChild(img);
  });
  storyGalleryBuilt=true;
}
document.getElementById("openHistory").addEventListener("click",buildStoryGallery);

const phrases=[
  "Я тебя люблю","I love you","Te amo","Je t'aime","Ich liebe dich",
  "Ti amo","愛してる","사랑해","Seni seviyorum","Anh yêu em",
  "Я тебе кохаю","Kocham cię","Ik hou van jou","Eu te amo",
  "Jag älskar dig","Aku cinta kamu","愛してるよ","Σ' αγαπώ",
  "ฉันรักเธอ","我爱你","Люблю тебя","Моє сонце",
  "أحبك","אני אוהב אותך","मैं तुमसे प्यार करता हूँ","Mi amas vin",
  "Aš tave myliu","Miluji tě","Volim te","Te iubesc",
  "Ngiyakuthanda","Ndagukunda","Szeretlek","T'estimo",
  "Main tumse pyar karta hoon","Ik zie je graag","S'agapo","愛してるよ"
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

  const contour=[];
  for(let i=0;i<=900;i++){
    const t=(i/900)*Math.PI*2;
    contour.push({
      x:16*Math.pow(Math.sin(t),3),
      y:13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t)
    });
  }
  const xs=contour.map(p=>p.x),ys=contour.map(p=>p.y);
  const scale=Math.min((width-24)/(Math.max(...xs)-Math.min(...xs)),(height-22)/(Math.max(...ys)-Math.min(...ys)));
  const cx=width/2,cy=height/2;
  const polygon=contour.map(p=>({x:cx+p.x*scale,y:cy-p.y*scale}));
  // Dense typographic mosaic: staggered diagonal rows, mixed sizes and typefaces.
  // Each phrase is measured in its own font and accepted only if its rotated
  // bounding box fits completely inside the heart silhouette.
  ctx.textAlign="center";
  ctx.textBaseline="middle";
  const words=[];
  const baseAngle=-17*Math.PI/180;
  const pointInside=(x,y)=>{
    let inside=false;
    for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
      const a=polygon[i],b=polygon[j];
      if(((a.y>y)!==(b.y>y))&&(x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x))inside=!inside;
    }
    return inside;
  };
  const fits=(x,y,w,h,angle)=>{
    const ux=Math.cos(angle),uy=Math.sin(angle);
    const vx=-Math.sin(angle),vy=Math.cos(angle);
    for(const sx of [-1,1])for(const sy of [-1,1]){
      const lx=sx*w/2,ly=sy*h/2;
      if(!pointInside(x+lx*ux+ly*vx,y+lx*uy+ly*vy))return false;
    }
    return pointInside(x,y);
  };
  const families=[
    'Georgia, "Times New Roman", serif',
    'Arial, Helvetica, sans-serif',
    '"Trebuchet MS", sans-serif',
    '"Courier New", monospace',
    'Verdana, sans-serif',
    'cursive',
    'Georgia, serif'
  ];
  const sizes=[15,13,12,11,10,9,8];
  let phraseIndex=0,row=0;
  const rowGap=10.5;
  for(let v=-height*.465;v<=height*.465;v+=rowGap,row++){
    // Alternating offset gives the lines a tightly woven, flowing texture.
    let u=-width*.51+((row%2)*5);
    let guard=0;
    while(u<width*.51&&guard++<160){
      const phrase=phrases[phraseIndex++%phrases.length];
      const seed=(phraseIndex*9301+row*49297)%233280/233280;
      const preferred=sizes[Math.floor(seed*sizes.length)];
      const fontFamily=families[Math.floor(((seed*17.31)%1)*families.length)];
      const angle=baseAngle+((seed-.5)*.22);
      let placed=false;
      for(const size of [preferred,...sizes.filter(s=>s<preferred)]){
        ctx.font=`${seed>.58?"700 ":"600 "}${size}px ${fontFamily}`;
        const w=ctx.measureText(phrase).width;
        const h=size*1.38;
        const x=cx+u*Math.cos(baseAngle)+v*(-Math.sin(baseAngle));
        const y=cy+u*Math.sin(baseAngle)+v*Math.cos(baseAngle);
        if(w>width*.72)continue;
        if(fits(x,y,w+2,h,angle)){
          words.push({x,y,text:phrase,size,fontFamily,weight:seed>.58?700:600,italic:seed>.82,angle,radius:Math.hypot((x-cx)/(width*.48),(y-cy)/(height*.46))});
          u+=w+3.2;
          placed=true;
          break;
        }
      }
      // Small steps let the next, smaller phrase occupy narrow gaps near lobes.
      if(!placed)u+=5.5;
    }
  }
  // A second finer pass fills leftover pockets with small phrases.
  for(let v=-height*.46;v<=height*.46;v+=8.5){
    let u=-width*.50;
    let guard=0;
    while(u<width*.50&&guard++<220){
      const phrase=phrases[phraseIndex++%phrases.length];
      const size=8;
      const family=families[phraseIndex%families.length];
      const angle=baseAngle;
      ctx.font=`600 ${size}px ${family}`;
      const w=ctx.measureText(phrase).width;
      const x=cx+u*Math.cos(baseAngle)+v*(-Math.sin(baseAngle));
      const y=cy+u*Math.sin(baseAngle)+v*Math.cos(baseAngle);
      if(w<width*.55&&fits(x,y,w+1,size*1.3,angle)){
        const overlaps=words.some(q=>Math.abs(q.x-x)<(w+ctx.measureText(q.text).width)*.28&&Math.abs(q.y-y)<10);
        if(!overlaps)words.push({x,y,text:phrase,size,fontFamily:family,weight:600,italic:false,angle,radius:Math.hypot((x-cx)/(width*.48),(y-cy)/(height*.46))});
        u+=w+3;
      }else u+=5;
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
        ctx.font=`${word.italic?"italic ":""}${word.weight} ${word.size}px ${word.fontFamily}`;
        ctx.shadowColor="#ff315d";
        ctx.shadowBlur=5+eased*5;
        ctx.save();
        ctx.translate(word.x,word.y);
        ctx.rotate(word.angle);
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
