import * as THREE from 'three';

function texture(width,height,paint){
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  paint(canvas.getContext('2d'),width,height);
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
  return map;
}

export const MEDITATION_WALL_WOOD='#9b6d3a';

export function woodGrain(){
  return texture(512,1024,(g,w,h)=>{
    g.fillStyle='#cab19b';g.fillRect(0,0,w,h);
    for(let i=0;i<235;i++){
      const x=(i*219.37)%w,variation=7*Math.sin(i*.73);
      g.strokeStyle=i%7===0?'rgba(73,43,28,.33)':i%3===0?'rgba(250,222,175,.19)':'rgba(94,57,36,.14)';
      g.lineWidth=.6+(i%7)*.24;g.beginPath();g.moveTo(x,-5);
      for(let y=0;y<h+20;y+=16)g.lineTo(x+variation*Math.sin(y*.011+i)+4*Math.cos(y*.021+i*.21),y);
      g.stroke();
    }
    for(const [x,y] of [[91,215],[309,786],[433,502]]){
      g.lineWidth=1;g.strokeStyle='rgba(86,46,29,.31)';
      for(let i=0;i<6;i++){g.beginPath();g.ellipse(x,y,3+i*2.0,7+i*6.2,-.15,0,Math.PI*2);g.stroke();}
    }
  });
}

export function quartzTexture(){
  return texture(512,512,(g,w,h)=>{
    g.fillStyle='#edebe6';g.fillRect(0,0,w,h);
    for(let i=0;i<62;i++){
      const x=(i*181.24)%w,y=(i*113.90)%h,r=18+i%23;
      const haze=g.createRadialGradient(x,y,0,x,y,r);
      haze.addColorStop(0,i%3?'rgba(146,151,156,.12)':'rgba(181,167,144,.20)');haze.addColorStop(1,'rgba(164,167,167,0)');
      g.fillStyle=haze;g.fillRect(x-r,y-r,r*2,r*2);
    }
    g.lineWidth=1.5;
    for(let i=0;i<9;i++){
      const x=i*67-110,y=i*17;g.strokeStyle='rgba(133,141,146,.16)';g.beginPath();g.moveTo(x,y);
      g.bezierCurveTo(x+221,y+169,x+71,y+249,x+263,y+407);g.stroke();
    }
  });
}

export function wovenTexture(kind){
  const straw=kind==='mat',border=kind==='border';
  return texture(256,256,(g,w,h)=>{
    g.fillStyle=straw?'#c3a36a':border?'#9b722e':'#681d2b';g.fillRect(0,0,w,h);
    for(let y=0;y<h;y+=4)for(let x=0;x<w;x+=8){
      g.fillStyle=(x/8+y/4)%2?'rgba(255,234,176,.16)':'rgba(35,12,6,.15)';g.fillRect(x,y,8,2);
    }
    if(border){
      g.strokeStyle='#c39848';g.lineWidth=1.8;
      for(let x=0;x<w;x+=16){g.beginPath();g.moveTo(x,128);g.lineTo(x+8,47);g.lineTo(x+16,128);g.lineTo(x+8,207);g.closePath();g.stroke();}
    }
  });
}

export function lotusCeiling(){
  return texture(1024,768,(g,w,h)=>{
    g.fillStyle='#49251f';g.fillRect(0,0,w,h);
    const shade=g.createRadialGradient(w/2,h/2,10,w/2,h/2,h*.56);
    shade.addColorStop(0,'#713c33');shade.addColorStop(1,'#44221d');g.fillStyle=shade;g.fillRect(0,0,w,h);
    g.strokeStyle='#aa7645';g.lineWidth=4;g.strokeRect(23,23,w-46,h-46);g.lineWidth=2;g.strokeRect(38,38,w-76,h-76);
    g.translate(w/2,h/2);
    for(const radius of [192,226,244]){g.beginPath();g.arc(0,0,radius,0,Math.PI*2);g.stroke();}
    for(let petal=0;petal<12;petal++){
      g.save();g.rotate(petal*Math.PI/6);lotus(g,0,-12,188,0,'#b97474');g.restore();
    }
    g.fillStyle='#8c9b65';g.beginPath();g.arc(0,0,52,0,Math.PI*2);g.fill();
    g.fillStyle='#dfbf75';for(let i=0;i<16;i++){
      const a=i*Math.PI/8;g.beginPath();g.arc(35*Math.cos(a),35*Math.sin(a),4.5,0,Math.PI*2);g.fill();
    }
  });
}

export function graniteTexture(){
  return texture(384,384,(g,w,h)=>{
    g.fillStyle='#777a79';g.fillRect(0,0,w,h);
    let seed=53116;
    const random=()=>{seed=Math.imul(seed,1664525)+1013904223|0;return (seed>>>0)/4294967296;};
    for(let i=0;i<1100;i++){
      const x=random()*w,y=random()*h,r=3+20*random(),light=random()>.48;
      const grain=g.createRadialGradient(x,y,0,x,y,r);
      grain.addColorStop(0,light?'rgba(199,192,175,.17)':'rgba(33,43,47,.20)');grain.addColorStop(1,'rgba(97,99,98,0)');
      g.fillStyle=grain;g.fillRect(x-r,y-r,r*2,r*2);
    }
    for(let i=0;i<18500;i++){
      const x=random()*w,y=random()*h,size=.35+random()**4*3.7;
      g.fillStyle=['#202427','#bfc3be','#a9a495','#676b70'][i%4];g.globalAlpha=.12+.33*random();
      g.fillRect(x,y,size,size*(.50+random()));
    }
    g.globalAlpha=1;g.strokeStyle='#898a85';g.lineWidth=2;g.strokeRect(2,2,w-4,h-4);
  });
}

function lotus(g,x,y,size,tilt,shade){
  g.save();g.translate(x,y);g.rotate(tilt);g.scale(size,size);
  const gradient=g.createLinearGradient(0,-1,0,.27);
  gradient.addColorStop(0,'#ecbb98');gradient.addColorStop(.30,shade);gradient.addColorStop(1,'#6b263f');
  for(const [angle,scale] of [[-.95,.69],[.95,.69],[-.60,.86],[.60,.86],[-.30,.92],[.30,.92],[0,1]]){
    g.save();g.rotate(angle);g.scale(scale,scale);g.fillStyle=gradient;g.strokeStyle='#e0a67a';g.lineWidth=.011;
    g.beginPath();g.moveTo(0,.15);g.bezierCurveTo(-.46,-.05,-.43,-.53,0,-1);
    g.bezierCurveTo(.34,-.69,.46,-.09,0,.15);g.fill();g.stroke();
    g.beginPath();g.moveTo(0,.087);g.quadraticCurveTo(-.055,-.29,.025,-.73);
    g.strokeStyle='rgba(250,207,166,.50)';g.stroke();g.restore();
  }
  g.restore();
}

function lotusLeaf(g,x,y,angle,scale,shade){
  g.save();g.translate(x,y);g.rotate(angle);g.scale(scale,scale);
  g.fillStyle=shade;g.strokeStyle='#b2a66e';g.lineWidth=.014;
  g.beginPath();g.moveTo(0,0);g.bezierCurveTo(-.98,.32,-.68,-.64,.58,-.28);
  g.bezierCurveTo(.88,-.16,.63,.34,0,0);g.fill();g.stroke();
  for(const sign of [-1,1])for(let i=0;i<5;i++){
    g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(sign*.29,-.11-i*.022,sign*(.35+i*.074),-.12-i*.032);
    g.strokeStyle='rgba(233,216,148,.30)';g.stroke();
  }
  g.restore();
}

export function meditationPainting(wide,width=wide?1536:640){
  return texture(width,800,(g,w,h)=>{
    const background=g.createLinearGradient(0,0,0,h);
    background.addColorStop(0,'#451d29');background.addColorStop(.53,'#562b35');background.addColorStop(1,'#132d30');
    g.fillStyle=background;g.fillRect(0,0,w,h);
    const haze=g.createRadialGradient(w/2,h*.37,h*.07,w/2,h*.37,w*.53);
    haze.addColorStop(0,'rgba(150,95,62,.26)');haze.addColorStop(1,'rgba(41,13,23,.48)');g.fillStyle=haze;g.fillRect(0,0,w,h);
    g.strokeStyle='#ba8b51';g.lineWidth=3;g.strokeRect(16,16,w-32,h-32);g.strokeRect(31,31,w-62,h-62);
    g.lineWidth=1;g.strokeRect(41,41,w-82,h-82);
    for(const side of [-1,1])for(const vertical of [-1,1]){
      g.save();g.translate(w/2+side*(w/2-46),h/2+vertical*(h/2-46));g.scale(-side,-vertical);
      g.strokeStyle='#c6985c';g.lineWidth=2;
      for(let i=0;i<3;i++){
        g.beginPath();g.moveTo(1,79-i*14);g.bezierCurveTo(4,49,54,3,88-i*15,2);g.stroke();
      }
      for(let i=0;i<5;i++){
        g.beginPath();g.arc(13+i*11,49-i*8,3+i*.24,0,Math.PI*2);g.stroke();
      }
      g.restore();
    }
    g.save();g.beginPath();g.rect(50,50,w-100,h-100);g.clip();
    for(let row=0;row<7;row++){
      const base=h*.67+row*25;
      g.lineWidth=1.2;g.strokeStyle=row%2?'rgba(173,134,84,.27)':'rgba(93,139,125,.36)';
      for(let x=-70+(row%2)*30;x<w;x+=76){
        g.beginPath();g.moveTo(x,base);g.quadraticCurveTo(x+38,base-28,x+76,base);g.stroke();
        g.beginPath();g.moveTo(x+14,base+6);g.quadraticCurveTo(x+38,base-12,x+61,base+6);g.stroke();
      }
    }
    const blossoms=wide?[[.20,.45,88],[.29,.55,68],[.34,.38,77],[.13,.59,52]]:[[.27,.41,94],[.34,.58,65],[.19,.58,50]];
    for(const side of [-1,1])for(const [i,[nx,ny,size]] of blossoms.entries()){
      const x=(side<0?nx:1-nx)*w,y=h*ny,root=w*.5+side*.29*w;
      g.lineWidth=3;g.strokeStyle='#8b9466';g.beginPath();g.moveTo(root,h*.81);
      g.bezierCurveTo(x+side*60,h*.76,x-side*26,y+110,x,y);g.stroke();
      lotusLeaf(g,x+side*36,y+66,side*.29,size*.63,i%2?'#47786a':'#36665c');
      lotusLeaf(g,x-side*43,y+115,-side*.30,size*.46,'#58795d');
      lotus(g,x,y,size,-side*.14,i%2?'#b86672':'#cc7b86');
    }
    g.strokeStyle='rgba(213,164,108,.27)';g.lineWidth=2;
    for(const x of wide?[w*.20,w*.80]:[w*.28,w*.72])for(const y of [h*.22,h*.30]){
      g.beginPath();g.moveTo(x-43,y);g.quadraticCurveTo(x-36,y-23,x-18,y-15);g.quadraticCurveTo(x-2,y-42,x+17,y-20);
      g.quadraticCurveTo(x+29,y-25,x+49,y);g.stroke();
    }
    g.restore();
  });
}
