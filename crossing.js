// Side view of the river. Walking and sailing share one coordinate system.
const Crossing = (() => {
 const el=document.getElementById('crossing'), cv=document.getElementById('riverScene'), g=cv.getContext('2d');
 const W=640, H=256, deckY=163, startBoat=186;
 const stops={wheel:80,rope:222,stamp:403,dock:574};
 const buttons=Object.fromEntries([...el.querySelectorAll('[data-object]')].map(b=>[b.dataset.object,b]));
 let run=null, callbacks, frame=0, target=0, last=0, elapsed=0, left=false;
 // Simulation, pointer targets and saved positions use the original 640 × 256 world.
 const art={};
 for(const name of ['boat','postie','tangtang','jetty','winch','drawbridge','piling']){
  const img=new Image();img.src='assets/art/'+name+'.webp';art[name]=img;
 }
 let shape=1;
 function fitSurface(){
  const width=cv.clientWidth,height=cv.clientHeight;
  if(!width||!height)return;
  const density=Math.min(window.devicePixelRatio||1,2,4096/width,3072/height);
  const pixelsWide=Math.round(width*density),pixelsHigh=Math.round(height*density);
  if(cv.width!==pixelsWide||cv.height!==pixelsHigh){cv.width=pixelsWide;cv.height=pixelsHigh}
  g.setTransform(cv.width/W,0,0,cv.height/H,0,0);
  g.imageSmoothingEnabled=true;
  shape=(width/W)/(height/H);
 }
 function sprite(name,x,y,width,height){
  const img=art[name];
  if(img.complete&&img.naturalWidth)g.drawImage(img,x,y,width,height);
 }
 function line(x,y,x2,y2,color,width=1){
  g.beginPath();g.strokeStyle=color;g.lineWidth=width;g.moveTo(x,y);g.lineTo(x2,y2);g.stroke();
 }
 function ripple(x,y,rx,ry,opacity){
  g.beginPath();g.ellipse(x,y,rx,ry,0,.12,Math.PI-.08);
  g.strokeStyle='rgba(249,236,185,'+opacity+')';g.lineWidth=.8;g.stroke();
 }
 function bankY(x){
  const t=Math.max(0,Math.min(1,(x-80)/494));
  return deckY-43*Math.sin(Math.PI*t);
 }
 function drawBankWalk(){
  // Shallow plank walkway along the far bank, behind the movable bridge leaf.
  for(let x=80;x<575;x+=22){
   const y=bankY(x);
   if((x-80)%44===0)sprite('piling',x-2,y,4,13);
   g.save();g.translate(x,y);g.rotate(Math.atan2(bankY(x+22)-y,22));
   const img=art.jetty;
   if(img.complete&&img.naturalWidth)g.drawImage(img,0,0,img.naturalWidth,img.naturalHeight*.26,-1,-2,24,5);
   g.restore();
  }
 }
 function paintBoat(boat){
  const bob=Math.sin(elapsed*1.7)*.65;
  const width=119,height=width*(416/514)*shape;
  const top=deckY-height*.76+bob;
  ripple(boat,deckY+height*.23+1,width*.46,3,.56);
  ripple(boat-5,deckY+height*.23+4,width*.53,3,.3);
  sprite('boat',boat-width*.5,top,width,height);
  sprite('tangtang',boat+10,deckY-14*shape+bob,13,15*shape);
  const parcel=callbacks.cargoImage;
  if(parcel?.complete && parcel.naturalWidth){
   const width=21, height=width*parcel.naturalHeight/parcel.naturalWidth*shape;
   g.drawImage(parcel,boat+29,deckY-height+bob,width,height);
  }
  return bob;
 }
 function paint(){
  fitSurface();
  const {stage,x,boat}=run;g.clearRect(0,0,W,H);
  drawBankWalk();
  sprite('jetty',-14,deckY-3,156,47);
  sprite('jetty',526,deckY-3,137,41);
  if(stage==='ready')sprite('drawbridge',130,deckY-5,29,6);
  sprite('winch',62,deckY-40,36,40);
  for(const tx of [314,421]){
   sprite('piling',tx-2,107,12,81);
   ripple(tx+4,188,9,1.8,.42);
  }
  const lift=Math.min(1,(boat-startBoat)/56);
  g.save();g.translate(321,146);g.rotate(-lift*1.14);
  sprite('drawbridge',-2,-23,109,30);g.restore();
  const bob=paintBoat(boat);
  if(stage==='ready'){
   g.lineCap='round';g.beginPath();g.moveTo(316,112);
   g.quadraticCurveTo(285,134,228,138);g.quadraticCurveTo(225,140,222,149);
   g.strokeStyle='#664829';g.lineWidth=2.2;g.stroke();
   g.strokeStyle='#e6bc7b';g.lineWidth=1;g.stroke();
   g.beginPath();g.ellipse(222,151,4,5,0,0,Math.PI*2);
   g.strokeStyle='#7c542d';g.lineWidth=2.6;g.stroke();g.strokeStyle='#f5ce80';g.lineWidth=1.2;g.stroke();
  }
  if(stage==='under'&&!callbacks.hasStamp()){
   g.save();g.translate(403,118+Math.sin(elapsed*2));g.shadowColor='#ffc665';g.shadowBlur=7;
   g.beginPath();g.arc(0,0,7.2,0,Math.PI*2);g.fillStyle='#a5682b';g.fill();
   g.strokeStyle='#f4d396';g.lineWidth=1.3;g.stroke();g.shadowBlur=0;
   g.fillStyle='#ffe9aa';g.textAlign='center';g.textBaseline='middle';g.font='bold 11px Nunito,sans-serif';g.fillText('✦',0,.6);g.restore();
  }
  const walking=Math.abs(target-x)>2 && ['walk','ready'].includes(stage);
  const sway=walking?Math.sin(elapsed*12):0;
  const py=stage==='walk'?bankY(x):deckY+(x>140?bob:0);
  g.save();g.translate(x,py);g.scale(left?-1:1,1);g.rotate(sway*.025);
  sprite('postie',-7.4,-35*shape-Math.abs(sway)*.6,14.8,35*shape);
  g.restore();
 }
 function buttonAt(name,x,y,visible,near=false){
  const b=buttons[name];b.hidden=!visible;if(!visible)return;
  b.style.left=(x/W*100)+'%';b.style.top=(y/H*100)+'%';b.classList.toggle('near',near);
 }
 const withinReach = name => Math.abs(run.x - stops[name]) <= 18;
 function controls(){
  const {stage}=run;
  buttonAt('wheel',80,137,stage==='ready',withinReach('wheel'));
  buttonAt('rope',222,143,stage==='ready',withinReach('rope'));
  buttonAt('stamp',403,118,stage==='under'&&!callbacks.hasStamp(),true);
  buttonAt('dock',574,148,['under','walk'].includes(stage),stage==='under'||withinReach('dock'));
  buttonAt('walk',325,117,stage==='walk');
 }
 function approach(x){left=x<run.x;target=x}
 function activate(name){
  if(!run||buttons[name].hidden)return;
  if(name==='stamp'){callbacks.stamp();controls();return}
  if(name==='dock'&&run.stage==='under'){run.stage='sailIn';callbacks.save();controls();return}
  if(name==='walk'){approach(352);return}
  if(!withinReach(name)){approach(stops[name]);callbacks.guide('near');return}
  if(name==='dock'){callbacks.arrive();return}
  run.stage=name==='wheel'?'sailAlone':'sailWith';target=run.x;callbacks.path(name);controls();
 }
 function tick(now){
  if(!run)return;
  const dt=Math.min(.04,(now-last)/1000);last=now;
  if(!document.querySelector('dialog[open]')&&!document.hidden){
   elapsed+=dt;
   if(['sailAlone','sailWith','sailIn'].includes(run.stage)){
    const end=run.stage==='sailWith'?395:546;
    const dx=Math.min(end-run.boat,dt*98);run.boat+=dx;
    if(run.stage!=='sailAlone'){run.x+=dx;target=run.x}
    if(run.boat>=end){
     if(run.stage==='sailIn'){callbacks.arrive();return}
     run.stage=run.stage==='sailAlone'?'walk':'under';callbacks.save();callbacks.guide(run.stage==='walk'?'shore':'under');
    }
   }else if(run.x!==target){
    run.x+=Math.sign(target-run.x)*Math.min(Math.abs(target-run.x),dt*173);
    if(run.x===target)callbacks.save();
   }
  }
  paint();controls();frame=requestAnimationFrame(tick);
 }
 for(const [name,b] of Object.entries(buttons))b.onclick=()=>activate(name);
 cv.onclick=e=>{
  const box=cv.getBoundingClientRect();const x=(e.clientX-box.left)*W/box.width;
  if(run?.stage==='ready')approach(Math.max(12,Math.min(229,x)));
  if(run?.stage==='walk')approach(Math.max(15,Math.min(608,x)));
 };
 el.tabIndex=0;el.onkeydown=e=>{
  if(!run||!['ready','walk'].includes(run.stage)||!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();approach(Math.max(12,Math.min(run.stage==='ready'?229:608,target+(e.key==='ArrowLeft'?-20:20))));
 };
 return {
  initial:()=>({stage:'ready',x:178,boat:startBoat}),
  open(data,handlers){el.hidden=false;callbacks=handlers;if(run===data)return;cancelAnimationFrame(frame);run=data;target=run.x;last=performance.now();controls();frame=requestAnimationFrame(tick)},
  close(){cancelAnimationFrame(frame);el.hidden=true;run=null}
 };
})();
