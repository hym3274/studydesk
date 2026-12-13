import * as T from 'three';

const vertexShader=`
  varying vec2 coords;
  void main(){coords=uv; gl_Position=vec4(position.xy,0.,1.);}
`;
const common=`
  varying vec2 coords;
  uniform sampler2D image;
  uniform vec2 resolution;
`;
// Opaque scenery writes alpha 1. The two fully open windows write 0 and .5.
// Sample them at display resolution, retaining foreground occlusion and FX.
const windows=common+`
  uniform sampler2D firstPane,secondPane;
  uniform int panes;
  vec3 finishColor(vec3 c,float tag){
    vec3 result=c;
    if(panes==2 && abs(tag-.5)<.1){
      result=texture2D(secondPane,coords).rgb;
    } else if(panes>0 && tag<.25){
      result=texture2D(firstPane,coords).rgb;
    }
    return result;
  }
`;
const retro=windows+`
  void main(){
    vec4 src=texture2D(image,coords);
    vec3 c=sRGBTransferOETF(src).rgb;
    vec2 p=floor(coords*resolution);
    float threshold=mod(p.x+mod(p.y,2.),2.)-.5;
    c=floor(c*31.+.5+.69*threshold)/31.;
    c*=.93+.07*smoothstep(.04,.36,fract(coords.y*resolution.y));
    gl_FragColor=vec4(finishColor(sRGBTransferEOTF(vec4(c,1.)).rgb,src.a),1.);
    #include <colorspace_fragment>
  }`;
const extract=common+`
  void main(){
    vec3 light=vec3(0.);
    for(int x=0;x<4;x++) for(int y=0;y<4;y++){
      vec3 c=texture2D(image,coords+(vec2(float(x),float(y))-1.5)/resolution).rgb;
      light+=max(vec3(0.),min(c,vec3(4.))-.86);
    }
    gl_FragColor=vec4(light/16.,1.);
  }`;
const blur=common+`
  uniform vec2 axis;
  void main(){
    vec3 c=texture2D(image,coords).rgb*.228;
    for(int i=1;i<=4;i++){
      vec2 o=axis*float(i)*6./resolution;
      c+=(texture2D(image,coords+o).rgb+texture2D(image,coords-o).rgb)
         *(.228*exp(-.16*float(i*i)));
    }
    gl_FragColor=vec4(c,1.);
  }`;
const film=windows+`
  uniform sampler2D bloom;
  void main(){
    vec4 src=texture2D(image,coords);
    vec3 c=src.rgb;
    c+=texture2D(bloom,coords).rgb*.53;
    // Preserve deep neutral shadows next to the cyan running lights.
    c=max(c*vec3(1.025,1.,1.055)-.004,0.);
    c*=1.-.85*dot(coords-.5,coords-.5);
    // Smooth highlight rolloff; keep light sources bright without clipping the paint.
    c=c*(2.3*c+.24)/(c*(2.24*c+.84)+.16);
    gl_FragColor=vec4(finishColor(c,src.a),1.);
    #include <colorspace_fragment>
  }`;

export function post(renderer:T.WebGLRenderer,samples=2,panes?:readonly [T.Texture,T.Texture]) {
  const hdr=renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType;
  const small=new T.WebGLRenderTarget(320,180,{magFilter:T.NearestFilter,minFilter:T.NearestFilter});
  const full=new T.WebGLRenderTarget(1,1,{type:hdr,samples});
  const a=new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:hdr});
  const b=a.clone();
  const mirror=new T.WebGLRenderTarget(1,1);
  const camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const uniforms={
    firstPane:{value:panes?.[0]??null},secondPane:{value:panes?.[1]??null},panes:{value:0},
    image:{value:small.texture},resolution:{value:new T.Vector2()},
    axis:{value:new T.Vector2()},bloom:{value:a.texture}};
  const material=(fragmentShader:string)=>new T.ShaderMaterial({
    vertexShader,fragmentShader,uniforms,depthTest:false,depthWrite:false
  });
  const pixel=material(retro), bright=material(extract), soften=material(blur), grade=material(film);
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),pixel);
  quad.frustumCulled=false;
  function pass(input:T.WebGLRenderTarget, shader:T.ShaderMaterial, destination:T.WebGLRenderTarget|null) {
    uniforms.image.value=input.texture;
    quad.material=shader;
    shader.uniformsNeedUpdate=true;
    renderer.setRenderTarget(destination);
    renderer.render(quad,camera);
  }
  return {
    small,full,mirror,
    setPaneCount(count:number){uniforms.panes.value=count;},
    resize(w:number,h:number){
      const scale=Math.min(320/w,240/h);
      small.setSize(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));
      full.setSize(w,h);
      for(const rt of [a,b]) rt.setSize(Math.ceil(w/4),Math.ceil(h/4));
      mirror.setSize(Math.ceil(w/2),Math.ceil(h/2));
    },
    pixelate(output:T.WebGLRenderTarget|null=null){
      uniforms.resolution.value.set(small.width,small.height);
      pass(small,pixel,output);
    },
    composite(output:T.WebGLRenderTarget|null=null){
      uniforms.resolution.value.set(full.width,full.height);
      pass(full,bright,a);
      uniforms.axis.value.set(1,0);
      pass(a,soften,b);
      uniforms.axis.value.set(0,1);
      pass(b,soften,a);
      pass(full,grade,output);
    },
    dispose(){
      for(const rt of [small,full,a,b,mirror]) rt.dispose();
      for(const shader of [pixel,bright,soften,grade]) shader.dispose();
      quad.geometry.dispose();
    }
  };
}
