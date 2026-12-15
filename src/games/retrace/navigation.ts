import * as T from 'three';
import type { Progress } from './progress';
import { levels, type StageId, type Difficulty } from './levels';
import { years } from './flight';
import { smooth } from './transit';
import { orbit } from './orbit';

export type Command=StageId|'launch'|'back'|'difficulty';
export type Button={x:number;y:number;w:number;h:number;command:Command};
const ice='#8de9ff',gold='#ffca63',ink='#041122',white='#f3faff';
const tau=2*Math.PI;
const face='"Noto Sans JP",sans-serif';

// The hit targets, route paths and celestial bodies share one coordinate
// system even on a narrow screen or during the approach to a destination.
export function chart(w:number,h:number,focus:number,zoom:number){
  const compact=w/h<1.18;
  const font=Math.min(w/25,h/32);
  const x=(n:number)=>w*(.5+(n-.5)*zoom+.027*(1-focus));
  const radius=Math.min(.515*w,.674*h)*zoom;
  const earth=new T.Vector2(x(.221),Math.min(.865*h,.49*h+radius*.68));
  const moon=new T.Vector2(x(.795),h*.343);
  const margin=font*4.03;
  moon.x=Math.min(moon.x,w-margin);
  const nodes=[new T.Vector2(Math.max(x(.158),margin),Math.min(.555*h,earth.y-radius*.435)),
    new T.Vector2(x(compact?.43:.399),earth.y-radius*.751),moon];
  const launchWidth=compact?.342*w:font*9.68;
  const launchX=.95*w-launchWidth/2;
  const buttons:Button[]=nodes.map((p,i)=>({
    command:i as StageId,x:p.x,y:p.y+font*.73,w:font*7.42,h:font*4.48
  }));
  const launch={command:'launch' as const,x:launchX,y:h*(compact?.928:.88),w:launchWidth,h:font*2.82};
  const back={command:'back' as const,x:.95*w-2.33*font,y:h*.084,w:font*5.5,h:font*2.76};
  const difficulty={command:'difficulty' as const,x:compact?launchX:.563*w,y:compact?h*.816:h*.88,w:font*7.8,h:font*2.87};
  buttons.push(launch,back,difficulty);
  return {earth,moon,radius,nodes,buttons,launch,back,difficulty,compact,font};
}

export function navigation(renderer:T.WebGLRenderer,glow:T.Texture){
  const space=orbit(renderer,glow);
  let buttons:Button[]=[];
  let hover:Command|undefined;
  let focus=0,origin=0,selected:StageId=0,elapsed=0;
  function select(id:StageId,immediate=false){
    hover=undefined;
    origin=immediate?id:focus;
    selected=id;
    elapsed=0;
    if(immediate) focus=id;
  }
  function hit(x:number,y:number){
    return buttons.find(b=>Math.abs(b.x-x)<=b.w/2 && Math.abs(b.y-y)<=b.h/2)?.command;
  }
  function draw(c:CanvasRenderingContext2D,dt:number,time:number,reduced:boolean,difficulty:Difficulty,progression:Progress){
    const {width:w,height:h}=c.canvas;
    elapsed+=dt;
    if(reduced) time=0;
    const progress=reduced?1:smooth(0,1.12,elapsed);
    focus=T.MathUtils.lerp(origin,selected,progress);
    const zoom=1+(origin===selected?0:.062*Math.sin(progress*Math.PI));
    const view=chart(w,h,focus,zoom);
    const {earth,moon,radius,nodes,launch,back,difficulty:levelButton,compact,font:f}=view;
    buttons=view.buttons.filter(b=>typeof b.command!=='number' || progression.unlocked(b.command));
    function curve(i:number){
      const a=nodes[i]!,b=nodes[i+1]!;
      return new T.QuadraticBezierCurve(a,new T.Vector2((a.x+b.x)/2,Math.min(a.y,b.y)-.144*h),b);
    }
    const routes=[curve(0),curve(1)];
    const segment=Math.min(1,Math.floor(focus)),t=focus-segment;
    const path=routes[segment]!,dir=path.getTangent(t),pos=path.getPoint(t);
    const ship=space.craft;
    const reverse=origin>selected?Math.PI:0;
    const eased=smooth(.64,1,progress);
    const angle=-Math.atan2(dir.y,dir.x)+reverse;
    const roll=reverse+(.33-Math.atan2(dir.y,dir.x)*.18);
    ship.rotation.set(1.04+.08*Math.sin(time*1.4),-.19,T.MathUtils.lerp(angle,roll,eased)-Math.PI/2,'ZXY');
    // Park just outside the route, leaving the transit marker visible.
    const side=(focus-1)*(compact?1.39:1.85);
    ship.position.set(pos.x+side*f,-pos.y+f*(4.21+Math.sin(time*1.79)*.098),-130);
    ship.scale.setScalar(f*(.76+.17*Math.sin(progress*Math.PI)));
    space.render(w,h,time,earth.x,earth.y,radius,moon.x,moon.y,Math.min(.138*h,.122*w)*zoom);
    c.drawImage(renderer.domElement,0,0);
    c.save();
    const fade=c.createLinearGradient(0,h*.52,0,h);
    fade.addColorStop(0,'rgba(2,8,23,0)');fade.addColorStop(.51,'rgba(2,9,22,.94)');
    fade.addColorStop(1,'#020813');
    c.fillStyle=fade;c.fillRect(0,h*.52,w,h*.48);
    const left=w*.048;
    function text(value:string,x:number,y:number,size:number,color=white,align:CanvasTextAlign='center',latin=false){
      c.textAlign=align;c.textBaseline='middle';
      c.font=(latin?'bold ':'700 ')+size+'px '+(latin?'Arial,sans-serif':face);
      c.fillStyle=color;
      c.fillText(value,x,y);
    }
    function line(points:number[][],color:string,width:number){
      c.beginPath();
      points.forEach(([x,y],i)=>i?c.lineTo(x!,y!):c.moveTo(x!,y!));
      c.lineWidth=width;
      c.strokeStyle=color;c.stroke();
    }
    function fill(points:number[][],color:string){
      c.beginPath();
      for(const [x,y] of points) c.lineTo(x!,y!);
      c.closePath();c.fillStyle=color;c.fill();
    }
    function arc(x:number,y:number,r:number,color:string,width:number,a=0,b=tau){
      c.beginPath();c.arc(x,y,r,a,b);c.strokeStyle=color;c.lineWidth=width;c.stroke();
    }
    function keycap(key:string,x:number,y:number,width:number,color:string){
      c.beginPath();c.roundRect(x-width*.5,y-.54*f,width,1.08*f,.19*f);
      c.strokeStyle=color;c.lineWidth=Math.max(.052*f,1);c.stroke();
      text(key,x,y+.015*f,.65*f,color,'center',true);
    }
    // Thin orbital references behind the active paths.
    c.save();
    c.globalAlpha=.38;
    arc(earth.x,earth.y,radius+f*1.12,ice,.034*f);
    arc(moon.x,moon.y,Math.min(.138*h,.122*w)*zoom+f*1.19,ice,.034*f);
    c.setLineDash([1,f*.38]);
    arc(earth.x,earth.y,radius+f*1.48,ice,.12*f);
    c.restore();
    routes.forEach((route,i)=>{
      const a=route.v0,b=route.v1,d=route.v2;
      const open=progression.unlocked((i+1) as StageId);
      const color=open?ice:'#869bb0';
      c.beginPath();c.moveTo(a.x,a.y);c.quadraticCurveTo(b.x,b.y,d.x,d.y);
      c.lineWidth=f*.215;c.strokeStyle='#02112999';c.stroke();
      c.lineWidth=f*.083;c.strokeStyle=color;
      c.setLineDash(open?[]:[f*.32,f*.32]);c.stroke();c.setLineDash([]);
      const p=route.getPoint(.59),tangent=route.getTangent(.59);
      c.save();
      c.translate(p.x,p.y);c.rotate(Math.atan2(tangent.y,tangent.x));
      for(const off of [-.19,.19]){
        const points=[[f*(off-.19),-.21*f],[f*off,0],[f*(off-.19),f*.21]];
        line(points,ink,f*.245);line(points,color,f*.107);
      }
      c.restore();
      if(open && !reduced){
        const pulse=route.getPoint((time*.205+.37*i)%1);
        c.fillStyle=white;c.shadowBlur=f*.53;c.shadowColor=ice;
        c.beginPath();c.arc(pulse.x,pulse.y,f*.105,0,tau);c.fill();c.shadowBlur=0;
      }
    });
    for(const level of levels){
      const id=level.id,p=nodes[id]!,active=id===selected;
      const locked=!progression.unlocked(id);
      const color=locked?'#99acbd':active?gold:hover===id?white:ice;
      const r=f*(active?.68:.49);
      c.save();c.translate(p.x,p.y);
      c.fillStyle=ink;c.beginPath();c.arc(0,0,r,0,tau);c.fill();
      c.shadowColor=color;c.shadowBlur=.39*f;
      arc(0,0,r,color,.11*f);
      if(locked){
        c.fillStyle=color;
        c.fillRect(-.24*f,-.05*f,.48*f,.33*f);
        arc(0,-.05*f,.154*f,color,.086*f,Math.PI,tau);
      }else fill([[0,-r*.53],[r*.53,0],[0,r*.53],[-r*.53,0]],color);
      c.shadowBlur=0;
      if(active||hover===id){
        for(let j=0;j<4;j++){
          const a=time*.34+j*tau*.25;
          arc(0,0,r+.29*f,color,f*.079,a,a+.87);
        }
      }
      const bw=f*3.72;
      const cy=1.97*f;
      fill([[-bw,cy-.78*f],[bw,cy-.78*f],[bw,cy+.39*f],[bw-.39*f,cy+.78*f],[-bw,cy+.78*f]],'#031025e6');
      c.fillStyle=color;c.fillRect(-bw,cy-.78*f,.126*f,1.56*f);
      text('0'+(id+1),-bw+.76*f,cy,.75*f,color,'center',true);
      text(level.name,.25*f,cy-.026*f,.854*f,locked?color:active?gold:white);
      if(locked) text('0'+id+' クリアで解放',0,cy+1.34*f,.74*f,white);
      if(!locked && progression.cleared(id)) line([[bw-.89*f,cy],[bw-.72*f,cy+.16*f],[bw-.41*f,cy-.2*f]],color,.081*f);
      c.restore();
    }
    const top=h*.083;
    for(let j=0;j<2;j++){
      const x=left+j*f*.44;
      fill([[x,top+.66*f],[x+.34*f,top-.66*f],[x+.62*f,top-.66*f],[x+.28*f,top+.66*f]],j?gold:white);
    }
    text('ステージ選択',left+1.54*f,top,f*1.34,white,'left');
    const backColor=hover==='back'?gold:white;
    keycap('Esc',back.x-f*1.18,top,f*1.9,backColor);
    text('戻る',back.x+f*.94,top,f*.916,backColor);

    // Fade the limb into the route console without covering the selected site.
    const level=levels[selected];
    const baseline=.758*h;
    line([[left,baseline],[w-left,baseline]],'#6584a581',.05*f);
    line([[left,baseline],[left+f*3,baseline]],gold,.123*f);
    text('0'+(selected+1),left,h*.853,f*2.1,gold,'left',true);
    text(level.name,left+f*2.86,h*.851,f*1.39,white,'left');
    const best=progression.best(selected,difficulty);
    text(years[level.eras[0]]+' 年　 /　'+(best?'最高 '+best+' 点':'未クリア'),left,h*.934,f*.774,'#a8c7e4','left');
    if(!compact){
      text('← →　選択　　 ↑ ↓　難易度',w-left,baseline-.99*f,.72*f,'#bbd6ee','right');
    }
    const dx=levelButton.x,dy=levelButton.y;
    if(!compact) text('難易度',dx,dy-f*.98,f*.67,'#92b4cf');
    const tone=hover==='difficulty'?gold:white;
    text(difficulty==='standard'?'通常':'上級',dx,dy+(compact?0:f*.38),f,tone);
    for(const s of [-1,1]){
      const yy=dy+(compact?0:f*.38);
      line([[dx+1.98*f*s,yy-.27*f],[dx+2.25*f*s,yy],[dx+1.98*f*s,yy+.27*f]],tone,.085*f);
    }
    const x=launch.x-launch.w/2,y=launch.y-launch.h/2,right=x+launch.w,bottom=y+launch.h;
    const buttonColor=hover==='launch'?white:gold;
    fill([[x+f*.49,y],[right,y],[right,bottom-f*.56],[right-f*.56,bottom],[x,bottom],[x,y+f*.49]],buttonColor);
    if(!compact) keycap('Enter',x+f*1.97,launch.y,f*2.49,ink);
    text('出撃',launch.x+(compact?-.34:.69)*f,launch.y,f*1.14,ink);
    for(const off of [1.43,1.02]) line([[right-off*f,launch.y-.31*f],[right-off*f+.32*f,launch.y],[right-off*f,launch.y+.31*f]],ink,.117*f);
    c.restore();
  }
  return {select,draw,hit,hover(value:Command|undefined){hover=value;},dispose:space.dispose};
}
