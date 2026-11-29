const {cues}=require("../../../public/watch-alerts.js");
const state=(t,cycle=0,adr=null,hidden=false,wall=t*1000)=>({t,cycle,adr,hidden,wall});
test("crossing only, no repeated alarms",()=>{
 expect(cues(state(104),state(105))).toEqual(["precharge"]);
 expect(cues(state(105),state(105))).toEqual([]);
 expect(cues(state(119),state(120))).toEqual(["cycle"]);
 expect(cues(state(224),state(225))).toEqual(["precharge"]);
 expect(cues(state(239,0,0),state(240,0,0))).toEqual(["cycle","adrenaline"]);
 expect(cues(state(240,0,0),state(241,0,0))).toEqual([]);
});
test("no stale cues on resume, clock jumps or timer resets",()=>{
 expect(cues(null,state(120))).toEqual([]);
 expect(cues(state(100),state(120))).toEqual([]);
 expect(cues(state(119,0,null,true),state(120))).toEqual([]);
 expect(cues(state(119),state(120,120))).toEqual([]);
 expect(cues(state(239,0,0),state(240,0,240))).toEqual(["cycle"]);
 expect(cues(state(120),state(119))).toEqual([]);
});
test("shock and no-shock restart cycle without changing adrenaline; undo restores prior anchor",()=>{const {anchors}=require("../../../public/watch-alerts.js");const events=[[10,"a"],[60,"V"],[95,"P"],[120,"N"]];expect(anchors(events)).toEqual({cycle:120,adr:10});events.pop();expect(anchors(events)).toEqual({cycle:95,adr:10});expect(anchors([[60,"v"],[100,"n"]])).toEqual({cycle:0,adr:null});});

test("rhythm reset grace is inclusive and preserves original anchors and recorded event types",()=>{const {anchors,rhythmCode}=require("../../../public/watch-alerts.js");for(const a of ["V","P","N"]){for(const t of [0,15,120,121,135,240,255])expect(rhythmCode([],t,a)).toBe(a.toLowerCase());for(const t of [16,119,136,239,256])expect(rhythmCode([],t,a)).toBe(a);}const events=[[10,"a"],[70,"V"]];events.push([85,rhythmCode(events,85,"N")]);expect(anchors(events)).toEqual({cycle:70,adr:10});events.push([86,rhythmCode(events,86,"P")]);expect(anchors(events)).toEqual({cycle:86,adr:10});events.pop();expect(anchors(events)).toEqual({cycle:70,adr:10});expect(rhythmCode([[50,"c"]],65,"V")).toBe("v");expect(rhythmCode([[50,"c"]],66,"V")).toBe("V");expect(rhythmCode([],5,"c")).toBe("c");});

test("ASYS and PEA use the same inclusive 15 second rhythm grace",()=>{const {anchors,rhythmCode}=require("../../../public/watch-alerts.js");for(const a of ["S","E"]){for(const t of [0,15,120,135])expect(rhythmCode([],t,a)).toBe(a.toLowerCase());for(const t of [16,119,136])expect(rhythmCode([],t,a)).toBe(a);}expect(anchors([[16,"S"],[31,"e"],[32,"E"],[47,"s"]])).toEqual({cycle:32,adr:null});});

test("adrenaline reminder warns one minute before each repeat and preserves true elapsed time",()=>{const {adrenalineState}=require("../../../public/watch-alerts.js");expect(adrenalineState(100,null)).toBeNull();for(const t of [180,420,660])expect(cues(state(t-1,0,0),state(t,0,0))).toContain("adrenaline-warning");for(const t of [240,480,720]){expect(cues(state(t-1,0,0),state(t,0,0))).toContain("adrenaline");expect(adrenalineState(t,0)).toMatchObject({elapsed:t,phase:0,due:true});}expect(cues(state(419,0,0),state(420,0,419))).not.toContain("adrenaline-warning");expect(adrenalineState(481,480)).toMatchObject({elapsed:1,phase:1,due:false});});
test("watch session expiry keeps existing event timestamps",()=>{const {expiryEnd}=require("../../../public/watch-alerts.js");const s={start:100,end:null,events:[]};expect(expiryEnd(s,3699)).toBeNull();expect(expiryEnd(s,3700)).toBe(3600);expect(expiryEnd({...s,events:[[3700,"a"]]},4000)).toBe(3700);expect(expiryEnd({...s,end:100},5000)).toBeNull();});
