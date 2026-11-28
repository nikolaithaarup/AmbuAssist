import {mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {createRequire} from "node:module";
const {patterns}=createRequire(import.meta.url)("../public/watch-alerts.js");
const rate=16000;
mkdirSync(resolve("public"),{recursive:true});
for(const [name,p] of Object.entries(patterns)){
 const n=Math.ceil(((p.count-1)*.36+.24)*rate),wav=Buffer.alloc(44+n*2);
 wav.write("RIFF",0);wav.writeUInt32LE(wav.length-8,4);wav.write("WAVEfmt ",8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(n*2,40);
 for(let i=0;i<n;i++){const t=i/rate,phase=t%.36,env=phase<.24?Math.min(1,phase/.015,(.24-phase)/.025):0;wav.writeInt16LE(Math.round(Math.sin(2*Math.PI*p.hz*t)*env*.65*32767),44+i*2);}
 writeFileSync(resolve("public","watch-tone-"+name+".wav"),wav);
}