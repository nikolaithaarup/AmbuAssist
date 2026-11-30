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
    var notice = "";
    var qr = null;
    var qrPage = 0;
    var exportMode = false;
    var completedChoice = 0;
    var lastAction = null;
    var lastActionAt = null;
    var ended = null;
    var events = [];
    var timer = null;
    var selected = 0;
    var confirming = false;
    var lastTick = null;
    var lastCycle = 0;
    var lastAdr = null;
    var labels = ["Stød VF", "Adrenalin", "Stød pVT", "Amiodaron", "Intet stød", "Ny cyklus", "Fortryd", "Afslut", "Lyd", "Vibration", "Test alarm"];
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
        }
    }
    function save() {
        try { Application.Storage.setValue("session", {"start"=>started, "end"=>ended, "events"=>events, "id"=>sid, "sound"=>sound, "haptic"=>haptic}); }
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
    function makeQr(){
        qr=null;
        try{var candidate=new AmbuQr();if(candidate.encode(payload())){qr=candidate;}}
        catch(e){notice="QR ikke tilgængelig";}
        WatchUi.requestUpdate();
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
        if (timer != null) { timer.stop(); timer=null; }
        lastTick=null;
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
    }
    function tick() as Void {
        if(started!=null && ended==null) {
            var t=elapsed(); var a=anchors(); var c=a[0]; var adr=a[1];
            if(t>=3600){
                ended=3600;confirming=false;completedChoice=0;notice="Session udløbet";save();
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
        WatchUi.requestUpdate();
    }
    function move(delta) {
        if(exportMode){qrPage=(qrPage+delta+pages())%pages();makeQr();return;}
        if(ended!=null){completedChoice=1-completedChoice;WatchUi.requestUpdate();return;}
        if(started==null || confirming) { return; }
        selected=(selected+delta+labels.size())%labels.size();
        WatchUi.requestUpdate();
    }
    function choose() {
        if(exportMode){qrPage=(qrPage+1)%pages();makeQr();return;}
        if(ended!=null && completedChoice==0){exportMode=true;qrPage=0;makeQr();return;}
        if(started==null || ended!=null) {
            started=Time.now().value();sid=newId(); ended=null; events=[]; selected=0; lastTick=null;lastAction=null;lastActionAt=null;notice="";save();
        } else if(confirming) {
            var finishAt=elapsed();
            if(events.size()>0 && finishAt<events[events.size()-1][0]){notice="Kontrollér tid";confirming=false;WatchUi.requestUpdate();return;}
            ended=finishAt>3600?3600:finishAt; confirming=false;completedChoice=0; save();
        } else if(selected==7) {
            confirming=true;
        } else if(selected==8) {
            sound=!sound;notice=sound?"Lyd til":"Lyd fra";save();
        } else if(selected==9) {
            haptic=!haptic;notice=haptic?"Vibration til":"Vibration fra";save();
        } else if(selected==10) {
            pulse(3);
        } else if(selected==6) {
            if(events.size()>0) { events=events.slice(0,events.size()-1);lastAction=null;lastActionAt=null;notice="Fortrudt";save(); }
            lastTick=null;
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
        if(exportMode){exportMode=false;qr=null;WatchUi.requestUpdate();return true;}
        if(confirming) { confirming=false; WatchUi.requestUpdate(); return true; }
        // Consume BACK during an active session so an accidental press cannot
        // close the foreground timer. Ending remains an explicit menu action.
        if(started!=null && ended==null){
            notice="Afslut via menu";
            WatchUi.requestUpdate();
            return true;
        }
        return false;
    }
    function fmt(t) { return (t/60).format("%02d")+":"+(t%60).format("%02d"); }
    function line(dc,y,font,value,color) {
        dc.setColor(color,Graphics.COLOR_TRANSPARENT);
        dc.drawText(dc.getWidth()/2,y,font,value,Graphics.TEXT_JUSTIFY_CENTER);
    }
    function onUpdate(dc) {
        var h=dc.getHeight();
        dc.setColor(Graphics.COLOR_WHITE,Graphics.COLOR_BLACK); dc.clear();
        if(exportMode){
            if(qr!=null){qr.draw(dc);line(dc,h*6/100,Graphics.FONT_XTINY,(qrPage+1).format("%d")+"/"+pages().format("%d"),Graphics.COLOR_WHITE);}
            else{line(dc,h*40/100,Graphics.FONT_SMALL,"QR ikke tilgængelig",Graphics.COLOR_WHITE);}
            return;
        }
        line(dc,h*11/100,Graphics.FONT_XTINY,"AmbuAssist · Øvelse",0xF4C542);
        if(started==null || ended!=null) {
            line(dc,h*35/100,Graphics.FONT_MEDIUM,ended==null?"Hjertestop":"Afsluttet",Graphics.COLOR_WHITE);
            if(ended!=null){line(dc,h*49/100,Graphics.FONT_SMALL,fmt(ended)+" / "+events.size().format("%d")+" hænd.",Graphics.COLOR_WHITE);}
            line(dc,h*64/100,Graphics.FONT_SMALL,ended==null?"START: ny session":(completedChoice==0?"START: vis QR":"START: ny session"),0xF4C542);
            if(ended!=null){line(dc,h*76/100,Graphics.FONT_XTINY,"UP/DOWN: skift",Graphics.COLOR_WHITE);if(notice.length()>0){line(dc,h*83/100,Graphics.FONT_XTINY,notice,Graphics.COLOR_WHITE);}}
            return;
        }
        var t=elapsed(); var a=anchors(); var c=t<a[0]?0:(t-a[0])%120;
        line(dc,h*23/100,Graphics.FONT_XTINY,"HLR     /     ADR",Graphics.COLOR_WHITE);
        dc.setColor(c>=105?0xFF9B50:0xF4C542,Graphics.COLOR_TRANSPARENT);
        dc.drawText(dc.getWidth()*30/100,h*31/100,Graphics.FONT_MEDIUM,fmt(c),Graphics.TEXT_JUSTIFY_CENTER);
        dc.setColor(0x60A9FF,Graphics.COLOR_TRANSPARENT);
        dc.drawText(dc.getWidth()*70/100,h*31/100,Graphics.FONT_MEDIUM,a[1]==null || t<a[1]?"--:--":fmt(t-a[1]),Graphics.TEXT_JUSTIFY_CENTER);
        line(dc,h*45/100,Graphics.FONT_XTINY,"Total "+fmt(t),Graphics.COLOR_WHITE);
        if(confirming) {
            line(dc,h*57/100,Graphics.FONT_SMALL,"Afslut session?",0xFF9B50);
            line(dc,h*70/100,Graphics.FONT_XTINY,"START ja / BACK nej",Graphics.COLOR_WHITE);
        } else {
            line(dc,h*57/100,Graphics.FONT_SMALL,labels[selected]+(selected==8?(sound?" til":" fra"):(selected==9?(haptic?" til":" fra"):"")),selected==1?0x60A9FF:(selected==3?0xBB77FF:0xF4C542));
            line(dc,h*70/100,Graphics.FONT_XTINY,"UP/DOWN · START",Graphics.COLOR_WHITE);
            if(notice.length()>0){line(dc,h*80/100,Graphics.FONT_XTINY,notice,Graphics.COLOR_WHITE);}
        }
    }
}
class ArrestInput extends WatchUi.InputDelegate {
    var view;
    function initialize(v) { InputDelegate.initialize(); view=v; }
    function onKey(evt) {
        var k=evt.getKey();
        if(k==WatchUi.KEY_UP){view.move(-1);return true;}
        if(k==WatchUi.KEY_DOWN){view.move(1);return true;}
        if(k==WatchUi.KEY_ENTER){view.choose();return true;}
        if(k==WatchUi.KEY_ESC){return view.back();}
        return false;
    }
}
