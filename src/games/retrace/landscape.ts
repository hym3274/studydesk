import * as T from 'three';
import { crown, maglev, quay } from './infrastructure';
import type { Field } from './levels';
import { glacier, mine } from './terrain';
import { surface } from './geology';
import { Batch, randomSequence, tileLength } from './geometry';

// These headlands use one shoreline in all three periods. The striped lighthouse
// and its two flanking rocks remain identifiable even after the quay is built.
function headlands(era:number) {
  const stone=new Batch(), lantern=new Batch();
  const red=era===0?0xff393a:0xd83828, white=era===0?0xffda9a:0xfff2d2;
  for(const side of [-1,1]){
    const x=15.4*side,z=side===1?-51:-168;
    const base=era===0?0x47215e:era===1?0x967253:0x584c45;
    stone.add(new T.CylinderGeometry(3.6,5,5,8),base,x,1.6,z);
    for(const sign of [-1,1]){
      stone.add(new T.DodecahedronGeometry(2,0).scale(1.13,1.8,1.5),base,x,1,z+sign*5);
    }
    for(let i=0;i<5;i++) stone.add(new T.CylinderGeometry(2-i*.16,2.16-i*.16,1.88,10),i%2?red:white,x,5+1.88*i,z);
    stone.add(new T.CylinderGeometry(1.94,1.84,.52,10),0x202749,x,13.65,z);
    lantern.add(new T.CylinderGeometry(1.14,1.14,1.93,10),era===2?0x62efff:0xffeb63,x,14.8,z);
    stone.add(new T.ConeGeometry(1.86,1.73,12),red,x,16.59,z);
    for(const s of [-1,1]) stone.box(0x33374c,x+s,14.69,z+.34,.2,2,.2);
    if(era===0){
      stone.box(0x984545,x,1.15,z-13,5,.5,14);
      for(let i=0;i<4;i++){
        stone.box(0x3b2343,x-side*2,1.24,z-7-4*i,.48,3,.48);
        lantern.box(0xffad42,x-side*2,2.91,z-7-4*i,.43,.36,.43);
      }
      stone.box(0x392459,x+side*2,3,z-13,4,3,7);
      stone.add(new T.ConeGeometry(3.55,2,4).rotateY(.785).scale(1,1,1.63),red,x+side*2,5.4,z-13);
    } else if(era===1){
      // An unfinished tower with exposed floorplates and a lattice crane.
      const cx=side*24,cz=z-12;
      for(let i=0;i<5;i++) stone.box(0x87939b,cx,4+3*i,cz,12,.55,12);
      for(const s of [-1,1]) for(const k of [-1,1])
        stone.box(0x5a6073,cx+s*5.3,9,cz+k*5.3,.56,18,.56);
      for(let i=0;i<8;i++){
        stone.add(new T.BoxGeometry(.36,4.3,.39).rotateZ(i%2?.67:-.67),0xff9624,cx,1.7+i*3.4,cz);
      }
      for(const s of [-1,1]) stone.box(0xffb12b,cx+s*1.35,14,cz,.43,28,.63);
      stone.box(0xf49824,cx-side*4,27,cz,22,1.2,1.28);
      stone.box(0x313847,cx-side*11,23,cz,.13,8,.13);
      stone.box(0x283669,cx-side*11,18.4,cz,3.9,1.5,2);
    } else {
      for(let i=0;i<3;i++) lantern.add(new T.CylinderGeometry(2.16-i*.25,2.16-i*.25,.12,12),0x57eaff,x,4.3+i*3.76,z);
      stone.box(0x324568,x,18.8,z,.17,5,.17);
      lantern.box(0xff1c2b,x,21.36,z,.3,.46,.3);
    }
  }
  const group=new T.Group();
  const mat=era===0?new T.MeshBasicMaterial({vertexColors:true}):new T.MeshLambertMaterial({vertexColors:true});
  group.add(stone.mesh(mat),lantern.mesh(new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(1.5,1.5,1.5)})));
  return group;
}

// Survey points are independent of the number of decorative meshes in an era.
const shoreline=(side:number,i:number)=>({
  x:side*(30+2.3*Math.sin(i*2.2+side)),z:-i*48+(side<0?0:-22),
  width:11+Math.cos(i*3.6+side),h:6+1.8*Math.sin(i*1.7-side)
});

function canyon() {
  const random=randomSequence(709);
  const rocks=new Batch();
  // Stepped sandstone mesas. The western wall catches the last light.
  for(const s of [-1,1]) {
    for(let i=0;i<17;i++){
      const far=i>=5;
      const bank=shoreline(s,i);
      const z=far?-(i-5)*20:bank.z, x=far?s*(53+random()*28):bank.x;
      const h=far?12+random()*20:bank.h;
      const width=far?23:bank.width+2;
      const bands=s===1?[0x371962,0x692266,0x922950,0xd44747,0xff893a]
        :[0x201a50,0x402165,0x552161,0x7f2967,0xff5b39];
      const stops=[0,.25,.73,.82,.97,1];
      const rotation=random()*.5;
      bands.forEach((color,k)=>{
        const low=stops[k]!, high=stops[k+1]!;
        const segment=new T.CylinderGeometry(width*(1-.45*high),width*(1-.45*low),h*(high-low),6)
          .rotateY(rotation).scale(1,1,1.35);
        rocks.add(segment,color,x,h*(high+low)*.5,z);
      });
    }
    for(let j=0;j<16;j++){
      const x=s*(13+random()*6), z=-15*j;
      rocks.add(new T.ConeGeometry(2.7,4.8,4),0x30245b,x,1,z);
      if(j%4===1) {
        rocks.box(0x261a54,x,4,z,.86,8,.82);
        rocks.box(0xffb636,x,7.6,z,.94,.35,.94);
        rocks.box(0xff4837,x,8,z,.94,.35,.94);
      }
    }
  }
  const tile = rocks.mesh(new T.MeshBasicMaterial({vertexColors:true}));
  return {tile, animate:()=>{}};
}

function islands() {
  const random=randomSequence(15);
  const hills=new Batch(), clouds=new Batch(), rotors=new Batch();
  const tile=new T.Group();
  const hubs:T.Vector3[]=[];
  for(const s of [-1,1]) {
    for(let j=0;j<9;j++){
      const x=s*(58+random()*48), z=-j*28, h=13+random()*17;
      hills.add(new T.ConeGeometry(31,h,13),0x469d90,x,h/2,z);
      if(j%3===0){
        const cy=38+random()*21;
        const cx=s*(38+random()*63);
        for(let k=-3;k<=3;k++){
          const r=5+random()*5+(3-Math.abs(k))*2;
          clouds.add(new T.SphereGeometry(r,18,12).scale(1.15,1,.84),0xfffef7,cx+k*6,cy+r*.24,z);
          clouds.add(new T.SphereGeometry(r,18,12).scale(1.21,.47,.89),0xc0e8ff,cx+k*6,cy-r*.35,z);
        }
      }
    }
    for(let i=0;i<5;i++){
      const {x,z,width,h}=shoreline(s,i);
      hills.add(new T.CylinderGeometry(width+2,width+4,.5,20),0xfff2ae,x,.19,z);
      hills.add(new T.CylinderGeometry(width*.97,width+2,1.2,20),0xffdf84,x,.69,z);
      for(let j=0;j<10;j++){
        const a=j*Math.PI*.2;
        const cx=x+Math.cos(a)*width*.65, cz=z+Math.sin(a)*width*.65, height=h*random()*.4+h*.65;
        hills.add(new T.CylinderGeometry(4.5,4.9,height,7),j%2?0xffe5bb:0xfff2cd,cx,height*.5,cz);
        hills.add(new T.CylinderGeometry(4.7,4.48,.62,7),0x4ab64c,cx,height-.43,cz);
        hills.add(new T.CylinderGeometry(4,4.74,.93,7),0x99db3b,cx,height,cz);
        const outX=Math.cos(a),outZ=Math.sin(a);
        hills.add(new T.DodecahedronGeometry(.85+random()).scale(.66,1.4,.92),
          0xffdea6,cx+outX*4.8,.96,cz+outZ*4.8);
        for(let k=0;k<4;k++){
          const vine=height*(.12+random()*.45);
          hills.add(new T.SphereGeometry(.57,6,5).scale(.94,vine,1.12),
            k%2?0x43c05a:0x8fd934,cx+outX*4.46-outZ*(k-1.5)*.58,height-.42,cz+outZ*4.46+outX*(k-1.5)*.58);
        }
        for(let k=0;k<3;k++){
          const r=1+random()*1.68;
          hills.add(new T.SphereGeometry(r,9,5),k===0?0x087a59:k===1?0x21a950:0x75ca34,
            cx+random()*4-2,height+r*.48,cz+random()*4-2);
        }
      }
      const bright=0xfffcf1;
      if(i%2===0) {
        const top=h+13;
        hills.add(new T.CylinderGeometry(.36,.91,top,10),bright,x,top/2,z);
        hills.add(new T.SphereGeometry(.86,10,8),bright,x,top,z);
        hubs.push(new T.Vector3(x,top,z+.94));
        hills.add(new T.CylinderGeometry(.43,.43,.64,10),0xe9492d,x,top-1.43,z);
      } else {
        // A settlement grows around the old harbour.
        const home=x-s*5.2;
        hills.box(0xfff8df,home,h+1.15,z+2,3.65,3.8,4.6);
        hills.add(new T.ConeGeometry(3.6,2.2,4).rotateY(Math.PI*.25),0xea442a,home,h+4.03,z+2);
        for(let k=-1;k<2;k++) hills.box(0x183e73,home-s*1.83,h+1.85,z+2+k*1.3,.05,1,.67);
        hills.box(0xf5e6be,x,h+2.5,z-2,5.7,6,5);
        hills.add(new T.ConeGeometry(4.5,2.6,4).rotateY(Math.PI*.25),0x395f85,x,h+6.7,z-2);
        hills.box(0x2b4b67,x,h+4.3,z+.56,4,1,.14);
      }
    }
  }
  for(let i=0;i<3;i++) {
    const a=i*Math.PI*2/3;
    rotors.add(new T.CylinderGeometry(.084,.38,8,4).rotateZ(a),0xfffefa,-4*Math.sin(a),4*Math.cos(a),0);
    rotors.add(new T.CylinderGeometry(.075,.115,.95,4).rotateZ(a),0xff4526,-7.8*Math.sin(a),7.8*Math.cos(a),0);
  }
  rotors.add(new T.SphereGeometry(.67,8,6),0xe93126,0,0,.13);
  const paint=new T.MeshLambertMaterial({vertexColors:true});
  const blade=rotors.mesh(paint);
  tile.add(hills.mesh(paint),clouds.mesh(new T.MeshBasicMaterial({vertexColors:true})));
  for(const hub of hubs){
    const turbine=blade.clone();
    turbine.name='rotor';
    turbine.position.copy(hub);
    tile.add(turbine);
  }
  return {tile, animate:(group:T.Group,time:number)=>{
    for(const section of group.children) for(const rotor of section.children)
      if(rotor.name==='rotor') rotor.rotation.z=time*.74+rotor.position.z;
  }};
}

// Windows stay attached to their building as each stretch of the harbour moves.
// Facades use local position, so adjacent blocks need no shared texture atlas.
export function glassFacade() {
  const glass = new T.MeshStandardMaterial({vertexColors:true,metalness:.52,roughness:.31});
  glass.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 facade;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nfacade=position;');
    shader.fragmentShader='varying vec3 facade;\n'+shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',`
        vec2 tile = vec2(facade.x+facade.z,facade.y)*vec2(2.4,1.6);
        vec2 cell = floor(tile);
        vec2 p = fract(tile);
        float id = fract(sin(dot(cell,vec2(13.9,87.7)))*437.61);
        float row = fract(sin(cell.y*18.73)*371.63);
        float pane = step(.17,p.x)*step(.29,p.y)*step(p.y,.93);
        float fade = 1.-smoothstep(.45,1.8,max(fwidth(tile.x),fwidth(tile.y)));
        diffuseColor.rgb *= mix(.75,.25+pane*(.52+.48*id),fade);
        float light = mix(.08,pane*step(.81,id+row*.14),fade);
        vec3 glow=mix(vec3(.26,.75,1.),vec3(1.,.51,.18),step(.67,row));
        totalEmissiveRadiance += glow * light * (.35+row*1.28) * smoothstep(2.,12.,facade.y);
      `);
  };
  return glass;
}

// Tapered glass masts with braced decks and maintenance rails project out of
// the converted breakwaters. The running lights also reflect in the harbour.
function spire(steel:Batch,glass:Batch,lamps:Batch,side:number,z:number,h:number) {
  const x=side*24;
  for(let k=0;k<6;k++){
    const top=7.1-k*.69,y=h*(k+.5)/6;
    glass.add(new T.CylinderGeometry(top-.7,top,h/6,12).scale(1,1,1.43),0x44627d,x,y,z);
    steel.add(new T.CylinderGeometry(top+.4,top+.6,.69,12).scale(1,1,1.43),0x839aaa,x,y-h/12,z);
    lamps.add(new T.CylinderGeometry(top+.51,top+.51,.11,12).scale(1,1,1.43),
      k===4?0xff9a44:0x59ddff,x,y-h/12+.23,z);
  }
  for(let i=0;i<9;i++){
    const a=i*Math.PI*2/9;
    const strut=new T.CylinderGeometry(.19,.51,h+3,6).rotateZ(.079).translate(5.75,0,0).rotateY(a).scale(1,1,1.43);
    steel.add(strut,0x96a3ac,x,h*.5,z);
  }
  steel.add(new T.CylinderGeometry(.19,3.25,14,10),0x465365,x,h+6,z);
  lamps.add(new T.SphereGeometry(.38,6,5),0xff492b,x,h+13,z);
  for(const y of [h*.29,h*.74]){
    const cantilever=new T.CylinderGeometry(7.55,5.43,2.64,14).scale(1,1,1.32);
    steel.add(cantilever,0x2c3448,x,y,z);
    lamps.add(new T.CylinderGeometry(7.58,7.58,.18,14).scale(1,1,1.32),0xffb24b,x,y+1.39,z);
  }
}

function port() {
  const random=randomSequence(928);
  const tile=new T.Group();
  const concrete=new Batch(), glass=new Batch(), lights=new Batch();
  const amber=0xff8c34, ice=0x54d9ff, navy=0x263442, alloy=0x65788b;
  // The two non-interactive views fly along the mouth of the bay.
  // Reuse the entire western bank without adding draw calls to the course.
  const westernBank=new Map<Batch,number>();
  for(const s of [-1,1]) {
    for(let i=0;i<5;i++){
      const {x,z,width,h}=shoreline(s,i);
      concrete.add(new T.CylinderGeometry(width,width+2,h,10),0x594e48,x,h/2-1,z);
      concrete.add(new T.CylinderGeometry(width+.25,width,.65,10),alloy,x,h-1,z);
    }
    crown(concrete,glass,lights,s,s===1?-187:-112);
    spire(concrete,glass,lights,s,s===1?-128:-202,s===1?52:67);
    // Three independent depths of skyline. Keep the flight corridor open.
    for(let row=0;row<3;row++) for(let j=0;j<14;j++){
      const x=s*(26+row*29+random()*14), z=-17*j+random()*7;
      const h=7+row*13+random()**2*(30+row*16);
      const w=5+random()*6+row*4, d=6+random()*8;
      if(row===0 && (Math.abs(z-(s===1?-128:-202))<11 || Math.abs(z-(s===1?-187:-112))<13)){
        random(); // retain the placement of the remaining buildings
        continue;
      }
      const front=x-s*w/2;
      const trim=j%3===1?amber:ice;
      glass.box(j%2?0x345069:0x567380,x,h/2,z,w,h,d);
      concrete.box(navy,x,h*.12,z,w+.5,h*.24,d+.8);
      concrete.box(alloy,x,h-.16,z,w+.5,.44,d+.5);
      concrete.box(navy,x,h+.72,z,w*.8,1.32,d*.78);
      concrete.box(alloy,x,h+1.63,z,w*.46,.5,d*.6);
      lights.box(trim,x,h-.67,z,w+.13,.08,d+.13);
      if(row===2) continue;
      for(const off of [-1,1]){
        concrete.box(alloy,front,h/2,z+off*d*.45,.52,h,.44);
        lights.box(trim,front-s*.28,h*.72,z+off*d*.45,.04,h*.46,.078);
      }
      for(let k=0;k<4;k++){
        const y=h*(.25+k*.17);
        concrete.box(navy,x,y,z,w+.27,.23,d+.24);
        concrete.box(alloy,x,y+.2,z,w+.6,.12,d+.52);
      }
      if(j%2===0){
        concrete.box(alloy,x,h+4,z,.14,8,.14);
        lights.box(0xff3625,x,h+8,z,.26,.24,.26);
      }
      if(row===0){
        // Lower annex, docking cranes, railings and the light strips along the quay.
        const pier=s*(16+random()*3);
        quay(concrete,lights,s,pier,z);
        concrete.box(0x34404c,pier,1.45,z,5.4,3.6,13);
        concrete.box(alloy,pier,3.3,z,5.7,.27,13.4);
        glass.box(0x2c3c4f,pier,4.3,z,4,1.9,11);
        concrete.box(navy,pier,5.42,z,4.3,.42,11.4);
        lights.box(trim,pier,3.06,z,5.52,.084,12.8);
        for(let k=0;k<6;k++){
          const f=pier-s*2.7;
          concrete.box(navy,f,1.65,z-5+k*2,.35,3.3,.64);
          lights.box(amber,f-s*.2,2.6,z-5+k*2,.08,.19,.35);
        }
        if(j%3===1){
          concrete.box(alloy,pier,8,z,.7,7,.7);
          concrete.add(new T.BoxGeometry(10,.43,.4).rotateZ(-s*.32),alloy,pier,11.6,z);
          lights.box(amber,pier-s*4.7,13.1,z,.27,.23,.44);
        }
      }
    }
    for(let i=0;i<24;i++){
      const z=-5-i*10;
      concrete.box(navy,s*24,.65,z,12,2.1,10);
      concrete.box(navy,s*19,8,z,3.4,.6,10);
      lights.box(ice,s*17.28,8.08,z,.08,.08,10);
    }
    if(s<0) for(const b of [concrete,glass,lights])westernBank.set(b,b.vertexCount);
  }

  const overpass=new Batch(), lamps=new Batch();
  const bridge=new T.Group(),train=maglev();
  for(const z of [-45,-174]){
    const car=train.clone();
    car.position.set(0,19.05,z+.36);
    if(z===-45) car.rotation.y=Math.PI;
    bridge.add(car);
    // Cable-stayed span. The uprights lean out to keep the flight path clear.
    for(const sign of [-1,1]){
      const tower=sign*18;
      overpass.add(new T.BoxGeometry(1.45,39,2.2).rotateZ(-sign*.094),alloy,tower,19,z);
      overpass.add(new T.BoxGeometry(.83,38.7,2.6).rotateZ(-sign*.094),navy,tower,19,z);
      lamps.add(new T.BoxGeometry(.12,20,.15).rotateZ(-sign*.094),ice,tower+sign*.9,28,z+1.36);
      lamps.box(amber,sign*19.84,38.6,z,.75,.24,.67);
      for(let i=0;i<7;i++){
        const y=28+i*1.53,run=4+i*2.19;
        const wire=new T.CylinderGeometry(.071,.086,Math.hypot(run,y-19),5).rotateZ(-sign*Math.atan2(run,y-19));
        overpass.add(wire,0xc2d4e3,tower+sign*((y-19)*.094-run/2),(y+19)/2,z+1.08);
      }
    }
    overpass.box(navy,0,18,z,62,1.2,2.3);
    overpass.box(alloy,0,18.8,z,62,.29,2.6);
    lamps.box(amber,0,18.4,z+1.18,62,.08,.09);
    for(let j=-10;j<=10;j++){
      overpass.add(new T.BoxGeometry(.22,3.7,.28).rotateZ(j%2?.86:-.86),alloy,j*2.8,20.1,z);
      lamps.box(ice,j*2.8,17.33,z+.85,.56,.14,.24);
    }
    overpass.box(navy,0,21.44,z,62,.4,1.85);
  }
  const support=concrete.mesh(surface('steel'));
  const buildings=glass.mesh(glassFacade());
  support.castShadow=support.receiveShadow=buildings.castShadow=buildings.receiveShadow=true;
  const neon=new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(3,3,3)});
  bridge.name='bridge';
  bridge.add(overpass.mesh(support.material),lamps.mesh(neon));
  const strips=lights.mesh(neon);
  tile.add(support,buildings,strips,bridge);
  let bay=false;
  return {tile, animate:(group:T.Group,time:number,climbing:boolean,panorama=false)=>{
    if(bay!==panorama){
      bay=panorama;
      support.geometry.setDrawRange(0,bay?westernBank.get(concrete)!:Infinity);
      buildings.geometry.setDrawRange(0,bay?westernBank.get(glass)!:Infinity);
      strips.geometry.setDrawRange(0,bay?westernBank.get(lights)!:Infinity);
    }
    for(const section of group.children){
      const span=section.getObjectByName('bridge')!;
      span.visible=!climbing;
      for(const car of span.children){
        if(car.name!=='commuter') continue;
        car.position.x=((time*13+Math.abs(car.position.z)*.28)%96-48)*(car.position.z<-100?1:-1);
      }
    }
  }};
}

export function landscape(era:number,field:Field) {
  const {tile,animate}=field==='polar'?glacier(era):field==='moon'?mine(era):era===0 ? canyon() : era===1 ? islands() : port();
  if(field==='crossing') tile.add(headlands(era));
  const root=new T.Group();
  for(const i of [-1,0,1]){
    const section=tile.clone();
    section.position.z=i*tileLength;
    root.add(section);
  }
  return {root, update(time:number, distance:number,climbing=false,panorama=false){
    root.position.z=distance%tileLength;
    // The trailing tile is wholly behind the camera once its widest structures
    // have passed. Skip its geometry and shadows for the rest of the cycle.
    root.children[2]!.visible=root.position.z<58;
    animate(root,time,climbing,panorama);
  }};
}
