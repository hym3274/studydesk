import type { Restriction } from './course';

type Marker = 'enemy' | Restriction;
const turn={enemy:0,down:0,up:2,right:-1,left:1};
const ink='rgb(7,13,31)';

// Draw every symbol pointing down, then turn by multiples of 90 degrees.
// In 199X even diagonal edges and outlines follow the picture's pixel grid.
function pixels(c:CanvasRenderingContext2D,guide:boolean,color:string) {
  const half=guide?4:3;
  const height=guide?2:1;
  for(const shadow of [true,false]){
    c.fillStyle=shadow?ink:color;
    const extra=shadow?1:0;
    for(let i=-half;i<=half;i++){
      const rise=half-Math.abs(i);
      c.fillRect(i-extra,rise-extra,1+2*extra,height+2*extra);
      if(guide) c.fillRect(i-extra,rise-5-extra,1+2*extra,height+2*extra);
    }
  }
  if(guide){
    c.fillStyle='white';
    c.fillRect(-4,-5,2,1);
    c.fillRect(3,-5,2,1);
  }
}

function chevron(c:CanvasRenderingContext2D,span:number,y:number){
  c.beginPath();
  c.moveTo(-span,y-span*.54);
  c.lineTo(0,y+span*.33);
  c.lineTo(span,y-span*.54);
}

function painted(c:CanvasRenderingContext2D,guide:boolean,color:string){
  const span=guide?9:6;
  c.lineCap='round';
  c.lineJoin='round';
  for(const y of guide?[-5,5]:[0]){
    chevron(c,span,y);
    c.lineWidth=guide?8:6;
    c.strokeStyle=ink;
    c.stroke();
    c.lineWidth=guide?4.8:3.2;
    c.strokeStyle=color;
    c.stroke();
    chevron(c,span*.79,y-1.15);
    c.lineWidth=1.1;
    c.strokeStyle='rgba(255,255,255,.82)';
    c.stroke();
  }
}

function projected(c:CanvasRenderingContext2D,guide:boolean,color:string){
  const span=guide?10:7;
  c.lineJoin='bevel';
  for(const y of guide?[-4,4]:[0]){
    chevron(c,span,y);
    c.strokeStyle=ink;
    c.lineWidth=4.5;
    c.stroke();
    c.shadowBlur=4;
    c.shadowColor=color;
    c.strokeStyle=color;
    c.lineWidth=2.5;
    c.stroke();
    c.shadowBlur=0;
    c.strokeStyle='rgba(255,255,255,.88)';
    c.lineWidth=.74;
    c.stroke();
  }
  const y=guide?-10:-5;
  for(const s of [-1,1]){
    c.fillStyle=ink;
    c.fillRect(s*(span+3)-2,y-1,4,5);
    c.fillStyle=color;
    c.fillRect(s*(span+3)-1,y,2,3);
  }
}

export function drawMarker(c:CanvasRenderingContext2D,era:number,kind:Marker,
  x:number,y:number,unit:number,color:string) {
  const guide=kind!=='enemy';
  c.save();
  if(era===0){
    const pitch=Math.max(1,Math.round(unit*2.25));
    c.translate(Math.round(x/pitch)*pitch,Math.round(y/pitch)*pitch);
    c.rotate(turn[kind]*Math.PI/2);
    c.scale(pitch,pitch);
    pixels(c,guide,color);
  } else {
    c.translate(x,y);
    c.rotate(turn[kind]*Math.PI/2);
    c.scale(unit,unit);
    if(era===1) painted(c,guide,color);
    else projected(c,guide,color);
  }
  c.restore();
}
