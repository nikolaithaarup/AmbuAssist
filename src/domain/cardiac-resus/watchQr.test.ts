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

import {formatArrestEventLabel} from "../../features/cardiac-resus/presentation";
test("AAW3 retains ASYS and PEA, reset anchors and legacy unknown rhythms",()=>{const data=["AAW3","123456789abc",(1767268800).toString(36),(200).toString(36),"5","1","1",[[16,"S"],[31,"e"],[32,"E"],[47,"s"],[50,"n"]].map(([t,a])=>Number(t).toString(36)+a).join(",")].join(":");const s=compileWatchQr([parseWatchQr(data)]);const events=s.events.filter(e=>e.type==="rhythm_check");expect(events.map(e=>e.metadata?.nonShockRhythm)).toEqual(["ASYS","PEA","PEA","ASYS",undefined]);expect(events.filter(e=>e.metadata?.cycleNumberAtReset).map(e=>e.elapsedSeconds)).toEqual([16,32]);expect(events.map(formatArrestEventLabel)).toEqual(["Intet stød · ASYS","Intet stød · PEA","Intet stød · PEA","Intet stød · ASYS","Intet stød"]);expect(summarizeArrestSession(s).shockCount).toBe(0);for(const version of ["AAW1","AAW2"])expect(()=>parseWatchQr(data.replace("AAW3",version))).toThrow();});

const watch = require("../../../public/watch-alerts.js");
test("AAW4 preserves multiple ROSC and re-arrest transitions without counting them as shocks",()=>{
 const item={id:"123456789abc",start:1767268800,end:500,events:[[10,"V"],[20,"a"],[60,"R"],[180,"X"],[200,"P"],[300,"R"]]};
 const pages=watch.buildCodes(item).map(parseWatchQr);
 const session=compileWatchQr(pages);
 expect(pages[0].version).toBe(4);
 expect(session.events.filter(e=>e.type==="rosc"||e.type==="re_arrest").map(e=>[e.elapsedSeconds,e.type])).toEqual([[60,"rosc"],[180,"re_arrest"],[300,"rosc"]]);
 expect(summarizeArrestSession(session)).toMatchObject({shockCount:2,adrenalineCount:1,hasRosc:true,latestOutcome:"rosc"});
 expect(watch.activeSeconds(item.events,item.end)).toBe(180);
 expect(watch.anchors(item.events).cycle).toBe(200);
 expect(watch.anchors(item.events.slice(0,4))).toEqual({cycle:180,adr:20});
 expect(watch.phase(item.events)).toBe(300);
 const rearrest=compileWatchQr(watch.buildCodes({...item,events:item.events.slice(0,4)}).map(parseWatchQr));
 expect(summarizeArrestSession(rearrest).latestOutcome).toBeNull();
 expect(()=>parseWatchQr(watch.buildCodes(item)[0].replace("AAW4","AAW3"))).toThrow();
});
test("rejects orphan re-arrest, double ROSC and events during ROSC",()=>{
 for(const events of [[[10,"X"]],[[10,"R"],[20,"R"]],[[10,"R"],[20,"a"]]]){
  const item={id:"123456789abc",start:1767268800,end:100,events};
  expect(watch.validLifecycle(events)).toBe(false);
  expect(()=>compileWatchQr(watch.buildCodes(item).map(parseWatchQr))).toThrow();
 }
});
test("PPJ text uses ASCII and minute precision and round-trips QR pixels",()=>{
 const item={id:"123456789abc",start:1767268800,end:500,events:[[10,"V"],[20,"a"],[60,"R"],[180,"X"],[200,"P"],[210,"m"],[220,"S"],[300,"R"]]};
 const value=watch.buildPpj(item);
 expect(value.split("\n").slice(0,2)).toEqual(["SIMULATION - KUN TEST - IKKE TIL PATIENTJOURNAL","HJERTESTOP"]);
 expect(value).not.toContain("ikke dosis");
 expect(value).toContain("\nMEDICIN\n");
 expect(value).toContain("STOED (2)");
 expect(value).toContain("INTET STOED (1)");
 expect(value).toContain("Forloeb: 8 min");
 expect(value).not.toMatch(/[^\x00-\x7f]/);
 expect(value).not.toMatch(/\d{2}:\d{2}:\d{2}/);
 expect(value).not.toContain(" sek");
 expect(value).toContain("VF (1):");
 expect(value).toContain("pVT (1):");
 expect(value).toContain("Adrenalin (1):");
 expect(value).toContain("Amiodaron (1):");
 expect(value).toContain("ASYS (1):");
 expect(value).toContain("Re-arrest:");
 expect(value).toContain("Registreret arresttid: 3 min");
 const old=qrGenerator.stringToBytes;
 try{
  qrGenerator.stringToBytes=watch.utf8Bytes;
  const qr=qrGenerator(0,"M");qr.addData(value,"Byte");qr.make();
  const modules=qr.getModuleCount(),scale=5,size=(modules+8)*scale;
  const rgba=new Uint8ClampedArray(size*size*4).fill(255);
  for(let y=0;y<modules;y++)for(let x=0;x<modules;x++)if(qr.isDark(y,x))for(let dy=0;dy<scale;dy++)for(let dx=0;dx<scale;dx++){const i=(((y+4)*scale+dy)*size+(x+4)*scale+dx)*4;rgba[i]=rgba[i+1]=rgba[i+2]=0;}
  expect(jsQR(rgba,size,size)?.data).toBe(value);
 }finally{qrGenerator.stringToBytes=old;}
});

test("PPJ retains dates across midnight and all events within the same minute",()=>{const start=new Date(2026,0,1,23,59,45).getTime()/1000;const item={id:"123456789abc",start,end:90,events:[[5,"V"],[10,"V"],[20,"a"],[70,"R"]]};const value=watch.buildPpj(item);expect(value).toContain("VF (2): 23:59, 23:59");expect(value).toContain("Adrenalin (1): 02-01-2026 00:00");expect(value).toContain("Slut: 02-01-2026 00:01");expect(value).not.toMatch(/\d{2}:\d{2}:\d{2}/);});
