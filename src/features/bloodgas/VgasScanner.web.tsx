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
  const urls=useRef<string[]>([]);
  const mounted=useRef(true);
  const running=useRef(false);
  const fileRef=useRef<HTMLInputElement>(null);
  const cameraRef=useRef<HTMLInputElement>(null);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;urls.current.forEach(URL.revokeObjectURL);};},[]);
  const tr=(da:string,en:string)=>isDa?da:en;
  const reset=()=>{urls.current.forEach(URL.revokeObjectURL);urls.current=[];setPhotos([]);setReview({});setEdits({});setChecked({});setMessage("");setOpen(false);onReviewState(false);};
  const scan=async(file?:File)=>{
    if(!file || running.current)return;
    if(!file.type.startsWith("image/") || file.size>25*1024*1024){setMessage(tr("Vælg et billede på maks. 25 MB.","Choose an image up to 25 MB."));return;}
    running.current=true;setBusy(true);setMessage("");setChecked({});
    let worker:Worker|undefined;
    try {
      const bitmap=await createImageBitmap(file);
      const canvas=document.createElement("canvas");
      const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));
      canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
      const ctx=canvas.getContext("2d");
      if(!ctx){bitmap.close();throw new Error("Canvas unavailable");}
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
      const url=URL.createObjectURL(file);
      if(!mounted.current){URL.revokeObjectURL(url);return;}
      urls.current.push(url);setPhotos([...urls.current]);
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
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value="";void scan(f);}}/>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value="";void scan(f);}}/>
      <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
        <button style={btn} disabled={busy} onClick={()=>cameraRef.current?.click()}>{photos.length?tr("Scan næste billede","Scan next photo"):tr("Tag foto","Take photo")}</button>
        <button style={btn} disabled={busy} onClick={()=>fileRef.current?.click()}>{tr("Vælg billede","Choose image")}</button>
      </div>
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
      <button style={{...btn,background:theme.colors.headingAccent,color:theme.colors.onAccent}} disabled={busy||!accepted.length} onClick={()=>{const values:Partial<BloodGasFormValues>={};accepted.forEach(k=>{values[k]=chosen(k);});onConfirm(values);reset();}}>{tr("Importér kontrollerede værdier","Import verified readings")} ({accepted.length})</button>
      <button style={btn} disabled={busy} onClick={reset}>{tr("Annullér scanning","Cancel scan")}</button>
    </>}
  </section>;
}
