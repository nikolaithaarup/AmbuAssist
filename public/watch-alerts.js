/* Foreground-only simulation cues. Pure crossing detection is shared with tests. */
(function(root,factory){
  var api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.watchAlerts=api;
}(typeof self!=="undefined"?self:this,function(){
  "use strict";
  var patterns={precharge:{hz:1150,count:1,frequencies:[1150],duration:.42,step:.60,pulse:[130]},cycle:{hz:1550,count:3,frequencies:[1550,1550,1550],duration:.32,step:.43,pulse:[160,100,160]},adrenaline:{hz:1050,count:4,frequencies:[1050,1650,1050,1650],duration:.38,step:.52,pulse:[160,100,160,100,160]}};
  function toneSample(hz,t){return .72*Math.sin(2*Math.PI*hz*t)+.20*Math.sin(4*Math.PI*hz*t)+.08*Math.sin(6*Math.PI*hz*t);}
  function cues(previous,current){
    if(!previous||!current||current.hidden||previous.hidden||current.t<previous.t||current.wall-previous.wall>2500||current.wall<previous.wall)return [];
    var result=[];
    if(previous.cycle===current.cycle){
      var a=Math.max(0,previous.t-current.cycle),b=Math.max(0,current.t-current.cycle);
      if(b>a){
        if(Math.floor((b-105)/120)>Math.floor((a-105)/120)&&b>=105)result.push("precharge");
        if(Math.floor(b/120)>Math.floor(a/120)&&b>=120)result.push("cycle");
      }
    }
    if(current.adr!==null&&previous.adr===current.adr&&previous.t-current.adr<240&&current.t-current.adr>=240)result.push("adrenaline");
    return result;
  }
  function anchors(events){var cycle=0,adr=null;events.forEach(function(e){if(e[1]==="c"||e[1]==="V"||e[1]==="P"||e[1]==="N")cycle=e[0];if(e[1]==="a")adr=e[0];});return {cycle:cycle,adr:adr};}
  function rhythmCode(events,at,action){if(!/^[VPN]$/.test(action))return action;var cycle=anchors(events).cycle;return Math.max(0,at-cycle)%120<=15?action.toLowerCase():action;}
  var SESSION_LIMIT=3600;
  function expiryEnd(item,now){if(!item||item.end!==null||now-item.start<SESSION_LIMIT)return null;var last=item.events.length?item.events[item.events.length-1][0]:0;return Math.max(SESSION_LIMIT,last);}
  return {sessionLimit:SESSION_LIMIT,expiryEnd:expiryEnd,cues:cues,patterns:patterns,anchors:anchors,rhythmCode:rhythmCode,toneSample:toneSample};
}));