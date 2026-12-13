// Optional offline bake, Node 22+. Made with Natural Earth (public domain).
// Put ne_50m_land.geojson and ne_50m_populated_places_simple.geojson from
// https://github.com/nvkelso/natural-earth-vector/tree/master/geojson
// in node_modules/.cache/retrace, then run node scripts/retrace-atlas.mjs.
// No build-time downloads. R = land, G = urban population, B = coastal shelf.
import { readFileSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const features = group => JSON.parse(readFileSync('node_modules/.cache/retrace/ne_50m_'+group+'.geojson','utf8')).features;
const width=3072, height=width/2;
const x=lng=>(lng+180)*width/360, y=lat=>(90-lat)*height/180;
const land=new Uint8Array(width*height), lights=new Float32Array(width*height);
const rows=Array.from({length:height},()=>[]);
for(const {geometry:g} of features('land')){
  for(const polygon of g.type==='Polygon'?[g.coordinates]:g.coordinates){
    for(const line of polygon){
      for(let i=1;i<line.length;i++){
        const a=line[i-1],b=line[i];
        const v=y(a[1]),w=y(b[1]);
        for(let j=Math.ceil(Math.min(v,w)-.5);j<Math.max(v,w)-.5;j++){
          const lng=a[0]+(b[0]-a[0])*(j+.5-v)/(w-v);
          rows[j].push(Math.round(x(lng)));
        }
      }
    }
  }
}
rows.forEach((points,j)=>{
  points.sort((a,b)=>a-b);
  if(points.length%2) throw new Error('Unpaired coast at '+j);
  for(let i=0;i<points.length;i+=2) land.fill(255,j*width+points[i],j*width+points[i+1]);
});
for(const {properties:city,geometry:g} of features('populated_places_simple')){
  const [lng,lat]=g.coordinates;
  const cx=x(lng),cy=y(lat);
  const radius=1+Math.min(9,Math.sqrt(city.pop_max/4e5));
  const stretch=1/Math.max(.45,Math.cos(lat*Math.PI/180));
  for(let v=-3*radius;v<3*radius;v++){
    for(let u=-3*radius*stretch;u<3*radius*stretch;u++){
      const i=Math.floor(cy+v)*width+Math.floor(cx+u);
      const r=(v*v+(u/stretch)**2)/(radius*radius);
      lights[i]+=Math.exp(-r*.69)*(.44+radius*.16)+Math.exp(-r*9);
    }
  }
}
const rgb=Buffer.alloc((width*3+1)*height);
for(let j=0;j<height;j++) for(let i=0;i<width;i++){
  const n=j*width+i, off=n*3+j+1;
  rgb[off]=land[n];
  rgb[off+1]=Math.round(Math.min(1,lights[n])*255);
  if(!land[n]){
    for(let step=1;step<=8;step*=2){
      if(land[n-step]||land[n+step]||land[n-step*width]||land[n+step*width]){
        rgb[off+2]=256/step-1;
        break;
      }
    }
  }
}
function be(n){
  const bytes=Buffer.alloc(4);bytes.writeUInt32BE(n);return bytes;
}
function chunk(name,body){
  const value=Buffer.concat([Buffer.from(name),body]);
  return Buffer.concat([be(body.length),value,be(crc32(value))]);
}
const header=Buffer.concat([be(width),be(height),Buffer.from([8,2,0,0,0])]);
const png=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
  chunk('IDAT',deflateSync(rgb,{level:9})),chunk('IEND',Buffer.alloc(0))]);
writeFileSync('src/games/retrace/atlas.png',png);
console.log('Navigation atlas:',png.length,'bytes');
