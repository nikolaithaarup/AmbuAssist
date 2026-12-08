/* Local-only simulation. No network calls or patient identifiers. */
(function(){
"use strict";
var $=function(id){return document.getElementById(id);}, labels={a:"Adrenalin givet",m:"Amiodaron givet",v:"Stød · VF",p:"Stød · pVT",n:"Stød ikke givet",c:"Ny HLR-cyklus",V:"Stød · VF",P:"Stød · pVT",N:"Stød ikke givet",s:"Intet stød · ASYS",S:"Intet stød · ASYS",e:"Intet stød · PEA",E:"Intet stød · PEA",R:"ROSC",X:"Re-arrest"};
var log=null,page=0,codes=[],qrModules=0,key="ambuassist.watch.demo.v2",maxEvents=120,archived=null,exported=null,exportMode="ambu",exportSaveFailed=false,archiveKey=key+".previous";
var undoEntry=null,undoUntil=0,undoTimer=null,lastTapAction=null,lastTapAt=0;
var previousAlert=null,glanceUntil=0,lastAdrCue=null,ticker=null,suspended=false;
$("sound-enabled").checked=true;
function audioStatus(message){$("alarm-status").textContent=message||"";$("alarm-status").hidden=!message;}
var sound=window.createWatchAudio({media:$("alarm-audio"),AudioContext:window.AudioContext||window.webkitAudioContext,patterns:window.watchAlerts.patterns,enabled:function(){return $("sound-enabled").checked;},hidden:function(){return document.hidden;},status:audioStatus,setTimeout:function(fn,ms){return setTimeout(fn,ms);},clearTimeout:function(id){clearTimeout(id);}});
function stopSound(){sound.stop();}
function signal(kinds,gesture){if(document.hidden||!kinds.length)return;var kind=kinds.indexOf("adrenaline")>=0?"adrenaline":kinds.indexOf("adrenaline-warning")>=0?"adrenaline-warning":kinds[kinds.length-1];
 if($("sound-enabled").checked)sound.play(kind,!!gesture);
}
$("sound-enabled").onchange=function(){if(this.checked)signal(["precharge"],true);else{stopSound();audioStatus("");}};
$("test-alarm").onclick=function(){if(!$("sound-enabled").checked){audioStatus("Slå lyd til");return;}signal(["cycle"],true);};
function valid(x){return x&&/^[a-f0-9]{12}$/.test(x.id)&&Number.isSafeInteger(x.start)&&x.start>0&&Array.isArray(x.events)&&x.events.length<=maxEvents&&x.events.every(function(e,i){return Array.isArray(e)&&Number.isInteger(e[0])&&e[0]>=0&&e[0]<=86400&&!!labels[e[1]]&&(!i||e[0]>=x.events[i-1][0]);})&&window.watchAlerts.validLifecycle(x.events)&&(x.end===null||(Number.isInteger(x.end)&&x.end>=0&&x.end<=86400&&(!x.events.length||x.end>=x.events[x.events.length-1][0])));}
function save(){try{localStorage.setItem(key,JSON.stringify(log));return true;}catch(e){return false;}}
function receipt(t){$("receipt").textContent=t; $("receipt").hidden=!t;}
function clearUndo(){if(undoTimer!==null)clearTimeout(undoTimer);undoTimer=null;undoEntry=null;undoUntil=0;$("undo-toast").hidden=true;}
function offerUndo(entry){clearUndo();undoEntry=entry;undoUntil=Date.now()+2000;$("undo-label").textContent=labels[entry[1]];$("undo-toast").hidden=false;undoTimer=setTimeout(clearUndo,2000);}
function undoRecent(){if(!undoEntry||Date.now()>=undoUntil||!log||log.end!==null||log.events[log.events.length-1]!==undoEntry){clearUndo();return;}log.events.pop();clearUndo();lastTapAction=null;lastTapAt=0;previousAlert=null;receipt(save()?"":"Kun i hukommelsen · hold siden åben");render();}
function show(id){glanceUntil=0;clearUndo();if(id!=="session"){stopSound();}["setup","session","export-choice","export"].forEach(function(k){$(k).hidden=k!==id;});try{window.scrollTo(0,0);}catch(e){}syncTicker();}
function sec(){return Math.max(0,Math.floor(Date.now()/1000)-log.start);}
function fmt(n){n=Math.max(0,Math.floor(n));return ("0"+Math.floor(n/60)).slice(-Math.max(2,String(Math.floor(n/60)).length))+":"+("0"+n%60).slice(-2);}
function clockText(now){var d=new Date(now);return ("0"+d.getHours()).slice(-2)+":"+("0"+d.getMinutes()).slice(-2);}
function glance(){if(expireIfNeeded()||!log||log.end!==null||$("session").hidden||document.hidden)return;glanceUntil=Date.now()<glanceUntil?0:Date.now()+3000;render();}
function render(){if(expireIfNeeded()||suspended||document.hidden||!log||log.end!==null||$("session").hidden)return;var t=sec(),rosc=window.watchAlerts.phase(log.events),paused=rosc!==null;$("rosc-panel").hidden=!paused;$("timer-display").hidden=paused;$("action-controls").hidden=paused||activeChoice!==null;$("show-alarms").hidden=paused;$("total").textContent=fmt(t);if(paused){$("timer-alert").hidden=true;$("alarm-settings").hidden=true;$("rosc-duration").textContent=fmt(t-rosc);previousAlert=null;return;}var anchors=window.watchAlerts.anchors(log.events),cycle=anchors.cycle,adr=anchors.adr;var c=Math.max(0,t-cycle)%120;
var state={t:t,cycle:cycle,adr:adr,hidden:document.hidden===true,wall:Date.now()};
var reminder=window.watchAlerts.adrenalineState(t,adr),cues=window.watchAlerts.cues(previousAlert,state);
if(reminder&&reminder.kind&&reminder.key!==lastAdrCue&&(!window.watchAlerts.continuous(previousAlert,state)||cues.indexOf(reminder.kind)>=0)){if(cues.indexOf(reminder.kind)<0)cues.push(reminder.kind);lastAdrCue=reminder.key;}
if(cues.length)glanceUntil=0;signal(cues);previousAlert=state;
var cycleDue=t-cycle>=120&&c<10,pre=c>=105,adrDue=!!(reminder&&reminder.due);
var messages=[];if(pre)messages.push("Rytmetjek om "+(120-c)+" s");if(cycleDue)messages.push("Cyklus slut");if(reminder&&reminder.warning)messages.push("Adrenalin om "+(window.watchAlerts.adrenalineInterval-reminder.phase)+" s");if(adrDue)messages.push("Adrenalin · sidst "+fmt(reminder.elapsed));$("timer-alert").textContent=messages.join(" · ");$("timer-alert").hidden=!messages.length;document.querySelector(".timer").classList.toggle("precharge",pre||cycleDue);var peek=Date.now()<glanceUntil,left=peek?fmt(window.watchAlerts.activeSeconds(log.events,t)):fmt(c),right=peek?clockText(Date.now()):reminder===null?"–":fmt(reminder.phase);$("timer-display").classList.toggle("glance",peek);$("cycle-label").textContent=peek?"Arresttid":"HLR";$("adrenaline-label").textContent=peek?"Klokken":"Adrenalin";$("cycle-tap").setAttribute("aria-pressed",String(peek));$("adrenaline-tap").setAttribute("aria-pressed",String(peek));$("cycle-tap").setAttribute("aria-label",(peek?"Arresttid "+left+" · vis timere":"HLR-cyklustid "+left+" · vis samlet tid og klokkeslæt"));$("adrenaline-tap").setAttribute("aria-label",(peek?"Klokken "+right+" · vis timere":"Adrenalinpåmindelse "+right+(reminder?" · sidst registreret "+fmt(reminder.elapsed):"")+" · vis samlet tid og klokkeslæt"));$("cycle").textContent=left;$("cycle").classList.toggle("long",left.length>5);$("total").textContent=fmt(t);$("adrenaline").textContent=right;$("adrenaline").classList.toggle("long",right.length>5);document.querySelector(".adrenaline-timer").classList.toggle("due",adrDue);$("adrenaline-progress").style.width=(adr===null?0:reminder.phase/window.watchAlerts.adrenalineInterval*100)+"%";$("progress").style.width=c/120*100+"%";}
var activeChoice=null,choiceMenus={"no-shock":"no-shock-choice","shock-menu":"shock-choice","medicine-menu":"medicine-choice"};
function chooseMenu(id){activeChoice=id;var open=id!==null;Object.keys(choiceMenus).forEach(function(k){$(choiceMenus[k]).hidden=k!==id;$(k).setAttribute("aria-expanded",String(k===id));});$("action-controls").hidden=open;$("finish").disabled=open;$("show-alarms").disabled=open;if(open){$("alarm-settings").hidden=true;$("show-alarms").setAttribute("aria-expanded","false");clearUndo();}}
function reset(){chooseMenu(null);clearUndo();$("finish-confirm").hidden=true;$("alarm-settings").hidden=true;$("show-alarms").setAttribute("aria-expanded","false");}
function start(){expireIfNeeded();if(log&&log.end===null)return;$("setup-status").textContent="";lastAdrCue=null;if(log&&log.end!==null){archived=log;try{localStorage.setItem(archiveKey,JSON.stringify(archived));}catch(e){$("setup-status").textContent="Seneste QR kan ikke bevares lokalt.";return;}}lastTapAction=null;lastTapAt=0;previousAlert=null;signal(["precharge"],true);var bytes=new Uint8Array(6);try{crypto.getRandomValues(bytes);}catch(e){$("setup-status").textContent="Sikker tilfældighed er ikke tilgængelig.";return;}var id=Array.prototype.map.call(bytes,function(b){return ("0"+b.toString(16)).slice(-2);}).join("");log={id:id,start:Math.floor(Date.now()/1000),end:null,events:[]};var saved=save();exportSaveFailed=!saved;reset();show("session");receipt(saved?"":"Kun i hukommelsen · hold siden åben");render();}
function record(a){
 if(expireIfNeeded()||!log||log.end!==null||suspended||document.hidden||$("session").hidden||!Object.prototype.hasOwnProperty.call(labels,a)||!$("finish-confirm").hidden)return false;
 var paused=window.watchAlerts.phase(log.events)!==null;if((paused&&a!=="X")||(!paused&&a==="X")||((a==="R"||a==="X")&&activeChoice!==null))return false;
 var now=Date.now(),t=sec();
 if(lastTapAction===a&&now-lastTapAt>=0&&now-lastTapAt<800)return false;
 if(log.events.length>=maxEvents){receipt("Log fuld · afslut og scan");return false;}
 if(t>86400||(log.events.length&&t<log.events[log.events.length-1][0])){receipt("Urets tid ændret · registrering afvist");return false;}
 glanceUntil=0;var entry=[t,window.watchAlerts.rhythmCode(log.events,t,a)];log.events.push(entry);if(/^[VPNSERX]$/.test(a)||a==="c"||a==="a"){stopSound();}if(a==="R"||a==="X"){previousAlert=null;var adr=window.watchAlerts.anchors(log.events).adr,reminder=window.watchAlerts.adrenalineState(t,adr);lastAdrCue=reminder?reminder.key:null;}lastTapAction=a;lastTapAt=now;
 receipt(save()?"":"Kun i hukommelsen · hold siden åben");offerUndo(entry);render();return true;
}
function buildCodes(item){return window.watchAlerts.buildCodes(item);}
// The web viewer can expose a shorter visual viewport than its CSS layout viewport.
function fitQr(){
 if($("export").hidden)return;
 var view=window.visualViewport,style=$("qr").style;
 var width=Math.min(window.innerWidth,view&&view.width>0?view.width:window.innerWidth);
 var height=Math.min(window.innerHeight,view&&view.height>0?view.height:window.innerHeight);
 if(!(width>0&&height>0))return;
 var round=document.documentElement.classList.contains("round-watch");
 var limit=Math.min(250,round?Math.min(width,height)*0.64:Math.min(width,height)-16);
 // Use whole device pixels per module so dense PPJ exports keep crisp, even cells.
 var density=(window.devicePixelRatio||1)*(view&&view.scale>0?view.scale:1);
 var modulePixels=qrModules?Math.floor(limit*density/qrModules):0;
 if(modulePixels>=2)limit=modulePixels*qrModules/density;
 style.setProperty("--qr-visible-limit",Math.max(1,limit)+"px");
 style.setProperty("--qr-visible-height",Math.floor(height)+"px");
}
function showQrPage(){draw();window.scrollTo(0,0);}
window.addEventListener("resize",fitQr);
window.addEventListener("pageshow",fitQr);
if(window.visualViewport&&window.visualViewport.addEventListener)window.visualViewport.addEventListener("resize",fitQr);
function draw(){var value=codes[page];$("raw").value=value;$("page-info").textContent=exportMode==="ppj"?"Scan i PPJ-testnotat":(page+1)+"/"+codes.length+" · "+exported.events.length+" hændelser";$("pages").hidden=codes.length<=1;$("prev").disabled=page===0;$("next").disabled=page===codes.length-1;$("qr").textContent="";qrModules=0;$("export-error").textContent="";try{var generator=window.qrcode,previousBytes=generator.stringToBytes,q;try{generator.stringToBytes=window.watchAlerts.utf8Bytes;q=generator(0,"M");q.addData(value,"Byte");q.make();}finally{generator.stringToBytes=previousBytes;}$("qr").innerHTML=q.createSvgTag({cellSize:4,margin:16,scalable:true});qrModules=q.getModuleCount()+8;fitQr();if(exportMode==="ppj"&&q.getModuleCount()>65)$("export-error").textContent="Tæt QR · kontrollér at hele teksten er scannet. Brug AmbuAssist ved problemer.";}catch(e){$("export-error").textContent="QR kunne ikke vises. Brug teksten eller vælg AmbuAssist.";} }
function exportLog(item){exported=item||log;if(!exported||exported.end===null)return;$("export-choice-status").textContent=exportSaveFailed?"Kun i hukommelsen · scan før lukning.":"Hvor skal resuméet bruges?";show("export-choice");}
function selectExport(mode){if(!exported||exported.end===null)return;exportMode=mode;codes=mode==="ppj"?[window.watchAlerts.buildPpj(exported)]:buildCodes(exported);page=0;$("export-title").textContent=mode==="ppj"?"PPJ · tekst":"Scan i AmbuAssist";show("export");showQrPage();}
function setup(){if(expireIfNeeded())return;show("setup");var active=log&&log.end===null;$("start").hidden=!!active;$("resume").hidden=!active;$("previous-qr").hidden=!(log&&log.end!==null)&&!archived;$("setup-status").textContent=log&&log.autoEnded?"Sessionens tidsgrænse er nået · Seneste QR":"";}
function stopTicker(){if(ticker!==null)clearInterval(ticker);ticker=null;}
function syncTicker(){stopTicker();if(!suspended&&!document.hidden&&log&&log.end===null)ticker=setInterval(render,250);}
function expireIfNeeded(){var end=window.watchAlerts.expiryEnd(log,Math.floor(Date.now()/1000));if(end===null)return false;log.end=end;log.autoEnded=true;previousAlert=null;lastAdrCue=null;stopSound();stopTicker();reset();var saved=save();setup();if(!saved)$("setup-status").textContent="Kun i hukommelsen · scan Seneste QR før lukning.";return true;}
try{var old=JSON.parse(localStorage.getItem(key)||"null");if(valid(old))log=old;var prev=JSON.parse(localStorage.getItem(archiveKey)||"null");if(valid(prev)&&prev.end!==null)archived=prev;}catch(e){}
setup();
$("start").onclick=start;$("resume").onclick=function(){if(expireIfNeeded()||!log||log.end!==null)return;previousAlert=null;if(window.watchAlerts.phase(log.events)===null)signal(["precharge"],true);reset();show("session");receipt(save()?"":"Kun i hukommelsen · hold siden åben");render();};
$("previous-qr").onclick=function(){exportLog(log&&log.end!==null?log:archived);};
Array.prototype.forEach.call(document.querySelectorAll("[data-action]"),function(b){b.onclick=function(){if(activeChoice===null)record(b.getAttribute("data-action"));};});
Object.keys(choiceMenus).forEach(function(id){$(id).onclick=function(){if(!expireIfNeeded()&&log&&log.end===null&&activeChoice===null&&$("finish-confirm").hidden)chooseMenu(id);};});
[["rhythm-asys","no-shock","S"],["rhythm-pea","no-shock","E"],["shock-vf","shock-menu","V"],["shock-pvt","shock-menu","P"],["medicine-adrenaline","medicine-menu","a"],["medicine-amiodarone","medicine-menu","m"]].forEach(function(option){$(option[0]).onclick=function(){if(activeChoice===option[1]&&record(option[2]))chooseMenu(null);};});
[["rhythm-cancel","no-shock"],["shock-cancel","shock-menu"],["medicine-cancel","medicine-menu"]].forEach(function(option){$(option[0]).onclick=function(){if(activeChoice===option[1])chooseMenu(null);};});
$("rosc").onclick=function(){record("R");};$("re-arrest").onclick=function(){record("X");};
$("export-ambu").onclick=function(){selectExport("ambu");};$("export-ppj").onclick=function(){selectExport("ppj");};$("export-back").onclick=function(){exportLog(exported);};$("export-cancel").onclick=setup;
$("cycle-tap").onclick=glance;$("adrenaline-tap").onclick=glance;
$("undo").onclick=undoRecent;
$("show-alarms").onclick=function(){var next=$("alarm-settings").hidden;$("alarm-settings").hidden=!next;this.setAttribute("aria-expanded",String(next));};
$("finish").onclick=function(){if(expireIfNeeded())return;reset();$("finish-confirm").hidden=false;};$("finish-no").onclick=function(){$("finish-confirm").hidden=true;};$("finish-yes").onclick=function(){if(expireIfNeeded()||!log||log.end!==null)return;var t=sec();if(t>86400||(log.events.length&&t<log.events[log.events.length-1][0])){receipt("Ugyldig sluttid · kontrollér ur");return;}log.end=t;previousAlert=null;stopSound();exportSaveFailed=!save();$("finish-confirm").hidden=true;exportLog();};
$("prev").onclick=function(){if(page>0){page--;showQrPage();}};$("next").onclick=function(){if(page+1<codes.length){page++;showQrPage();}};$("restart").onclick=setup;
function pausePage(){previousAlert=null;glanceUntil=0;clearUndo();stopSound();stopTicker();}
function wakePage(){if(expireIfNeeded())return;if(suspended||document.hidden){pausePage();return;}previousAlert=null;syncTicker();render();}
document.addEventListener("visibilitychange",function(){if(document.hidden)pausePage();else wakePage();});window.addEventListener("pagehide",function(){suspended=true;pausePage();});window.addEventListener("pageshow",function(){suspended=false;wakePage();});window.addEventListener("focus",wakePage);
}());