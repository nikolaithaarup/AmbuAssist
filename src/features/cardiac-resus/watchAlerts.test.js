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
