import * as T from 'three';
import { randomSequence } from './geometry';
import type { Field } from './levels';

// A distant rim behind the scrolling banks. Build both ridgelines as a single
// opaque mesh, with the snow line and rock faces shaded from the actual slope.
export function horizon(field:Field,noise:T.DataTexture) {
  const polar=field==='polar',moon=field==='moon';
  const random=randomSequence(572);
  const positions:number[]=[],colors:number[]=[],faces:number[]=[];
  const cols=384,rows=12;
  const rock=new T.Color(),mist=new T.Color();
  const shade=new T.Color(moon?0x201f33:polar?0x233249:0x4d6182);
  const lit=new T.Color(moon?0x837573:polar?0x827b9d:0xac7982);
  const snow=new T.Color(0xc5d1ee),sun=new T.Color(polar?0xd58c86:0xffab63);
  for(let layer=0;layer<2;layer++){
    const peaks=Array.from({length:17},(_,j)=>({
      a:-1.75+j*.22+random()*.13,h:.4+random()*.8,w:.12+random()*.22
    }));
    for(let j=0;j<=rows;j++){
      const t=j/rows;
      for(let i=0;i<=cols;i++){
        const a=(i/cols-.5)*3.8;
        const r=(layer?353:455)-t*73+6*Math.sin(47*a+t*3);
        let h=.04;
        const angle=a+t*.07*Math.sin(25*a+layer);
        for(const p of peaks) h=Math.max(h,p.h-Math.abs(angle-p.a)*1.45/p.w);
        const crest=.37+.63*T.MathUtils.smoothstep(Math.abs(a+.036),0,.53);
        const spur=.097*Math.cos(86*angle)+random()*.115+.04*Math.sin(171*angle+4*t);
        const ridge=Math.max(.05,h+spur);
        const size=moon?39:polar?102:25;
        const crown=size*(ridge*.85+.14)*(layer?.7:1)*crest;
        const y=crown*(1-t)-t*31;
        positions.push(r*Math.sin(a),y,-r*Math.cos(a));
        const light=.5+.5*Math.sin(53*angle+t*5+Math.cos(25*a+t*1.4)*1.6);
        rock.copy(shade).lerp(lit,.19*light);
        if(polar) rock.lerp(snow,T.MathUtils.smoothstep(y+spur*53+random()*16,35,89)*(.22+.54*light));
        mist.setHex(moon?0x151329:polar?0x655d85:0xc28a76);
        if(!moon) mist.lerp(sun,Math.exp(-Math.abs(a-(polar?-.35:.12))*6.3));
        rock.lerp(mist,(layer?.34:.57)*(1-T.MathUtils.smoothstep(y,0,96))+(moon?0:.11));
        colors.push(rock.r,rock.g,rock.b);
        if(!i || !j) continue;
        const k=positions.length/3-1;
        faces.push(k-cols-2,k-1,k,k-cols-2,k,k-cols-1);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(faces);
  const material=new T.ShaderMaterial({
    uniforms:{noise:{value:noise}},vertexColors:true,side:T.DoubleSide,
    vertexShader:`
      varying vec3 stone,location;
      void main(){
        stone=color;
        location=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D noise;
      varying vec3 stone,location;
      void main(){
        vec2 p=vec2(location.x+location.z*.4,location.y);
        vec2 grain=texture2D(noise,p*vec2(.003,.008)).rg;
        vec2 striation=texture2D(noise,p*vec2(.010,.029)+grain*.02).rg;
        vec3 normal=normalize(cross(dFdx(location),dFdy(location)));
        float light=dot(normal,normalize(vec3(-.83,.3,.04)));
        float contrast=smoothstep(0.,19.,location.y);
        float strength=.88+(.72*light+.22*grain.x+.22*striation.y)*contrast;
        gl_FragColor=vec4(stone*strength+vec3(.14,.075,.045)*max(0.,light)*contrast,1.);
        #include <colorspace_fragment>
      }`
  });
  return new T.Mesh(geometry,material);
}
