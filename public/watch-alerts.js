/* Foreground-only simulation cues. Pure crossing detection is shared with tests. */
(function(root,factory){
  var api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.watchAlerts=api;
}(typeof self!=="undefined"?self:this,function(){
  "use strict";
  var patterns={precharge:{hz:1150,count:1,frequencies:[1150],duration:.42,step:.60,pulse:[130]},cycle:{hz:1550,count:3,frequencies:[1550,1550,1550],duration:.32,step:.43,pulse:[160,100,160]},"adrenaline-warning":{hz:1250,count:2,frequencies:[1250,1050],duration:.32,step:.48,pulse:[]},adrenaline:{hz:1050,count:4,frequencies:[1050,1650,1050,1650],duration:.38,step:.52,pulse:[160,100,160,100,160]}};
  function toneSample(hz,t){return .72*Math.sin(2*Math.PI*hz*t)+.20*Math.sin(4*Math.PI*hz*t)+.08*Math.sin(6*Math.PI*hz*t);}
  var SESSION_LIMIT=3600,ADR_INTERVAL=240,ADR_WARNING=180;
  function expiryEnd(item,now){if(!item||item.end!==null||now-item.start<SESSION_LIMIT)return null;var last=item.events.length?item.events[item.events.length-1][0]:0;return Math.max(SESSION_LIMIT,last);}
  function adrenalineState(t,adr){if(adr===null)return null;var elapsed=Math.max(0,t-adr),phase=elapsed%ADR_INTERVAL,round=Math.floor(elapsed/ADR_INTERVAL),warning=phase>=ADR_WARNING,due=elapsed>=ADR_INTERVAL;return {elapsed:elapsed,phase:phase,warning:warning,due:due,kind:warning?"adrenaline-warning":due?"adrenaline":null,key:warning?adr+":warning:"+round:due?adr+":due:"+round:null};}
  function continuous(previous,current){return !!(previous&&current&&!previous.hidden&&!current.hidden&&current.t>=previous.t&&current.wall-previous.wall<=2500&&current.wall>=previous.wall);}
  function cues(previous,current){
    if(!continuous(previous,current))return [];
    var result=[];
    if(previous.cycle===current.cycle){
      var a=Math.max(0,previous.t-current.cycle),b=Math.max(0,current.t-current.cycle);
      if(b>a){
        if(Math.floor((b-105)/120)>Math.floor((a-105)/120)&&b>=105)result.push("precharge");
        if(Math.floor(b/120)>Math.floor(a/120)&&b>=120)result.push("cycle");
      }
    }
    if(current.adr!==null&&previous.adr===current.adr){
      var x=Math.max(0,previous.t-current.adr),y=Math.max(0,current.t-current.adr);
      if(y>x){
        if(y>=ADR_WARNING&&Math.floor((y-ADR_WARNING)/ADR_INTERVAL)>Math.floor((x-ADR_WARNING)/ADR_INTERVAL))result.push("adrenaline-warning");
        if(y>=ADR_INTERVAL&&Math.floor(y/ADR_INTERVAL)>Math.floor(x/ADR_INTERVAL))result.push("adrenaline");
      }
    }
    return result;
  }
  function anchors(events){var cycle=0,adr=null;events.forEach(function(e){if(e[1]==="c"||e[1]==="X"||/^[VPNSE]$/.test(e[1]))cycle=e[0];if(e[1]==="a")adr=e[0];});return {cycle:cycle,adr:adr};}
  function rhythmCode(events,at,action){if(!/^[VPNSE]$/.test(action))return action;var cycle=anchors(events).cycle;return Math.max(0,at-cycle)%120<=15?action.toLowerCase():action;}
  function phase(events){var rosc=null;events.forEach(function(e){if(e[1]==="R")rosc=e[0];if(e[1]==="X")rosc=null;});return rosc;}
  function validLifecycle(events){var paused=false;return events.every(function(e){if(e[1]==="R"){if(paused)return false;paused=true;return true;}if(e[1]==="X"){if(!paused)return false;paused=false;return true;}return !paused;});}
  function activeSeconds(events,t){var paused=null,excluded=0;events.forEach(function(e){if(e[0]>t)return;if(e[1]==="R")paused=e[0];else if(e[1]==="X"&&paused!==null){excluded+=e[0]-paused;paused=null;}});return Math.max(0,t-excluded-(paused===null?0:t-paused));}
  function utf8Bytes(value){var encoded=encodeURIComponent(value),bytes=[];for(var i=0;i<encoded.length;i++){if(encoded.charAt(i)==="%"){bytes.push(parseInt(encoded.slice(i+1,i+3),16));i+=2;}else bytes.push(encoded.charCodeAt(i));}return bytes;}
  function buildPpj(item){
  function pad(n){return ("0"+n).slice(-2);}
  function date(offset){return new Date((item.start+offset)*1000);}
  function day(d){return pad(d.getDate())+"-"+pad(d.getMonth()+1)+"-"+d.getFullYear();}
  function clock(offset,full){var d=date(offset);return (full||day(d)!==day(date(0))?day(d)+" ":"")+pad(d.getHours())+":"+pad(d.getMinutes())+":"+pad(d.getSeconds());}
  function duration(n){return Math.floor(n/60)+" min "+pad(n%60)+" sek";}
  function group(regex,label){var entries=item.events.filter(function(e){return regex.test(e[1]);});return label+" ("+entries.length+"): "+(entries.length?entries.map(function(e){return clock(e[0],false);}).join(", "):"ingen registreret");}
  var shocks=item.events.filter(function(e){return /^[vVpP]$/.test(e[1]);}).length;
  var rhythms=item.events.filter(function(e){return /^[nNsSeE]$/.test(e[1]);}).length;
  var outcome=item.events.filter(function(e){return /^[RX]$/.test(e[1]);});
  var lines=["HJERTESTOP – ØVELSE / TEST (ikke patientjournal)","Start (ur): "+clock(0,true),"Afsluttet (ur): "+clock(item.end,true)+(item.autoEnded?" (automatisk)":""),"Registreret forløb: "+duration(item.end),"Tid i arresttilstand: "+duration(activeSeconds(item.events,item.end)),"","STØD ("+shocks+")",group(/^[vV]$/,"VF"),group(/^[pP]$/,"pVT"),"","MEDICIN (registreringer, ikke doser)",group(/^a$/,"Adrenalin"),group(/^m$/,"Amiodaron"),"","RYTMETJEK UDEN STØD ("+rhythms+")",group(/^[sS]$/,"ASYS"),group(/^[eE]$/,"PEA")];
  if(item.events.some(function(e){return /^[nN]$/.test(e[1]);}))lines.push(group(/^[nN]$/,"Rytme ikke angivet"));
  lines.push("","ROSC / RE-ARREST");
  if(outcome.length)outcome.forEach(function(e){lines.push((e[1]==="R"?"ROSC":"Re-arrest")+": "+clock(e[0],false));});else lines.push("Ikke registreret");
  lines.push("Seneste tilstand: "+(phase(item.events)!==null?"ROSC registreret":outcome.length?"Re-arrest registreret":"ROSC ikke registreret"));
  return lines.join("\n");
}
  function buildCodes(item){var count=Math.max(1,Math.ceil(item.events.length/10)),arr=[];var version=item.events.some(function(e){return /^[RX]$/.test(e[1]);})?"AAW4":item.events.some(function(e){return /^[sSeE]$/.test(e[1]);})?"AAW3":item.events.some(function(e){return /^[VPN]$/.test(e[1]);})?"AAW2":"AAW1";for(var i=0;i<count;i++){var e=item.events.slice(i*10,(i+1)*10).map(function(x){return x[0].toString(36)+x[1];}).join(",");arr.push([version,item.id,item.start.toString(36),item.end.toString(36),item.events.length.toString(36),(i+1).toString(36),count.toString(36),e].join(":"));}return arr;}
  return {phase:phase,validLifecycle:validLifecycle,activeSeconds:activeSeconds,utf8Bytes:utf8Bytes,buildPpj:buildPpj,buildCodes:buildCodes,sessionLimit:SESSION_LIMIT,adrenalineInterval:ADR_INTERVAL,expiryEnd:expiryEnd,adrenalineState:adrenalineState,continuous:continuous,cues:cues,patterns:patterns,anchors:anchors,rhythmCode:rhythmCode,toneSample:toneSample};
}));