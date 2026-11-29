import { useEffect, useRef, useState } from "react";
import { theme } from "../../ui/theme";
import type { VgasScannerProps } from "./VgasScanner";
import type { BloodGasFieldKey, BloodGasFormValues } from "./types";
import { extractTileCandidates, isReviewableScan, mergeScan, type OcrWord, type ScanReview } from "./scanCandidates";

type Line = { words: OcrWord[] };
type Block = { paragraphs: { lines: Line[] }[] };
type Worker = { recognize: (image: HTMLCanvasElement, options: object, output: object) => Promise<{data:{blocks?:Block[]}}>; terminate: () => Promise<unknown>; setParameters: (options:object)=>Promise<unknown> };
type Engine = { createWorker: (lang:string,oem:number,options:object)=>Promise<Worker> };
let loading: Promise<Engine> | undefined;
function loadEngine() {
  const host = window as Window & { Tesseract?: Engine };
  if (host.Tesseract) return Promise.resolve(host.Tesseract);
  if (!loading) loading = new Promise<Engine>((resolve,reject)=>{
    const script=document.createElement("script");
    script.src="/vgas-ocr/tesseract.min.js";
    script.onload=()=>host.Tesseract?resolve(host.Tesseract):reject(new Error("OCR unavailable"));
    script.onerror=()=>{script.remove();reject(new Error("OCR unavailable"));};
    document.head.appendChild(script);
  }).catch(error=>{loading=undefined;throw error;});
  return loading;
}
const labels: Record<BloodGasFieldKey,string> = {ph:"pH",pco2:"pCO₂",po2:"pO₂",hco3:"HCO₃⁻",be:"BE",so2:"sO₂",na:"Na⁺",k:"K⁺",ca:"Ca²⁺",cl:"Cl⁻",glucose:"Glukose / Glucose",lactate:"Laktat / Lactate",urea:"Urea",creatinine:"Kreatinin / Creatinine",hct:"Hct",hgb:"Hgb",crp:"CRP"};
const btn = {background:theme.colors.interactive,color:theme.colors.text,border:"1px solid "+theme.colors.border,borderRadius:12,padding:"12px 14px",fontWeight:700,cursor:"pointer",minHeight:44} as const;

export function VgasScanner({isDa,form,onConfirm,onReviewState}:VgasScannerProps) {
  const [open,setOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [review,setReview]=useState<ScanReview>({});
  const [edits,setEdits]=useState<Partial<BloodGasFormValues>>({});
  const [checked,setChecked]=useState<Partial<Record<BloodGasFieldKey,boolean>>>({});
  const [photos,setPhotos]=useState<string[]>([]);
  const [draft,setDraft]=useState<string|null>(null);
  const [rotation,setRotation]=useState(0);
  const [crop,setCrop]=useState({top:0,bottom:0,left:0,right:0});
  const draftUrl=useRef<string|null>(null);
  const urls=useRef<string[]>([]);
  const mounted=useRef(true);
  const running=useRef(false);
  const fileRef=useRef<HTMLInputElement>(null);
  const cameraRef=useRef<HTMLInputElement>(null);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;urls.current.forEach(URL.revokeObjectURL);if(draftUrl.current)URL.revokeObjectURL(draftUrl.current);};},[]);
  const tr=(da:string,en:string)=>isDa?da:en;
  const discardDraft=()=>{if(draftUrl.current)URL.revokeObjectURL(draftUrl.current);draftUrl.current=null;setDraft(null);};
  const reset=()=>{discardDraft();urls.current.forEach(URL.revokeObjectURL);urls.current=[];setPhotos([]);setReview({});setEdits({});setChecked({});setMessage("");setOpen(false);onReviewState(false);};
  const selectFile=(file?:File)=>{
    if(!file || running.current)return;
    if(!file.type.startsWith("image/") || file.size>25*1024*1024){setMessage(tr("Vælg et billede på maks. 25 MB.","Choose an image up to 25 MB."));return;}
    discardDraft();const url=URL.createObjectURL(file);draftUrl.current=url;setDraft(url);setRotation(0);setCrop({top:0,bottom:0,left:0,right:0});setMessage("");
  };
  const scan=async()=>{
    if(!draft || running.current)return;
    running.current=true;setBusy(true);setMessage("");setChecked({});
    let worker:Worker|undefined;
    try {
      const image=new Image();image.src=draft;await image.decode();
      const rotated=document.createElement("canvas");
      const scale=Math.min(1,2200/Math.max(image.naturalWidth,image.naturalHeight));
      const w=Math.round(image.naturalWidth*scale),h=Math.round(image.naturalHeight*scale);
      const swap=rotation%180!==0;rotated.width=swap?h:w;rotated.height=swap?w:h;
      const rc=rotated.getContext("2d");if(!rc)throw new Error("Canvas unavailable");
      rc.translate(rotated.width/2,rotated.height/2);rc.rotate(rotation*Math.PI/180);rc.drawImage(image,-w/2,-h/2,w,h);
      const x=Math.round(rotated.width*crop.left/100),y=Math.round(rotated.height*crop.top/100);
      const canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.round(rotated.width*(100-crop.left-crop.right)/100));canvas.height=Math.max(1,Math.round(rotated.height*(100-crop.top-crop.bottom)/100));
      const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Canvas unavailable");
      ctx.drawImage(rotated,x,y,canvas.width,canvas.height,0,0,canvas.width,canvas.height);
      const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("Image unavailable")),"image/png"));
      const url=URL.createObjectURL(blob);
      if(!mounted.current){URL.revokeObjectURL(url);return;}
      urls.current.push(url);setPhotos([...urls.current]);discardDraft();
      const engine=await loadEngine();
      worker=await engine.createWorker("eng",1,{workerPath:"/vgas-ocr/worker.min.js",corePath:"/vgas-ocr/core",langPath:"/vgas-ocr/lang",workerBlobURL:false,cacheMethod:"none"});
      await worker.setParameters({tessedit_pageseg_mode:"11"});
      const result=await worker.recognize(canvas,{}, {blocks:true,text:false});
      const words=(result.data.blocks??[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines.flatMap(l=>l.words)));
      const found=extractTileCandidates(words);
      if(!mounted.current)return;
      setReview(old=>mergeScan(old,found));
      // Do not retain old edited choices across new captures.
      setEdits({});
      setMessage(found.length?tr("Kontrollér alle aflæsninger mod billedet.","Verify every reading against the photo."):tr("Ingen sikre kandidater. Prøv et tættere, lige foto eller indtast manuelt.","No usable candidates. Try a closer, straight photo or enter manually."));
    }catch{
      if(mounted.current)setMessage(tr("Scanning mislykkedes. Prøv igen eller indtast manuelt. OCR-filer skal være installeret.","Scan failed. Retry or enter manually. Local OCR assets must be installed."));
    }finally{
      try{await worker?.terminate();}catch{/* no patient data logging */}
      running.current=false;if(mounted.current)setBusy(false);
    }
  };
  const keys=Object.keys(review) as BloodGasFieldKey[];
  const chosen=(key:BloodGasFieldKey)=>edits[key]??(review[key]?.length===1?review[key]![0].raw:"");
  const accepted=keys.filter(k=>checked[k]&&isReviewableScan(k,chosen(k)));
  if(process.env.EXPO_PUBLIC_VGAS_SCAN_PREVIEW!=="1")return null;
  return <section style={{display:"flex",flexDirection:"column",gap:12,color:theme.colors.text}}>
    {!open?<button style={{...btn,background:theme.colors.headingAccent,color:theme.colors.onAccent}} onClick={()=>{setOpen(true);onReviewState(true);}}>{tr("Scan VGAS · testfunktion","Scan VGAS · preview")}</button>:<>
      <strong>{tr("Scan prøvesvar","Scan results")}</strong>
      <small>{tr("Kun test med anonymiserede billeder. Hold telefonen lige, undgå genskin, og fotografér kun målefelterne. Brug kun billeder fra samme prøve.","De-identified test images only. Hold the phone straight, avoid glare, and photograph only the result tiles. Use images from the same sample.")}</small>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value="";selectFile(f);}}/>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value="";selectFile(f);}}/>
      <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
        <button style={btn} disabled={busy} onClick={()=>cameraRef.current?.click()}>{photos.length?tr("Scan næste billede","Scan next photo"):tr("Tag foto","Take photo")}</button>
        <button style={btn} disabled={busy} onClick={()=>fileRef.current?.click()}>{tr("Vælg billede","Choose image")}</button>
      </div>
      {draft&&<div style={{display:"grid",gap:10}}>
        <strong>{tr("Beskær til målefelterne","Crop to the result tiles")}</strong>
        <div style={{overflow:"hidden",height:280,display:"grid",placeItems:"center",background:"#111"}}><img src={draft} alt={tr("Billede til beskæring","Image to crop")} style={{maxWidth:"80%",maxHeight:240,transform:`rotate(${rotation}deg)`}}/></div>
        <button style={btn} disabled={busy} onClick={()=>{setRotation(v=>(v+90)%360);setCrop({top:0,bottom:0,left:0,right:0});}}>{tr("Drej 90°","Rotate 90°")}</button>
        {(["top","bottom","left","right"] as const).map(edge=><label key={edge} style={{display:"flex",gap:8,alignItems:"center"}}>{({top:tr("Top","Top"),bottom:tr("Bund","Bottom"),left:tr("Venstre","Left"),right:tr("Højre","Right")})[edge]} <input style={{flex:1}} type="range" min={0} max={40} value={crop[edge]} disabled={busy} onChange={e=>setCrop(v=>({...v,[edge]:Number(e.target.value)}))}/>{crop[edge]}%</label>)}
        <button style={{...btn,background:theme.colors.headingAccent,color:theme.colors.onAccent}} disabled={busy} onClick={()=>void scan()}>{tr("Aflæs beskåret billede","Read cropped image")}</button><button style={btn} disabled={busy} onClick={discardDraft}>{tr("Kassér billede","Discard photo")}</button>
      </div>}
      {busy&&<span role="status">{tr("Aflæser lokalt…","Reading locally…")}</span>}
      {!!message&&<small role="status">{message}</small>}
      {photos.map((url,i)=><details key={url} open={photos.length===1}><summary>{tr("Billede","Photo")} {i+1}</summary><img src={url} alt={tr("Prøvesvar til kontrol","Results for review")} style={{width:"100%",maxHeight:450,objectFit:"contain"}}/></details>)}
      {keys.map(key=>{
        const items=review[key]!,raw=chosen(key),valid=isReviewableScan(key,raw);
        return <div key={key} style={{display:"grid",gap:5,borderBottom:"1px solid "+theme.colors.divider,paddingBottom:10}}>
          <label htmlFor={"scan-"+key}><strong>{labels[key]}</strong> {items[0].unit}</label>
          <small>{tr("Aflæst","Read")}: {items.map(c=>c.raw).join(" / ")}{items.length>1?" · "+tr("Modstridende værdier","Conflicting readings"):""}{items.some(c=>c.confidence<80)?" · "+tr("Usikker","Uncertain"):""}{form[key]?" · "+tr("Eksisterende","Existing")+": "+form[key]:""}</small>
          <input id={"scan-"+key} style={{...btn,fontWeight:400}} value={raw} inputMode="text" onChange={e=>{setEdits(old=>({...old,[key]:e.target.value}));setChecked(old=>({...old,[key]:false}));}}/>
          {/^[<>]/.test(raw)&&valid&&<small style={{color:theme.colors.warn}}>{tr("Grænseværdi – bevares, men bruges ikke som præcist tal i beregninger.","Measurement limit – preserved, but not used as an exact number in calculations.")}</small>}
          {!valid&&<small style={{color:theme.colors.warn}}>{tr("Kontrollér tal og enhed.","Check number and unit.")}</small>}
          <label style={{display:"flex",gap:8,alignItems:"center",minHeight:44}}><input type="checkbox" disabled={!valid||busy} checked={!!checked[key]&&valid} onChange={e=>setChecked(old=>({...old,[key]:e.target.checked}))}/>{tr("Kontrolleret mod originalen","Verified against original")}</label>
        </div>;
      })}
      {!!keys.length&&<small>{tr("Kun markerede værdier importeres. Udelad usikre aflæsninger; de må ikke gættes.","Only checked values are imported. Omit uncertain readings; do not guess.")}</small>}
      <button style={{...btn,background:theme.colors.headingAccent,color:theme.colors.onAccent}} disabled={busy||!!draft||!accepted.length} onClick={()=>{const values:Partial<BloodGasFormValues>={};accepted.forEach(k=>{values[k]=chosen(k);});onConfirm(values);reset();}}>{tr("Importér kontrollerede værdier","Import verified readings")} ({accepted.length})</button>
      <button style={btn} disabled={busy} onClick={reset}>{tr("Annullér scanning","Cancel scan")}</button>
    </>}
  </section>;
}
