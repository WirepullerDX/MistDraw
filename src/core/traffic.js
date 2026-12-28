'use strict';
// Procedural rainy commute. Build depth first, then add reflected headlights
// on the pavement. A smaller blurred plate is sufficient behind the glass.
function trafficScene(seed=Math.random()*4294967296){
 const c=surface(1440,1080),rand=seeded(seed);
 const range=(a,b)=>a+rand()*(b-a);
 const tint=range(-4,5),shift=range(-58,60),horizon=range(475,530);
 const wash=(y1,y2,colors)=>{
  const gradient=c.createLinearGradient(0,y1,0,y2);
  for(const [i,color] of colors.entries())gradient.addColorStop(i/(colors.length-1),color);
  c.fillStyle=gradient;c.fillRect(0,y1,1440,y2-y1);
 };
 function halo(x,y,rx,ry,rgb,strength=1,bokeh=0){
  const color=a=>'rgba('+rgb+','+a*strength+')';
  c.save();c.translate(x,y);c.scale(rx,ry);
  const g=c.createRadialGradient(0,0,0,0,0,1);
  if(bokeh){
   g.addColorStop(0,color(.8));g.addColorStop(bokeh,color(.93));
   g.addColorStop(bokeh+.09,color(.19));
  }else{
   g.addColorStop(0,color(1));g.addColorStop(.43,color(.48));g.addColorStop(.78,color(.07));
  }
  g.addColorStop(1,color(0));c.fillStyle=g;c.fillRect(-1,-1,2,2);
  c.restore();
 }
 wash(0,horizon+4,['#d8e2e6','#c4d0d4','#819098']);
 wash(horizon,1080,['#222932','#303b44','#121821','#161c22']);
 halo(544,107,720,430,'231,236,233',.49);
 // Receding blocks leave an overcast opening near the vanishing point.
 for(let layer=0;layer<3;layer++){
  for(let left=-10;left<1440;){
   const w=range(38,190),d=Math.abs(left+w*.5-654-shift);
   const edge=(left>760?1.38:.78)*d;
   const y=horizon-(3-layer)*32-range(.35,.83)*edge-range(-20,87);
   const l=Math.max(4,Math.round(41-layer*8-d/28+range(-5,3)));
   c.fillStyle='hsl('+(194+tint)+',13%,'+l+'%)';
   c.fillRect(left,y,w+4,horizon-y+64);
   for(let j=y+14;j<horizon-25;j+=32)for(let i=left+10;i<left+w-10;i+=19){
    if(rand()>.08)continue;
    c.fillStyle=rand()<.5?'#b3b3a8':'#d19c66';c.fillRect(i,j,range(4,18),14);
   }
   left+=w;
  }
 }
 // Dark canopies with clumped edges, poles and a cool gap down the road.
 for(const side of [-1,1])for(let i=0;i<77;i++){
  const d=range(190,800),x=665+shift+side*d;
  const y=range(horizon-34-d*(side>0?1.15:.49),horizon);
  const radius=range(30,105);
  c.fillStyle='hsl('+(165+range(-16,38))+',17%,'+range(2,13)+'%)';
  for(let j=0;j<7;j++){
   c.beginPath();c.arc(x+range(-64,64),y+range(-55,62),radius*range(.38,1),0,Math.PI*2);c.fill();
  }
 }
 halo(646+shift,300,398,370,'189,205,209',.46);
 for(const x of [range(280,402),range(931,1180)]){
  c.fillStyle='#10161b';c.fillRect(x,100,8,455);
 }
 // Reflected sky, shadow under the cars and short broken road reflections.
 halo(555+shift,842,176,681,'153,172,190',.57);
 halo(1109,826,371,299,'70,27,12',.6);
 for(let i=0;i<240;i++){
  const x=range(0,1440),y=range(621,1080);
  c.fillStyle=rand()<.58?'#0409102c':'#aac3cb1b';c.fillRect(x,y,range(30,140),range(2,8));
 }
 for(let i=0;i<6;i++){
  const x=shift+i*248-50,y=range(448,614);
  c.fillStyle=i%2?'#15191f':'#080b10';
  c.beginPath();c.ellipse(x,y+69,range(125,224),range(90,165),0,0,Math.PI*2);c.fill();
 }
 c.globalCompositeOperation='lighter';
 const red='255,11,12',orange='255,65,5',white='249,220,171';
 function tail(x,y,radius,color=red,intensity=1){
  const length=radius*range(2.8,5.3);
  const reflectedX=x+(x-670)*.067;
  halo(reflectedX,y+length*.6,radius*1.08,length,color,.29*intensity);
  halo(reflectedX,y+length*.73,radius*.52,length*.77,color,.26*intensity);
  for(let j=0;j<93;j++){
   const d=rand();
   c.fillStyle='rgba('+color+','+intensity*rand()*.31*(1-d)+')';
   c.fillRect(x+range(-.7,.32)*radius+(reflectedX-x)*d,y+length*d,range(.22,.94)*radius,range(1,7));
  }
  halo(x,y,3.3*radius,2.95*radius,color,.57*intensity);
  halo(x,y,1.44*radius,1.24*radius,color,.89*intensity,.54);
  halo(x-3,y-2,.75*radius,.58*radius,color,.5*intensity);
 }
 for(let i=0;i<47;i++){
  const x=range(15,1425),y=range(345,horizon+117),r=range(5,29);
  halo(x,y,r,r,[orange,red,white,'215,240,255'][i%4],range(.19,.85),.68);
 }
 tail(570+shift,horizon+1,range(44,69),white,.82);
 tail(688+shift,horizon+40,range(53,87),red,.91);
 tail(842+shift,horizon+18,range(76,123),red,1.11);
 tail(1050+shift,horizon+107,range(51,76),orange,1.08);
 tail(460+shift,horizon+167,range(21,51),red,.87);
 tail(325+shift,horizon+160,range(22,49),red,.76);
 tail(1234+shift,horizon+44,range(45,93),white,.77);
 halo(821+shift,horizon+355,124,125,red,.97);
 halo(835+shift,horizon+352,46,75,red,.93,.66);
 halo(1098+shift,horizon+179,216,122,'255,24,4',.88);
 const result=surface(1440,1080);
 if('filter' in result){
  result.filter='blur(15px)';cover(result,c.canvas,1.09);
 }else{
  const small=surface(49,37);small.imageSmoothingQuality='high';
  cover(small,c.canvas,1.09);cover(result,small.canvas);
 }
 return result.canvas;
}
