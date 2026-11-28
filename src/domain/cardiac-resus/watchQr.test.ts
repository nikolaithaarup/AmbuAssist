import {addWatchQrPage,compileWatchQr,parseWatchQr} from "./watchQr";
import {summarizeArrestSession} from "./session";
const raw=(id="123456789abc",events="0a,2m,3v,4n",count="4")=>["AAW1",id,(1767268800).toString(36),"a",count,"1","1",events].join(":");
test("compiles timestamps and counts without counting non-shocks",()=>{const p=parseWatchQr(raw());const s=compileWatchQr([p]);expect(s.status).toBe("ended");expect(summarizeArrestSession(s)).toMatchObject({adrenalineCount:1,amiodaroneCount:1,shockCount:1,durationSeconds:10});expect(s.events[2].elapsedSeconds).toBe(2);});
test("duplicate scans are idempotent and mixed sessions rejected",()=>{const p=parseWatchQr(raw());expect(addWatchQrPage([p],p)).toHaveLength(1);expect(()=>addWatchQrPage([p],parseWatchQr(raw("aaaaaaaaaaaa")))).toThrow();});
test("rejects unknown events and times after finish",()=>{expect(()=>parseWatchQr(raw(undefined,"0z","1"))).toThrow();expect(()=>parseWatchQr(raw(undefined,"ba","1"))).toThrow();});

import jsQR from "../../vendor/jsQR";
const qrGenerator = require("../../../public/watch-qrcode.js");
test("actual QR pixels round-trip through the phone decoder",()=>{
 const data=raw(undefined,"0a,2m,3v,4n,5p,6c","6");
 const qr=qrGenerator(0,"M");qr.addData(data,"Byte");qr.make();
 const modules=qr.getModuleCount(),scale=5,size=(modules+8)*scale;
 const rgba=new Uint8ClampedArray(size*size*4).fill(255);
 for(let y=0;y<modules;y++)for(let x=0;x<modules;x++)if(qr.isDark(y,x)){
   for(let dy=0;dy<scale;dy++)for(let dx=0;dx<scale;dx++){
     const i=(((y+4)*scale+dy)*size+(x+4)*scale+dx)*4;rgba[i]=rgba[i+1]=rgba[i+2]=0;
   }
 }
 const decoded=jsQR(rgba,size,size);
 expect(decoded?.data).toBe(data);
 const session=compileWatchQr([parseWatchQr(decoded!.data)]);
 expect(summarizeArrestSession(session)).toMatchObject({adrenalineCount:1,amiodaroneCount:1,shockCount:2,shockVfCount:1,shockPvtCount:1});
 expect(session.events.some(e=>e.type==="cycle_timer_reset")).toBe(true);
});
test("multipart scans reconstruct the complete log in chronological order",()=>{
 const id="123456789abc",start=(1767268800).toString(36);
 const p1=parseWatchQr(["AAW1",id,start,"k","b","1","2","0a,1v,2n,3c,4m,5p,6c,7a,8n,9c"].join(":"));
 const p2=parseWatchQr(["AAW1",id,start,"k","b","2","2","aa"].join(":"));
 const pages=addWatchQrPage(addWatchQrPage([],p2),p1);
 expect(compileWatchQr(pages).events.filter(e=>e.source==="manual")).toHaveLength(11);
 expect(()=>compileWatchQr([p1])).toThrow();
});

test("AAW2 preserves shock and no-shock cycle anchors without extra registrations",()=>{const data=raw(undefined,"0a,2V,3P,4N","4").replace("AAW1","AAW2");const s=compileWatchQr([parseWatchQr(data)]);expect(s.events.filter(e=>e.metadata?.cycleNumberAtReset)).toHaveLength(3);expect(summarizeArrestSession(s)).toMatchObject({shockCount:2,adrenalineCount:1,totalRecordedEvents:4});expect(()=>parseWatchQr(data.replace("AAW2","AAW1"))).toThrow();});

test("mixed QR records preserve late rhythm events without adding cycle resets",()=>{const start=1767268800;const data=["AAW2","123456789abc",start.toString(36),(200).toString(36),"5","1","1",[[10,"a"],[120,"v"],[135,"n"],[136,"P"],[151,"n"]].map(([t,a])=>Number(t).toString(36)+a).join(",")].join(":");const s=compileWatchQr([parseWatchQr(data)]);expect(summarizeArrestSession(s)).toMatchObject({shockCount:2,adrenalineCount:1,totalRecordedEvents:5});expect(s.events.filter(e=>e.metadata?.cycleNumberAtReset).map(e=>e.elapsedSeconds)).toEqual([136]);expect(s.events.filter(e=>e.type==="rhythm_check").map(e=>e.elapsedSeconds)).toEqual([135,151]);});

// Independent version 5-L mask 0 reference shared with Garmin's QR golden test.
test("Garmin reference QR matrix imports through the existing phone scanner",()=>{
 const rows=["1111111001001100110011001001101111111","1000001000111011101110111101001000001","1011101011101110111011101001101011101","1011101001110111011101110000101011101","1011101000100010001000100101101011101","1000001001000100010001000001101000001","1111111010101010101010101010101111111","0000000011101110111011101101000000000","1110111110110011001100110110011000100","0111010000110011001100110110001001001","0000001000000100010001000010101001101","1010000000110001000100010100001111011","0101011011101000100010001101001101000","0010010100111101110111011100001101001","1101101100111011101110111010111000001","0010110100101110111011101110010001011","0000011001010011001100110110001001001","1011100111010011001100110000001001001","0000101010100100010001000000111111001","0100000011010001000100010100010001001","1101011000001000100010001111011001011","0011010101111101110111011110001000000","0000011101011011101110111110011010111","0001000100001110111011101110001001000","1100011110110011001100110100111001001","0111110111010011001100110100111000010","1010111010000100010001000110011101111","0110010011010001000100010110000101000","1011011101001000100010001000111111001","0000000010111101110111011110100010010","1111111010011011101110111101101010011","1000001011101110111011101101100010010","1011101011110011001100110010111110000","1011101000110011001100110001110111011","1011101010100100010001000100010111101","1000001011110001000100010000111110010","1111111010001000100010001000101010011"];
 const scale=4,size=(37+8)*scale;
 const rgba=new Uint8ClampedArray(size*size*4).fill(255);
 for(let y=0;y<37;y++)for(let x=0;x<37;x++)if(rows[y][x]==="1"){
  for(let dy=0;dy<scale;dy++)for(let dx=0;dx<scale;dx++){
   const i=(((y+4)*scale+dy)*size+(x+4)*scale+dx)*4;
   rgba[i]=rgba[i+1]=rgba[i+2]=0;
  }
 }
 const decoded=jsQR(rgba,size,size);
 expect(decoded?.data).toBe("AAW2:123456abcdef:s44we8:3c:2:1:1:0a,3cV");
 const session=compileWatchQr([parseWatchQr(decoded!.data)]);
 expect(summarizeArrestSession(session)).toMatchObject({shockCount:1,adrenalineCount:1,durationSeconds:120});
});
