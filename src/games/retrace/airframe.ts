import * as T from 'three';
import { Batch, halo, place, plate } from './geometry';

// Cross sections along local Z. Varying the shoulder and crown independently
// keeps the hull's silhouette continuous from the map view to the chase camera.
type Station = [z:number,halfWidth:number,halfHeight:number,offsetY:number];
function fairing(sections:Station[],exponent=.78) {
  const n=24,vertices:number[]=[],faces:number[]=[];
  const curve=(v:number)=>Math.sign(v)*Math.abs(v)**exponent;
  sections.forEach(([z,w,h,y],i)=>{
    for(let j=0;j<n;j++){
      const a=2*Math.PI*j/n;
      vertices.push(w*curve(Math.cos(a)),y+h*curve(Math.sin(a)),z);
      if(!i) continue;
      const k=i*n+j,b=i*n+(j+1)%n;
      faces.push(k-n,b-n,k,k,b-n,b);
    }
  });
  const end=(sections.length-1)*n;
  for(let j=1;j<n-1;j++) faces.push(0,j+1,j,end,end+j,end+j+1);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

const white=0xe1e8e9, red=0xe42e1b, dark=0x111b2e, ink=0x070e16;
const pearl=0xb5c7d2, titanium=0x687f94, bronze=0xbc8756, ice=0x51d9ff;
const tau=Math.PI*2;

function wing(frame:Batch,armor:Batch,lights:Batch){
  // The visible slots between panels are recesses in a single dark wing box.
  const panel=(parts:Batch,c:number,y:number,points:number[][],h=.033,edge=.008)=>
    parts.add(plate(points,h,edge),c,0,y,0);
  panel(frame,dark,-.16,[[.18,-2.14],[1.26,-.94],[3.17,1.06],[3.06,1.81],[2.1,1.31],
    [1.98,1.31],[1.69,1.52],[.65,1.34],[.26,1.48]],.204,.025);
  panel(armor,white,.063,[[.28,-1.96],[1.61,-.56],[1.87,.48],[1.32,.77],[.47,.33]],.073);
  panel(armor,white,.063,[[1.66,-.50],[2.84,.77],[2.62,1.29],[2.09,1.07],[1.93,.49]],.053);
  panel(armor,red,.125,[[1.71,-.427],[1.96,-.158],[2.32,1.15],[2.09,1.05],[1.95,.44]],.012,.002);
  panel(armor,dark,.123,[[2.02,-.09],[2.10,-.004],[2.42,1.19],[2.38,1.17]],.008,0);
  panel(armor,red,.066,[[2.88,.814],[3.155,1.11],[3.065,1.68],[2.667,1.33]],.058);
  panel(frame,pearl,.133,[[1.1,-1.04],[1.23,-.97],[3.04,.991],[2.93,.95]],.016,.002);
  panel(frame,titanium,.057,[[1.12,.93],[1.84,.55],[2.018,1.088],[1.68,1.315],[1.14,1.21]],.046);
  panel(armor,pearl,.06,[[1.13,1.278],[1.69,1.387],[1.66,1.47],[1.14,1.37]],.039);
  panel(frame,titanium,.057,[[2.07,1.15],[2.86,1.48],[3,1.7],[2.072,1.285]],.043);
  panel(frame,ink,.14,[[1.12,-.65],[1.36,-.4],[1.63,.41],[1.24,.63]],.014,.002);
  for(let j=0;j<8;j++){
    frame.add(new T.BoxGeometry(.19+j*.029,.031,.044).rotateY(.34),titanium,1.27+j*.021,.164,-.239+j*.094);
  }
  // Slender running lights and swept tip fairings.
  frame.add(fairing([[.85,.005,.01,.079],[1.18,.085,.09,.114],[1.75,.06,.077,.113]]),dark,3.02,0,0);
  lights.box(ice,3.02,.12,1.765,.082,.063,.03);
  lights.add(new T.BoxGeometry(.61,.018,.034).rotateY(-.43),ice,2.57,.002,1.578);
  for(let j=0;j<3;j++) armor.add(new T.BoxGeometry(.029,.008,.119).rotateY(-.44),white,2.94-j*.066,.136,1.421-j*.03);
  // Twin canted stabilisers. Separate the red leading edge, ceramic shell,
  // dark inset rudder and the three short white service stripes.
  function fin(parts:Batch,tone:number,points:number[][],thickness:number,offset=0){
    const g=plate(points,thickness,.006).rotateX(-Math.PI/2).rotateY(-Math.PI/2)
      .translate(offset-thickness/2,0,0).rotateZ(-.53);
    parts.add(g,tone,.79,.39,0);
  }
  fin(frame,dark,[[-.21,0],[1.435,0],[1.626,1.23],[1.456,1.33],[1.047,1.3]],.124);
  fin(armor,white,[[-.144,.026],[.902,.031],[1.261,1.238],[1.066,1.238]],.144);
  fin(armor,red,[[.266,.07],[.948,.072],[1.45,1.29],[1.122,1.29]],.163);
  fin(frame,titanium,[[1.05,.145],[1.391,.104],[1.563,1.172],[1.462,1.218]],.139);
  fin(armor,white,[[.916,.965],[1.31,.965],[1.338,1.041],[.998,1.041]],.18);
  // Exposed titanium at the aft edge catches the horizon light.
  frame.add(new T.BoxGeometry(.118,1.19,.049).rotateX(.155).translate(0,.606,1.53).rotateZ(-.53),titanium,.79,.39,0);
  armor.add(new T.BoxGeometry(.085,.62,.052).rotateX(.155).translate(0,.754,1.57).rotateZ(-.53),red,.79,.39,0);
  fin(lights,ice,[[1.43,1.264],[1.624,1.202],[1.616,1.264],[1.445,1.323]],.145);
}

function drive(frame:Batch,armor:Batch,lights:Batch) {
  const x=.744,y=.086;
  frame.add(fairing([[-1.53,.13,.14,.154],[-.86,.385,.31,.136],[.22,.47,.417,.103],
    [1.02,.453,.437,.103],[1.44,.402,.391,y]],.63),dark,x,0,0);
  armor.add(fairing([[-1.54,.067,.042,.22],[-.64,.328,.162,.328],[.125,.427,.174,.399],
    [.924,.369,.122,.422],[1.18,.289,.073,.407]],.64),white,x,0,0);
  frame.box(ink,x,.509,.69,.363,.087,.562);
  for(let i=0;i<7;i++){
    frame.add(new T.BoxGeometry(.32,.036,.044).rotateX(.4),titanium,x,.574-i*.009,.426+i*.079);
  }
  function collar(r:number,end:number,z:number,len:number,metal:number){
    frame.add(new T.CylinderGeometry(end,r,len,32,1,true).rotateX(Math.PI/2),metal,x,y,z);
  }
  collar(.414,.436,1.21,.21,titanium);
  collar(.451,.427,1.34,.078,bronze);
  collar(.428,.384,1.544,.37,dark);
  for(let i=0;i<20;i++){
    const a=tau*i/20;
    const vane=(b:Batch,c:number,r:number,w:number,h:number,d:number,z:number)=>{
      const g=new T.BoxGeometry(w,h,d).rotateX(.119).translate(0,r,0).rotateZ(a);
      b.add(g,c,x,y,z);
    };
    vane(frame,i%2?titanium:pearl,.408,.094,.036,.339,1.566);
    vane(frame,i%2?dark:bronze,.344,.077,.063,.211,1.708);
    vane(lights,ice,.306,.055,.013,.042,1.789);
  }
  for(const [r,size,z,color] of [[.381,.022,1.734,ink],[.289,.031,1.792,0x183251],[.264,.012,1.793,0x60edff]] as const)
    (size<.02?lights:frame).add(new T.TorusGeometry(r,size,5,32),color,x,y,z);
  // Concentric emissive surfaces read as one bright core from a distance.
  for(const [r,z,color] of [[.299,1.694,0x004e9c],[.231,1.704,0x008bff],[.175,1.716,0x42eaff],[.121,1.725,0xcaffff]] as const)
    lights.add(new T.CircleGeometry(r,32),color,x,y,z);
}

function assemble(group:T.Group,frame:Batch,armor:Batch,lights:Batch){
  const metal=frame.mesh(new T.MeshStandardMaterial({vertexColors:true,roughness:.391,metalness:.59}));
  const enamel=armor.mesh(new T.MeshStandardMaterial({vertexColors:true,roughness:.375,metalness:.255}));
  metal.castShadow=metal.receiveShadow=enamel.castShadow=enamel.receiveShadow=true;
  group.add(metal,enamel,lights.mesh(new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(3.5,3.3,4.1)})));
}

export function future(glow:T.Texture){
  const ship=new T.Group(),side=new T.Group();
  const frame=new Batch(),armor=new Batch(),lights=new Batch();
  wing(frame,armor,lights);
  drive(frame,armor,lights);
  assemble(side,frame,armor,lights);
  halo(side,glow,0x008aff,1.52,1.52,.744,.086,1.85);
  halo(side,glow,0x0099ff,1.22,1.9,.744,.04,2.24);
  halo(side,glow,0x3ebdff,4.44,.094,.744,.086,1.86);
  halo(side,glow,0x56eaff,.74,.74,3.02,.12,1.82);
  const other=side.clone();
  other.scale.x=-1;
  ship.add(side,other);
  armor.add(fairing([[-3.29,.018,.015,0],[-2.45,.222,.17,.054],[-1.43,.472,.383,.11],
    [-.157,.58,.45,.1],[.77,.501,.416,.05],[1.5,.318,.259,-.009],[1.879,.195,.124,.06]]),white,0,0,0);
  frame.add(fairing([[-1.95,.07,.015,.36],[-1.32,.346,.144,.51],[-.656,.445,.214,.568],
    [.01,.423,.155,.572],[.654,.311,.07,.472],[1.47,.238,.062,.302]]),dark,0,0,0);
  const glass=fairing([[-1.855,.085,.042,.384],[-1.414,.267,.163,.514],[-1.109,.35,.238,.565],
    [-.633,.391,.304,.591],[-.203,.399,.29,.584],[.198,.302,.168,.574],[.436,.214,.072,.52]],.93);
  const canopy=place(ship,glass,new T.MeshStandardMaterial({color:0x164560,roughness:.125,metalness:.78,envMapIntensity:1.5}));
  canopy.castShadow=true;
  // Cockpit frame, dorsal cooling manifold and a segmented status strip.
  for(const [z,rx,ry,y] of [[-.963,.368,.263,.581],[-.163,.403,.292,.575]] as const)
    frame.add(new T.TorusGeometry(1,.042,5,24,Math.PI).scale(rx,ry,.7),titanium,0,y,z);
  frame.add(fairing([[.113,.24,.084,.564],[.444,.323,.162,.535],[1.612,.231,.124,.258],
    [1.908,.214,.098,.107]],.52),titanium,0,0,0);
  for(let i=0;i<10;i++){
    frame.add(new T.BoxGeometry(.43-.012*i,.057,.079).rotateX(.217),ink,0,.674-i*.027,.537+i*.101);
    frame.add(new T.BoxGeometry(.407-.012*i,.041,.022).rotateX(.217),pearl,0,.7-i*.027,.563+i*.101);
  }
  armor.add(new T.BoxGeometry(.44,.066,.295).rotateX(.39),red,0,.349,1.637);
  frame.box(ink,0,.103,1.91,.434,.184,.093);
  for(let j=-2;j<=2;j++) lights.box(j===0?0xff5723:ice,j*.076,.102,1.963,.054,.039,.019);
  assemble(ship,frame,armor,lights);
  return ship;
}
