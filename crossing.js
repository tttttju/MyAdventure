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
 const reducedMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
 function contactShadow(cx,cy,rx,ry,alpha=.42){
  g.save();
  g.translate(cx,cy);
  g.scale(1,ry/rx);
  const grad=g.createRadialGradient(0,0,rx*.12,0,0,rx);
  grad.addColorStop(0,'rgba(22,42,34,'+alpha+')');
  grad.addColorStop(.52,'rgba(22,42,34,'+(alpha*.46)+')');
  grad.addColorStop(1,'rgba(22,42,34,0)');
  g.fillStyle=grad;
  g.beginPath();g.arc(0,0,rx,0,Math.PI*2);g.fill();
  g.restore();
 }
 function pilingReflection(cx,waterY,halfW,length,seed){
  const t=reducedMotion()?0:elapsed;
  const strips=Math.max(4,Math.round(length/3.2));
  g.save();
  for(let i=0;i<strips;i++){
   const p=i/strips;
   const y=waterY+1.5+p*length;
   const sway=Math.sin(t*1.35+seed+i*1.15)*(1.1+p*1.4);
   const w=halfW*(1.05-p*.38);
   const h=1.8+(1-p)*.8;
   const a=(1-p)*(1-p)*.34;
   g.fillStyle='rgba(15,44,40,'+a.toFixed(3)+')';
   g.beginPath();
   g.roundRect(cx-w+sway,y,w*2,h,1.2);
   g.fill();
  }
  g.restore();
 }
 function submergePost(cx,waterY,halfW,wetH,seed){
  const t=reducedMotion()?0:elapsed;
  const drift=Math.sin(t*1.2+seed)*.7;
  g.save();
  // Damp darkening along the submerged wood base.
  const wet=g.createLinearGradient(0,waterY-wetH,0,waterY+1);
  wet.addColorStop(0,'rgba(17,50,45,0)');
  wet.addColorStop(.62,'rgba(17,50,45,.26)');
  wet.addColorStop(1,'rgba(15,46,42,.48)');
  g.fillStyle=wet;
  g.fillRect(cx-halfW,waterY-wetH,halfW*2,wetH+1);
  // Water-surface overlap hiding the flat cut bottom of the piling.
  const lap=g.createLinearGradient(0,waterY-2.2,0,waterY+3.2);
  lap.addColorStop(0,'rgba(66,118,82,0)');
  lap.addColorStop(.45,'rgba(56,104,74,.62)');
  lap.addColorStop(1,'rgba(44,90,66,0)');
  g.fillStyle=lap;
  g.beginPath();
  g.ellipse(cx,waterY+.6,halfW*1.38,2.5,0,0,Math.PI*2);
  g.fill();
  // Short broken waterline glints and dark teal ripple ticks.
  g.lineCap='round';
  g.strokeStyle='rgba(238,229,184,.55)';
  g.lineWidth=.95;
  g.beginPath();
  g.moveTo(cx-halfW*1.25+drift,waterY+.3);
  g.lineTo(cx-halfW*.25+drift,waterY+.5);
  g.moveTo(cx+halfW*.18-drift*.6,waterY+.8);
  g.lineTo(cx+halfW*1.15-drift*.6,waterY+.4);
  g.stroke();
  g.strokeStyle='rgba(20,56,50,.48)';
  g.lineWidth=.85;
  g.beginPath();
  g.moveTo(cx-halfW*.75,waterY+1.9);
  g.lineTo(cx+halfW*.65,waterY+1.9);
  g.stroke();
  g.restore();
 }
 function boatReflection(boat,waterY,width,bob){
  const t=reducedMotion()?0:elapsed;
  const cx=boat-width*.062;
  const rx=width*.4;
  g.save();
  // Tight deep river-teal contact band immediately under the hull keel.
  const keel=g.createRadialGradient(cx,waterY+1,rx*.12,cx,waterY+2,rx*1.08);
  keel.addColorStop(0,'rgba(13,40,37,.54)');
  keel.addColorStop(.55,'rgba(18,52,47,.34)');
  keel.addColorStop(1,'rgba(18,52,47,0)');
  g.save();
  g.translate(cx,waterY+1.5);
  g.scale(1,.13);
  g.translate(-cx,-(waterY+1.5));
  g.fillStyle=keel;
  g.beginPath();g.arc(cx,waterY+1.5,rx*1.08,0,Math.PI*2);g.fill();
  g.restore();
  // Narrow broken reflection ribbons sharing boat position and vertical bob.
  const bands=[
   {dy:3.2,w:.78,h:2.2,a:.38,tint:'rgba(24,52,38,'},
   {dy:6.5,w:.68,h:2.0,a:.30,tint:'rgba(18,48,38,'},
   {dy:9.9,w:.55,h:1.8,a:.23,tint:'rgba(18,48,38,'},
   {dy:13.3,w:.42,h:1.6,a:.16,tint:'rgba(18,48,38,'},
   {dy:16.7,w:.29,h:1.3,a:.10,tint:'rgba(18,48,38,'}
  ];
  for(let i=0;i<bands.length;i++){
   const b=bands[i];
   const sway=Math.sin(t*1.55+i*1.25+boat*.03)*(1.3+i*.35);
   const segW=rx*b.w;
   const y=waterY+b.dy+bob*.55;
   g.fillStyle=b.tint+b.a+')';
   g.beginPath();
   g.roundRect(cx-segW+sway,y,segW*1.12,b.h,1);
   g.roundRect(cx+segW*.22-sway*.5,y+.3,segW*.76,b.h*.9,1);
   g.fill();
  }
  g.restore();
 }
 function boatWaterline(boat,waterY,width){
  const t=reducedMotion()?0:elapsed;
  const cx=boat-width*.062;
  const rx=width*.39;
  const drift=Math.sin(t*1.65+boat*.04)*1.1;
  g.save();
  // Soft water-edge lap blending the bottom rim of the hull into the river.
  const lap=g.createLinearGradient(0,waterY-2.4,0,waterY+3.4);
  lap.addColorStop(0,'rgba(58,108,76,0)');
  lap.addColorStop(.48,'rgba(48,96,70,.56)');
  lap.addColorStop(1,'rgba(40,86,64,0)');
  g.fillStyle=lap;
  g.beginPath();
  g.ellipse(cx,waterY+.4,rx*1.04,2.6,0,0,Math.PI*2);
  g.fill();
  // Short broken golden-cream and dark-teal waterline strokes (matching V1).
  g.lineCap='round';
  g.strokeStyle='rgba(240,231,186,.62)';
  g.lineWidth=1.05;
  g.beginPath();
  g.moveTo(cx-rx*.92+drift,waterY+.1);
  g.lineTo(cx-rx*.36+drift,waterY+.7);
  g.moveTo(cx-rx*.12-drift*.6,waterY+1.1);
  g.lineTo(cx+rx*.42-drift*.6,waterY+.8);
  g.moveTo(cx+rx*.58+drift*.5,waterY+.2);
  g.lineTo(cx+rx*.94+drift*.5,waterY-.2);
  g.stroke();
  g.strokeStyle='rgba(20,56,50,.48)';
  g.lineWidth=.9;
  g.beginPath();
  g.moveTo(cx-rx*.68,waterY+2.2);
  g.lineTo(cx-rx*.18,waterY+2.5);
  g.moveTo(cx+rx*.14,waterY+2.3);
  g.lineTo(cx+rx*.74,waterY+1.9);
  g.stroke();
  g.strokeStyle='rgba(244,235,190,.32)';
  g.lineWidth=.8;
  g.beginPath();
  g.moveTo(cx-rx*.48-drift*.5,waterY+4.1);
  g.lineTo(cx+rx*.32-drift*.5,waterY+4.3);
  g.stroke();
  g.restore();
 }
 function bridgeSpanReflection(lift){
  const opacity=Math.max(0,.22*(1-lift*.85));
  if(opacity<=.01)return;
  const t=reducedMotion()?0:elapsed;
  g.save();
  for(let i=0;i<3;i++){
   const y=189+i*3.4;
   const sway=Math.sin(t*1.2+i*1.3)*1.2;
   g.fillStyle='rgba(15,44,40,'+(opacity*(1-i*.28)).toFixed(3)+')';
   g.beginPath();
   g.roundRect(326+sway,y,88-i*8,1.8,1);
   g.fill();
  }
  g.restore();
 }
 function bankY(x){
  const t=Math.max(0,Math.min(1,(x-80)/494));
  return deckY-43*Math.sin(Math.PI*t);
 }
 function drawBankWalk(){
  // Shallow plank walkway along the far bank, behind the movable bridge leaf.
  for(let x=80;x<575;x+=22){
   const y=bankY(x);
   if((x-80)%44===0){
    pilingReflection(x,y+12.5,2.2,8,x*.1);
    sprite('piling',x-2,y,4,13);
    submergePost(x,y+12.2,2.2,3.5,x*.1);
   }
   g.save();g.translate(x,y);g.rotate(Math.atan2(bankY(x+22)-y,22));
   const img=art.jetty;
   if(img.complete&&img.naturalWidth)g.drawImage(img,0,0,img.naturalWidth,img.naturalHeight*.26,-1,-2,24,5);
   g.restore();
  }
 }
 function drawPostie(x,py,sway){
  contactShadow(x+(left?-1:1),py+.6,7.2,2.1,.46);
  g.save();g.translate(x,py);g.scale(left?-1:1,1);g.rotate(sway*.025);
  sprite('postie',-7.4,-35*shape-Math.abs(sway)*.6,14.8,35*shape);
  g.restore();
 }
 function paintBoat(boat){
  const bob=reducedMotion()?0:Math.sin(elapsed*1.7)*.65;
  const width=119,height=width*(416/514)*shape;
  const top=deckY-height*.76+bob;
  const waterY=top+height*.965;
  boatReflection(boat,waterY,width,bob);
  sprite('boat',boat-width*.5,top,width,height);
  contactShadow(boat+16.5,deckY+.6*shape+bob,6.2,1.8*shape,.42);
  sprite('tangtang',boat+10,deckY-14*shape+bob,13,15*shape);
  const parcel=callbacks.cargoImage;
  if(parcel?.complete && parcel.naturalWidth){
   const pw=21, ph=pw*parcel.naturalHeight/parcel.naturalWidth*shape;
   contactShadow(boat+39.5,deckY+.6+bob,8.4,2,.38);
   g.drawImage(parcel,boat+29,deckY-ph+bob,pw,ph);
  }
  boatWaterline(boat,waterY,width);
  return {bob,waterY};
 }
 function paint(){
  fitSurface();
  const {stage,x,boat}=run;g.clearRect(0,0,W,H);
  const walking=Math.abs(target-x)>2 && ['walk','ready'].includes(stage);
  const sway=walking?Math.sin(elapsed*12):0;
  const lift=Math.min(1,(boat-startBoat)/56);
  const leftLegs=[7.5,64.5,121];
  const rightLegs=[545,595,644.5];

  // 1. Far-bank walkway + postie when walking on the far bank (behind drawbridge).
  drawBankWalk();
  if(stage==='walk'&&x<520)drawPostie(x,bankY(x),sway);

  // 2. Fixed water reflections before jetties, bridge pilings, and boat.
  for(const lx of leftLegs)pilingReflection(lx,205.5,10.5,22,lx*.07);
  for(const rx of rightLegs)pilingReflection(rx,199.5,9.5,20,rx*.07);
  for(const tx of [314,421])pilingReflection(tx+4,187,6,21,tx*.05);
  bridgeSpanReflection(lift);

  // 3. Jetties, shore winch, bridge pilings, and water-edge submersion on pilings.
  sprite('jetty',-14,deckY-3,156,47);
  for(const lx of leftLegs)submergePost(lx,205.5,11.2,8,lx*.07);
  sprite('jetty',526,deckY-3,137,41);
  for(const rx of rightLegs)submergePost(rx,199.5,9.8,7.5,rx*.07);
  if(stage==='ready')sprite('drawbridge',130,deckY-5,29,6);
  contactShadow(80,deckY-.4,18,3.2,.44);
  sprite('winch',62,deckY-40,36,40);
  for(const tx of [314,421]){
   sprite('piling',tx-2,107,12,81);
   submergePost(tx+4,187,6.4,9,tx*.05);
  }
  g.save();g.translate(321,146);g.rotate(-lift*1.14);
  sprite('drawbridge',-2,-23,109,30);g.restore();

  // 4. Boat (with dynamic reflection, onboard shadows, and foreground waterline).
  const {bob}=paintBoat(boat);
  if(stage==='ready'){
   g.lineCap='round';g.beginPath();g.moveTo(316,112);
   g.quadraticCurveTo(285,134,228,138);g.quadraticCurveTo(225,140,222,149);
   g.strokeStyle='#664829';g.lineWidth=2.2;g.stroke();
   g.strokeStyle='#e6bc7b';g.lineWidth=1;g.stroke();
   g.beginPath();g.ellipse(222,151,4,5,0,0,Math.PI*2);
   g.strokeStyle='#7c542d';g.lineWidth=2.6;g.stroke();g.strokeStyle='#f5ce80';g.lineWidth=1.2;g.stroke();
  }
  if(stage==='under'&&!callbacks.hasStamp()){
   const stampBob=reducedMotion()?0:Math.sin(elapsed*2);
   g.save();g.translate(403,118+stampBob);g.shadowColor='#ffc665';g.shadowBlur=7;
   g.beginPath();g.arc(0,0,7.2,0,Math.PI*2);g.fillStyle='#a5682b';g.fill();
   g.strokeStyle='#f4d396';g.lineWidth=1.3;g.stroke();g.shadowBlur=0;
   g.fillStyle='#ffe9aa';g.textAlign='center';g.textBaseline='middle';g.font='bold 11px Nunito,sans-serif';g.fillText('✦',0,.6);g.restore();
  }
  // 5. Postie on shore jetty, aboard boat, or stepping onto far dock (no shadow left on boat).
  if(stage!=='walk'||x>=520){
   const py=stage==='walk'?bankY(x):deckY+(x>140?bob:0);
   drawPostie(x,py,sway);
  }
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
