import * as T from 'three';
import { Batch, halo, place, randomSequence } from './geometry';
import { smooth } from './transit';

const slate=0x294054,metal=0x638292,teal=0x1a5961,linen=0xe8dac4;
const ochre=0xe5a039,skin=0xcb8860,hair=0x392424,soil=0x51311f;
const ball=(x:number,y:number,z:number)=>new T.SphereGeometry(1,14,10).scale(x,y,z);
const matte=()=>new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});

// A tabletop insert, followed by the room around it. This set only exists
// after the credits. Its local ground is well above the city street tiles.
export function greenhouse(glow:T.Texture){
  const root=new T.Group(),room=new Batch(),lamps=new Batch(),random=randomSequence(677);
  root.position.y=184;
  const shade=new T.MeshBasicMaterial({map:glow,color:0x040914,transparent:true,opacity:.95,depthWrite:false});
  const shadow=(x:number,y:number,z:number,width:number,depth:number)=>
    place(root,new T.PlaneGeometry(width,depth).rotateX(-Math.PI/2),shade,x,y,z);
  room.box(slate,0,-.04,-2,9,.08,11);
  for(let j=-4;j<4;j++){
    room.box(0x1a2a3c,j,.0002,-2,.009,.001,10);
    room.box(0x1a2a3c,0,.0002,j,9,.001,.009);
  }
  shadow(.87,.003,-1.44,2.37,1.81);
  shadow(-.19,.003,-.14,2.66,4.5);
  shadow(0,.004,-.17,2.8,3.8);
  for(const s of [-1,1])shadow(1.04+s*.118,.005,-1.38,.78,1.17);
  room.box(0x1b2c36,0,1.7,-4.9,9,3.5,.3);
  room.box(slate,0,3.2,-2,9,.33,11);
  for(const side of [-1,1]){
    room.box(metal,side*3.7,1.5,-2,.12,3.4,11);
    for(let i=0;i<7;i++){
      const z=-4.3+1.07*i;
      room.box(0x132532,side*2.79,1.49,z,.14,3,.14);
      room.add(new T.BoxGeometry(.13,1.06,.12).rotateZ(side*.61),metal,side*2.5,2.68,z);
      room.box(linen,0,3,z,4.97,.1,.2);
      lamps.box(0xffebbb,0,2.922,z,2.13,.064,.186);
      if(i<5)for(const y of [.54,1.22,1.9]){
        room.box(0x435869,side*3,y,z,1.16,.22,1.05);
        lamps.box(0xbaffdf,side*2.65,y-.126,z,.27,.04,1.02);
        for(let j=0;j<4;j++){
          room.add(new T.IcosahedronGeometry(.18,1).scale(.97,.55+random(),.91),0x497e42,side*2.68,y+.23,z-.39+j*.26);
        }
      }
    }
  }
  for(let j=-5;j<=5;j++){
    room.box(slate,.68*j,1.45,-4.64,.65,2.75,.23);
    room.box(metal,.68*j,1.76,-4.51,.55,1.61,.08);
    for(let i=0;i<6;i++)room.box(0x112b3d,.68*j,.56+.096*i,-4.47,.52,.046,.02);
    lamps.box(j%3?0x32aeb6:0xfeb66b,.68*j,2.67,-4.494,.4,.034,.14);
  }
  // Water recovery manifold and the operator's status display.
  for(const x of [-1.52,-.87,-.22]){
    room.add(new T.CylinderGeometry(.3,.29,2.26,18),teal,x,1.13,-3.4);
    for(const y of [.23,1.9,2.26]){
      room.add(new T.CylinderGeometry(.31,.31,.067,18),metal,x,y,-3.4);
    }
    room.box(slate,x,1.16,-3.1,.091,1.1,.083);
    lamps.box(0x76e2f9,x,1.05,-3.04,.036,.79,.014);
    room.add(new T.CylinderGeometry(.062,.062,.62,10),linen,x,2.56,-3.4);
  }
  room.add(new T.CylinderGeometry(.067,.067,3.24,10).rotateZ(Math.PI/2),linen,-.46,2.84,-3.4);
  room.box(slate,.69,1.22,-2.07,1.23,2.41,.32);
  room.box(metal,.69,1.49,-1.89,1.12,.92,.14);
  room.box(0x0f2732,.69,1.49,-1.81,1.056,.86,.04);
  room.box(metal,.69,1.02,-1.74,1.16,.1,.52);
  for(let j=0;j<3;j++){
    const x=.34+j*.341,y=1.63;
    lamps.add(new T.TorusGeometry(.112,.009,5,36,4.93-j*.51).rotateZ(.1),0x6edde0,x,y,-1.776);
    lamps.box(0x92efbd,x,y,-1.77,.082,.012,.01);
    for(let i=0;i<10;i++){
      const h=.042+random()*.172;
      lamps.box(0x4ba2c7,x-.13+i*.028,1.147+h/2,-1.775,.021,h,.018);
    }
  }
  const jacket=0x286682;
  room.add(ball(.238,.349,.164),jacket,1.04,1.195,-1.35);
  const head=new Batch();
  head.add(ball(.116,.142,.111),skin,-.02,.104,-.025);
  head.add(ball(.128,.121,.116),hair,0,.172,-.001);
  head.add(ball(.093,.078,.087),hair,.053,.152,.11);
  const operator=head.mesh(matte());operator.position.set(1.04,1.498,-1.35);root.add(operator);
  room.add(new T.CylinderGeometry(.095,.143,.13,12),jacket,1.04,1.457,-1.35);
  for(const s of [-1,1]){
    room.add(new T.CapsuleGeometry(.095,.77,3,7).rotateZ(s*.039),slate,1.04+s*.118,.52,-1.35);
    room.add(ball(.099,.085,.176),0x253345,1.05+s*.129,.079,-1.42);
    room.box(0x14202e,1.05+s*.129,.025,-1.42,.176,.049,.269);
    room.add(new T.CylinderGeometry(.104,.107,.065,12),0x406079,1.05+s*.129,.145,-1.35);
    room.add(new T.CapsuleGeometry(.086,.246,3,8).rotateX(.33),jacket,1.04+s*.21,1.226,-1.4);
    room.add(new T.CapsuleGeometry(.057,.243,3,8).rotateX(1.48),teal,1.04+s*.21,1.094,-1.61);
    room.add(ball(.06,.046,.088),skin,1.04+s*.21,1.094,-1.74);
  }
  room.box(0x82aaa7,1.04,1.27,-1.185,.264,.054,.024);
  // Narrow hydroponic tray, level soil, rim, stones and existing sprouts.
  room.box(slate,0,.285,-.16,.72,.54,1.85);
  room.box(metal,0,.549,-.16,.808,.156,1.94);
  room.box(soil,0,.635,-.16,.744,.037,1.86);
  for(const s of [-1,1]){
    room.box(linen,.39*s,.644,-.16,.05,.067,1.95);
    room.box(linen,0,.644,-.16+s*.94,.773,.067,.054);
    room.box(0x517379,.344*s,.66,-.16,.019,.015,1.85);
    for(let i=0;i<7;i++)room.box(0x233543,.344*s,.666,.66-i*.26,.043,.026,.046);
  }
  for(let i=0;i<680;i++){
    const x=.696*(random()-.5),z=-1.038+random()*1.793;
    const size=.003+.014*random();
    room.add(new T.OctahedronGeometry(size).scale(1.42,.59,1),
      [0x301c15,0x946b47,0x77462c,0x482919][i%4]!,x,.655,z);
  }
  room.add(ball(.068,.008,.068),0x301d13,0,.657,0);
  shadow(0,.666,0,.391,.37);
  const earth=new Batch();
  for(let j=0;j<32;j++){
    const a=j*2.4,r=.047+random()*.025;
    earth.add(new T.IcosahedronGeometry(.011+random()*.009).scale(1,.82,1),
      j%2?0x623e23:0x452b1a,r*Math.sin(a),.002,r*Math.cos(a));
  }
  const mound=earth.mesh(matte());root.add(mound);
  for(const z of [-.85,-.56,-.29,.33,.61]){
    for(const s of [-1,1]){
      room.add(new T.CylinderGeometry(.004,.007,.094,6),0x50752d,.17*s,.693,z);
      shadow(.17*s,.661,z,.24,.19);
      for(const k of [-1,1]){
        const tilt=.35+.32*random();
        room.add(ball(.067,.008,.029).rotateZ(k*tilt).rotateY(.18),k===s?0x85b843:0x518133,.17*s+.051*k,.757,z);
      }
      room.add(ball(.051,.008,.021).rotateZ(.93).rotateY(1.26),0x9ac83c,.17*s+.011,.778,z-.018);
    }
  }
  root.add(room.mesh(matte()),lamps.mesh(new T.MeshBasicMaterial({vertexColors:true})));
  const child=new Batch();
  child.add(ball(.15,.204,.184).rotateZ(-.17),ochre,-.565,.752,.005);
  child.add(ball(.113,.105,.15),0xb35827,-.65,.866,.006);
  child.add(ball(.077,.08,.069),skin,-.513,.957,0);
  child.add(ball(.128,.141,.129),skin,-.47,1.075,0);
  child.add(ball(.149,.157,.15),hair,-.504,1.113,0);
  child.add(ball(.066,.047,.051),hair,-.399,1.167,.04);
  child.add(ball(.012,.012,.015),0xc27b53,-.344,1.038,0);
  for(let j=-5;j<=5;j++){
    child.add(ball(.0034,.0026,.004),0x733928,-.354-j*j*.00011,1.012+j*j*.00021,.0046*j);
  }
  for(const s of [-1,1]){
    child.add(ball(.031,.04,.026),skin,-.483,1.072,.122*s);
    child.add(ball(.009,.014,.011),hair,-.359,1.054,.058*s);
    child.add(ball(.003,.004,.003),linen,-.352,1.06,.061*s);
    child.add(ball(.003,.004,.021),hair,-.36,1.086,.059*s);
    child.add(ball(.004,.011,.018),0xc47554,-.368,1.028,.066*s);
    child.add(ball(.031,.033,.04),hair,-.384,1.156,.065*s);
    child.add(new T.CapsuleGeometry(.067,.48,4,8),slate,-.58,.324,s*.08);
    child.add(ball(.12,.062,.067),teal,-.531,.064,.084*s);
    child.add(new T.CapsuleGeometry(.067,.176,4,9).rotateZ(.68),ochre,-.453,.784,s*.154);
  }
  root.add(child.mesh(matte()));
  const hands=[-1,1].map(s=>{
    const glove=new Batch();
    glove.add(ball(.048,.039,.035),linen,-.023,.027,0);
    for(let j=0;j<4;j++){
      const length=.034+.008*Math.sin(j*.89);
      glove.add(ball(length,.01,.012).rotateY(-s*.21),0xd8cdb5,.022,.002+j*.015,-s*.012);
    }
    glove.add(ball(.035,.015,.015).rotateZ(-.34),linen,-.003,.059,-s*.025);
    const hand=glove.mesh(matte());
    const sleeve=place(root,new T.CylinderGeometry(.044,.061,1,12),new T.MeshLambertMaterial({color:ochre}));
    root.add(hand);
    const elbow=new T.Vector3(-.385,.705,.167*s);
    const dir=new T.Vector3(),up=new T.Vector3(0,1,0);
    return (x:number,y:number,z:number)=>{
      hand.position.set(x,y,z*s);
      dir.copy(hand.position);
      dir.x-=.046;dir.y+=.023;
      sleeve.position.lerpVectors(elbow,dir,.5);
      dir.sub(elbow);
      sleeve.scale.y=dir.length();
      sleeve.quaternion.setFromUnitVectors(up,dir.normalize());
    };
  });
  const sprout=new Batch();
  sprout.add(new T.CylinderGeometry(.036,.051,.103,12),0x6b3b20,0,-.03,0);
  sprout.add(new T.CylinderGeometry(.0022,.0043,.182,8).rotateZ(.07),0x81b739,-.005,.102,0);
  for(let i=0;i<4;i++){
    const a=2.51*i+.38;
    const y=.089+i*.029;
    const size=.122-i*.013;
    // Two rows of facets along a raised rib form the curved leaf.
    const vertices:number[]=[];
    const p=(i:number,k:number)=>{
      const f=i/10,r=size*f;
      const side=k*Math.sin(Math.PI*f)*size*.28;
      const rise=Math.sin(f*2.41)*size*.41+f*.027-Math.abs(side)*.37;
      return [r*Math.cos(a)-side*Math.sin(a)-.009,rise,r*Math.sin(a)+side*Math.cos(a)];
    };
    for(let j=0;j<10;j++){
      for(const k of [-1,1]){
        vertices.push(...p(j,0),...p(j,k),...p(j+1,k),...p(j,0),...p(j+1,k),...p(j+1,0));
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.computeVertexNormals();
    sprout.add(g,i<2?0x74ae33:0xa3dc41,0,y,0);
  }
  const plant=sprout.mesh(matte());
  root.add(plant);
  const lamp=new T.PointLight(0xffdfa9,2.1,1.6,1.86);
  lamp.position.set(.36,1.36,-.42);
  const fill=new T.PointLight(0xb8edff,2.4,3.9,1.75);
  fill.position.set(.27,2.18,-1.05);
  root.add(lamp,fill);
  halo(root,glow,0x6befe8,.96,.81,.66,1.59,-1.45);
  return {root,pose(camera:T.PerspectiveCamera,time:number,reduce:boolean){
    const t=reduce?6.6:time;
    const settle=smooth(.55,2.86,t),release=smooth(2.94,3.8,t),retract=smooth(3.54,5.4,t);
    const y=.648+.176*(1-settle),x=-.082*(1-settle);
    mound.position.y=.633+.036*smooth(2.51,3.14,t);
    operator.rotation.set(.065+.078*Math.cos(t*1.45),.16+.21*Math.sin(1.9*t),.062);
    plant.position.set(x,y,0);plant.rotation.z=.103*(1-settle)+.02*Math.sin(t*3);
    for(const move of hands)move(x-.006-.163*retract,y+.027+retract*.018,.065+release*.058+retract*.041);
    const pull=smooth(3.95,7.68,t),vertical=camera.aspect<1.1;
    camera.position.set(.37+.48*pull,184+1.07+.39*pull,.57+1.51*pull);
    camera.lookAt(x,184+y+.112+.157*pull,-.017-.23*pull);
    camera.fov=(vertical?56:35)+pull*9;
  }};
}
