using Toybox.Application;
using Toybox.WatchUi;
using Toybox.Graphics;
using Toybox.Timer;
using Toybox.Time;
using Toybox.Attention;
using Toybox.System;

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
    var ended = null;
    var events = [];
    var timer = null;
    var selected = 0;
    var confirming = false;
    var lastTick = null;
    var lastCycle = 0;
    var lastAdr = null;
    var labels = ["Stød VF", "Adrenalin", "Stød pVT", "Amiodaron", "Intet stød", "Ny cyklus", "Fortryd", "Afslut"];
    var codes = ["V", "a", "P", "m", "N", "c"];
    function initialize() {
        View.initialize();
        var saved = Application.Storage.getValue("session");
        if (saved != null) {
            started = saved["start"]; ended = saved["end"]; events = saved["events"];
        }
    }
    function save() {
        Application.Storage.setValue("session", {"start"=>started, "end"=>ended, "events"=>events});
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
        timer = new Timer.Timer();
        timer.start(method(:tick), 1000, true);
    }
    function onHide() {
        if (timer != null) { timer.stop(); timer=null; }
        lastTick=null;
    }
    function pulse(count) {
        if (Attention has :vibrate) {
            var p = [];
            for (var i=0; i<count; i++) {
                if(i>0){ p.add(new Attention.VibeProfile(0,100)); }
                p.add(new Attention.VibeProfile(100,180));
            }
            Attention.vibrate(p);
        }
    }
    function tick() {
        if(started!=null && ended==null) {
            var t=elapsed(); var a=anchors(); var c=a[0]; var adr=a[1];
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
        if(started==null || ended!=null || confirming) { return; }
        selected=(selected+delta+labels.size())%labels.size();
        WatchUi.requestUpdate();
    }
    function choose() {
        if(started==null || ended!=null) {
            // Require explicit restart; retain completed session until selected.
            started=Time.now().value(); ended=null; events=[]; selected=0; lastTick=null; save();
        } else if(confirming) {
            ended=elapsed(); confirming=false; save();
        } else if(selected==7) {
            confirming=true;
        } else if(selected==6) {
            if(events.size()>0) { events.remove(events[events.size()-1]); save(); }
            lastTick=null;
        } else {
            var t=elapsed(); var code=codes[selected]; var a=anchors();
            if(events.size()>=120 || t>86400 || (events.size()>0 && t<events[events.size()-1][0])) { return; }
            if(code.equals("V") || code.equals("P") || code.equals("N")) {
                if((t-a[0])%120<=15) { code=code.toLower(); }
            }
            events.add([t,code]); lastTick=null; save();
        }
        WatchUi.requestUpdate();
    }
    function back() {
        if(confirming) { confirming=false; WatchUi.requestUpdate(); return true; }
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
        line(dc,h*11/100,Graphics.FONT_XTINY,"AmbuAssist · Øvelse",0xF4C542);
        if(started==null || ended!=null) {
            line(dc,h*35/100,Graphics.FONT_MEDIUM,ended==null?"Hjertestop":"Afsluttet",Graphics.COLOR_WHITE);
            if(ended!=null){line(dc,h*49/100,Graphics.FONT_SMALL,fmt(ended)+" / "+events.size().format("%d")+" hænd.",Graphics.COLOR_WHITE);}
            line(dc,h*64/100,Graphics.FONT_SMALL,"START: ny session",0xF4C542);
            return;
        }
        var t=elapsed(); var a=anchors(); var c=(t-a[0])%120;
        line(dc,h*23/100,Graphics.FONT_XTINY,"HLR     /     ADR",Graphics.COLOR_WHITE);
        line(dc,h*31/100,Graphics.FONT_MEDIUM,fmt(c)+" / "+(a[1]==null?"--:--":fmt(t-a[1])),c>=105?0xFF9B50:0xF4C542);
        line(dc,h*45/100,Graphics.FONT_XTINY,"Total "+fmt(t),Graphics.COLOR_WHITE);
        if(confirming) {
            line(dc,h*57/100,Graphics.FONT_SMALL,"Afslut session?",0xFF9B50);
            line(dc,h*70/100,Graphics.FONT_XTINY,"START ja / BACK nej",Graphics.COLOR_WHITE);
        } else {
            line(dc,h*57/100,Graphics.FONT_SMALL,labels[selected],0xF4C542);
            line(dc,h*70/100,Graphics.FONT_XTINY,"UP/DOWN · START",Graphics.COLOR_WHITE);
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
