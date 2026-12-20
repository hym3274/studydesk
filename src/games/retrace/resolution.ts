// Only the WebGL buffer changes size. Text, input, hit testing and all
// simulation ticks remain on the native canvas / common mission clock.
const steps=[1,.84,.7,.58] as const;

export function adaptiveResolution(){
  let step=0,frames=0,seconds=0,fast=0,cooldown=0,lastRaise=Infinity;
  function sample(dt:number,active:boolean){
    if(!active || dt<=0){
      frames=seconds=0;
      return false;
    }
    // A shader compile, tab switch or one expensive gate must not determine
    // quality. Use several dozen frames and cap a single frame's influence.
    seconds+=Math.min(.08,dt);
    if(++frames<30 || seconds<1.8)return false;
    const average=seconds/frames;
    lastRaise+=seconds;
    cooldown-=seconds;
    fast=average<.0186?fast+seconds:0;
    frames=seconds=0;
    if(average>.025 && step<steps.length-1){
      if(lastRaise<8)cooldown=60;
      step++;
      return true;
    }
    if(step>0 && cooldown<=0 && fast>12){
      fast=lastRaise=0;
      step--;
      return true;
    }
    return false;
  }
  function size(w:number,h:number){
    const scale=Math.min(1,Math.max(steps[step]!,512/Math.min(w,h)));
    return {width:Math.round(w*scale),height:Math.round(h*scale)};
  }
  return {sample,size};
}
