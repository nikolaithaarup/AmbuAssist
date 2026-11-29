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

export function VgasScanner({isDa,onConfirm,onReviewState}:VgasScannerProps) {
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [review,setReview]=useState<ScanReview>({});
  const [edits,setEdits]=useState<Partial<BloodGasFormValues>>({});
  const [photos,setPhotos]=useState<string[]>([]);
  const [showPhotos,setShowPhotos]=useState(false);
  const urls=useRef<string[]>([]);
  const mounted=useRef(true);
  const running=useRef(false);
  const fileRef=useRef<HTMLInputElement>(null);
  const cameraRef=useRef<HTMLInputElement>(null);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;urls.current.forEach(URL.revokeObjectURL);};},[]);
  const tr=(da:string,en:string)=>isDa?da:en;
  const reset=()=>{urls.current.forEach(URL.revokeObjectURL);urls.current=[];setPhotos([]);setReview({});setEdits({});setMessage("");setShowPhotos(false);onReviewState(false);};
  const scan=async(file?:File)=>{
    if(!file||running.current)return;
    if((file.type&&!file.type.startsWith("image/"))||file.size>25*1024*1024){setMessage(tr("Vælg et billede på maks. 25 MB.","Choose an image up to 25 MB."));return;}
    running.current=true;setBusy(true);setMessage("");onReviewState(true);
    let worker:Worker|undefined;
    const url=URL.createObjectURL(file);
    try {
      const image=new Image();image.src=url;await image.decode();
      const canvas=document.createElement("canvas");
      const scale=Math.min(1,2400/Math.max(image.naturalWidth,image.naturalHeight));
      canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
      const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Canvas unavailable");
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      if(!mounted.current)return;
      const engine=await loadEngine();
      worker=await engine.createWorker("eng",1,{workerPath:"/vgas-ocr/worker.min.js",corePath:"/vgas-ocr/core",langPath:"/vgas-ocr/lang",workerBlobURL:false,cacheMethod:"none"});
      await worker.setParameters({tessedit_pageseg_mode:"11"});
      const result=await worker.recognize(canvas,{}, {blocks:true,text:false});
      const words=(result.data.blocks??[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines.flatMap(l=>l.words)));
      const found=extractTileCandidates(words);
      if(!mounted.current)return;
      if(found.length){
        urls.current.push(url);setPhotos([...urls.current]);
        setReview(old=>mergeScan(old,found));
        setEdits(old=>{const next={...old};for(const c of found){if(next[c.field]!==undefined&&next[c.field]!==c.raw)delete next[c.field];}return next;});
        setShowPhotos(true);
      }else{
        setMessage(tr("Ingen værdier fundet. Prøv igen tættere på skærmen.","No values found. Try a closer photo."));
        if(!urls.current.length)onReviewState(false);
      }
    }catch{
      if(mounted.current){setMessage(tr("Kunne ikke aflæse billedet. Prøv igen.","Could not read the photo. Try again."));if(!urls.current.length)onReviewState(false);}
    }finally{
      if(!urls.current.includes(url))URL.revokeObjectURL(url);
      try{await worker?.terminate();}catch{/* no patient data logging */}
      running.current=false;if(mounted.current)setBusy(false);
    }
  };
  const keys=(Object.keys(labels) as BloodGasFieldKey[]).filter(key=>review[key]);
  const chosen=(key:BloodGasFieldKey)=>edits[key]??(review[key]?.length===1?review[key]![0].raw:"");
  const accepted=keys.filter(k=>isReviewableScan(k,chosen(k)));
  const unresolved=keys.some(k=>!!chosen(k).trim()&&!isReviewableScan(k,chosen(k)));
  const needsReview=(key:BloodGasFieldKey)=>review[key]!.length>1||review[key]!.some(c=>c.confidence<80)||!isReviewableScan(key,chosen(key));
  if(process.env.EXPO_PUBLIC_VGAS_SCAN_PREVIEW!=="1")return null;
  return <section style={{display:"flex",flexDirection:"column",gap:10,color:theme.colors.text}}>
    <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value="";void scan(f);}}/>
    <input ref={fileRef} type="file" accept="image/*" hidden onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value="";void scan(f);}}/>
    <div style={{display:"flex",gap:8}}>
      <button style={{...btn,flex:1,background:theme.colors.headingAccent,color:theme.colors.onAccent}} disabled={busy} onClick={()=>cameraRef.current?.click()}>{busy?tr("Aflæser…","Reading…"):keys.length?tr("Scan næste","Scan next"):tr("Scan VGAS","Scan VGAS")}</button>
      <button style={btn} disabled={busy} onClick={()=>fileRef.current?.click()}>{tr("Vælg foto","Choose photo")}</button>
    </div>
    {!keys.length&&!busy&&<small style={{color:theme.colors.mutedText}}>{tr("Test · anonymiserede billeder","Test · de-identified photos")}</small>}
    {!!message&&<small role="status" style={{color:theme.colors.warn}}>{message}</small>}
    {!!keys.length&&<>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}>
        <strong>{keys.length} {tr("aflæst","read")}</strong>
        <button style={btn} onClick={()=>setShowPhotos(v=>!v)}>{showPhotos?tr("Skjul foto","Hide photo"):tr("Vis foto","Show photo")}</button>
      </div>
      {showPhotos&&<div style={{display:"flex",gap:6,overflowX:"auto",alignItems:"start"}}>{photos.map((url,i)=><img key={url} src={url} alt={tr("Prøvesvar","Results")+" "+(i+1)} style={{width:photos.length===1?"100%":"85%",maxHeight:320,objectFit:"contain",flexShrink:0}}/>)}</div>}
      <small>{tr("Kontrollér tallene. Ret eller slet usikre værdier.","Check the readings. Correct or clear uncertain values.")}</small>
      <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8}}>
        {keys.map(key=>{
          const items=review[key]!,raw=chosen(key),warn=needsReview(key);
          return <div key={key} style={{display:"grid",gap:3,minWidth:0}}>
            <label htmlFor={"scan-"+key} style={{fontSize:13,fontWeight:700}}>{labels[key]} <small style={{fontWeight:400,color:theme.colors.mutedText}}>{items[0].unit}</small></label>
            <input id={"scan-"+key} style={{...btn,fontWeight:500,fontSize:16,minWidth:0,width:"100%",boxSizing:"border-box",borderColor:warn?theme.colors.warn:theme.colors.border}} value={raw} placeholder="—" inputMode="text" disabled={busy} onChange={e=>setEdits(old=>({...old,[key]:e.target.value}))}/>
            {warn&&<small style={{color:theme.colors.warn}}>{items.length>1?items.map(c=>c.raw).join(" / "):tr("Kontrollér","Check")}</small>}
          </div>;
        })}
      </div>
      <button style={{...btn,background:theme.colors.headingAccent,color:theme.colors.onAccent}} disabled={busy||!accepted.length||unresolved} onClick={()=>{const values:Partial<BloodGasFormValues>={};accepted.forEach(k=>{values[k]=chosen(k);});onConfirm(values);reset();}}>{tr("Bekræft værdier","Confirm readings")} ({accepted.length})</button>
      <button style={btn} disabled={busy} onClick={reset}>{tr("Annullér","Cancel")}</button>
    </>}
  </section>;
}
