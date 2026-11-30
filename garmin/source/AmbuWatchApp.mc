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
    var completedChoice = 0;
    var lastAction = null;
    var lastActionAt = null;
    var ended = null;
    var events = [];
    var timer = null;
    var selected = 0;
    var controls = false;
    var controlIndex = 0;
    var screenW = 280;
    var screenH = 280;
    var confirming = false;
    var lastTick = null;
    var lastCycle = 0;
    var lastAdr = null;
    var labels = ["Stød VF", "Adrenalin", "Stød pVT", "Amiodaron", "Intet stød", "Ny cyklus"];
    var controlLabels = ["Fortryd", "Afslut", "Lyd", "Vibration", "Test alarm"];
    var codes = ["V", "a", "P", "m", "N", "c"];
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
        if(flashColor!=null){controlLabels.add("Lygte");}
        else{flashlight=false;}
    }
    function save() {
        try { Application.Storage.setValue("session", {"start"=>started, "end"=>ended, "events"=>events, "id"=>sid, "sound"=>sound, "haptic"=>haptic, "flashlight"=>flashlight}); }
        catch(e){notice="Ikke gemt lokalt";}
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
        for(var i=0;i<events.size();i++){var c=events[i][1];if(c.equals("V")||c.equals("P")||c.equals("N")){version="AAW2";}}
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
            if (code.equals("V") || code.equals("P") || code.equals("N") || code.equals("c")) { c=e[0]; }
            if (code.equals("a")) { a=e[0]; }
        }
        return [c,a];
    }
    function onShow() {
        lastTick = null;
        if(started!=null && ended==null){notice="Genoptaget · kontrollér";}
        timer = new Timer.Timer();
        timer.start(method(:tick), 1000, true);
    }
    function onHide() {
        stopFlash();
        stopQr();qr=null;exportMode=false;
        if (timer != null) { timer.stop(); timer=null; }
        lastTick=null;
    }
    function stopFlash() as Void {
        if(flashTimer!=null){flashTimer.stop();flashTimer=null;}
        if(flashActive && (Attention has :setFlashlightMode)){
            try{
                var result=Attention.setFlashlightMode(Attention.FLASHLIGHT_MODE_OFF,null);
                if(result==Attention.FLASHLIGHT_RESULT_SUCCESS){flashActive=false;}
                else{notice="Kontrollér lygte";System.println("AmbuAssist: flashlight off failed");}
            }catch(e){notice="Kontrollér lygte";System.println("AmbuAssist: flashlight off exception");}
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
                stopFlash();ended=3600;confirming=false;controls=false;completedChoice=0;notice="Session udløbet";save();
                WatchUi.requestUpdate();return;
            }
            if(lastTick!=null && (t<lastTick || t-lastTick>2)){notice="Timer afbrudt · kontrollér";}
            if(t<c || (adr!=null && t<adr)){notice="Urets tid ændret";lastTick=null;WatchUi.requestUpdate();return;}
            if(lastTick!=null && t>=lastTick && t-lastTick<=2) {
                var nowCycle=(t-c)%120; var oldCycle=(lastTick-c)%120;
                if(adr!=null && lastAdr==adr && lastTick-adr<240 && t-adr>=240) { pulse(4); }
                else if(c==lastCycle && t>lastTick && nowCycle<oldCycle) { pulse(3); }
                else if(c==lastCycle && oldCycle<105 && nowCycle>=105) { pulse(1); }
            }
            lastTick=t; lastCycle=c; lastAdr=adr;
        }
        if(started!=null && ended==null){WatchUi.requestUpdate();}
    }
    function move(delta) {
        if(exportMode){if(qrTimer==null && pages()>1){qrPage=(qrPage+delta+pages())%pages();makeQr();}return;}
        if(ended!=null){completedChoice=1-completedChoice;WatchUi.requestUpdate();return;}
        if(started==null || confirming) { return; }
        if(controls){controlIndex=(controlIndex+delta+controlLabels.size())%controlLabels.size();}
        else{selected=(selected+delta+labels.size())%labels.size();}
        WatchUi.requestUpdate();
    }
    function choose() {
        if(exportMode){if(qrTimer==null){if(qr==null){makeQr();}else if(pages()>1){qrPage=(qrPage+1)%pages();makeQr();}}return;}
        if(ended!=null && completedChoice==0){exportMode=true;qrPage=0;makeQr();return;}
        if(started==null || ended!=null) {
            started=Time.now().value();sid=newId(); ended=null; events=[]; selected=0;controls=false; lastTick=null;lastAction=null;lastActionAt=null;notice="";save();
        } else if(confirming) {
            var finishAt=elapsed();
            if(events.size()>0 && finishAt<events[events.size()-1][0]){notice="Kontrollér tid";confirming=false;WatchUi.requestUpdate();return;}
            stopFlash();ended=finishAt>3600?3600:finishAt; confirming=false;controls=false;completedChoice=0; save();
            System.println("AmbuAssist: session finished");
        } else if(controls) {
            if(controlIndex==0){
                if(events.size()>0){events=events.slice(0,events.size()-1);lastAction=null;lastActionAt=null;notice="Fortrudt";save();}
                lastTick=null;controls=false;
            }else if(controlIndex==1){confirming=true;}
            else if(controlIndex==2){sound=!sound;notice=sound?"Lyd til":"Lyd fra";save();}
            else if(controlIndex==3){haptic=!haptic;notice=haptic?"Vibration til":"Vibration fra";save();}
            else if(controlIndex==4){pulse(3);}
            else if(controlIndex==5 && flashColor!=null){flashlight=!flashlight;if(!flashlight){stopFlash();}notice=flashlight?"Lygte til":"Lygte fra";save();}
        } else {
            var t=elapsed(); var code=codes[selected]; var a=anchors();
            if(events.size()>=120){notice="Log fuld";WatchUi.requestUpdate();return;}
            if(t>=3600 || (events.size()>0 && t<events[events.size()-1][0])){notice="Kontrollér tid";WatchUi.requestUpdate();return;}
            var stamp=System.getTimer();
            if(lastAction!=null && lastAction.equals(code) && lastActionAt!=null && stamp>=lastActionAt && stamp-lastActionAt<800){return;}
            lastAction=code;lastActionAt=stamp;
            if(code.equals("V") || code.equals("P") || code.equals("N")) {
                if((t-a[0])%120<=15) { code=code.toLower(); }
            }
            events.add([t,code]); lastTick=null;notice="Registreret"; save();
        }
        WatchUi.requestUpdate();
    }
    function back() {
        if(exportMode){stopQr();exportMode=false;qr=null;WatchUi.requestUpdate();return true;}
        if(confirming) { confirming=false; WatchUi.requestUpdate(); return true; }
        // Consume BACK during an active session so an accidental press cannot
        // close the foreground timer. Ending remains an explicit menu action.
        if(started!=null && ended==null){
            controls=!controls;controlIndex=0;
            WatchUi.requestUpdate();
            return true;
        }
        return false;
    }
    function tap(x,y) {
        if(started==null || ended!=null || confirming || exportMode || controls){return false;}
        var left=screenW*16/100;var right=screenW*84/100;
        var top=screenH*35/100;var rowH=screenH*14/100;
        if(x>=left && x<right && y>=top && y<top+3*rowH){
            var row=(y-top)/rowH;var column=x<screenW/2?0:1;
            selected=row*2+column;choose();return true;
        }
        return false;
    }
    function fmt(t) { return (t/60).format("%02d")+":"+(t%60).format("%02d"); }
    function line(dc,y,font,value,color) {
        dc.setColor(color,Graphics.COLOR_TRANSPARENT);
        dc.drawText(dc.getWidth()/2,y,font,value,Graphics.TEXT_JUSTIFY_CENTER);
    }
    function onUpdate(dc) {
        var h=dc.getHeight();screenH=h;screenW=dc.getWidth();
        dc.setColor(Graphics.COLOR_WHITE,Graphics.COLOR_BLACK); dc.clear();
        if(exportMode){
            if(qr!=null){
                try{qr.draw(dc);line(dc,h*6/100,Graphics.FONT_XTINY,(qrPage+1).format("%d")+"/"+pages().format("%d"),Graphics.COLOR_WHITE);}
                catch(e){System.println("AmbuAssist QR draw: "+e.getErrorMessage());qr=null;line(dc,h*40/100,Graphics.FONT_SMALL,"QR fejl",Graphics.COLOR_WHITE);}
            }
            else if(qrTimer!=null){line(dc,h*40/100,Graphics.FONT_MEDIUM,"Danner QR…",0xF4C542);line(dc,h*55/100,Graphics.FONT_XTINY,"BACK: annuller",Graphics.COLOR_WHITE);}
            else{line(dc,h*40/100,Graphics.FONT_SMALL,notice.length()>0?notice:"QR ikke tilgængelig",Graphics.COLOR_WHITE);line(dc,h*55/100,Graphics.FONT_XTINY,"START: prøv igen",Graphics.COLOR_WHITE);}
            return;
        }
        if(started==null || ended!=null){line(dc,h*11/100,Graphics.FONT_XTINY,"AmbuAssist · Øvelse",0xF4C542);}
        if(started==null || ended!=null) {
            line(dc,h*35/100,Graphics.FONT_MEDIUM,ended==null?"Hjertestop":"Afsluttet",Graphics.COLOR_WHITE);
            if(ended!=null){line(dc,h*49/100,Graphics.FONT_SMALL,fmt(ended)+" / "+events.size().format("%d")+" hænd.",Graphics.COLOR_WHITE);}
            line(dc,h*64/100,Graphics.FONT_SMALL,ended==null?"START: ny session":(completedChoice==0?"START: vis QR":"START: ny session"),0xF4C542);
            if(ended!=null){line(dc,h*76/100,Graphics.FONT_XTINY,"UP/DOWN: skift",Graphics.COLOR_WHITE);if(notice.length()>0){line(dc,h*83/100,Graphics.FONT_XTINY,notice,Graphics.COLOR_WHITE);}}
            return;
        }
        var t=elapsed(); var a=anchors(); var c=t<a[0]?0:(t-a[0])%120;
        var w=dc.getWidth();
        line(dc,h*7/100,Graphics.FONT_XTINY,"Øvelse · "+fmt(t),Graphics.COLOR_WHITE);
        dc.setColor(0xF4C542,Graphics.COLOR_TRANSPARENT);
        dc.drawText(w*32/100,h*16/100,Graphics.FONT_XTINY,"HLR",Graphics.TEXT_JUSTIFY_CENTER);
        dc.setColor(0x60A9FF,Graphics.COLOR_TRANSPARENT);
        dc.drawText(w*68/100,h*16/100,Graphics.FONT_XTINY,"ADR",Graphics.TEXT_JUSTIFY_CENTER);
        dc.setColor(c>=105?0xFF9B50:0xF4C542,Graphics.COLOR_TRANSPARENT);
        dc.drawText(w*32/100,h*22/100,Graphics.FONT_MEDIUM,fmt(c),Graphics.TEXT_JUSTIFY_CENTER);
        dc.setColor(0x60A9FF,Graphics.COLOR_TRANSPARENT);
        dc.drawText(w*68/100,h*22/100,Graphics.FONT_MEDIUM,a[1]==null || t<a[1]?"--:--":fmt(t-a[1]),Graphics.TEXT_JUSTIFY_CENTER);
        if(confirming){
            line(dc,h*47/100,Graphics.FONT_MEDIUM,"Afslut session?",0xFF9B50);
            line(dc,h*65/100,Graphics.FONT_XTINY,"START ja / BACK nej",Graphics.COLOR_WHITE);
        }else if(controls){
            line(dc,h*39/100,Graphics.FONT_XTINY,"MENU",Graphics.COLOR_WHITE);
            var item=controlLabels[controlIndex]+(controlIndex==2?(sound?" til":" fra"):(controlIndex==3?(haptic?" til":" fra"):(controlIndex==5?(flashlight?" til":" fra"):"")));
            line(dc,h*50/100,Graphics.FONT_MEDIUM,item,0xF4C542);
            line(dc,h*65/100,Graphics.FONT_XTINY,"UP/DOWN · START",Graphics.COLOR_WHITE);
            line(dc,h*74/100,Graphics.FONT_XTINY,"BACK: tilbage",Graphics.COLOR_WHITE);
        }else{
            var left=w*16/100;var right=w*84/100;
            var cellW=(right-left)/2;var cellH=h*14/100;
            for(var i=0;i<6;i++){
                var bx=left+(i%2)*cellW;var by=h*35/100+(i/2)*cellH;
                var color=(i==0||i==2)?0xF4C542:(i==1?0x216AC1:(i==3?0x7739AA:0x303944));
                dc.setColor(color,color);dc.fillRectangle(bx+2,by+2,cellW-4,cellH-4);
                if(i==selected){dc.setColor(Graphics.COLOR_WHITE,Graphics.COLOR_TRANSPARENT);dc.drawRectangle(bx,by,cellW,cellH);}
                dc.setColor((i==0||i==2)?Graphics.COLOR_BLACK:Graphics.COLOR_WHITE,Graphics.COLOR_TRANSPARENT);
                dc.drawText(bx+cellW/2,by+(cellH-dc.getFontHeight(Graphics.FONT_XTINY))/2,Graphics.FONT_XTINY,labels[i],Graphics.TEXT_JUSTIFY_CENTER);
            }
            line(dc,h*79/100,Graphics.FONT_XTINY,"BACK: menu",Graphics.COLOR_WHITE);
        }
        if(notice.length()>0){line(dc,h*86/100,Graphics.FONT_XTINY,notice,Graphics.COLOR_WHITE);}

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
