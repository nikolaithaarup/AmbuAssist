import {mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {createRequire} from "node:module";
const {patterns,toneSample}=createRequire(import.meta.url)("../public/watch-alerts.js");
const rate=24000;
mkdirSync(resolve("public"),{recursive:true});
for(const [name,p] of Object.entries(patterns)){
 const n=Math.ceil(((p.count-1)*p.step+p.duration)*rate),wav=Buffer.alloc(44+n*2);
 const samples=new Float64Array(n);
 let peak=0;
 for(let i=0;i<n;i++){const t=i/rate,index=Math.floor(t/p.step),phase=t-index*p.step;const envelope=index<p.count&&phase<p.duration?Math.max(0,Math.min(1,phase/.012,(p.duration-phase)/.025)):0;const v=envelope?toneSample(p.frequencies[index],phase)*envelope:0;samples[i]=v;peak=Math.max(peak,Math.abs(v));}
 if(!(peak>0))throw Error("Silent alarm: "+name);
 wav.write("RIFF",0);wav.writeUInt32LE(wav.length-8,4);wav.write("WAVEfmt ",8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(n*2,40);
 for(let i=0;i<n;i++)wav.writeInt16LE(Math.round(samples[i]/peak*.94*32767),44+i*2);
 writeFileSync(resolve("public","watch-tone-"+name+".wav"),wav);
}
