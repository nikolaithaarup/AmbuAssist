/* Foreground audio: playback acceptance is not proof of audible output. */
(function(root,factory){var create=factory();if(typeof module==="object"&&module.exports)module.exports=create;else root.createWatchAudio=create;}(typeof self!=="undefined"?self:this,function(){
"use strict";
return function(o){
 var media=o.media,ctx=null,epoch=0,timer=null,pending=null,nodes=[];
 function stop(){epoch++;if(timer!==null)o.clearTimeout(timer);timer=null;var cancel=pending;pending=null;if(cancel)cancel(false);try{media.pause();}catch(e){}nodes.forEach(function(n){try{n.stop();}catch(e){}});nodes=[];}
 function warm(){try{if(!o.AudioContext)return;if(!ctx)ctx=new o.AudioContext();if(ctx.state!=="running")Promise.resolve(ctx.resume()).catch(function(){});}catch(e){}}
 function synth(kind){if(!ctx||ctx.state!=="running")return false;var p=o.patterns[kind],start=ctx.currentTime+.025;try{for(var i=0;i<p.count;i++){var osc=ctx.createOscillator(),g=ctx.createGain(),t=start+i*p.step;osc.type="triangle";osc.frequency.value=p.frequencies[i];g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(.88,t+.015);g.gain.setValueAtTime(.88,t+p.duration-.025);g.gain.exponentialRampToValueAtTime(.001,t+p.duration);osc.connect(g);g.connect(ctx.destination);nodes.push(osc);osc.onended=function(){var idx=nodes.indexOf(this);if(idx>=0)nodes.splice(idx,1);try{this.disconnect();}catch(e){}};osc.start(t);osc.stop(t+p.duration);}return true;}catch(e){return false;}}
 function play(kind,gesture){if(!o.enabled()||o.hidden()||!o.patterns[kind])return Promise.resolve(false);stop();var token=epoch;if(gesture)warm();return new Promise(function(resolve){var settled=false;function finish(ok){if(settled)return;settled=true;if(token===epoch){if(timer!==null)o.clearTimeout(timer);timer=null;pending=null;o.status(ok?"":"Lyd ikke tilgængelig · prøv igen");}resolve(ok);}pending=finish;
 function fallback(){if(settled||token!==epoch)return;try{media.pause();}catch(e){}finish(synth(kind));}
 try{var src="/watch-tone-"+kind+".wav?v=2";if(media.getAttribute("src")!==src)media.setAttribute("src",src);media.muted=false;try{media.volume=1;}catch(e){}try{media.currentTime=0;}catch(e){}var result=media.play();timer=o.setTimeout(fallback,1800);if(result&&typeof result.then==="function")result.then(function(){if(token===epoch&&!settled)finish(true);},fallback);else if(!media.paused)finish(true);}catch(e){fallback();}
 });}return {play:play,stop:stop};
};
}));