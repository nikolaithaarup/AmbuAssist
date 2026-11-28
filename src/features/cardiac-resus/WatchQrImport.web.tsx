import { useEffect,useRef,useState } from "react";
import { Pressable,Text,View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import jsQR from "../../vendor/jsQR";
import { addWatchQrPage,compileWatchQr,parseWatchQr,type WatchQrPage } from "../../domain/cardiac-resus/watchQr";
import { summarizeArrestSession,type ArrestSession } from "../../domain/cardiac-resus/session";
import { formatArrestEventLabel,formatArrestClock,formatElapsed } from "./presentation";
import { parseStoredArrestSession } from "../../services/cardiacResusStorage";
import { theme } from "../../ui/theme";
import { ToolActionButton } from "../../ui/ToolSurface";
const WATCH_URL="https://ambuassist.synapsestudio.dk/watch";
const IMPORT_PATH="/tools/assessment-tools/cardiac-resus";
const STORAGE="ambuassist.watch.last-simulation.v1";

export function WatchQrImport(){
 const [open,setOpen]=useState(false),[pages,setPages]=useState<WatchQrPage[]>([]),[session,setSession]=useState<ArrestSession|null>(null),[saved,setSaved]=useState(false),[message,setMessage]=useState(""),[camera,setCamera]=useState(false),[saving,setSaving]=useState(false),[raw,setRaw]=useState("");
 const [launchOpen,setLaunchOpen]=useState(false),[launchMessage,setLaunchMessage]=useState("");
 const cameraReloaded=useRef(false);
 const video=useRef<HTMLVideoElement|null>(null),stream=useRef<MediaStream|null>(null),file=useRef<HTMLInputElement|null>(null),pageRef=useRef<WatchQrPage[]>([]),mounted=useRef(true);
 const stop=()=>{stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;if(video.current)video.current.srcObject=null;};
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;stop();};},[]);
 useEffect(()=>{if(typeof window!=="undefined"&&new URLSearchParams(window.location.search).get("scanWatch")==="1"){cameraReloaded.current=true;setOpen(true);setMessage("Åbn kamera for at scanne uret.");window.history.replaceState(null,"",window.location.pathname+window.location.hash);}},[]);
 useEffect(()=>{if(!camera)return;let cancelled=false;let timer:ReturnType<typeof setTimeout>|undefined;const canvas=document.createElement("canvas");const ctx=canvas.getContext("2d",{willReadFrequently:true});const scan=()=>{if(cancelled)return;try{const v=video.current;if(ctx&&v&&v.readyState>=2&&v.videoWidth){const scale=Math.min(1,720/v.videoWidth);canvas.width=Math.round(v.videoWidth*scale);canvas.height=Math.round(v.videoHeight*scale);ctx.drawImage(v,0,0,canvas.width,canvas.height);const data=ctx.getImageData(0,0,canvas.width,canvas.height);const result=jsQR(data.data,data.width,data.height,{inversionAttempts:"attemptBoth"});if(result?.data.startsWith("AAW1:")){ingest(result.data);setCamera(false);return;}}}catch{setMessage("Kamera kunne ikke aflæses.");setCamera(false);return;}timer=setTimeout(scan,180);};
 (async()=>{try{if(!navigator.mediaDevices?.getUserMedia)throw Error();const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});if(cancelled){media.getTracks().forEach(t=>t.stop());return;}stream.current=media;if(!video.current)throw Error();video.current.srcObject=media;await video.current.play();scan();}catch{if(!cancelled){setMessage("Kamera ikke tilgængeligt. Brug Tag foto eller tekstkode.");setCamera(false);}}})();
 return()=>{cancelled=true;if(timer)clearTimeout(timer);stop();};
 },[camera]);
 function ingest(text:string){try{const next=addWatchQrPage(pageRef.current,parseWatchQr(text));pageRef.current=next;setPages(next);setSaved(false);if(next.length===next[0].pages){setSession(compileWatchQr(next));setMessage("Alle koder læst. Kontrollér hændelserne før gem.");}else{setSession(null);setMessage("Scan næste QR på uret.");}}catch(e){setMessage(e instanceof Error?e.message:"Ugyldig QR");}}
 async function photo(image:File){let url="";try{url=URL.createObjectURL(image);const img=new Image();img.src=url;await img.decode();if(!mounted.current)return;const c=document.createElement("canvas");const scale=Math.min(1,1200/Math.max(img.width,img.height));c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));const ctx=c.getContext("2d");if(!ctx)throw Error();ctx.drawImage(img,0,0,c.width,c.height);const d=ctx.getImageData(0,0,c.width,c.height);const result=jsQR(d.data,d.width,d.height,{inversionAttempts:"attemptBoth"});if(!result)throw Error();ingest(result.data);}catch{setMessage("QR ikke fundet. Prøv et skarpere foto.");}finally{if(url)URL.revokeObjectURL(url);}}
 const clear=()=>{setCamera(false);pageRef.current=[];setPages([]);setSession(null);setSaved(false);setRaw("");setMessage("");};
 const save=async()=>{if(!session||saving)return;setSaving(true);try{await AsyncStorage.setItem(STORAGE,JSON.stringify(session));setSaved(true);setMessage("Gemt lokalt. Klinisk session er uændret.");}catch{setMessage("Kunne ikke gemme lokalt.");}finally{setSaving(false);}};
 const load=async()=>{try{const stored=parseStoredArrestSession(await AsyncStorage.getItem(STORAGE));if(!stored||!stored.id.startsWith("watch-demo-")){setMessage("Ingen gemt ur-session.");return;}pageRef.current=[];setPages([]);setSession(stored);setSaved(true);setMessage("Seneste gemte ur-session.");}catch{setMessage("Kunne ikke indlæse.");}};
 const button=(label:string,action:()=>void,primary=false,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled} onPress={action} style={{minHeight:48,borderRadius:12,justifyContent:"center",alignItems:"center",backgroundColor:primary?theme.colors.accent:theme.colors.card,opacity:disabled?.5:1,padding:8}}><Text style={{fontWeight:"800",color:primary?"#141414":theme.colors.text}}>{label}</Text></Pressable>;
 async function shareWatch(){setLaunchMessage("");try{if(typeof navigator.share==="function"){await navigator.share({title:"AmbuAssist · Apple Watch",url:WATCH_URL});return;}await copyWatch();}catch(e){if(!(e instanceof Error&&e.name==="AbortError"))setLaunchMessage("Deling ikke tilgængelig. Kopiér linket.");}}
 async function copyWatch(){try{await navigator.clipboard.writeText(WATCH_URL);setLaunchMessage("Link kopieret.");}catch{setLaunchMessage("Markér og kopiér linket nedenfor.");}}
 function startCamera(){const doc=document as Document & {permissionsPolicy?:{allowsFeature:(feature:string)=>boolean};featurePolicy?:{allowsFeature:(feature:string)=>boolean}};const policy=doc.permissionsPolicy??doc.featurePolicy;if(policy&&!policy.allowsFeature("camera")&&!session){if(!cameraReloaded.current){window.location.assign(IMPORT_PATH+"?scanWatch=1");return;}setMessage("Kamera blokeret. Brug Tag foto eller tekstkode.");return;}setMessage("");setCamera(true);}
 function toggleScanner(){if(open){setOpen(false);setCamera(false);return;}setLaunchOpen(false);setOpen(true);if(!session)startCamera();}
 const summary=session?summarizeArrestSession(session):null;
 return <View style={{gap:8}}><ToolActionButton tone="secondary" label="Brug Apple Watch" onPress={()=>{setLaunchOpen(!launchOpen);setOpen(false);setCamera(false);}}/>{launchOpen?<View style={{gap:8,paddingVertical:4}}><Text style={{color:theme.colors.mutedText}}>Send linket til dig selv i Beskeder. Åbn det på uret. Genbrug samme besked næste gang.</Text>{button("Del urlink",()=>void shareWatch(),true)}{button("Kopiér link",()=>void copyWatch())}<Text selectable style={{color:theme.colors.accentMuted,fontSize:12}}>{WATCH_URL}</Text>{launchMessage?<Text style={{color:theme.colors.mutedText}}>{launchMessage}</Text>:null}</View>:null}<ToolActionButton tone="secondary" label={open?"Luk QR-scanner":"Scan QR-kode"} onPress={toggleScanner}/>{open?<View style={{gap:8,padding:12,borderWidth:1,borderColor:theme.colors.divider,borderRadius:12}}>
 <Text style={{color:theme.colors.mutedText}}>Testversion · gemmes separat fra kliniske sessioner. Ingen upload.</Text>
 {camera?<><video ref={video} muted playsInline autoPlay style={{width:"100%",maxHeight:280,background:"#000",borderRadius:10,objectFit:"contain"}}/>{button("Stop kamera",()=>setCamera(false))}</>:button("Åbn kamera",startCamera,true,!!session)}
 <input ref={file} type="file" accept="image/*" capture="environment" style={{display:"none"}} onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value="";if(f)void photo(f);}}/>
 {!session?button("Tag foto af QR",()=>file.current?.click()):null}
 {!session?<><input value={raw} onChange={e=>setRaw(e.target.value)} placeholder="Eller indsæt tekstkode" style={{padding:12,borderRadius:8,fontSize:16,background:"#20262d",color:"#fff",border:"1px solid #56616c",width:"100%"}}/>{button("Læs tekstkode",()=>{ingest(raw);setRaw("");},false,!raw.trim())}</>:null}
 {pages.length?<Text style={{color:theme.colors.text,fontWeight:"700"}}>{pages.length}/{pages[0].pages} koder læst</Text>:null}
 {summary&&session?<View style={{gap:5}}><Text style={{color:theme.colors.accent,fontWeight:"900"}}>Ur-session · {formatElapsed(summary.durationSeconds)}</Text><Text style={{color:theme.colors.text}}>Adrenalin {summary.adrenalineCount} · Amiodaron {summary.amiodaroneCount} · Stød {summary.shockCount}</Text>{session.events.filter(e=>e.source==="manual").map(e=><Text key={e.id} style={{color:theme.colors.text}}>{formatArrestClock(e.occurredAt)} · +{formatElapsed(e.elapsedSeconds)} · {formatArrestEventLabel(e)}{e.type==="rhythm_check"?" · Intet stød":""}</Text>)}{button(saved?"Gemt":"Gem ur-session (erstatter seneste test)",()=>void save(),true,saving||saved)}</View>:null}
 {message?<Text accessibilityRole="alert" style={{color:theme.colors.mutedText}}>{message}</Text>:null}
 {button("Ny scanning",clear)}{button("Seneste gemte ur-session",()=>void load())}
 </View>:null}</View>;
}
