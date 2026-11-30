using Toybox.Application;
using Toybox.WatchUi;
using Toybox.Graphics;
using Toybox.Timer;
using Toybox.Time;
using Toybox.Attention;
using Toybox.System;
using Toybox.Math;
using Toybox.Lang;

class AmbuWatchApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() {
        var view = new ArrestView();
        return [view, new ArrestInput(view)];
    }
}

// Foreground training prototype. No patient data, network or clinical claims.
class ArrestView extends WatchUi.View {
    var started = null;
    var sid = null;
    var sound = true;
    var haptic = true;
    var flashlight = false;
    var flashColor = null;
    var flashTimer = null;
    var flashActive = false;
    var notice = "";
    var qr = null;
    var qrTimer = null;
    var qrWork = null;
    var qrStage = 0;
    var qrPage = 0;
    var exportMode = false;
    var home = true;
    var focusIndex = 0;
    var clockShownAt = null;
    const CLOCK_VIEW_MS = 4000;
    var lastReceiptAt = null;
    var receiptLabels = ["VF OK", "ADR OK", "pVT OK", "AMIO OK", "Intet stød OK", "Cyklus OK", "ASYS OK", "PEA OK"];
    var lastAction = null;
    var lastActionAt = null;
    var ended = null;
    var events = [];
    var timer = null;
    var controls = false;
    var eventMenu = 0; // 0 main, 1 shock, 2 medicine, 3 no shock
    var screenW = 280;
    var screenH = 280;
    var confirming = false;
    var lastTick = null;
    var lastCycle = 0;
    var lastAdr = null;
    var codes = ["V", "a", "P", "m", "N", "c", "S", "E"];
    function initialize() {
        View.initialize();
        var stored = Application.Storage.getValue("session");
        if (stored instanceof Lang.Dictionary) {
            var saved = stored as Lang.Dictionary;
            started = saved.get("start"); ended = saved.get("end");
            var savedEvents = saved.get("events");
            if (savedEvents instanceof Lang.Array) { events = savedEvents as Lang.Array; }
            sid = saved.get("id");
            if(sid==null && started!=null){sid=newId();}
            if(saved.get("sound")!=null){sound=saved.get("sound");}
            if(saved.get("haptic")!=null){haptic=saved.get("haptic");}
            if(saved.get("flashlight")!=null){flashlight=saved.get("flashlight");}
        }
        // Prefer a low red flash where supported. White is the fallback.
        if((Attention has :setFlashlightMode) && (Attention has :hasFlashlightColor)){
            try{
                if(Attention.hasFlashlightColor(Attention.FLASHLIGHT_COLOR_RED)){flashColor=Attention.FLASHLIGHT_COLOR_RED;}
                else if(Attention.hasFlashlightColor(Attention.FLASHLIGHT_COLOR_WHITE)){flashColor=Attention.FLASHLIGHT_COLOR_WHITE;}
            }catch(e){flashColor=null;}
        }
        if(flashColor==null){flashlight=false;}
    }
    function save() {
        try { Application.Storage.setValue("session", {"start"=>started, "end"=>ended, "events"=>events, "id"=>sid, "sound"=>sound, "haptic"=>haptic, "flashlight"=>flashlight}); }
        catch(e){notice="Ikke gemt lokalt";lastReceiptAt=null;}
    }
    function newId(){
        Math.srand(Time.now().value() ^ System.getTimer());
        return (Math.rand()&0xffffff).format("%06x")+(Math.rand()&0xffffff).format("%06x");
    }
    function base36(n){
        var alphabet="0123456789abcdefghijklmnopqrstuvwxyz";
        if(n==0){return "0";}
        var result="";
        while(n>0){var i=n%36;result=alphabet.substring(i,i+1)+result;n=n/36;}
        return result;
    }
    function pages(){return events.size()==0?1:(events.size()+9)/10;}
    function payload(){
        var version="AAW1";
        for(var i=0;i<events.size();i++){var c=events[i][1];if(c.equals("S")||c.equals("s")||c.equals("E")||c.equals("e")){version="AAW3";break;}if(c.equals("V")||c.equals("P")||c.equals("N")){version="AAW2";}}
        var p=version+":"+sid+":"+base36(started)+":"+base36(ended)+":"+base36(events.size())+":"+base36(qrPage+1)+":"+base36(pages())+":";
        var limit=(qrPage+1)*10;
        for(var i=qrPage*10;i<events.size() && i<limit;i++){
            if(i>qrPage*10){p+=",";}
            p+=base36(events[i][0])+events[i][1];
        }
        return p;
    }
    function stopQr(){
        if(qrTimer!=null){qrTimer.stop();qrTimer=null;}
        qrWork=null;qrStage=0;
    }
    function makeQr(){
        stopQr();
        qr=null;
        notice="";
        try{
            System.println("AmbuAssist: QR encode queued");
            qrStage=1;
            qrTimer=new Timer.Timer();
            qrTimer.start(method(:qrTick),100,true);
        }catch(e){
            stopQr();notice="QR ikke tilgængelig";
            System.println("AmbuAssist QR start: "+e.getErrorMessage());
        }
        WatchUi.requestUpdate();
    }
    function qrTick() as Void {
        if(!exportMode){stopQr();return;}
        try{
            if(qrStage==1){
                qrWork=new AmbuQr();
                qrStage=2;
            }else if(qrStage==2){
                if(!qrWork.begin(payload())){
                    stopQr();notice="QR datafejl";WatchUi.requestUpdate();return;
                }
                qrStage=3;
            }else if(qrStage==3){
                if(qrWork.step()){
                    qrStage=4;
                    System.println("AmbuAssist: QR matrix ready");
                }
            }else if(qrStage==4){
                if(!qrWork.startRender(screenW,screenH)){
                    stopQr();notice="QR skærmfejl";WatchUi.requestUpdate();return;
                }
                qrStage=5;
            }else if(qrStage==5){
                if(qrWork.renderStep()){
                    qr=qrWork;
                    stopQr();
                    System.println("AmbuAssist: QR ready");
                    WatchUi.requestUpdate();
                }
            }
        }catch(e){
            System.println("AmbuAssist QR stage "+qrStage+": "+e.getErrorMessage());
            stopQr();notice="QR fejl";WatchUi.requestUpdate();
        }
    }
    function clockVisible(){
        if(clockShownAt==null){return false;}
        var now=System.getTimer();
        if(now<clockShownAt || now-clockShownAt>=CLOCK_VIEW_MS){clockShownAt=null;return false;}
        return true;
    }
    function localClock(){
        var clock=System.getClockTime();
        return clock.hour.format("%02d")+":"+clock.min.format("%02d");
    }
    function elapsed() {
        if (started == null) { return 0; }
        if (ended != null) { return ended; }
        var t = Time.now().value() - started;
        return t < 0 ? 0 : t;
    }
    function anchors() {
        var c = 0; var a = null;
        for (var i=0; i<events.size(); i++) {
            var e = events[i]; var code = e[1];
            if (code.equals("V") || code.equals("P") || code.equals("N") || code.equals("S") || code.equals("E") || code.equals("c")) { c=e[0]; }
            if (code.equals("a")) { a=e[0]; }
        }
        return [c,a];
    }
    function onShow() {
        lastTick = null;
        if(started!=null && ended==null){notice="Fortsæt for alarmer";}
        timer = new Timer.Timer();
        timer.start(method(:tick), 1000, true);
    }
    function onHide() {
        stopFlash();
        stopQr();qr=null;exportMode=false;home=true;controls=false;confirming=false;eventMenu=0;focusIndex=0;clockShownAt=null;
        if (timer != null) { timer.stop(); timer=null; }
        lastTick=null;
    }
    function stopFlash() as Void {
        if(flashTimer!=null){flashTimer.stop();flashTimer=null;}
        if(flashActive && (Attention has :setFlashlightMode)){
            try{
                var result=Attention.setFlashlightMode(Attention.FLASHLIGHT_MODE_OFF,null);
                if(result==Attention.FLASHLIGHT_RESULT_SUCCESS){flashActive=false;}
                else{notice="Kontrollér lygte";lastReceiptAt=null;System.println("AmbuAssist: flashlight off failed");}
            }catch(e){notice="Kontrollér lygte";lastReceiptAt=null;System.println("AmbuAssist: flashlight off exception");}
        }
    }
    function flashCue(){
        if(!flashlight || flashColor==null || !(Attention has :setFlashlightMode)){return;}
        stopFlash();
        // Single brief low-intensity flash, never a continuous or rapid strobe.
        // Schedule the shutoff before activating the light.
        try{
            flashTimer=new Timer.Timer();
            flashTimer.start(method(:stopFlash),500,false);
            var result=Attention.setFlashlightMode(Attention.FLASHLIGHT_MODE_ON,{:color=>flashColor,:brightness=>Attention.FLASHLIGHT_BRIGHTNESS_LOW});
            if(result==Attention.FLASHLIGHT_RESULT_SUCCESS){flashActive=true;}
            else{stopFlash();notice="Lygte ikke tilgængelig";}
        }catch(e){stopFlash();notice="Lygte ikke tilgængelig";}
    }
    function pulse(count) {
        if (haptic && (Attention has :vibrate)) {
            var p = [];
            for (var i=0; i<count; i++) {
                if(i>0){ p.add(new Attention.VibeProfile(0,100)); }
                p.add(new Attention.VibeProfile(100,180));
            }
            try{Attention.vibrate(p);}catch(e){notice="Vibration ikke tilgængelig";}
        }
        if(sound && (Attention has :ToneProfile) && (Attention has :playTone)){
            try{
                var tones=[];
                for(var i=0;i<count;i++){tones.add(new Attention.ToneProfile(count==4?(i%2==0?1050:1650):(count==3?1550:1150),200));}
                Attention.playTone({:toneProfile=>tones,:repeatCount=>1});
            }catch(e){notice="Lyd ikke tilgængelig";}
        }
        flashCue();
    }
    function tick() as Void {
        if(started!=null && ended==null) {
            var t=elapsed(); var a=anchors(); var c=a[0]; var adr=a[1];
            if(t>=3600){
                stopFlash();clockShownAt=null;ended=3600;confirming=false;controls=false;eventMenu=0;home=true;focusIndex=0;notice="Session udløbet";save();
                WatchUi.requestUpdate();return;
            }
            if(home){lastTick=null;WatchUi.requestUpdate();return;}
            if(lastTick!=null && (t<lastTick || t-lastTick>2)){notice="Timer afbrudt · kontrollér";lastReceiptAt=null;}
            if(t<c || (adr!=null && t<adr)){notice="Urets tid ændret";lastReceiptAt=null;lastTick=null;WatchUi.requestUpdate();return;}
            if(lastTick!=null && t>=lastTick && t-lastTick<=2) {
                var nowCycle=(t-c)%120; var oldCycle=(lastTick-c)%120;
                if(adr!=null && lastAdr==adr && lastTick-adr<240 && t-adr>=240) { clockShownAt=null; pulse(4); }
                else if(c==lastCycle && t>lastTick && nowCycle<oldCycle) { clockShownAt=null; pulse(3); }
                else if(c==lastCycle && oldCycle<105 && nowCycle>=105) { clockShownAt=null; pulse(1); }
            }
            lastTick=t; lastCycle=c; lastAdr=adr;
        }
        if(started!=null && ended==null){WatchUi.requestUpdate();}
    }
    // UI uses the same geometry for drawing and hit testing. No navigation
    // action records an event unless the event button itself is activated.
    function active(){return started!=null && ended==null;}
    function addButton(items,id,label,x,y,w,h,bg,fg){
        items.add([id,label,x,y,w,h,bg,fg]);
    }
    function buttons(){
        var a=[];
        if(exportMode){return a;}
        if(confirming){
            addButton(a,"cancel","Annuller",17,48,66,14,0x303944,Graphics.COLOR_WHITE);
            addButton(a,"finishYes","Afslut",22,65,56,13,0xF4C542,Graphics.COLOR_BLACK);
            return a;
        }
        if(controls){
            addButton(a,"sound","Lyd: "+(sound?"Til":"Fra"),19,26,62,12,0x303944,Graphics.COLOR_WHITE);
            addButton(a,"haptic","Vibration: "+(haptic?"Til":"Fra"),15,40,70,12,0x303944,Graphics.COLOR_WHITE);
            if(flashColor!=null){
                addButton(a,"flash","Lygte: "+(flashlight?"Til":"Fra"),15,54,70,12,0x303944,Graphics.COLOR_WHITE);
                addButton(a,"test","Test alarm",21,68,58,11,0x303944,Graphics.COLOR_WHITE);
                addButton(a,"closeSettings","Tilbage",31,81,38,9,0x181E24,Graphics.COLOR_WHITE);
            }else{
                addButton(a,"test","Test alarm",17,54,66,12,0x303944,Graphics.COLOR_WHITE);
                addButton(a,"closeSettings","Tilbage",25,70,50,12,0x181E24,Graphics.COLOR_WHITE);
            }
            return a;
        }
        if(home || !active()){
            addButton(a,"start",active()?(screenW<240?"Fortsæt":"Fortsæt hjertestop"):(screenW<240?"Start":"Start hjertestop"),15,32,70,19,0xF4C542,Graphics.COLOR_BLACK);
            if(ended!=null){addButton(a,"previous","Seneste QR",17,54,66,13,0x303944,Graphics.COLOR_WHITE);}
            addButton(a,"settings","Alarmer",25,ended!=null?70:56,50,12,0x181E24,Graphics.COLOR_WHITE);
            return a;
        }
        if(eventMenu==1){
            addButton(a,"V","VF",15,45,34,18,0xF4C542,Graphics.COLOR_BLACK);
            addButton(a,"P","pVT",51,45,34,18,0xF4C542,Graphics.COLOR_BLACK);
            addButton(a,"eventBack","Tilbage",22,68,56,13,0x303944,Graphics.COLOR_WHITE);
            return a;
        }
        if(eventMenu==2){
            addButton(a,"a","Adrenalin",13,45,36,18,0x216AC1,Graphics.COLOR_WHITE);
            addButton(a,"m","Amiodaron",51,45,36,18,0x7739AA,Graphics.COLOR_WHITE);
            addButton(a,"eventBack","Tilbage",22,68,56,13,0x303944,Graphics.COLOR_WHITE);
            return a;
        }
        if(eventMenu==3){
            addButton(a,"S","ASYS",15,45,34,18,0x303944,Graphics.COLOR_WHITE);
            addButton(a,"E","PEA",51,45,34,18,0x303944,Graphics.COLOR_WHITE);
            addButton(a,"eventBack","Tilbage",22,68,56,13,0x303944,Graphics.COLOR_WHITE);
            return a;
        }
        addButton(a,"shockMenu","Stød",12,36,37,17,0xF4C542,Graphics.COLOR_BLACK);
        addButton(a,"medicineMenu","Medicin",51,36,37,17,0x216AC1,Graphics.COLOR_WHITE);
        addButton(a,"noShockMenu","Intet stød",12,55,37,15,0x303944,Graphics.COLOR_WHITE);
        addButton(a,"c","Ny cyklus",51,55,37,15,0x303944,Graphics.COLOR_WHITE);
        addButton(a,"undo","Fortryd",20,73,28,12,0x303944,events.size()>0?Graphics.COLOR_WHITE:0xA0A5AA);
        addButton(a,"finish","Afslut",52,73,28,12,0x412326,0xFFE7E7);
        // Append instead of inserting: existing event-button focus indices stay stable.
        addButton(a,"clockView","",17,11,66,23,0x090B0D,Graphics.COLOR_WHITE);
        return a;
    }
    function showQr(){
        if(ended==null){return;}
        exportMode=true;qrPage=0;makeQr();
    }
    function move(delta) {
        if(exportMode){if(qrTimer==null && pages()>1){qrPage=(qrPage+delta+pages())%pages();makeQr();}return;}
        var a=buttons();
        if(a.size()>0){focusIndex=(focusIndex+delta+a.size())%a.size();}
        WatchUi.requestUpdate();
    }
    function choose() {
        if(exportMode){
            if(qrTimer==null){if(qr==null){makeQr();}else if(pages()>1){qrPage=(qrPage+1)%pages();makeQr();}}
            return;
        }
        var a=buttons();
        if(focusIndex>=0 && focusIndex<a.size()){activate(a[focusIndex][0]);}
    }
    function activate(id){
        if(id.equals("start")){
            if(!active()){
                started=Time.now().value();sid=newId();ended=null;events=[];lastAction=null;lastActionAt=null;lastReceiptAt=null;notice="";save();
            }else{notice="Genoptaget · kontrollér";}
            home=false;controls=false;eventMenu=0;focusIndex=0;lastTick=null;clockShownAt=null;
        }else if(id.equals("previous")){showQr();return;}
        else if(id.equals("settings") && home){controls=true;focusIndex=0;}
        else if(id.equals("closeSettings")){controls=false;focusIndex=0;}
        else if(id.equals("sound")){sound=!sound;save();}
        else if(id.equals("haptic")){haptic=!haptic;save();}
        else if(id.equals("flash")){flashlight=!flashlight;if(!flashlight){stopFlash();}save();}
        else if(id.equals("test")){pulse(3);}
        else if(id.equals("clockView") && active() && !home && eventMenu==0 && !confirming && !controls){
            clockShownAt=clockVisible()?null:System.getTimer();
        }
        else if(id.equals("shockMenu") && active() && !home && eventMenu==0){clockShownAt=null;eventMenu=1;focusIndex=2;}
        else if(id.equals("medicineMenu") && active() && !home && eventMenu==0){clockShownAt=null;eventMenu=2;focusIndex=2;}
        else if(id.equals("noShockMenu") && active() && !home && eventMenu==0){clockShownAt=null;eventMenu=3;focusIndex=2;}
        else if(id.equals("eventBack")){closeEventMenu();}
        else if(id.equals("undo") && active() && !home && eventMenu==0){
            if(events.size()>0){events=events.slice(0,events.size()-1);lastAction=null;lastActionAt=null;notice="Fortrudt";lastReceiptAt=elapsed();save();lastTick=null;}
        }else if(id.equals("finish") && active() && !home && eventMenu==0){
            clockShownAt=null;confirming=true;focusIndex=0; // default to cancel
        }else if(id.equals("cancel")){confirming=false;focusIndex=0;}
        else if(id.equals("finishYes") && active() && confirming){
            var finishAt=elapsed();
            if(events.size()>0 && finishAt<events[events.size()-1][0]){notice="Kontrollér tid";confirming=false;focusIndex=0;WatchUi.requestUpdate();return;}
            stopFlash();clockShownAt=null;ended=finishAt>3600?3600:finishAt;confirming=false;controls=false;eventMenu=0;home=true;focusIndex=0;save();
            System.println("AmbuAssist: session finished");
            showQr();return;
        }else if(active() && !home && !controls && !confirming){
            for(var i=0;i<codes.size();i++){
                if(id.equals(codes[i])){
                    var allowed=(eventMenu==1 && (i==0 || i==2)) ||
                        (eventMenu==2 && (i==1 || i==3)) ||
                        (eventMenu==3 && (i==6 || i==7)) ||
                        (eventMenu==0 && i==5);
                    if(allowed){recordEvent(i);if(eventMenu!=0){closeEventMenu();}}
                    break;
                }
            }
        }
        WatchUi.requestUpdate();
    }
    function closeEventMenu(){
        focusIndex=eventMenu==3?2:(eventMenu==2?1:0);
        eventMenu=0;
    }
    function recordEvent(i){
        clockShownAt=null;
        var t=elapsed();var code=codes[i];var a=anchors();
        if(events.size()>=120){notice="Log fuld";lastReceiptAt=null;return;}
        if(t>=3600 || t<a[0] || (a[1]!=null && t<a[1]) || (events.size()>0 && t<events[events.size()-1][0])){notice="Kontrollér tid";lastReceiptAt=null;return;}
        var stamp=System.getTimer();
        if(lastAction!=null && lastAction.equals(code) && lastActionAt!=null && stamp>=lastActionAt && stamp-lastActionAt<800){return;}
        lastAction=code;lastActionAt=stamp;
        if(code.equals("V") || code.equals("P") || code.equals("N") || code.equals("S") || code.equals("E")){
            if((t-a[0])%120<=15){code=code.toLower();}
        }
        events.add([t,code]);lastTick=null;notice=receiptLabels[i];lastReceiptAt=t;save();
    }
    function back() {
        if(exportMode){stopQr();exportMode=false;qr=null;home=true;focusIndex=0;WatchUi.requestUpdate();return true;}
        if(confirming){confirming=false;focusIndex=0;WatchUi.requestUpdate();return true;}
        if(controls){controls=false;focusIndex=0;WatchUi.requestUpdate();return true;}
        if(eventMenu!=0){closeEventMenu();WatchUi.requestUpdate();return true;}
        if(active() && !home){if(clockVisible()){clockShownAt=null;WatchUi.requestUpdate();}return true;}
        return false;
    }
    function tap(x,y) {
        if(exportMode){
            // Touch-first devices may have no UP/DOWN keys. Controls stay
            // outside the QR quiet zone; touching the code itself does nothing.
            if(x>=screenW*22/100 && x<screenW*78/100){
                if(y>=screenH*85/100 && y<screenH*96/100){return back();}
                if(y>=screenH*3/100 && y<screenH*15/100 && qrTimer==null && qr!=null && pages()>1){
                    move(1);return true;
                }
                if(qrTimer==null && qr==null && y>=screenH*48/100 && y<screenH*68/100){makeQr();return true;}
            }
            return false;
        }
        var a=buttons();
        for(var i=0;i<a.size();i++){
            var b=a[i];var bx=screenW*b[2]/100;var by=screenH*b[3]/100;
            var bw=screenW*b[4]/100;var bh=screenH*b[5]/100;
            if(x>=bx && x<bx+bw && y>=by && y<by+bh){
                focusIndex=i;activate(b[0]);return true;
            }
        }
        return false;
    }
    function fmt(t) { return (t/60).format("%02d")+":"+(t%60).format("%02d"); }
    function line(dc,y,font,value,color) {
        dc.setColor(color,Graphics.COLOR_TRANSPARENT);
        dc.drawText(dc.getWidth()/2,y,font,value,Graphics.TEXT_JUSTIFY_CENTER);
    }
    function fittedFont(dc,font,value,maxWidth,maxHeight){
        // Native font metrics differ by screen technology and device.
        while(font>Graphics.FONT_XTINY &&
            (dc.getTextWidthInPixels(value,font)>maxWidth || dc.getFontHeight(font)>maxHeight)){
            if(font==Graphics.FONT_MEDIUM){font=Graphics.FONT_SMALL;}
            else if(font==Graphics.FONT_SMALL){font=Graphics.FONT_TINY;}
            else{font=Graphics.FONT_XTINY;}
        }
        return font;
    }
    function fitText(dc,x,cy,maxWidth,font,value,color){
        font=fittedFont(dc,font,value,maxWidth,dc.getHeight()*12/100);
        dc.setColor(color,Graphics.COLOR_TRANSPARENT);
        dc.drawText(x,cy-dc.getFontHeight(font)/2,font,value,Graphics.TEXT_JUSTIFY_CENTER);
    }
    function qrNav(dc,top,label){
        var w=dc.getWidth();var h=dc.getHeight();
        var y=top?h*3/100:h*85/100;
        var bh=h*10/100;
        // Narrow, centred pills fit both round and rectangular screens.
        dc.setColor(0x303944,0x303944);
        dc.fillRoundedRectangle(w*26/100,y,w*48/100,bh,h*3/100);
        fitText(dc,w/2,y+bh/2,w*44/100,Graphics.FONT_XTINY,label,Graphics.COLOR_WHITE);
    }
    function timerCell(dc,x,label,value,seconds,limit,color,track){
        var w=dc.getWidth();var h=dc.getHeight();
        fitText(dc,x,h*15/100,w*32/100,Graphics.FONT_XTINY,label,color);
        var font=Graphics.FONT_MEDIUM;
        if(dc.getTextWidthInPixels(value,font)>w*34/100){font=Graphics.FONT_SMALL;}
        fitText(dc,x,h*24/100,w*34/100,font,value,color);
        var bw=w*28/100;var bx=x-bw/2;var by=h*31/100;var barH=h*2/100;
        dc.setColor(track,track);dc.fillRoundedRectangle(bx,by,bw,barH,2);
        var filled=seconds>=limit?bw:seconds*bw/limit;
        if(filled>0){dc.setColor(color,color);dc.fillRectangle(bx,by,filled,barH);}
    }
    function drawButton(dc,b,focused){
        var w=dc.getWidth();var h=dc.getHeight();
        var x=w*b[2]/100;var y=h*b[3]/100;var bw=w*b[4]/100;var bh=h*b[5]/100;
        var radius=h*3/100;
        if(!b[0].equals("clockView")){dc.setColor(b[6],b[6]);dc.fillRoundedRectangle(x,y,bw,bh,radius);}
        if(focused){
            // Bright, three-pixel focus ring; retain original label contrast.
            dc.setColor(0x38D66B,Graphics.COLOR_TRANSPARENT);
            dc.drawRoundedRectangle(x,y,bw,bh,radius);
            dc.drawRoundedRectangle(x+1,y+1,bw-2,bh-2,radius-1);
            dc.drawRoundedRectangle(x+2,y+2,bw-4,bh-4,radius-2);
        }
        if(!b[0].equals("clockView")){
            var font=fittedFont(dc,Graphics.FONT_SMALL,b[1],bw-8,bh-6);
            fitText(dc,x+bw/2,y+bh/2,bw-8,font,b[1],b[7]);
        }
    }
    function onUpdate(dc) {
        var h=dc.getHeight();screenH=h;screenW=dc.getWidth();
        dc.setColor(Graphics.COLOR_WHITE,0x090B0D); dc.clear();
        if(exportMode){
            if(qr!=null){
                try{
                    qr.draw(dc);
                    var pageLabel=(qrPage+1).format("%d")+"/"+pages().format("%d");
                    if(pages()>1){qrNav(dc,true,pageLabel+" Næste");}
                    else{fitText(dc,screenW/2,h*9/100,screenW*46/100,Graphics.FONT_XTINY,pageLabel,Graphics.COLOR_WHITE);}
                }
                catch(e){System.println("AmbuAssist QR draw: "+e.getErrorMessage());qr=null;line(dc,h*40/100,Graphics.FONT_SMALL,"QR fejl",Graphics.COLOR_WHITE);}
            }
            else if(qrTimer!=null){line(dc,h*40/100,Graphics.FONT_MEDIUM,"Danner QR…",0xF4C542);fitText(dc,screenW/2,h*57/100,screenW*70/100,Graphics.FONT_XTINY,"Vent…",Graphics.COLOR_WHITE);}
            else{line(dc,h*40/100,Graphics.FONT_SMALL,notice.length()>0?notice:"QR ikke tilgængelig",Graphics.COLOR_WHITE);fitText(dc,screenW/2,h*57/100,screenW*70/100,Graphics.FONT_XTINY,"Prøv igen",Graphics.COLOR_WHITE);}
            qrNav(dc,false,"Tilbage");
            return;
        }
        var w=dc.getWidth();
        if(controls && !confirming){
            fitText(dc,w/2,h*13/100,w*62/100,Graphics.FONT_SMALL,"Alarmer",0xF4C542);
            if(active() && !home){fitText(dc,w/2,h*21/100,w*66/100,Graphics.FONT_XTINY,"Total "+fmt(elapsed()),Graphics.COLOR_WHITE);}
        }else if(confirming){
            line(dc,h*15/100,Graphics.FONT_SMALL,"Afslut session?",0xF4C542);
            line(dc,h*29/100,Graphics.FONT_XTINY,"Total "+fmt(elapsed()),Graphics.COLOR_WHITE);
            line(dc,h*36/100,Graphics.FONT_XTINY,events.size().format("%d")+" hændelser",0xBEC6CE);
        }else if(home || !active()){
            line(dc,h*12/100,Graphics.FONT_XTINY,"AmbuAssist",0xF4C542);
            line(dc,h*20/100,Graphics.FONT_MEDIUM,"Hjertestop",Graphics.COLOR_WHITE);
            if(active()){fitText(dc,w/2,h*75/100,w*67/100,Graphics.FONT_XTINY,"Fortsæt for alarmer",0xFFBD4C);}
            else if(ended!=null){line(dc,h*83/100,Graphics.FONT_XTINY,"Senest "+fmt(ended),0xBEC6CE);}
        }else{
            var t=elapsed();var a=anchors();var c=t<a[0]?0:(t-a[0])%120;
            var adr=a[1]==null || t<a[1]?null:t-a[1];
            fitText(dc,w/2,h*9/100,w*60/100,Graphics.FONT_XTINY,"Total "+fmt(t),0xBEC6CE);
            if(eventMenu==0 && clockVisible()){
                fitText(dc,w*32/100,h*15/100,w*32/100,Graphics.FONT_XTINY,"Total tid",0xBEC6CE);
                fitText(dc,w*68/100,h*15/100,w*32/100,Graphics.FONT_XTINY,"Klokken",0xBEC6CE);
                var timeFont=Graphics.FONT_MEDIUM;
                var totalText=fmt(t);var clockText=localClock();
                if(dc.getTextWidthInPixels(totalText,timeFont)>w*31/100 || dc.getTextWidthInPixels(clockText,timeFont)>w*31/100){timeFont=Graphics.FONT_SMALL;}
                fitText(dc,w*32/100,h*24/100,w*32/100,timeFont,totalText,Graphics.COLOR_WHITE);
                fitText(dc,w*68/100,h*24/100,w*32/100,timeFont,clockText,Graphics.COLOR_WHITE);
            }else{
            timerCell(dc,w*32/100,c>=105?"HLR · KLAR":"HLR",fmt(c),c,120,c>=105?0xFFBD4C:0xF4C542,0x403821);
            timerCell(dc,w*68/100,adr!=null && adr>=240?"ADR · TID":"ADR",adr==null?"--:--":fmt(adr),adr==null?0:adr,240,0x60A9FF,0x233747);
            }
            if(eventMenu!=0){fitText(dc,w/2,h*39/100,w*75/100,Graphics.FONT_XTINY,eventMenu==2?"Vælg medicin":"Vælg rytme",Graphics.COLOR_WHITE);}
            if(notice.length()>0 && (lastReceiptAt==null || t-lastReceiptAt<=4)){
                // Keep elapsed time visible while showing a short receipt or warning.
                var receiptColor=lastReceiptAt==null || notice.equals("Ikke gemt lokalt")?0xFFBD4C:0x98E3AE;
                if(lastReceiptAt==null || notice.equals("Ikke gemt lokalt")){
                    // Persistent faults are distinct from normal event acknowledgements.
                    dc.setColor(0x090B0D,0x090B0D);dc.fillRectangle(w*20/100,h*4/100,w*60/100,h*10/100);
                    var shortNotice=notice.equals("Ikke gemt lokalt")?"Ikke gemt":(notice.equals("Log fuld")?"Log fuld":(notice.equals("Kontrollér lygte")?"Tjek lygte":"Kontrollér"));
                    fitText(dc,w/2,h*9/100,w*60/100,Graphics.FONT_XTINY,fmt(t)+" · "+shortNotice,receiptColor);
                }else{
                    dc.setColor(0x090B0D,0x090B0D);dc.fillRectangle(w*20/100,h*4/100,w*60/100,h*10/100);
                    fitText(dc,w/2,h*9/100,w*60/100,Graphics.FONT_XTINY,fmt(t)+" · "+notice,receiptColor);
                }
            }
        }
        var aButtons=buttons();
        for(var i=0;i<aButtons.size();i++){drawButton(dc,aButtons[i],i==focusIndex);}

    }
}
class ArrestInput extends WatchUi.InputDelegate {
    var view;
    function initialize(v) { InputDelegate.initialize(); view=v; }
    function onTap(evt as WatchUi.ClickEvent) as Lang.Boolean {
        var xy=evt.getCoordinates();
        return view.tap(xy[0],xy[1]);
    }
    function onKey(evt) {
        var k=evt.getKey();
        if(k==WatchUi.KEY_UP){view.move(-1);return true;}
        if(k==WatchUi.KEY_DOWN){view.move(1);return true;}
        if(k==WatchUi.KEY_ENTER){view.choose();return true;}
        if(k==WatchUi.KEY_ESC){return view.back();}
        return false;
    }
}
