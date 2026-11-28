import {addWatchQrPage,compileWatchQr,parseWatchQr} from "./watchQr";
import {summarizeArrestSession} from "./session";
const raw=(id="123456789abc",events="0a,2m,3v,4n",count="4")=>["AAW1",id,(1767268800).toString(36),"a",count,"1","1",events].join(":");
test("compiles timestamps and counts without counting non-shocks",()=>{const p=parseWatchQr(raw());const s=compileWatchQr([p]);expect(s.status).toBe("ended");expect(summarizeArrestSession(s)).toMatchObject({adrenalineCount:1,amiodaroneCount:1,shockCount:1,durationSeconds:10});expect(s.events[2].elapsedSeconds).toBe(2);});
test("duplicate scans are idempotent and mixed sessions rejected",()=>{const p=parseWatchQr(raw());expect(addWatchQrPage([p],p)).toHaveLength(1);expect(()=>addWatchQrPage([p],parseWatchQr(raw("aaaaaaaaaaaa")))).toThrow();});
test("rejects unknown events and times after finish",()=>{expect(()=>parseWatchQr(raw(undefined,"0z","1"))).toThrow();expect(()=>parseWatchQr(raw(undefined,"ba","1"))).toThrow();});
