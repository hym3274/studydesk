import * as T from 'three';
import { randomSequence, tileLength } from './geometry';

// Local coordinates keep the grain attached to the object as the route bends.
// One mipmapped noise tile supplies rock strata, metal wear and the wet margin.
export function surface(kind:'quarry'|'mountain'|'steel'|'salvage') {
  const stone=kind==='quarry'||kind==='mountain';
  const wet=kind==='mountain'||kind==='salvage';
  const mat=new T.MeshStandardMaterial({
    vertexColors:true,roughness:stone?.89:.56,metalness:stone?.02:.41
  });
  const random=randomSequence(472);
  const data=Uint8Array.from({length:128*128},()=>random()*256);
  const noise=new T.DataTexture(data,128,128,T.RedFormat);
  noise.generateMipmaps=true;
  noise.wrapS=noise.wrapT=T.RepeatWrapping;
  noise.minFilter=T.LinearMipmapLinearFilter;
  noise.magFilter=T.LinearFilter;
  noise.needsUpdate=true;
  mat.addEventListener('dispose',()=>noise.dispose());
  mat.customProgramCacheKey=()=>'surface-'+kind;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.patina={value:noise};
    shader.vertexShader='varying vec3 asset;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nasset=position;');
    shader.fragmentShader='uniform sampler2D patina; varying vec3 asset;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 p=vec2(asset.x+asset.z*.8,asset.y+asset.z*.23-asset.x*.08);
        vec2 uv=p/128.;
        float large=texture2D(patina,uv*1.6).r;
        float medium=texture2D(patina,uv*6.7).r;
        float grain=texture2D(patina,uv*39.).r;
        float stain=large*.48+medium*.31+grain*.21;
        float wetness=${wet?'1.-smoothstep(.6,3.5,asset.y+stain*1.6)':'0.'};
        ${stone?`
          float strata=texture2D(patina,vec2(uv.x*.46,uv.y*5.+large*.006)).r;
          float veins=smoothstep(.57,.94,strata*.69+stain*.45);
          float plane=clamp(normalize(vNormal).y*1.32,0.,1.);
          diffuseColor.rgb*=.54+.46*plane;
          diffuseColor.rgb*=.19+stain*1.26+veins*.25;
          diffuseColor.rgb+=vec3(.065,.046,.039)*veins;
        `:`
          vec2 plating=p*vec2(.83,1.39);
          vec2 edge=abs(fract(plating)-.5);
          float joint=smoothstep(.464,.5,max(edge.x,edge.y))*(1.-smoothstep(.08,.56,length(fwidth(plating))));
          float streak=texture2D(patina,uv*vec2(21.,.57)).r;
          float cavity=mix(.56,1.,smoothstep(-1.8,4.,asset.y));
          diffuseColor.rgb*=cavity*(.50+stain*.67+.22*streak-.42*joint);
          ${wet?'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.2,.066,.03),smoothstep(.57,.78,stain*.68+streak*.32)*.8);':''}
        `}
        diffuseColor.rgb*=1.-wetness*.48;
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+.42*(stain-.5)-wetness*.24,.31,1.);
      `);
  };
  return mat;
}

export type Peak={x:number;z:number;height:number};

// A continuous cross-section through both banks. Duplicate the seam vertices
// with identical elevations so the next tile can scroll into view without a gap.
export function relief(lunar:boolean,peaks:Peak[]){
  const position:number[]=[],colors:number[]=[],index:number[]=[];
  const cols=32,rows=120;
  const color=new T.Color(),snow=new T.Color(0xc5d6e1);
  for(const sign of [-1,1]) {
    const anchors=peaks.filter(peak=>Math.sign(peak.x)===sign);
    for(let j=0;j<=rows;j++){
      const t=(j%rows)/rows*Math.PI*2;
      const z=-tileLength*j/rows;
      const toe=14.6+Math.sin(t*7+sign)*1.4+Math.cos(t*3);
      for(let i=0;i<=cols;i++){
        const u=i/cols;
        const x=toe+u*(59+u*72);
        let height=0;
        for(const peak of anchors) {
          const dz=Math.abs(z-peak.z);
          const along=Math.min(dz,tileLength-dz);
          const dist=Math.hypot(x-Math.abs(peak.x),along*1.26);
          height=Math.max(height,peak.height-dist*(lunar?.78:1.19));
        }
        const fold=Math.abs(Math.sin(5*t+x*.06)+.41*Math.cos(14*t-x*.09));
        const fracture=Math.sin(29*t+Math.cos(x*.47))*Math.sin(x*2+sign)+.52*Math.cos(53*t+x*.4);
        const band=Math.sin(9*t+x*.22)+.27*fracture;
        let y:number;
        if(lunar){
          const shelf=(x-17+band*1.5)*.112;
          const ledge=Math.floor(shelf)+T.MathUtils.smoothstep(shelf-Math.floor(shelf),.54,.82);
          const cut=-11+Math.min(6,ledge)*4.4;
          y=Math.max(cut,height-6+fold*5)+fracture*.59;
          if(x<31) y=Math.min(y,cut+1.5);
          color.set(i%3===0?0x827683:0x706878);
          color.multiplyScalar(.55+.18*band+.41*fold);
        } else {
          const lower=2+Math.min(1,u*5)*(4+fold*8+band*1.5);
          y=Math.max(lower,height+fold*6+band*1.3)+fracture*(1+u*2.1);
          // The penstocks are recessed into the rock. A high shoulder
          // supports the fractured dam upstream of each turbine.
          const intake=Math.hypot(x-21,z+(sign===1?123:197));
          y*=.16+.84*T.MathUtils.smoothstep(intake,9,19);
          const lip=Math.abs(z+(sign===1?163:128));
          const crest=(18+fracture)*T.MathUtils.smoothstep(x,17,23)*(1-T.MathUtils.smoothstep(lip,8,20));
          y=Math.max(y,crest);
          color.set(0x506277).multiplyScalar(.39+.45*fold+.18*band);
          color.lerp(snow,T.MathUtils.smoothstep(y-6*band,37,64));
        }
        if(i===0) y=lunar?-17:-2;
        const n=position.length/3;
        position.push(sign*x,y,z);
        colors.push(color.r,color.g,color.b);
        if(!j||!i) continue;
        const a=n-cols-2,b=a+1,d=n-1;
        if(sign>0) index.push(a,b,d,d,b,n);
        else index.push(a,d,b,d,n,b);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const range=new T.Mesh(geometry,surface(lunar?'quarry':'mountain'));
  range.receiveShadow=true;
  return range;
}
