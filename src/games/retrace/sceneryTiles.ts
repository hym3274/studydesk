import * as T from 'three';
import { Batch, randomSequence, tileLength } from './geometry';
import { mist, nursery } from './canopy';
import type { StageId } from './levels';

const tau=Math.PI*2;
const iron=0x223346,steel=0x496682,silver=0xc5dadc,ivory=0xf7e5c5,blue=0x49dafa;
const amber=0xffb643,orange=0xc74823,glass=0x276187;
export type Visit={time:number;distance:number;sector:number;high:boolean;film:boolean;x:number;height:number;
  approach?:{travel:number;open:number};street?:boolean;dive?:number};
export type Animation=(v:Visit)=>void;

// Only scenery. Nothing here adds collision volumes or damageable civilian
// targets. The flight score owns all walls, relay switches and hostile waves.
export class District {
  readonly root=new T.Group();
  readonly solids=new Batch();
  readonly lamps=new Batch();
  readonly rng:()=>number;
  readonly metal:T.Material;
  readonly light=new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(1.93,1.58,1.38)});
  private readonly movers:{name:string;animate:(o:T.Object3D,v:Visit)=>void}[]=[];
  readonly era:number;
  readonly id:StageId;
  constructor(id:StageId,era:number){
    this.id=id;this.era=era;
    this.rng=randomSequence((id+1)*1967);
    this.metal=era===2?new T.MeshStandardMaterial({vertexColors:true,metalness:.21,roughness:.63}):
      new T.MeshLambertMaterial({vertexColors:true,flatShading:true});
  }
  box(color:number,x:number,y:number,z:number,w:number,h:number,d:number){
    if(d>18)this.solids.add(new T.BoxGeometry(w,h,d,1,1,Math.ceil(d/9)),color,x,y,z);
    else this.solids.box(color,x,y,z,w,h,d);
  }
  strip(color:number,x:number,y:number,z:number,w:number,h:number,d:number){
    if(d>18)this.lamps.add(new T.BoxGeometry(w,h,d,1,1,Math.ceil(d/9)),color,x,y,z);
    else this.lamps.box(color,x,y,z,w,h,d);
  }
  move(item:T.Object3D,update:(o:T.Object3D,v:Visit)=>void){
    const name='motion'+this.movers.length;
    item.name=name;this.root.add(item);this.movers.push({name,animate:update});
  }
  column(color:number,x:number,y:number,z:number,r:number,h:number,sides=8){
    this.solids.add(new T.CylinderGeometry(r*.91,r,h,sides),color,x,y,z);
  }
  ring(color:number,x:number,y:number,z:number,r:number,wire:number,vertical=false){
    this.lamps.add(new T.TorusGeometry(r,wire,5,32).rotateX(vertical?0:Math.PI/2),color,x,y,z);
  }
  complete(inSection?:(index:number)=>boolean){
    if(!this.solids.empty)this.root.add(this.solids.mesh(this.metal));
    if(!this.lamps.empty)this.root.add(this.lamps.mesh(this.light));
    const group=new T.Group(),animate:Animation[]=[];
    for(const dz of [-2,-1,0,1]){
      const tile=dz===0?this.root:this.root.clone();
      tile.position.z=dz*tileLength;
      group.add(tile);
      const actions=this.movers.map(m=>({o:tile.getObjectByName(m.name)!,update:m.animate}));
      animate.push(v=>{
        const front=tile.position.z+group.position.z;
        const section=Math.floor(v.distance/tileLength)-dz;
        tile.visible=front>-290 && front<tileLength+63 && (!inSection||inSection(section));
        if(tile.visible)for(const act of actions)act.update(act.o,v);
      });
    }
    return {group,update:(v:Visit)=>{
      group.position.z=v.distance%tileLength;
      for(const tick of animate)tick(v);
    }};
  }
}

function mast(d:District,x:number,z:number,height:number,base=0){
  d.column(steel,x,height*.5+base,z,.48,height,6);
  d.box(ivory,x,height*.67+base,z,1.5,height*.34,1.45);
  for(const sign of [-1,1]){
    d.box(iron,x+sign*1.2,height*.71+base,z,.33,height*.26,1.14);
    d.strip(blue,x+sign*1.2,height*.71+base,z+.6,.16,height*.2,.16);
  }
  d.strip(0xff5529,x,height+base,z,.52,.55,.52);
}

function tower(d:District,x:number,z:number,h:number,w:number,street=0){
  const s=Math.sign(x);
  const body=d.era===0?ivory:d.era===2?iron:d.rng()>.5?0x83abbe:silver;
  d.box(body,x,street+h*.5,z,w,h,w);
  d.box(steel,x,street+h+.44,z,w*.91,.88,w*.91);
  if(d.era===0){
    d.solids.add(new T.ConeGeometry(w*.79,1.6,4).rotateY(.785),d.rng()>.5?0x943c37:0x374767,x,street+h+.83,z);
  }else{
    d.box(glass,x-s*w*.498,street+h*.54,z,.2,h*.84,w*.84);
    d.box(glass,x,street+h*.54,z+w*.498,w*.83,h*.84,.25);
    d.box(steel,x+w*.14,street+h+w*.1,z,w*.47,w*.25,w*.45);
    if(h>35)mast(d,x,z,7,street+h);
  }
  for(let i=0;i<Math.min(14,h/2.1);i++){
    const y=street+h-i*(h>32?2.35:1.72)-1;
    const color=d.era===2?(d.rng()>.36?0x497995:amber):d.era===1?0x96daed:0x344767;
    const off=w*.5+.12;
    d.strip(color,x-s*off,y,z,.16,.24,w*(i%3?.63:.29));
    d.strip(color,x,y,z+off,w*(i%2?.77:.57),.22,.14);
  }
}

function bridge(d:District,y:number,z:number,wide=58){
  d.box(iron,0,y,z,wide,1.23,3.7);
  d.box(silver,0,y+.69,z,wide,.26,3.55);
  for(const side of [-1,1]){
    d.box(steel,side*16,y*.5,z,1.79,y,2.12);
    d.box(ivory,side*16,y+2,z,.76,7,.8);
    d.strip(amber,side*16,y+5.5,z,.92,.34,.92);
    d.strip(blue,0,y+.22,z+side*1.89,wide,.14,.13);
  }
}

function traffic(d:District,alt:number,z:number,train:boolean,direction=1){
  const t=new Batch(),cars=train?5:1;
  const template=new T.Group();
  for(let j=0;j<cars;j++){
    t.box(train?ivory:silver,j*4.77,0,0,4.57,1,1.21);
    t.box(glass,j*4.77,.11,.639,4.16,.38,.12);
    t.box(train?orange:blue,j*4.77,-.26,.65,4.33,.11,.12);
    if(!train)t.box(steel,0,0,0,.83,.29,5.5);
  }
  template.add(t.mesh(d.metal));
  if(train){
    d.box(steel,0,alt-.94,z,106,.7,1.8);
    d.strip(iceBlue,0,alt-.86,z+1,101,.13,.16);
  }
  d.move(template,(o,v)=>o.position.set(direction*((v.time*(train?15:23)-z+60)%146-73),alt,z));
  // The street-level tracking shot is outside the playable course. Put
  // passing cars and a second viaduct close enough to see the empty windows.
  if(z>=-100){
    const crossing=new T.Group(),vehicle=template.clone();
    if(train){
      const rail=new Batch();
      rail.box(steel,0,-.94,0,53,.77,1.87);
      rail.box(silver,0,-.74,.97,53,.11,.11);
      for(const s of [-1,1])rail.box(iron,s*10,-8,0,.87,15,1.4);
      crossing.add(rail.mesh(d.metal));
    }
    crossing.add(vehicle);
    d.move(crossing,(o,v)=>{
      o.visible=!!v.street;
      const car=o.children[o.children.length-1]!;
      car.position.x=direction*((v.time*(train?7:17)+13)%68-43);
      o.position.set(0,train?14:19,train?-32:-49);
    });
  }
}
const iceBlue=0x95e5ff;

// The old laboratory sits by the same river and hill as its successors.
// Civilian buildings use shallow pitched roofs and a small optical dome.
// The upper route through the research park passes the telemetry array.
export function campus(d:District){
  const old=d.era===0,future=d.era===2;
  const land=old?0x68914c:future?0x68675f:0x597d65;
  d.box(0x388aaf,0,-.46,-120,28,.54,242);
  for(const side of [-1,1]){
    const x=side*26;
    d.box(land,side*129,-.53,-120,235,1.84,242);
    d.box(0x7c7361,side*13.5,.42,-120,3.4,.29,241);
    for(let k=0;k<7;k++){
      const z=-17-k*34;
      const peak=17+d.rng()*44;
      d.solids.add(new T.IcosahedronGeometry(1,1).scale(38,peak,33),land,side*93,-4,z);
      if(k%2===0)mast(d,side*79,z,old?8:33,peak*.73);
      if(old && k!==2 && k!==5){
        tower(d,x+side*6,z,3.71+d.rng()*2.3,7);
        for(let i=0;i<8;i++)grove(d,side*(17+d.rng()*10),.47,z+d.rng()*21-10,3.7+d.rng()*2.86);
        continue;
      }
      const height=old?5.4:future?24+k%3*13:9.2;
      d.box(old?ivory:future?iron:silver,x,height*.5,z,18,height,22);
      d.box(old?0x8e4936:steel,x,height,z,19,.55,22.7);
      d.box(glass,x-side*9,height*.5,z,.19,height*.77,21.5);
      for(let j=0;j<(old?2:6);j++){
        const y=height*(.22+j*(old?.42:.1));
        d.strip(old?0x334453:future?0x73e1ec:ivory,x-side*9.1,y,z,.21,.28,19.7);
      }
      if(old){
        d.box(0x836443,x,2.8,z+11.34,3,5.5,1.1);
        d.column(silver,x+side*4,6.1,z+4,3.2,2.1);
        d.solids.add(new T.SphereGeometry(3.25,14,6,0,tau,0,1.56),ivory,x+side*4,7.2,z+4);
        mast(d,x,z-5,6,5.4);
      }else{
        for(let j=-2;j<=2;j++){
          const rack=x+j*3.48;
          d.box(iron,rack,height+1.6,z,2.88,3.2,17);
          d.strip(blue,rack,height+3.24,z,1.13,.14,15);
          for(let i=0;i<4;i++)d.strip(i%2?iceBlue:steel,rack,height+1+i*.6,z+8.53,1.93,.17,.18);
        }
        const r=future?7:4.6;
        d.column(steel,side*48,17,z,r,36,14);
        d.column(iron,side*48,32,z,r*1.18,3,14);
        d.ring(blue,side*48,34,z,r*1.22,.19);
        if(k%2===1){
          const dish=new T.SphereGeometry(r*1.86,18,7,0,tau,2.07,1.07).rotateZ(side*.82);
          d.solids.add(dish,ivory,side*43,47,z);
          mast(d,side*48,z,63);
        }
        if(future){
          d.box(steel,side*20,15,z+11.27,2,33,1.3);
          d.strip(blue,side*20,14.8,z+12,1.4,30,.21);
        }
      }
    }
    for(let k=0;k<38;k++){
      const z=-k*6.29;
      d.box(iron,side*11.68,.92,z,.14,1.72,.15);
      d.box(silver,side*11.68,1.63,z,.25,.19,6.5);
    }
    d.box(silver,side*11.68,1,-120,.24,1.13,241);
  }
  // Road bridge below the lowest attainable flight height.
  d.box(0x686a71,0,.31,-128,32,.32,5.7);
  d.strip(ivory,0,.52,-128,30,.07,.19);
}

// The advertising panels and automated signals run even with no people on
// the street. Only the stairwell has a manually operated amber guide light.
function station(d:District){
  for(const sign of [-1,1]){
    for(let i=0;i<7;i++){
      const x=sign*13.2,z=-i*34-23,y=14+(i%3)*6;
      d.box(0x091220,x,y,z,1,13,11);
      d.strip(i%2?0x184485:0x39155b,x-.55*sign,y,z,.23,11.95,9.82);
      d.strip(i%2?0x35d8ff:0xf361a4,x-.69*sign,y+5,z,.12,.29,9.72);
      d.strip(0x876bbc,x-.69*sign,y-5,z,.12,.28,9.72);
      d.lamps.add(new T.TorusGeometry(2.75,.18,5,21).rotateY(Math.PI/2),
        i%2?0x38cbfa:0xfd649d,x-.74*sign,y+.48,z);
      for(let k=0;k<4;k++)d.strip(iceBlue,x-.69*sign,y-3.24,z+1.35*k-2,.14,.4,.86);
      d.box(0x17203b,sign*10.3,4.7,z,1.14,3.48,.78);
      for(let j=0;j<3;j++)d.strip(j===i%3?[0xff492e,amber,0x43efcf][j]!:0x28344c,sign*10.3,5.68-j,z+.49,.79,.79,.29);
    }
    for(let i=0;i<28;i++)d.strip(0x7094b7,sign*7.4,.18,-i*8.61,.09,.04,4.26);
    d.box(0x3c475b,sign*14,.24,-120,8,.38,242);
  }
  d.box(iron,-12.1,1.72,-38,6,3.2,7.7);
  d.box(0x07142a,-9.07,1.5,-38,.21,2.7,5.92);
  d.box(0x10192e,-12,3.75,-38,6.85,.87,8.82);
  d.strip(0x9ad4fb,-8.54,3.79,-38,.12,.22,8.51);
  for(let i=0;i<5;i++){
    const h=1.02-i*.127;
    d.box(steel,-8.63+i*.41,h-.16,-38,.46,.33,5);
    d.strip(0x7a92a0,-8.4+i*.41,h,-38,.053,.031,4.97);
  }
  for(const s of [-1,1]){
    const z=-38+1.26*s;
    d.box(steel,-8.92,1.77,z,.18,1.67,2.47);
    d.box(iron,-8.82,1.76,z,.06,1.44,2.2);
    for(let i=-1;i<=1;i++){
      d.strip(0x665851,-8.783,1.75+i*.092,z,.01,.031,1.31);
    }
    d.strip(0x99b4d3,-8.78,1.85,z-s*.92,.09,.46,.083);
    for(let i=0;i<4;i++)d.box(silver,-8.84+i*.69,1.24-i*.19,-38+2.49*s,.06,1.28,.08);
    d.solids.add(new T.BoxGeometry(2.2,.09,.09).rotateZ(-.28),silver,-7.79,1.59,-38+2.49*s);
    d.box(iron,-8.72,3.26,-38+2.13*s,.42,.43,1.08);
    d.strip(0xffe7a1,-8.48,3.25,-38+2.13*s,.08,.11,.87);
  }
  for(let i=0;i<3;i++)d.strip(0x915a32,-8.91,2.55,-39.95+i*1.41,.15,.31,1.25);
  const lamps=new Batch();
  for(let i=0;i<3;i++)lamps.box(0xffbf53,0,0,i*1.41,.18,.4,1.26);
  lamps.box(0xffeb92,0,-.57,3.98,.39,.72,.68);
  const lamp=lamps.mesh(new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(3.54,2.55,1.9)}));
  d.move(lamp,(o,v)=>{
    o.position.set(-8.69,2.55,-39.95);
    const cycle=v.time%3.6;
    o.visible=(v.film||v.sector>=2) && (cycle<.51 || cycle>.78&&cycle<1.19 || cycle>1.94&&cycle<2.81);
  });
}

export function urban(d:District){
  const future=d.era===2,old=d.era===0;
  const route=d.id===12;
  d.box(old?0x64755b:0x465363,0,-.53,-120,300,.8,243);
  d.box(old?0x716965:0x1f3042,0,.04,-120,23,.2,241);
  for(let i=0;i<44;i++){
    d.strip(old?ivory:iceBlue,0,.18,-i*5.5,.17,.05,2.6);
  }
  for(const sign of [-1,1]){
    const opposite=sign>0;
    for(let i=0;i<14;i++){
      const z=-i*17-8;
      const h=old?3+d.rng()*5:(future?32:9)+d.rng()*(future?65:37);
      tower(d,sign*(20+3*d.rng()),z,h,8+d.rng()*6);
      if(i%2===0)tower(d,sign*(43+d.rng()*12),z,old?10:h*1.49,20);
      if(i%2===1)mast(d,sign*12.8,z,old?5:12);
      if(!old && !route && i%3===1){
        d.box(iron,sign*13.8,9,z,1,10,4.9);
        for(let k=0;k<6;k++)d.strip(k%2?blue:opposite?0xff577e:amber,sign*13.07,5.2+k*1.5,z,.5,.74,4.3);
      }
    }
    // A dedicated surface lane on 2047 roads, absent on the closed future roads.
    if(!old&&!future){
      const lane=new Batch();
      for(let i=0;i<9;i++){
        const z=-26*i;
        lane.box(i%2?ivory:blue,0,.72,z,1.39,.77,3.88);
        lane.box(glass,0,1.24,z,1.22,.44,2.33);
        lane.box(orange,0,.72,z+sign*1.94,1.25,.16,.11);
      }
      d.move(lane.mesh(d.metal),(o,v)=>o.position.set(sign*5.4,0,sign*(v.time*13%26)));
    }
    for(let i=0;i<24;i++){
      const z=-i*10;
      d.box(iron,sign*9,1.4,z,.23,3,.23);
      d.strip(old?amber:blue,sign*9,3,z,.34,.45,.34);
      if(!old && !route){
        d.box(steel,sign*11,5,z,.66,9.6,.56);
        d.box(silver,sign*11,9,z,2.4,.61,10.3);
      }
    }
  }
  if(!old){
    // Trains cross well above the flight corridor. Keep the high branch open.
    for(const z of [-44,-153]){
      traffic(d,future?93:78,z,true);
      traffic(d,future?84:70,z-5,false,-1);
    }
  }
  if(route&&future)station(d);
}

export function ocean(d:District){
  const future=d.era===2,old=d.era===0;
  for(const side of [-1,1]){
    for(let i=0;i<5;i++){
      const z=-24-i*48,x=side*(20+12*d.rng());
      if(!old){
        d.column(iron,x,1.1,z,10.63,4,10);
        d.column(silver,x,3,z,11.57,1.4,10);
        d.ring(blue,x,2.54,z,11.6,.14);
        if(i%2===1){
          tower(d,x,z,future?47:17,8,4);
          mast(d,x-5*side,z,future?21:9,4);
        }else{
          for(let j=0;j<13;j++)d.box([orange,steel,silver][j%3]!,x-5+(j%4)*3.12,4.6+Math.floor(j/8)*1.61,z+Math.floor(j/4)%2*3.7,2.9,1.57,3.4);
          d.box(steel,x+6,10,z,1,14,1);
          d.box(silver,x,16,z,14,.74,1.2);
          d.box(amber,x-4,14,z,.14,3,.14);
        }
        if(future)tower(d,side*74,z,20+39*d.rng(),15);
      }
      if(i%2===0){
        const ship=new T.Group();
        const a=new Batch();
        a.box(0x23394a,0,.32,0,3.4,1.52,11.6);a.box(ivory,0,1.6,3,3,2.1,3);
        a.box(orange,0,1.16,-2,2.52,1.13,4);
        a.box(0xaeedff,0,.05,7,3,.08,6);
        ship.add(a.mesh(d.metal));
        d.move(ship,(o,v)=>o.position.set(side*(old?19:10),.12*Math.sin(v.time*2),z-16+v.time%31));
      }
    }
  }
  if(!old){
    bridge(d,79,-84,120);
    traffic(d,80.6,-84,true,-1);
    traffic(d,58,-142,false);
  }
}

function grove(d:District,x:number,y:number,z:number,h:number){
  const tint=[0x296849,0x3d8548,0x79a74b,0x27615a,0x387d57][Math.floor(d.rng()*5)]!;
  d.column(0x624633,x,y+h*.32,z,h*.052,h*.69,5);

  d.solids.add(new T.IcosahedronGeometry(.43*h).scale(1,1.25,1),tint,x,y+h*.79,z);
  if(h>8)d.solids.add(new T.IcosahedronGeometry(.29*h),0x578d46,x+Math.sign(z%2+1)*h*.22,y+h*.64,z+h*.25);
}
function excavator(d:District,x:number,z:number){
  d.box(steel,x,4,z,14,8,15);d.box(iron,x,10,z,11,6,8);
  for(let i=-1;i<=1;i+=2)d.box(amber,x+i*7.6,2,z,1.8,3.7,16);
  const drum=new Batch();
  drum.add(new T.TorusGeometry(6,.78,6,18),orange,0,0,0);
  for(let i=0;i<16;i++){
    const a=i*tau/16;
    drum.add(new T.BoxGeometry(.78,6,.52).rotateZ(a),steel,-3*Math.sin(a),3*Math.cos(a),0);
    drum.add(new T.BoxGeometry(1.5,1.43,1.6).rotateZ(a+.21),amber,-7*Math.sin(a),7*Math.cos(a),0);
  }
  const wheel=drum.mesh(d.metal);
  d.move(wheel,(o,v)=>{
    o.position.set(x,12.2,z+5);o.rotation.z=d.era===2?0:v.time*.75;
  });
  d.solids.add(new T.BoxGeometry(2,2.4,35).rotateX(.31),steel,x,6,z-14);
  mast(d,x+4,z,22);
}

export function river(d:District){
  const restored=d.id===15 && d.era===2;
  const arid=d.era===2 && !restored,developed=d.era===1;
  const planted=restored?nursery():undefined;
  const rain=restored?mist():undefined;
  const width=arid?2.7:developed?12:18;
  const bank=arid?0x956452:developed?0x8f8250:0x607b3d;
  const ridge=arid?0xa37055:0x365f46;
  d.box(0x553c34,0,-4,-120,330,5.1,244);
  for(const side of [-1,1]){
    d.box(bank,side*(120+width/2),-.18,-120,240,1.07,242);
    for(let i=0;i<27;i++){
      const x=side*(37+d.rng()*34),h=16+d.rng()*45;
      const z=-i*8.89;
      d.solids.add(new T.IcosahedronGeometry(12,1).scale(1.6,h/12,1.69),ridge,x,-3,z);
      d.solids.add(new T.ConeGeometry(18,21+d.rng()*62,6),arid?0xa98367:0x496d50,side*(79+22*d.rng()),17,z);
      if(i%3===1)d.solids.add(new T.IcosahedronGeometry(3.88),bank,side*15,1,z);
    }
    const count=arid?11:developed?55:165;
    for(let i=0;i<count;i++){
      const x=side*(13+d.rng()*22),z=-d.rng()*240;
      if(restored && i<96){
        // Leave the river bank clear of collision-free props.
        const row=i%4;
        const tx=side*(16.7+row*5),tz=-Math.floor(i/4)*10+(z%2);
        const h=8.2+row+4*d.rng();
        d.column(0x604d38,tx,h*.3,tz,.029*h,h*.65,5);
        planted!.tree(tx,tz,h);
        d.solids.add(new T.IcosahedronGeometry(2.2).scale(1,.43,1.66),i%2?0x34552e:0x4c6837,tx,.34,tz);
      }else grove(d,x,0,z,3+11*d.rng());
    }
    if(restored){
      // Separate the irrigation canal and the controlled planting area.
      for(let j=0;j<20;j++){
        const x=side*14,z=-6-j*12;
        d.box(0x697875,x,.6,z,.6,.9,12.1);
        d.box(iron,x,2,z,.28,3.7,.39);
        d.box(0x96c3aa,x,3.6,z,.19,.21,12.1);
        d.strip(j%5===0?amber:0x4bb5ad,x,3.99,z,.36,.61,.5);
        if(j%5===0){
          d.box(0xc9e5da,x,2.4,z,2.8,1.6,1.46);
          d.strip(amber,x,2.55,z+.76,2.52,.32,.17);
        }
      }
    }
    if(developed||arid){
      excavator(d,side*24,side>0?-47:-139);
      for(let j=0;j<4;j++){
        const z=-206+j*7;
        d.column(j%2?iron:steel,side*26,7,z,3.4,18);
        d.column(j%2?silver:ivory,side*26,17,z,2.9,2);
        d.ring(orange,side*26,12.8,z,3.5,.25);
      }
    }
    if(d.era===2){
      for(let i=0;i<(restored?4:1);i++){
        const z=30-i*58-59,x=side*(restored?29:22);
        d.column(steel,x,12,z,1,29);
        d.column(0xd4ece7,x,25,z,3,6);
        d.ring(blue,x,26,z,9.4,.26);d.ring(iceBlue,x,26.6,z,6.7,.12);
        const arms=new Batch();
        for(let j=0;j<6;j++){
          const a=j*Math.PI/3;
          arms.add(new T.BoxGeometry(.41,.51,10).rotateY(a),silver,5*Math.sin(a),0,5*Math.cos(a));
          arms.add(new T.CylinderGeometry(.28,.47,.77,8),iron,9*Math.sin(a),-.43,9*Math.cos(a));
          arms.add(new T.BoxGeometry(.19,.23,8.9).rotateY(a),iron,5*Math.sin(a),.37,5*Math.cos(a));
        }
        const sprayer=arms.mesh(d.metal);
        if(rain)sprayer.add(rain.points.clone());
        d.move(sprayer,(o,v)=>{
          o.position.set(x,26,z);o.rotation.y=v.time*.41;
          if(rain)rain.clock.value=v.time*.89;
        });
      }
    }
  }
  if(planted)d.root.add(planted.mesh());
  if(restored){
    const flock=new Batch();
    for(let i=0;i<21;i++){
      const z=d.rng()*21,x=d.rng()*10,y=2*d.rng();
      for(const s of [-1,1])flock.add(new T.BoxGeometry(.74,.08,.23).rotateZ(.42*s),0x132f34,x+.35*s,y,z);
    }
    d.move(flock.mesh(d.metal),(o,v)=>o.position.set(v.time*5%90-36,23+Math.cos(v.time)*2,-67));
  }
}

export function desert(d:District){
  const old=d.era===0,future=d.era===2;
  d.box(0xd7a059,0,-1,-120,330,2,243);
  for(const side of [-1,1]){
    for(let i=0;i<60;i++){
      const z=-240*d.rng(),r=13+d.rng()*20;
      d.solids.add(new T.IcosahedronGeometry(r,1).scale(1,.44,1.62).rotateZ(.18*side),
        i%2?0xe6b573:0xce8b4d,side*(r+(old?11:54)+d.rng()*50),0,z);
    }
    if(old){
      for(let i=0;i<7;i++){
        d.box(0xf4d392,side*36,1.5,-82-i*7,6,4,6);
        d.box(0xad6b39,side*36,3.5,-82-i*7,6.6,.54,6.6);
      }
      d.box(0x8e643b,side*15,.04,-120,4,.1,242);
      continue;
    }
    for(let i=0;i<28;i++){
      const z=-4-8.5*i;
      for(let j=0;j<5;j++){
        const x=side*(13+j*7.8);
        const a=side*(.43+.11*Math.sin(i*.42));
        d.solids.add(new T.BoxGeometry(7.36,.32,7).rotateZ(a),steel,x,3.34,z);
        d.solids.add(new T.BoxGeometry(7.11,.23,6.8).rotateZ(a),i%4===1?0x9ccadd:0x32688e,x,3.65,z);
        d.box(iron,x,1.5,z,.47,3,.46);
      }
    }
    for(let i=0;i<(future?3:2);i++){
      const x=side*(i%2?35:25),h=(future?75:39)+i*6,z=-37-92*i;
      d.column(silver,x,h/2,z,2.4,h);
      d.column(iron,x,h-4,z,4,6);
      d.column(ivory,x,h+1,z,2.7,4);
      d.ring(amber,x,h,z,4.54,.35);d.ring(0xffffda,x,h+3,z,3,.42);
      for(let k=0;k<9;k++){
        const dz=(k-4)*8;
        const angle=-Math.atan2(dz,h-3);
        d.lamps.add(new T.CylinderGeometry(.053,.023,Math.hypot(h-3,dz),4).rotateX(angle),0xffde83,x,(h+3)*.5,z+dz/2);
      }
    }
  }
}

export function launchPort(d:District){
  d.box(0x1a6284,0,-3,-120,940,.81,241);
  d.box(steel,0,-1,-120,174,2,242);
  d.box(0x283546,0,.02,-120,25,.12,241);
  for(let k=0;k<12;k++)d.strip(ivory,0,.12,-20*k,.27,.07,7);
  for(const s of [-1,1]){
    for(let j=0;j<22;j++)d.strip(amber,s*10,.05,-11*j,.45,.1,5.36);
    for(const z of [-51,-191]){
      const x=25*s,h=43+d.era*9;
      d.column(ivory,x,h*.5,z,3.6,h,16);
      d.solids.add(new T.ConeGeometry(3.3,9,16),silver,x,h+4.3,z);
      for(const k of [-1,1])d.column(orange,x+4.51*k,h*.28,z,1.66,h*.61,10);
      for(let i=0;i<6;i++){
        d.box(orange,x+s*9,h*.59,z+i*.65,1.4,h*1.19,.38);
        d.box(orange,x+s*5.6,h*(.24+.14*i),z,7,.87,1);
      }
    }
    if(d.era!==0){
      // Tension cables and a climbing car give a vertical reference as the
      // crew leaves the launch field. No elevator is present in 1997.
      const x=s*(d.era===1?56:42),z=s<0?-91:-164;
      d.column(iron,x,7,z,12,16,14);
      for(const k of [-1,1]){
        d.column(steel,x+k*4,97,z,.61,193,6);
        d.strip(iceBlue,x+k*4,97,z+.63,.22,191,.12);
      }
      d.column(iron,x,114,z,1.8,226);
      for(let j=0;j<7;j++){
        d.column(silver,x,23+j*27,z,4.6,1.6);
        d.ring(j%2?blue:amber,x,23+j*27,z,4.83,.27);
      }
      const car=new Batch();
      car.add(new T.CylinderGeometry(5.6,6.75,12,8),ivory,0,0,0);
      car.add(new T.CylinderGeometry(6.91,6.91,2,8),glass,0,2,0);
      car.add(new T.CylinderGeometry(7,6,3,8),orange,0,-6,0);
      d.move(car.mesh(d.metal),(o,v)=>o.position.set(x,12+((v.time+9*s+35)*5.7)%154,z));
      d.box(iron,s*57,8,-39,29,16,31);
      d.box(silver,s*57,16,-39,31,1.7,33);
      for(let j=0;j<10;j++)d.strip(j%3?steel:amber,s*57,1+1.3*j,-23.47,23,.76,.13);
    }
    tower(d,s*28,-105,32,15);
    d.column(glass,s*28,34,-105,13,4,9);
  }
}

// One span crosses the tile boundary. Sample the anchors modulo eight so
// the power lines meet even when the next kilometre of valley is recycled.
export function energisedRows(time:number,film:boolean){
  const start=film?.64:.34,interval=film?.38:.34;
  return Math.max(0,Math.min(8,1+Math.floor((time-start)/interval)));
}

export function mountain(d:District){
  if(d.era===0)return;
  const grid=new T.Group();
  const lamp=new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(2.86,2.62,2.24),fog:false});
  const tower=(j:number,s:number)=>({
    x:s*(20+3*Math.cos(j%8*1.4)),h:23+5*Math.sin(j%8*.8),z:-16-30*j
  });
  const link=(color:number,a:T.Vector3,b:T.Vector3,r:number)=>{
    const delta=b.clone().sub(a);
    const strut=new T.CylinderGeometry(r,r,delta.length(),4,1,true);
    strut.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize()));
    d.solids.add(strut,color,(a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);
  };
  for(let j=0;j<8;j++){
    const lights=new Batch();
    for(const s of [-1,1]){
      const {x,h,z}=tower(j,s),next=tower(j+1,s);
      d.box(iron,x,.73,z,6,3.72,5);
      d.column(steel,x,h*.51,z,.42,h,5);
      d.box(iron,x,h-.26,z,10,.54,.83);
      d.box(silver,x,h-5,z,8.2,.48,1);
      d.box(steel,x,h-2.7,z,2.1,6,1.47);
      lights.box(amber,x,h+.42,z,1.32,.91,1.36);
      lights.box(0xfdcd79,x,h-2.61,z+.782,.68,4.2,.14);
      for(const k of [-1,1]){
        d.box(steel,x+4.32*k,h-1.2,z,.58,2,.55);
        lights.box(0xffb64e,x+4.3*k,h-2,z,1.1,.48,1.05);
        lights.box(0x68d9ff,x+2.68*k,h-5,z+.57,2.7,.23,.15);
        const leg=(v:number,sign:number)=>new T.Vector3(x+sign*(2-.97*v),1+(h-5.98)*v,z);
        link(steel,leg(0,k),leg(1,k),.27);
        for(let l=0;l<4;l++)link(silver,leg(l/4,k),leg((l+1)/4,-k),.114);
        // A shallow catenary through the insulators on the next pylon.
        const wire=(u:number)=>new T.Vector3(x+(next.x-x)*u+4.32*k,
          h-1.85+(next.h-h)*u-10*u*(1-u),z-30*u);
        for(let i=0;i<6;i++)link(iron,wire(i/6),wire((i+1)/6),.078);
      }
    }
    grid.add(lights.mesh(lamp));
  }
  for(const s of [-1,1])for(const i of [-4,0,4]){
    const x=s*(32+i);
    d.box(steel,x,9,-112,3.8,26,12);
    d.box(ivory,x,22,-112,3.7,.41,11.9);
  }
  d.move(grid,(o,v)=>{
    const count=d.era===1?8:energisedRows(v.time,v.film);
    o.children.forEach((row,i)=>{row.visible=i>=8-count;});
  });
}

export function perimeter(d:District){
  if(d.era===0)return;
  if(d.era===1){
    for(const s of [-1,1]){
      tower(d,s*28,-92,14,15,3);mast(d,s*25,-123,52);mast(d,s*32,-209,24);
      d.column(steel,s*28,0,-92,12,7);
    }
    return;
  }
  const inside=d.id===17;
  for(const s of [-1,1]){
    const x=s*(inside?27:48);
    for(let j=0;j<10;j++){
      const z=-12-24*j;
      const h=inside?145:9+d.rng()*27;
      if(!inside&&j%3===0){
        d.column(steel,s*34,0,z,11,8);
        d.ring(blue,s*34,4,z,10,.28);
        d.column(iron,s*34,29,z,3,55);
        d.ring(amber,s*34,56,z,4.1,.46);
        for(const a of [-1,1]){
          d.solids.add(new T.BoxGeometry(2.2,27,3).rotateZ(.46*a),silver,s*34+a*6,34,z);
          d.strip(orange,s*34+a*12,46,z,1.86,.59,2.78);
        }
        continue;
      }
      d.box(j%3?iron:0x0e1a2b,x,h*.5-6,z,17,h,23.78);
      const n=inside?22:4;
      for(let k=0;k<n;k++){
        const y=1+k*h/(n+1);
        const l=x-s*(9.5+d.rng()*2.33);
        d.box(k%3?steel:0x172535,l,y,z,3,1.38,20);
        d.strip(k%3?0x61bbdb:orange,l-1.6*s,y+.05,z,.2,.31,17);
        if(!(k%3))d.box(iron,l,y+1.61,z,2,1.8,16);
      }
      if(j%2)mast(d,x,z,21,h-6);
      if(inside){
        d.column(0x283747,s*17,h*.45,z-9,1.6,h);
        for(let cable=0;cable<5;cable++){
          const x=s*(13.86+cable*.69);
          d.column(cable===3?0x8f4a37:iron,x,64,z+3+cable*1.27,.32,135,6);
          for(const y of [12,43,82,121]){
            d.strip(cable===3?amber:blue,x-.19*s,y,z+3+cable*1.27,.29,2.8,.33);
          }
        }
        for(let k=0;k<7;k++)d.ring(k%2?blue:amber,s*17,10+13*k,z-9,1.66,.12);
      }
    }
  }
  if(!inside)return;
  // A 145 m shaft with docking bays along both edges, including above the high route.
  d.box(0x0d1622,0,139,-120,67,2,242);
  for(let j=0;j<8;j++){
    const z=-30*j-6;
    d.box(steel,0,137,z,40,3.7,5);
    d.strip(amber,0,134.9,z,28,.26,1.2);
    for(const s of [-1,1]){
      d.box(iron,s*18,32,z,5.4,41,8.2);
      for(const y of [7,31,58,91,121]){
        d.box(steel,s*16.6,y,z,6.3,1.6,9);
        d.strip(j%2?blue:amber,s*13.33,y,z,.21,.46,7.33);
      }
    }
  }
  d.box(0x0f1c2e,0,-1,-120,63,2,242);
  for(let i=-5;i<=5;i++){
    d.box(0x1f3e5b,i*2.8,.35,-120,.82,.81,242);
    d.strip(i%3?0x3386a1:0xff9342,i*2.8,.83,-120,.19,.12,242);
  }
  // Escort patrols on either side of the enclosed entrance corridor.
  // Keep the central 24 metres clear regardless of the selected route.
  const formation=new T.Group(),armour=new Batch(),trim=new Batch();
  for(let i=0;i<82;i++){
    const s=i%2?1:-1;
    const x=s*(12.98+d.rng()*.81),y=3+d.rng()*19,z=-240*d.rng();
    armour.add(new T.OctahedronGeometry(.92).scale(.84,.41,1.51),silver,x,y,z);
    trim.box(orange,x,y,z+1.26,.77,.17,.16);
  }
  formation.add(armour.mesh(d.metal),trim.mesh(d.light));
  d.move(formation,(o,v)=>{
    o.position.y=v.height+2;
    o.position.z=-(v.time*13%240);
  });
}
