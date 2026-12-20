import type { Hostile } from './mission';
import type { StageId } from './levels';
import type { Round } from './barrage';

// The old coast, glacier and lunar courses never use this score. The first
// beat stays near the entrance and the last formation clears before a gate.
const cadences={
  convoy:[.97,3.12,6.68,9.72],
  surge:[.52,3.04,7.82,10.02],
  patrol:[.68,4.09,6.58,10.61],
  pincer:[.46,3.71,6.18,9.81],
  climb:[.86,4.34,7.08,10.19],
  drift:[.55,3.8,7.05,10.4]
} as const;
type Cadence=keyof typeof cadences;
const rhythm:Partial<Record<StageId,[Cadence,Cadence]>>={
  2:['patrol','surge'],3:['convoy','climb'],4:['drift','patrol'],5:['surge','drift'],
  6:['patrol','pincer'],7:['climb','surge'],9:['drift','convoy'],10:['pincer','surge'],
  11:['climb','patrol'],12:['surge','convoy'],13:['pincer','patrol'],14:['patrol','drift'],
  15:['climb','pincer'],16:['surge','pincer'],17:['convoy','surge']
};
export function squadronTiming(stage:StageId,sector:number,high:boolean){
  const second=sector===1?high:sector===3;
  return cadences[rhythm[stage]?.[second?1:0]??'drift'];
}

// Fly in the local course frame. The generic entry, charge, firing time,
// retreat and collision tests remain common to both versions of the course.
export function maneuver(stage:StageId,e:Hostile,t:number,high:boolean){
  const lead=e.slot===0,k=lead?1:-1,side=Math.sign(e.originX)||1;
  const wing=lead?0:e.slot===1?-1:1;
  const level=high?8.25:6.6;
  const a=side*(1.42*t-.54);
  switch(stage){
    case 2: // Merge from adjacent lanes, then separate over the roofs.
      if(e.pattern==='sweep')e.y=level+k*(1.88+.82*Math.cos(t*2.4));
      if(e.pattern==='sentry')e.x=side*k*(5.76-2.82*Math.sin(t*.93));
      break;
    case 3: // Keep the slower transport between its two flanking escorts.
      if(e.pattern==='vee'){
        e.depth+=lead?-2:2;
        e.x=e.originX+wing*(3.8+1.8*Math.cos(t*1.5));
        e.y=level+Math.sin(t*1.5)+wing*1.42;
      }
      break;
    case 4: // Two guns wheel around the collector's axis.
      if(e.pattern==='sentry'){e.x=k*Math.cos(a)*5.38;e.y=7+k*Math.sin(a)*3.97;}
      break;
    case 5: // Climb from water level in staggered pairs.
      if(e.pattern==='ambush'||e.pattern==='sweep')e.y=2.3+2.34*e.slot+5.35*(1-Math.exp(-.66*t));
      break;
    case 6: // Alternating guard posts above the river.
      if(e.pattern==='sentry'){e.x=k*3.89;e.y=7+k*3.56*Math.cos(t*1.94);e.depth+=k*4;}
      break;
    case 7: // Drop down the launch tower, then bank across the climb.
      if(e.pattern==='vee'||e.pattern==='ambush')e.y=11.5+wing*.89-7.3*Math.min(1,t/2.66);
      break;
    case 9:
      if(e.pattern==='ambush')e.y=2.26+e.slot*1.92+5.12*Math.sin(Math.min(1.57,t*1.4));
      if(e.pattern==='sentry')e.depth+=k*5.6;
      break;
    case 10: // Close on the departing transporter from opposite directions.
      if(e.pattern==='sweep'){e.x*=k;e.y=7+k*(1.67+Math.sin(a));}
      break;
    case 11:
      if(e.pattern==='sweep'){
        const dive=t-.91*e.slot;
        e.x=side*(4.4+1.8*Math.sin(t)+Math.max(0,dive-2.9)*6);
        e.y=11.72-2.68*Math.min(3.5,dive);
      }
      if(e.pattern==='vee'){e.x=5*wing*Math.cos(a*.61);e.y=7+wing*4*Math.sin(a*.61);}
      break;
    case 12: // Block the road in two staggered rows.
      if(e.pattern==='sentry'){e.x=side*k*(3.7+2.38*Math.cos(t*1.72));e.y=level+Math.sin(t*1.8);}
      if(e.pattern==='ambush')e.x=side*k*(13-10.64*Math.min(1,t*.9));
      break;
    case 13: // Interlace the paths of two interceptors over Red Rock.
      if(e.pattern==='ambush'){e.x=k*6.62*Math.cos(a);e.y=7+3.41*k*Math.sin(a);}
      break;
    case 14:
      if(e.pattern==='sentry'){e.x=5.6*k;e.y=7+3.72*Math.sin(a+k*.57);}
      break;
    case 15:
      if(e.pattern==='vee'){
        const phi=a+e.slot*Math.PI*2/3;
        e.x=5.13*Math.cos(phi);e.y=7+3.45*Math.sin(phi);
      }
      break;
    case 16:
      if(e.pattern==='ambush'||e.pattern==='sentry'){
        e.x=k*side*(5.1+1.1*Math.sin(t*2.8));e.y=7+k*3.52*Math.cos(t*1.41);
        e.depth+=4.3*k;
      }
      break;
    case 17:
      if(e.pattern==='vee'){e.x=e.originX+wing*(2.85+3.8*Math.sin(t*.85));e.y=7+wing*2.56*Math.sin(a);}
      if(e.pattern==='sweep'){e.x*=k;e.y=7+k*2.8*Math.sin(a);}
      break;
  }
}

// The carrier keeps its own attacks. These replace only the selected
// escorts' volleys. No projectile can change direction after leaving the gun.
export function formationSalvo(stage:StageId,e:Hostile,ace:boolean):Round[]|undefined{
  // Orbital interceptors acquire a fresh bearing for each shot in a train.
  // A continuous turn beats the volley. Reversing too early crosses the trail.
  if(stage===11 && e.pattern==='pursuit'){
    return Array.from({length:ace?4:3},(_,i)=>({
      style:'trace',delay:i*(ace?.23:.28),travel:ace?.95:1.08,dx:0,dy:0
    }));
  }
  const horizontal=e.pattern==='sweep';
  const wheel=e.pattern==='sentry'&&stage===4 || e.pattern==='vee'&&stage===15&&e.slot===0;
  const dive=horizontal && (stage===7||stage===11);
  const line=horizontal && (stage===10||stage===17);
  if(!wheel&&!dive&&!line)return;
  const rounds:Round[]=[];
  const side=e.slot===0?1:-1;
  const count=wheel?6:3;
  for(let i=0;i<count;i++){
    const theta=2*Math.PI*i/count+.42*e.volley+side*.32;
    const d=(i-1)*3.3*side;
    rounds.push({
      delay:wheel?.041*i:.14*i,travel:(ace?.96:1.16)+(wheel?.21:0),
      style:wheel?'orbit':'burst',
      dx:wheel?3.96*Math.cos(theta):dive?0:d,dy:wheel?3.96*Math.sin(theta):dive?d:1.55*side*d/3.3
    });
  }
  return rounds;
}
