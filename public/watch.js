/* Standalone, no framework or watch app. Simulation only. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var labels = { adrenaline:"Adrenalin givet", amiodarone:"Amiodaron givet", shock_vf:"Stød afgivet · VF", shock_pvt:"Stød afgivet · pVT", no_shock:"Stød ikke afgivet" };
  var snapshot = null, mode = "", code = "", fresh = false, updated = 0, pending = null, selected = null, epoch = 0, pollTimer = null, busy = false;
  var actions = Array.prototype.slice.call(document.querySelectorAll("[data-action]"));
  function time(s) { s = Math.max(0, Math.floor(s)); var m = Math.floor(s / 60), r = s % 60; return (m < 10 ? "0" : "") + m + ":" + (r < 10 ? "0" : "") + r; }
  function available() { return mode === "demo" || (mode === "paired" && fresh && Date.now() - updated < 10000); }
  function render() {
    if (!snapshot || !mode) return;
    var now = Date.now(), elapsed = Math.max(0, (now - snapshot.cycleAnchor) / 1000) % snapshot.cycleDuration;
    $("cycle").textContent = time(elapsed); $("total").textContent = time((now - snapshot.startedAt)/1000);
    $("adrenaline").textContent = snapshot.adrenalineAnchor === null ? "–" : time((now - snapshot.adrenalineAnchor)/1000);
    $("progress").style.width = (elapsed / snapshot.cycleDuration * 100) + "%";
    var live = available();
    $("session").classList.toggle("stale", !live);
    $("status").textContent = mode === "demo" ? "Lokal demo · ikke synkroniseret" : live ? "Forbundet" : "Ingen sikker forbindelse";
    $("status").className = "status " + (live ? "good" : "bad");
    actions.forEach(function(b){ b.disabled = !live || !!pending || busy; });
    $("shock").disabled = !live || !!pending || busy;
    $("confirm-yes").disabled = !live || !!pending || busy;
    $("retry").hidden = !pending; $("retry").disabled = busy;
    $("exit").disabled = !!pending || busy;
  }
  function receipt(text) { $("receipt").textContent = text; }
  function resetSelection() { selected = null; $("confirm").hidden = true; $("shock-options").hidden = true; $("actions").hidden = false; }
  function choose(action) {
    if (!available() || pending || busy || !labels[action]) return;
    selected = action; $("actions").hidden = true; $("shock-options").hidden = true;
    $("confirm-label").textContent = labels[action] + "?"; $("confirm").hidden = false;
  }
  function show() { $("setup").hidden = true; $("session").hidden = false; resetSelection(); render(); }
  function request(body) {
    // XHR is intentional: older watch web views may lack fetch/AbortController.
    return new Promise(function(resolve,reject){
      var xhr = new XMLHttpRequest(); xhr.open("POST","/api/watch-session",true); xhr.timeout=8000;
      xhr.setRequestHeader("Content-Type","application/json");
      xhr.onload=function(){ if(xhr.status!==200){reject(new Error("HTTP "+xhr.status));return;} try{resolve(JSON.parse(xhr.responseText));}catch(e){reject(e);} };
      xhr.onerror=xhr.ontimeout=function(){reject(new Error("Ingen forbindelse"));};
      xhr.send(JSON.stringify(body));
    });
  }
  function valid(s) { return s && typeof s.startedAt==="number" && typeof s.cycleAnchor==="number" && s.cycleDuration>0 && s.cycleDuration<=600 && (s.adrenalineAnchor===null || typeof s.adrenalineAnchor==="number"); }
  function accept(data) {
    if (!valid(data.snapshot) || !Array.isArray(data.commands)) throw new Error("Ugyldigt svar");
    snapshot=data.snapshot; fresh=data.fresh===true; updated=Date.now();
    if(pending){
      var r=data.commands.filter(function(c){return c.id===pending.id;})[0];
      if(r && r.status==="saved"){ receipt("Gemt på telefon · "+labels[pending.action]); pending=null; }
      else if(r && r.status==="rejected"){ receipt("Afvist · kontrollér telefon"); pending=null; }
      else receipt(r ? "Afventer telefon…" : "Ikke bekræftet · prøv igen");
    }
    render();
  }
  function schedule(e) { clearTimeout(pollTimer); if(mode==="paired" && e===epoch) pollTimer=setTimeout(function(){poll(e);},2000); }
  function poll(e) {
    if(e!==epoch || mode!=="paired") return;
    if(busy){schedule(e);return;}
    busy=true;
    request({op:"watch",code:code}).then(function(data){if(e===epoch)accept(data);},function(){if(e===epoch){fresh=false;if(pending)receipt("Ikke bekræftet · kontrollér telefon");}}).catch(function(){if(e===epoch)fresh=false;}).then(function(){if(e===epoch){busy=false;render();schedule(e);}});
  }
  function uuid() {
    var bytes=new Uint8Array(16); window.crypto.getRandomValues(bytes); bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
    var h=Array.prototype.map.call(bytes,function(b){return ("0"+b.toString(16)).slice(-2);}).join("");
    return h.slice(0,8)+"-"+h.slice(8,12)+"-"+h.slice(12,16)+"-"+h.slice(16,20)+"-"+h.slice(20);
  }
  function send() {
    if(!pending || busy || mode!=="paired")return;
    var e=epoch; busy=true; receipt("Sender…");render();
    request({op:"record",code:code,command:pending}).then(function(data){if(e===epoch)accept(data);},function(){if(e===epoch){fresh=false;receipt("Ikke bekræftet · kontrollér telefon");}}).catch(function(){if(e===epoch){fresh=false;receipt("Ikke bekræftet");}}).then(function(){if(e===epoch){busy=false;render();schedule(e);}});
  }
  function connect(raw){
    if(busy || mode)return;
    var candidate=raw.toLowerCase().replace(/\s/g,"");
    if(!/^[0-9a-f]{20}$/.test(candidate)){ $("setup-status").textContent="Kontrollér koden.";return; }
    var e=++epoch;busy=true;$("setup-status").textContent="Forbinder…";
    request({op:"watch",code:candidate}).then(function(data){if(e!==epoch)return;if(!data.fresh)throw new Error("stale");accept(data);code=candidate;mode="paired";show();schedule(e);}).catch(function(){if(e===epoch)$("setup-status").textContent="Ingen forbindelse. Åbn simulationen på telefonen.";}).then(function(){if(e===epoch){busy=false;render();}});
  }
  $("demo").onclick=function(){ if(busy)return;epoch++;var now=Date.now();mode="demo";snapshot={startedAt:now,cycleAnchor:now,cycleDuration:120,adrenalineAnchor:null};receipt("");show(); };
  $("pair").onsubmit=function(e){e.preventDefault();connect($("code").value);};
  $("shock").onclick=function(){if(available()&&!pending&&!busy){$("actions").hidden=true;$("shock-options").hidden=false;}};
  $("cancel-shock").onclick=resetSelection;$("confirm-no").onclick=resetSelection;
  actions.forEach(function(b){b.onclick=function(){choose(b.getAttribute("data-action"));};});
  $("confirm-yes").onclick=function(){
    if(!selected||!available()||pending||busy)return;
    var action=selected;resetSelection();
    if(mode==="demo"){if(action==="adrenaline")snapshot.adrenalineAnchor=Date.now();receipt("Demo · "+labels[action]);render();return;}
    try{pending={id:uuid(),action:action,occurredAt:Date.now()};send();}catch(e){receipt("Kan ikke registrere sikkert på denne enhed");}
  };
  $("retry").onclick=send;
  $("exit").onclick=function(){if(pending||busy)return;epoch++;clearTimeout(pollTimer);mode="";code="";snapshot=null;fresh=false;$("session").hidden=true;$("setup").hidden=false;$("code").value="";$("setup-status").textContent="";receipt("");};
  document.addEventListener("visibilitychange",function(){ if(!document.hidden && mode==="paired"){fresh=false;render();poll(epoch);} });
  setInterval(render,250);
  var match=location.hash.match(/^#([0-9a-f]{20})$/i);
  if(match){$("code").value=match[1];try{history.replaceState(null,"",location.pathname);}catch(e){}connect(match[1]);}
}());
