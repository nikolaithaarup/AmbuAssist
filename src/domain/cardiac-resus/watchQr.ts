import { createArrestSession, addArrestEvent, addCycleTimerResetEvent, getCycleDisplayState, endArrestSession, type ArrestSession, type ArrestEventType } from "./session";
export type WatchCode = "a"|"m"|"v"|"p"|"n"|"c"|"V"|"P"|"N"|"s"|"S"|"e"|"E"|"R"|"X";
export type WatchQrPage = { version:1|2|3|4; id:string; start:number; duration:number; total:number; page:number; pages:number; events:[number,WatchCode][] };
const allowed = new Set(["a","m","v","p","n","c","V","P","N","s","S","e","E","R","X"]);
function number(s:string):number { if(!/^[0-9a-z]{1,10}$/.test(s)) throw Error("Ugyldig talværdi"); const n=parseInt(s,36); if(!Number.isSafeInteger(n)||n.toString(36)!==s)throw Error("Ugyldig talværdi"); return n; }
export function parseWatchQr(raw:string):WatchQrPage {
  if(raw.length>220)throw Error("Koden er for stor");
  const parts=raw.trim().split(":"); if(parts.length!==8||!/^AAW[1234]$/.test(parts[0])||!/^[a-f0-9]{12}$/.test(parts[1]))throw Error("Ikke en AmbuAssist QR-kode");
  const [start,duration,total,page,pages]=parts.slice(2,7).map(number);
  if(start<1577836800||start>4102444800||duration>86400||total>120||pages!==Math.max(1,Math.ceil(total/10))||page<1||page>pages)throw Error("Ugyldig session");
  const events:[number,WatchCode][]=parts[7]?parts[7].split(",").map(s=>{const action=s.slice(-1);if(!allowed.has(action)||(parts[0]==="AAW1"&&/^[VPN]$/.test(action))||(!/^AAW[34]$/.test(parts[0])&&/^[sSeE]$/.test(action))||(parts[0]!=="AAW4"&&/^[RX]$/.test(action)))throw Error("Ukendt hændelse");const offset=number(s.slice(0,-1));if(offset>duration)throw Error("Ugyldig hændelsestid");return [offset,action as WatchCode];}):[];
  if(events.length!==Math.min(10,total-(page-1)*10)||events.some((e,i)=>i>0&&e[0]<events[i-1][0]))throw Error("Ugyldig hændelsesliste");
  return {version:parts[0]==="AAW4"?4:parts[0]==="AAW3"?3:parts[0]==="AAW2"?2:1,id:parts[1],start,duration,total,page,pages,events};
}
export function addWatchQrPage(existing:WatchQrPage[], next:WatchQrPage):WatchQrPage[] {
  const first=existing[0]; if(first&&(first.version!==next.version||first.id!==next.id||first.start!==next.start||first.duration!==next.duration||first.total!==next.total||first.pages!==next.pages))throw Error("Koden tilhører en anden session");
  const same=existing.find(p=>p.page===next.page);if(same){if(JSON.stringify(same)!==JSON.stringify(next))throw Error("Modstridende koder");return existing;}
  return [...existing,next].sort((a,b)=>a.page-b.page);
}
export function compileWatchQr(pages:WatchQrPage[]):ArrestSession {
  const first=pages[0];if(!first||pages.length!==first.pages||pages.some((p,i)=>p.page!==i+1||p.version!==first.version||p.id!==first.id||p.start!==first.start||p.duration!==first.duration||p.total!==first.total||p.pages!==first.pages))throw Error("Alle koder skal scannes");
  const events=pages.flatMap(p=>p.events);if(events.length!==first.total||events.some((e,i)=>i>0&&e[0]<events[i-1][0]))throw Error("Ugyldig rækkefølge");
  let paused=false;for(const [,action] of events){if(action==="R"){if(paused)throw Error("Ugyldigt ROSC-forløb");paused=true;}else if(action==="X"){if(!paused)throw Error("Ugyldigt re-arrest-forløb");paused=false;}else if(paused)throw Error("Hændelse under ROSC");}
  const start=first.start*1000;
  let session={...createArrestSession(start),id:"watch-demo-"+first.id};
  events.forEach(([offset,action],index)=>{
    const at=start+offset*1000;
    if(action==="c"){const next=addCycleTimerResetEvent(session,at);const generated=next!==session?next.events[next.events.length-1]:addArrestEvent({...session,events:[]},"cycle_timer_reset",at,undefined,"manual",{cycleNumberAtReset:session.events[session.events.length-1]?.cycleNumber??1,timerElapsedSeconds:0}).events[0];session={...session,events:[...session.events,{...generated,id:session.id+"-"+index}]};return;}
    if(action==="R"||action==="X"){const type:ArrestEventType=action==="R"?"rosc":"re_arrest";const metadata=action==="X"?{cycleNumberAtReset:getCycleDisplayState(session,at).cycleNumber,timerElapsedSeconds:0}:undefined;const event=addArrestEvent({...session,events:[]},type,at,undefined,"manual",metadata).events[0];session={...session,events:[...session.events,{...event,id:session.id+"-"+index}]};return;}
    const code=action.toLowerCase();
    const type:ArrestEventType=code==="a"?"adrenaline_given":code==="m"?"amiodarone_given":/^[nse]$/.test(code)?"rhythm_check":"shock_delivered";
    const rhythm=code==="v"?"VF" as const:code==="p"?"pVT" as const:undefined;
    const nonShockRhythm=code==="s"?"ASYS" as const:code==="e"?"PEA" as const:undefined;
    const restart=/^[VPNSE]$/.test(action);
    const metadata=restart||rhythm||nonShockRhythm?{...(rhythm?{shockRhythm:rhythm}:{}),...(nonShockRhythm?{nonShockRhythm}:{}),...(restart?{cycleNumberAtReset:getCycleDisplayState(session,at).cycleNumber}: {})}:undefined;
    const event=addArrestEvent({...session,events:[]},type,at,type==="rhythm_check"?"Stød ikke afgivet":undefined,"manual",metadata).events[0];
    session={...session,events:[...session.events,{...event,id:session.id+"-"+index}]};
  });
  return endArrestSession(session,start+first.duration*1000);
}
