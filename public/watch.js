/* Local-only simulation. No network calls or patient identifiers. */
(function(){
"use strict";
var $=function(id){return document.getElementById(id);}, labels={a:"Adrenalin givet",m:"Amiodaron givet",v:"Stød · VF",p:"Stød · pVT",n:"Stød ikke givet",c:"Ny HLR-cyklus",V:"Stød · VF",P:"Stød · pVT",N:"Stød ikke givet"};
var log=null,page=0,codes=[],key="ambuassist.watch.demo.v2",maxEvents=120,archived=null,exported=null,archiveKey=key+".previous";
var undoEntry=null,undoUntil=0,undoTimer=null,lastTapAction=null,lastTapAt=0;
var audio=null,previousAlert=null,activeOscillators=[],vibrationAvailable=typeof navigator.vibrate==="function";
$("vibrate-enabled").checked=vibrationAvailable;$("vibrate-enabled").disabled=!vibrationAvailable;
function audioStatus(){ $("alarm-status").textContent=($("sound-enabled").checked?(audio&&audio.state==="running"?"Lyd klar · test på uret":"Lyd ikke bekræftet · tryk Test alarm"):"Lyd slået fra")+". "+(vibrationAvailable?"Vibration: test på enheden.":"Vibration ikke understøttet."); }
function stopSound(){activeOscillators.forEach(function(o){try{o.stop();}catch(e){}});activeOscillators=[];}
function stopVibration(){if(vibrationAvailable)try{navigator.vibrate(0);}catch(e){}}
function unlockAudio(){if(!$("sound-enabled").checked){audioStatus();return Promise.resolve(false);}try{var C=window.AudioContext||window.webkitAudioContext;if(!C)throw Error("unsupported");if(!audio)audio=new C();return Promise.resolve(audio.state==="running"?undefined:audio.resume()).then(function(){audioStatus();return audio.state==="running";},function(){audioStatus();return false;});}catch(e){audioStatus();return Promise.resolve(false);}}
function signal(kinds){if(document.hidden||!kinds.length||!window.watchAlerts)return;var patterns=window.watchAlerts.patterns;
if($("sound-enabled").checked&&audio&&audio.state==="running"){var cursor=audio.currentTime+.015;kinds.forEach(function(kind){var p=patterns[kind];for(var i=0;i<p.count;i++){try{var o=audio.createOscillator(),g=audio.createGain();o.type="sine";o.frequency.value=p.hz;g.gain.setValueAtTime(.0001,cursor);g.gain.exponentialRampToValueAtTime(.18,cursor+.018);g.gain.exponentialRampToValueAtTime(.0001,cursor+.14);o.connect(g);g.connect(audio.destination);activeOscillators.push(o);o.onended=function(){var idx=activeOscillators.indexOf(this);if(idx>=0)activeOscillators.splice(idx,1);try{this.disconnect();}catch(e){}};o.start(cursor);o.stop(cursor+.15);cursor+=.24;}catch(e){audioStatus();}}cursor+=.16;});}
if(vibrationAvailable&&$("vibrate-enabled").checked){try{var pulses=[];kinds.forEach(function(k,i){if(i)pulses.push(220);pulses=pulses.concat(patterns[k].pulse);});if(!navigator.vibrate(pulses))$("alarm-status").textContent="Vibration blev afvist af enheden.";}catch(e){$("alarm-status").textContent="Vibration kunne ikke startes.";}}
}
$("sound-enabled").onchange=function(){if(this.checked)unlockAudio();else{stopSound();audioStatus();}};$("vibrate-enabled").onchange=function(){if(!this.checked)stopVibration();};$("test-alarm").onclick=function(){unlockAudio().then(function(){signal(["cycle"]);});};audioStatus();
function valid(x){return x&&/^[a-f0-9]{12}$/.test(x.id)&&Number.isSafeInteger(x.start)&&x.start>0&&Array.isArray(x.events)&&x.events.length<=maxEvents&&x.events.every(function(e,i){return Array.isArray(e)&&Number.isInteger(e[0])&&e[0]>=0&&e[0]<=86400&&!!labels[e[1]]&&(!i||e[0]>=x.events[i-1][0]);})&&(x.end===null||(Number.isInteger(x.end)&&x.end>=0&&x.end<=86400&&(!x.events.length||x.end>=x.events[x.events.length-1][0])));}
function save(){try{localStorage.setItem(key,JSON.stringify(log));return true;}catch(e){return false;}}
function receipt(t){$("receipt").textContent=t; $("receipt").hidden=!t;}
function clearUndo(){if(undoTimer!==null)clearTimeout(undoTimer);undoTimer=null;undoEntry=null;undoUntil=0;$("undo-toast").hidden=true;}
function offerUndo(entry){clearUndo();undoEntry=entry;undoUntil=Date.now()+2000;$("undo-label").textContent=labels[entry[1]];$("undo-toast").hidden=false;undoTimer=setTimeout(clearUndo,2000);}
function undoRecent(){if(!undoEntry||Date.now()>=undoUntil||!log||log.end!==null||log.events[log.events.length-1]!==undoEntry){clearUndo();return;}log.events.pop();clearUndo();lastTapAction=null;lastTapAt=0;previousAlert=null;receipt(save()?"":"Kun i hukommelsen · hold siden åben");render();}
function show(id){clearUndo();["setup","session","export"].forEach(function(k){$(k).hidden=k!==id;});try{window.scrollTo(0,0);}catch(e){}}
function sec(){return Math.max(0,Math.floor(Date.now()/1000)-log.start);}
function fmt(n){n=Math.max(0,Math.floor(n));return ("0"+Math.floor(n/60)).slice(-Math.max(2,String(Math.floor(n/60)).length))+":"+("0"+n%60).slice(-2);}
function render(){if(!log||log.end!==null||$("session").hidden)return;var t=sec(),anchors=window.watchAlerts.anchors(log.events),cycle=anchors.cycle,adr=anchors.adr;var c=Math.max(0,t-cycle)%120;
var state={t:t,cycle:cycle,adr:adr,hidden:document.hidden===true,wall:Date.now()};
if(window.watchAlerts)signal(window.watchAlerts.cues(previousAlert,state));previousAlert=state;
var cycleDue=t-cycle>=120&&c<10,pre=c>=105,adrDue=adr!==null&&t-adr>=240;
var messages=[];if(pre)messages.push("Rytmetjek om "+(120-c)+" s");if(cycleDue)messages.push("Cyklus slut");if(adrDue)messages.push("Kontrollér adrenalin");$("timer-alert").textContent=messages.join(" · ");$("timer-alert").hidden=!messages.length;document.querySelector(".timer").classList.toggle("precharge",pre||cycleDue);$("cycle").textContent=fmt(c);$("total").textContent=fmt(t);$("adrenaline").textContent=adr===null?"–":fmt(t-adr);$("adrenaline").classList.toggle("long",adr!==null&&fmt(t-adr).length>5);document.querySelector(".adrenaline-timer").classList.toggle("due",adrDue);$("adrenaline-progress").style.width=(adr===null?0:Math.min(100,Math.max(0,t-adr)/240*100))+"%";$("progress").style.width=c/120*100+"%";}
function reset(){clearUndo();$("finish-confirm").hidden=true;$("alarm-settings").hidden=true;$("show-alarms").setAttribute("aria-expanded","false");}
function start(){if(log&&log.end===null)return;if(log&&log.end!==null){archived=log;try{localStorage.setItem(archiveKey,JSON.stringify(archived));}catch(e){$("setup-status").textContent="Seneste QR kan ikke bevares lokalt.";return;}}lastTapAction=null;lastTapAt=0;previousAlert=null;unlockAudio();var bytes=new Uint8Array(6);try{crypto.getRandomValues(bytes);}catch(e){$("setup-status").textContent="Sikker tilfældighed er ikke tilgængelig.";return;}var id=Array.prototype.map.call(bytes,function(b){return ("0"+b.toString(16)).slice(-2);}).join("");log={id:id,start:Math.floor(Date.now()/1000),end:null,events:[]};var saved=save();reset();show("session");receipt(saved?"":"Kun i hukommelsen · hold siden åben");render();}
function record(a){
 if(!log||log.end!==null||!Object.prototype.hasOwnProperty.call(labels,a)||!$("finish-confirm").hidden)return;
 var now=Date.now(),t=sec();
 if(lastTapAction===a&&now-lastTapAt>=0&&now-lastTapAt<800)return;
 if(log.events.length>=maxEvents){receipt("Log fuld · afslut og scan");return;}
 if(t>86400||(log.events.length&&t<log.events[log.events.length-1][0])){receipt("Urets tid ændret · registrering afvist");return;}
 var entry=[t,a];log.events.push(entry);if(a==="V"||a==="P"||a==="N"||a==="c"){stopSound();stopVibration();}lastTapAction=a;lastTapAt=now;
 receipt(save()?"":"Kun i hukommelsen · hold siden åben");offerUndo(entry);render();
}
function buildCodes(item){var count=Math.max(1,Math.ceil(item.events.length/10)),arr=[];for(var i=0;i<count;i++){var e=item.events.slice(i*10,(i+1)*10).map(function(x){return x[0].toString(36)+x[1];}).join(",");arr.push([item.events.some(function(e){return /^[VPN]$/.test(e[1]);})?"AAW2":"AAW1",item.id,item.start.toString(36),item.end.toString(36),item.events.length.toString(36),(i+1).toString(36),count.toString(36),e].join(":"));}return arr;}
function draw(){var value=codes[page];$("raw").value=value;$("page-info").textContent=(page+1)+"/"+codes.length+" · "+exported.events.length+" hændelser";$("pages").hidden=codes.length<=1;$("prev").disabled=page===0;$("next").disabled=page===codes.length-1;$("qr").textContent="";$("export-error").textContent="";try{var q=window.qrcode(0,"M");q.addData(value,"Byte");q.make();$("qr").innerHTML=q.createSvgTag(4,16);}catch(e){$("export-error").textContent="QR kunne ikke vises. Brug tekstkoden.";} }
function exportLog(item){exported=item||log;if(!exported||exported.end===null)return;codes=buildCodes(exported);page=0;show("export");draw();}
function setup(){show("setup");var active=log&&log.end===null;$("start").hidden=!!active;$("resume").hidden=!active;$("previous-qr").hidden=!(log&&log.end!==null)&&!archived;}
try{var old=JSON.parse(localStorage.getItem(key)||"null");if(valid(old))log=old;var prev=JSON.parse(localStorage.getItem(archiveKey)||"null");if(valid(prev)&&prev.end!==null)archived=prev;}catch(e){}
setup();
$("start").onclick=start;$("resume").onclick=function(){if(!log||log.end!==null)return;previousAlert=null;unlockAudio();reset();show("session");receipt("");render();};
$("previous-qr").onclick=function(){exportLog(log&&log.end!==null?log:archived);};
Array.prototype.forEach.call(document.querySelectorAll("[data-action]"),function(b){b.onclick=function(){record(b.getAttribute("data-action"));};});
$("undo").onclick=undoRecent;
$("show-alarms").onclick=function(){var next=$("alarm-settings").hidden;$("alarm-settings").hidden=!next;this.setAttribute("aria-expanded",String(next));};
$("finish").onclick=function(){reset();$("finish-confirm").hidden=false;};$("finish-no").onclick=function(){$("finish-confirm").hidden=true;};$("finish-yes").onclick=function(){if(!log||log.end!==null)return;var t=sec();if(t>86400||(log.events.length&&t<log.events[log.events.length-1][0])){receipt("Ugyldig sluttid · kontrollér ur");return;}log.end=t;previousAlert=null;stopSound();stopVibration();save();$("finish-confirm").hidden=true;exportLog();};
$("prev").onclick=function(){if(page>0){page--;draw();}};$("next").onclick=function(){if(page+1<codes.length){page++;draw();}};$("restart").onclick=setup;
setInterval(render,250);document.addEventListener("visibilitychange",function(){previousAlert=null;if(document.hidden){clearUndo();stopSound();stopVibration();}else if(undoEntry&&Date.now()>=undoUntil)clearUndo();render();});
}());