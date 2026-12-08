import * as THREE from 'three';
import {addMeditationAltar} from './meditation-altar.js?v=20261207-04';
import {graniteTexture,meditationPainting,woodGrain,quartzTexture,wovenTexture,lotusCeiling,
  MEDITATION_WALL_WOOD} from './meditation-surfaces.js?v=20261207-04';
import {addHangingLanterns} from './meditation-lanterns.js?v=20261207-02';
import {addMokugyo} from './meditation-mokugyo.js?v=20261207-04';
import {MEDITATION_ROOM as room,MEDITATION_ENTRY as entry,MEDITATION_ALTAR as altar,
  MEDITATION_COLUMNS as columns,MEDITATION_CUSHIONS as cushions,MEDITATION_SQUARE,MEDITATION_PAD_RADIUS as padRadius,
  MEDITATION_PAD_TOP as padTop,MEDITATION_FLOOR as upperFloor,MEDITATION_STEP_X as stepX,
  MEDITATION_BEAM_ROWS as beamRows,MEDITATION_COLUMN_LINE as columnLine,MEDITATION_CARPET as carpet,
  MEDITATION_WINDOWS,MEDITATION_SECONDARY_ALTAR} from './meditation-layout.js?v=20261207-04';

const material=(color,roughness=.82,emission=.17)=>new THREE.MeshStandardMaterial({
  color,roughness,emissive:color,emissiveIntensity:emission
});
const profile=points=>points.map(([x,y])=>new THREE.Vector2(x,y));

function repeated(parent,geometry,mat,placements,name){
  const result=new THREE.InstancedMesh(geometry,mat,placements.length),dummy=new THREE.Object3D();
  placements.forEach(({x,y=0,z,rotation=0},index)=>{
    dummy.position.set(x,y,z);dummy.rotation.y=rotation;dummy.updateMatrix();result.setMatrixAt(index,dummy.matrix);
  });
  result.name=name;parent.add(result);return result;
}

function addLotusRelief(parent,x,y,z,mat){
  const flower=new THREE.Group();flower.position.set(x,y,z);flower.rotation.y=Math.PI/2;
  const shape=new THREE.Shape();
  shape.moveTo(0,0);shape.bezierCurveTo(-.27,.29,-.31,.53,0,.90);
  shape.bezierCurveTo(.31,.53,.27,.29,0,0);
  const petal=new THREE.ExtrudeGeometry(shape,{depth:.023,bevelEnabled:false,curveSegments:9});
  for(const [angle,scale] of [[-1.12,.71],[-.67,.88],[0,1],[.67,.88],[1.12,.71]]){
    const mesh=new THREE.Mesh(petal,mat);mesh.rotation.z=angle;mesh.scale.set(scale,scale,1);
    flower.add(mesh);
  }
  flower.name='Phù điêu hoa sen';parent.add(flower);
}

function floorPanelTexture(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const g=canvas.getContext('2d');
  g.fillStyle='#c9bea9';g.fillRect(0,0,512,512);
  for(let y=0;y<512;y+=3){
    g.fillStyle=y%7?'rgba(255,231,179,.025)':'rgba(24,10,9,.08)';
    g.fillRect(0,y,512,1);
  }
  g.strokeStyle='#a59880';g.lineWidth=4;
  g.strokeRect(7,7,498,498);g.lineWidth=2;g.strokeRect(20,20,472,472);
  g.strokeStyle='#b2a68d';
  for(const x of [26,486])for(const y of [26,486]){
    g.beginPath();g.moveTo(x-8,y);g.lineTo(x,y-8);g.lineTo(x+8,y);g.lineTo(x,y+8);g.closePath();g.stroke();
  }
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
  return texture;
}
function pane(width,height,axis){
  const geom=new THREE.PlaneGeometry(width,height);
  if(axis==='floor')geom.rotateX(-Math.PI/2);
  if(axis==='ceiling')geom.rotateX(Math.PI/2);
  return geom;
}

function decorativeShoes(parent,centerZ){
  const group=new THREE.Group();group.name='Giày dép trang trí ở lối vào';parent.add(group);
  const pairs=[[-20.31,2.31,-1.31],[-20.67,-2.74,-1.51],[-20.88,4.16,-1.18],[-19.73,-4.39,-1.24],
    [-20.10,5.90,-1.66],[-20.91,-5.67,-1.62],[-19.76,7.52,-1.38],[-20.27,-7.27,-1.76],[-20.75,8.17,-1.64],[-19.88,-9.13,-1.40]];
  const sole=new THREE.CapsuleGeometry(.095,.18,4,10);sole.rotateX(Math.PI/2);sole.scale(1,.24,1);
  const uppers=[
    new THREE.SphereGeometry(1,12,8).scale(.10,.059,.159),
    new THREE.SphereGeometry(1,12,8).scale(.094,.047,.164),
    new THREE.SphereGeometry(1,12,8).scale(.105,.064,.152),
    new THREE.TorusGeometry(.077,.022,6,10,Math.PI),
    new THREE.SphereGeometry(1,12,8).scale(.095,.031,.084).translate(0,0,.085)
  ];
  const colors=['#647785','#322824','#99744f','#7b5a46','#51685f'];
  const outsoles=material('#342f2c',.95,.12);
  for(const [kind,upper] of uppers.entries()){
    const spots=[];
    for(let i=kind;i<pairs.length;i+=uppers.length){
      const [x,z,rotation]=pairs[i];
      for(const side of [-.12,.12])spots.push({x:x+Math.cos(rotation)*side,z:centerZ+z-Math.sin(rotation)*side,rotation});
    }
    repeated(group,sole,outsoles,spots.map(p=>({...p,y:.024})),`Đế giày dép ${kind+1}`);
    repeated(group,upper,material(colors[kind],.79,.20),spots.map(p=>({...p,y:[.070,.063,.076,.035,.055][kind]})),`Mẫu giày dép ${kind+1}`);
  }
}

export function addMeditationRoom(world){
  const group=new THREE.Group();group.name='Phòng thiền';world.scene.add(group);
  const {minX,maxX,minZ,maxZ,height}=room,length=maxX-minX,width=maxZ-minZ,cx=(minX+maxX)/2;
  const centerZ=entry.z,divider=entry.half;
  const grain=woodGrain();
  const plaster=material('#9f6f3e',.87,.22),ivory=material(MEDITATION_WALL_WOOD,.85,.22),stone=material('#a89b83',.95,.25);
  const wood=material('#663b29',.86,.27),vermilion=material('#754333',.75,.26),trim=material('#bd9255',.74,.29);
  const dark=material('#42271f',.88,.27),shaft=material('#612f25',.75,.26),structural=material('#4c2822',.79,.27);
  for(const mat of [plaster,ivory,wood,vermilion,shaft,structural])mat.map=grain;
  const ceilingBacking=material('#63392b',.88,.22);ceilingBacking.map=grain;
  const tile=material('#dfded7',.81,.19),cell=material('#d9cbb5',.91,.26),squares=[];
  tile.map=quartzTexture();
  cell.map=floorPanelTexture();
  const ceiling=new THREE.MeshBasicMaterial({map:lotusCeiling(),color:'#f4dfcd'});
  const mural=new THREE.MeshBasicMaterial({map:meditationPainting(true),color:'#f4e4d5'});
  const paintingWidth=MEDITATION_SECONDARY_ALTAR.tiers[0].width;
  const sideMural=new THREE.MeshBasicMaterial({map:meditationPainting(false,Math.round((paintingWidth-.30)*800/5.42)),color:'#f0ddc9'});
  const box=(x,y,z,a,b,c,mat,collider=false)=>{
    const mesh=world.addBox(group,x,y,z,a,b,c,mat);
    mesh.castShadow=false;if(collider)world.cameraObstacles.push(mesh);return mesh;
  };
  const stepDepth=.71,landingLength=maxX-stepX,upperLength=stepX-minX;
  const granite=material('#b9bbb9',.96,.16);granite.map=graniteTexture();
  const joints=material('#6e6d66',.97,.17);
  box((stepX+maxX)/2,-.096,centerZ,landingLength,.18,width,joints).userData.walkSurface=true;
  box((stepX+minX)/2,(upperFloor-.18)/2-.008,centerZ,upperLength,upperFloor+.18,width,joints).userData.walkSurface=true;
  box((entry.x+maxX)/2,-.09,centerZ,entry.x-maxX,.18,2*divider,stone).userData.walkSurface=true;
  box(cx,height+.13,centerZ,length,.26,width,ceilingBacking,true).name='Trần chính phòng thiền';
  box(minX-.14,height/2,centerZ,.28,height,width,ivory,true);
  const tiles=[],landing=[],treads=[],risers=[],upperTile=(upperLength-stepDepth)/16;
  for(let col=0;col<20;col++){
    const z=minZ+(col+.5)*width/20;
    for(let row=0;row<16;row++)tiles.push({x:minX+(row+.5)*upperTile,y:upperFloor,z});
    for(let row=0;row<2;row++)landing.push({x:stepX+(row+.5)*landingLength/2,y:0,z});
    treads.push({x:stepX-stepDepth/2,y:upperFloor,z});
    risers.push({x:stepX+.001,y:upperFloor/2,z,rotation:Math.PI/2});
  }
  repeated(group,pane(upperTile-.016,width/20-.021,'floor'),tile,tiles,'Nền thiền đường nâng cao').userData.walkSurface=true;
  repeated(group,pane(landingLength/2-.018,width/20-.021,'floor'),tile,landing,'Nền thấp khu để giày').userData.walkSurface=true;
  repeated(group,pane(stepDepth,width/20-.016,'floor'),granite,treads,'Mặt bậc granite xám').userData.walkSurface=true;
  repeated(group,pane(width/20-.016,upperFloor,'wall'),granite,risers,'Cổ bậc granite xám');
  decorativeShoes(group,centerZ);
  for(const p of cushions)squares.push({x:p.x,y:upperFloor+.003,z:p.z});
  repeated(group,pane(MEDITATION_SQUARE,MEDITATION_SQUARE,'floor'),cell,squares,'144 ô vuông bồ đoàn').userData.walkSurface=true;
  const carpetLength=carpet.end-carpet.start,carpetX=(carpet.start+carpet.end)/2;
  const carpetMat=new THREE.MeshStandardMaterial({color:'#c88e97',roughness:.97,emissive:'#400c18',emissiveIntensity:.21});
  const borderMat=new THREE.MeshStandardMaterial({color:'#d4b56a',roughness:.96,emissive:'#61441b',emissiveIntensity:.16});
  carpetMat.map=wovenTexture('carpet');borderMat.map=wovenTexture('border');
  for(const map of [carpetMat.map,borderMat.map]){map.wrapS=THREE.RepeatWrapping;map.repeat.x=carpetLength/2.35;}
  const centerCarpet=box(carpetX,upperFloor+.006,centerZ,carpetLength,.016,carpet.width-2*carpet.border,carpetMat);
  centerCarpet.name='Thảm đỏ trục chính';centerCarpet.userData.walkSurface=true;
  for(const side of [-1,1]){
    const border=box(carpetX,upperFloor+.006,centerZ+side*(carpet.width-carpet.border)/2,
      carpetLength,.016,carpet.border,borderMat);
    border.name='Viền vàng thảm đỏ';border.userData.walkSurface=true;
  }

  const corridorEnd=entry.x+.065,corridorStart=maxX+.18,corridorX=(corridorStart+corridorEnd)/2;
  const nichePanels=[],verticalBars=[],horizontalBars=[],panelFrames=[];
  const windowIvory=material('#ede3cd',.94,.42),windowBlack=material('#1c1918',.95,.10);
  for(const side of [-1,1]){
    const z=centerZ+side*(width/2+.14);
    box(cx,height/2,z,length,height,.28,ivory,true);
    box(cx,.28,z-side*.18,length,.56,.09,stone);
    box(cx,1.13,z-side*.177,length,.10,.115,trim);
    box(cx,height-.46,z-side*.185,length,.28,.20,wood);
    box(corridorX,1.747,centerZ+side*(divider+.155),corridorEnd-corridorStart,3.494,.22,plaster,true);
    box(maxX+.10,height/2,centerZ+side*(width/2+divider)/2,.20,height,width/2-divider,ivory,true);
    for(const x of MEDITATION_WINDOWS){
      panelFrames.push({x,y:5.42,z:z-side*.175});
      nichePanels.push({x,y:5.42,z:z-side*.255});
      for(const dx of [-.92,0,.92])verticalBars.push({x:x+dx,y:5.42,z:z-side*.29});
      for(const dy of [-1.30,-.52,.52,1.30])horizontalBars.push({x,y:5.42+dy,z:z-side*.299});
    }
    for(const x of MEDITATION_WINDOWS.slice(0,3)){
      box(x,1.31,centerZ+side*(width/2-.21),.64,1.95,.12,wood);
      box(x,1.31,centerZ+side*(width/2-.29),.45,1.65,.044,trim);
    }
  }
  repeated(group,new THREE.BoxGeometry(3.64,5.1,.10),windowBlack,panelFrames,'Khung đen cửa sổ hai bên');
  repeated(group,new THREE.BoxGeometry(3.45,4.90,.05),windowIvory,nichePanels,'Ô cửa sổ trắng ngà');
  repeated(group,new THREE.BoxGeometry(.067,4.82,.042),windowBlack,verticalBars,'Song đứng');
  repeated(group,new THREE.BoxGeometry(3.45,.055,.041),windowBlack,horizontalBars,'Song ngang');
  box(corridorX,3.64,centerZ,corridorEnd-corridorStart,.29,2*divider+.22,wood,true);
  box(maxX+.10,(height+3.50)/2,centerZ,.20,height-3.50,2*divider,ivory,true);
  box(maxX-.095,3.60,centerZ,.12,.26,2*divider+.47,wood);
  for(const side of [-1,1]){
    box(maxX-.085,1.74,centerZ+side*(divider+.11),.125,3.49,.15,wood);
    box(maxX-.155,.32,centerZ+side*(divider+.11),.115,.64,.19,stone);
  }
  world.addSign(group,'PHÒNG THIỀN',maxX+.216,4.07,centerZ,2.65,.47,.51).rotation.y=Math.PI/2;

  const shaftTop=height-.98,beamBottom=height-.549;
  const bases=p=>p.x<stepX?upperFloor:0;
  const columnStone=material('#9e9589',.93,.20);columnStone.map=granite.map;
  const carvedBand=material('#c08c59',.90,.21);carvedBand.map=wovenTexture('border');
  for(const heavy of [false,true]){
    const line=columns.filter(p=>Boolean(p.structural)===heavy),r=heavy?.53:.37,R=heavy?.68:.50;
    const pedestal=new THREE.LatheGeometry(profile([[0,0],[R-.055,0],[R,.045],[R,.108],[R-.032,.147],
      [r+.034,.193],[0,.193]]),32);
    repeated(group,pedestal,columnStone,line.map(p=>({...p,y:bases(p)})),'Đôn đá tròn');
    for(const surface of [0,upperFloor]){
      const start=surface+.193,length=shaftTop-start;
      const posts=line.filter(p=>bases(p)===surface);
      if(posts.length)repeated(group,new THREE.LatheGeometry(profile([[0,0],[r,0],[r,.24],[r*.986,.52],
        [r*.956,length*.48],[r*.91,length*.85],[r*.87,length],[0,length]]),32),heavy?structural:shaft,
        posts.map(p=>({...p,y:start})),heavy?'Cột cái gỗ giữa các khu':'Cột gỗ ven tường');
    }
    for(const y of [.28,.43,1.24]){
      const detail=new THREE.TorusGeometry(r+.006,y===.43?.018:.012,7,36).rotateX(-Math.PI/2);
      repeated(group,detail,y===1.24?trim:dark,line.map(p=>({...p,y:bases(p)+y})),'Vòng chạm chân cột');
    }
    repeated(group,new THREE.CylinderGeometry(r*.995,r*1.011,.127,36,1,true),carvedBand,
      line.map(p=>({...p,y:bases(p)+.36})),'Dải chạm gỗ chân cột');
    repeated(group,new THREE.CylinderGeometry(r*1.32,r*.88,.35,28),wood,line.map(p=>({...p,y:shaftTop+.17})),'Đấu gỗ');
    repeated(group,new THREE.BoxGeometry(heavy?1.51:1.17,.18,heavy?1.36:.95),wood,
      line.map(p=>({...p,y:beamBottom-.08})),'Tay đỡ xà gỗ');
  }
  const collider=new THREE.MeshBasicMaterial({visible:false});
  for(const p of columns)box(p.x,(beamBottom+bases(p))/2,p.z,p.radius*1.75,beamBottom-bases(p),p.radius*1.75,collider,true);
  const beamLines=[-20.78,-columnLine,0,columnLine,20.78];
  for(const offset of beamLines){
    const z=centerZ+offset;
    box(cx,beamBottom+.265,z,length,.53,.56,wood,true);
    box(cx,beamBottom-.005,z,length,.065,.62,trim);
  }
  for(const x of [-55.15,...beamRows]){
    box(x,height-.218,centerZ,.49,.42,width,wood,true);
    box(x,height-.429,centerZ,.53,.055,width,trim);
  }
  box(-19.12,beamBottom+.27,centerZ,.48,.54,4.95,wood,true);
  box(-19.12,beamBottom-.008,centerZ,.54,.065,4.96,trim);
  const xBay=[-55.15,...beamRows];
  for(let i=0;i<xBay.length-1;i++){
    const x=(xBay[i]+xBay[i+1])/2,l=xBay[i+1]-xBay[i]-.72;
    for(let j=0;j<beamLines.length-1;j++){
      const z=centerZ+(beamLines[j]+beamLines[j+1])/2,w=beamLines[j+1]-beamLines[j]-.78;
      const painting=new THREE.Mesh(pane(l,w,'ceiling'),ceiling);
      painting.position.set(x,height-.183,z);painting.name='Ô trần tranh hoa sen';group.add(painting);
      for(const side of [-1,1]){
        box(x,height-.13,z+side*(w/2+.032),l+.13,.22,.074,wood);
        box(x+side*(l/2+.032),height-.13,z,.074,.22,w,wood);
      }
    }
  }
  const pad=material('#793d36',.99,.36),thread=material('#a3735d',.95,.35);
  const elevatedCushions=cushions.map(p=>({...p,y:upperFloor}));
  repeated(group,new THREE.LatheGeometry(profile([[0,.006],[.42,.006],[.55,.017],[padRadius,.048],
    [.599,.109],[.517,.142],[.24,padTop],[0,padTop]]),32),pad,elevatedCushions,'Bồ đoàn vải');
  const seam=new THREE.TorusGeometry(.588,.008,6,32);seam.rotateX(-Math.PI/2);seam.translate(0,.113,0);
  repeated(group,seam,thread,elevatedCushions,'Đường may bồ đoàn');

  box(minX+.27,upperFloor+4.96,centerZ,.23,8.77,17.30,wood);
  box(minX+.41,upperFloor+4.96,centerZ,.11,8.47,16.94,trim);
  const backdrop=new THREE.Mesh(new THREE.PlaneGeometry(16.50,8.10),mural);
  backdrop.name='Tranh hoa sen chính sau bàn thờ';
  backdrop.position.set(minX+.478,upperFloor+4.96,centerZ);backdrop.rotation.y=Math.PI/2;group.add(backdrop);
  for(const side of [-1,1]){
    const z=centerZ+side*MEDITATION_SECONDARY_ALTAR.offset;
    box(minX+.065,4.15,z,.13,5.72,paintingWidth,wood).name='Khung tranh bàn thờ phụ';
    const panel=new THREE.Mesh(new THREE.PlaneGeometry(paintingWidth-.30,5.42),sideMural);
    panel.name='Tranh hoa sen hai bên';
    panel.position.set(minX+.134,4.15,z);panel.rotation.y=Math.PI/2;group.add(panel);
    addLotusRelief(group,minX+.50,4.4,centerZ+side*5.70,trim);
  }
  group.userData.animateAltar=addMeditationAltar(group,box,centerZ,minX,wood,vermilion,trim);
  group.userData.mokugyo=addMokugyo(group,grain);
  const lamps=[];
  for(const x of beamRows){
    for(const offset of [-15.45,-5.15,5.15,15.45])lamps.push({x,y:height-.434,z:centerZ+offset});
  }
  for(const x of [-49,-38.7,-27.6])for(const side of [-1,1]){
    const wash=new THREE.PointLight('#ffedcc',48,15.5,2);
    wash.position.set(x,6.9,centerZ+side*9);group.add(wash);
  }
  addHangingLanterns(group,lamps,grain);
  const focal=new THREE.PointLight('#ffe9c8',35,8.2,2);focal.position.set(altar.x+3.6,5.0,centerZ);group.add(focal);
  return group;
}
