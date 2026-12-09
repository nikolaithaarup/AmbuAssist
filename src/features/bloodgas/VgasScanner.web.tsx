import { useEffect, useRef, useState } from "react";
import { theme } from "../../ui/theme";
import type { VgasScannerProps } from "./VgasScanner";
import type { BloodGasFieldKey, BloodGasFormValues } from "./types";
import { SCAN_TIMEOUT_MS, scanStep, scanWithWorker } from "./scanLifecycle";
import { extractTileCandidates, isReviewableScan, mergeScan, sameReading, type OcrWord, type ScanReview } from "./scanCandidates";

type Line = { words: OcrWord[] };
type Block = { paragraphs: { lines: Line[] }[] };
type Worker = { recognize: (image: HTMLCanvasElement, options: object, output: object) => Promise<{data:{blocks?:Block[]}}>; terminate: () => Promise<unknown>; setParameters: (options:object)=>Promise<unknown> };
type Engine = { createWorker: (lang:string,oem:number,options:object)=>Promise<Worker> };
let loading: Promise<Engine> | undefined;
function loadEngine() {
  const host = window as Window & { Tesseract?: Engine };
  if (host.Tesseract) return Promise.resolve(host.Tesseract);
  if (!loading) loading = new Promise<Engine>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/vgas-ocr/tesseract.min.js";
    const finish = (engine?: Engine) => {
      clearTimeout(timer);
      script.onload = null;
      script.onerror = null;
      script.remove();
      if (engine) resolve(engine);
      else reject(new Error("OCR unavailable"));
    };
    const timer = setTimeout(finish, 8_000);
    script.onload = () => finish(host.Tesseract);
    script.onerror = () => finish();
    try { document.head.appendChild(script); }
    catch { finish(); }
  }).catch(error => {
    loading = undefined;
    throw error;
  });
  return loading;
}
const labels: Record<BloodGasFieldKey,string> = {ph:"pH",pco2:"pCO₂",po2:"pO₂",hco3:"HCO₃⁻",be:"BE",so2:"sO₂",na:"Na⁺",k:"K⁺",ca:"Ca²⁺",cl:"Cl⁻",glucose:"Glukose / Glucose",lactate:"Laktat / Lactate",urea:"Urea",creatinine:"Kreatinin / Creatinine",hct:"Hct",hgb:"Hgb",crp:"CRP"};
const btn = {background:theme.colors.interactive,color:theme.colors.text,border:"1px solid "+theme.colors.border,borderRadius:12,padding:"12px 14px",fontWeight:700,cursor:"pointer",minHeight:44} as const;

export function VgasScanner({isDa,form,onConfirm,onReviewState}:VgasScannerProps) {
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [review,setReview]=useState<ScanReview>({});
  const [edits,setEdits]=useState<Partial<BloodGasFormValues>>({});
  const [photos,setPhotos]=useState<string[]>([]);
  const [showPhotos,setShowPhotos]=useState(false);
  const [activePhoto,setActivePhoto]=useState<number|null>(null);
  const [skipped,setSkipped]=useState<BloodGasFieldKey[]>([]);
  const urls=useRef<string[]>([]);
  const mounted=useRef(true);
  const activeScan = useRef<AbortController | null>(null);
  const fileRef=useRef<HTMLInputElement>(null);
  const cameraRef=useRef<HTMLInputElement>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      activeScan.current?.abort();
      activeScan.current = null;
      urls.current.forEach(url => URL.revokeObjectURL(url));
      urls.current = [];
    };
  }, []);
  const tr=(da:string,en:string)=>isDa?da:en;
  const reset=()=>{urls.current.forEach(url => URL.revokeObjectURL(url));urls.current=[];setPhotos([]);setReview({});setEdits({});setMessage("");setShowPhotos(false);setActivePhoto(null);setSkipped([]);onReviewState(false);};

  const scan = async (file?: File) => {
    if (!file || activeScan.current) return;
    if ((file.type && !file.type.startsWith("image/")) || !file.size || file.size > 25 * 1024 * 1024) {
      setMessage(tr("Vælg et billede på maks. 25 MB.", "Choose an image up to 25 MB."));
      return;
    }

    const controller = new AbortController();
    const { signal } = controller;
    activeScan.current = controller;
    setBusy(true);
    setMessage("");
    onReviewState(true);

    let url: string | undefined;
    let timedOut = false;
    let workerFailed = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, SCAN_TIMEOUT_MS);
    try {
      url = URL.createObjectURL(file);
      const image = new Image();
      image.src = url;
      await scanStep(image.decode(), signal);
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 2400 / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable");
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const engine = await scanStep(loadEngine(), signal);
      const result = await scanWithWorker(
        () => engine.createWorker("eng", 1, {
          workerPath: "/vgas-ocr/worker.min.js",
          corePath: "/vgas-ocr/core",
          langPath: "/vgas-ocr/lang",
          workerBlobURL: false,
          cacheMethod: "none",
          errorHandler: () => {
            workerFailed = true;
            controller.abort();
          },
        }),
        async worker => {
          await scanStep(worker.setParameters({ tessedit_pageseg_mode: "11" }), signal);
          return worker.recognize(canvas, {}, { blocks: true, text: false });
        },
        signal,
      );
      if (!mounted.current || activeScan.current !== controller || signal.aborted) return;
      const words = (result.data.blocks ?? []).flatMap(b => b.paragraphs.flatMap(p => p.lines.flatMap(l => l.words)));
      const found = extractTileCandidates(words).map(candidate => ({ ...candidate, photo: urls.current.length + 1 }));
      if (found.length) {
        urls.current.push(url);
        setPhotos([...urls.current]);
        setReview(old => mergeScan(old, found));
        setEdits(old => {
          const next = { ...old };
          for (const candidate of found) {
            if (next[candidate.field] !== undefined && next[candidate.field] !== candidate.raw) delete next[candidate.field];
          }
          return next;
        });
        setSkipped(old => old.filter(k => !found.some(c => c.field === k)));
        setShowPhotos(false);
      } else {
        setMessage(tr("Ingen værdier fundet. Prøv et tættere foto, eller indtast manuelt.", "No values found. Try a closer photo or enter them manually."));
      }
    } catch {
      if (mounted.current && activeScan.current === controller) {
        setMessage(timedOut
          ? tr("Aflæsningen tog for lang tid. Prøv igen, eller indtast manuelt.", "The scan timed out. Try again or enter values manually.")
          : signal.aborted && !workerFailed
            ? tr("Aflæsningen blev stoppet.", "Scan stopped.")
            : tr("Kunne ikke aflæse billedet. Prøv et andet foto, eller indtast manuelt.", "Could not read the image. Try another photo or enter values manually."));
      }
    } finally {
      clearTimeout(timeout);
      if (url && !urls.current.includes(url)) URL.revokeObjectURL(url);
      if (activeScan.current === controller) {
        activeScan.current = null;
        if (mounted.current) {
          setBusy(false);
          if (!urls.current.length) onReviewState(false);
        }
      }
    }
  };
  const keys=(Object.keys(labels) as BloodGasFieldKey[]).filter(key=>review[key]);
  const existing=(key:BloodGasFieldKey)=>form?.[key]??"";
  const conflict=(key:BloodGasFieldKey)=>review[key]!.length>1|| (!!existing(key)&&review[key]!.some(c=>!sameReading(c.raw,existing(key))));
  const chosen=(key:BloodGasFieldKey)=>edits[key]??(!conflict(key)&&review[key]?.length===1?review[key]![0].raw:"");
  const accepted=keys.filter(k=>!skipped.includes(k)&&isReviewableScan(k,chosen(k)));
  const unresolved=keys.some(k=>!skipped.includes(k)&&(!isReviewableScan(k,chosen(k))));
  const needsReview=(key:BloodGasFieldKey)=>conflict(key)||review[key]!.some(c=>c.confidence<80)||!isReviewableScan(key,chosen(key));
  const allKeys=Object.keys(labels) as BloodGasFieldKey[];
  const vgasKeys=allKeys.filter(k=>k!=="crp");
  const missing=vgasKeys.filter(k=>!isReviewableScan(k,existing(k))&&!accepted.includes(k));
  const already=vgasKeys.filter(k=>isReviewableScan(k,existing(k))).length;
  if(process.env.EXPO_PUBLIC_VGAS_SCAN_PREVIEW!=="1")return null;
  return <section style={{display:"flex",flexDirection:"column",gap:10,color:theme.colors.text}}>
    <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value="";void scan(f);}}/>
    <input ref={fileRef} type="file" accept="image/*" hidden onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value="";void scan(f);}}/>
    <div style={{display:"flex",gap:8}}>
      <button style={{...btn,flex:1,background:theme.colors.headingAccent,color:theme.colors.onAccent}} disabled={busy} onClick={()=>cameraRef.current?.click()}>{busy?tr("Aflæser…","Reading…"):keys.length||already?tr("Tilføj foto","Add photo"):tr("Scan VGAS","Scan VGAS")}</button>
      <button style={btn} disabled={busy} onClick={()=>fileRef.current?.click()}>{tr("Vælg foto","Choose photo")}</button>
    </div>
    {!busy&&<small style={{color:theme.colors.mutedText}}>{tr("Test · kun anonymiserede fotos af samme prøve","Test · de-identified photos of the same sample only")}</small>}
    {(keys.length>0||already>0)&&<div style={{display:"grid",gap:4}}>
      <strong>{16-missing.length}/16 {tr("VGAS-værdier","VGAS readings")}</strong>
      <small style={{color:theme.colors.mutedText}}>{missing.length?tr("Mangler: ","Missing: ")+missing.map(k=>labels[k]).join(", "):tr("Alle VGAS-felter udfyldt; kontrollér mod apparatet.","All VGAS fields filled; verify against analyser.")}</small>
      <small>{tr("CRP er separat og valgfri.","CRP is separate and optional.")}</small>
    </div>}
    {busy && <button style={btn} onClick={() => activeScan.current?.abort()}>{tr("Stop aflæsning", "Stop scan")}</button>}
    {!!message&&<small role="status" style={{color:theme.colors.warn}}>{message}</small>}
    {!!keys.length&&<>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}>
        <strong>{keys.length} {tr("aflæst","read")}</strong>
        <button style={btn} onClick={()=>setShowPhotos(v=>!v)}>{showPhotos?tr("Skjul foto","Hide photo"):tr("Vis foto","Show photo")}</button>
      </div>
      {showPhotos&&<div style={{display:"flex",gap:6,overflowX:"auto",alignItems:"start"}}>{photos.map((url,i)=><button key={url} style={{...btn,padding:4,flexShrink:0}} onClick={()=>setActivePhoto(i)}><img src={url} alt={tr("Prøvesvar","Results")+" "+(i+1)} style={{width:72,height:56,objectFit:"contain"}}/><small style={{display:"block"}}>{i+1}</small></button>)}</div>}
      {activePhoto!==null&&photos[activePhoto]&&<div role="dialog" aria-modal="true" style={{position:"fixed",inset:0,zIndex:3000,background:"#10130f",display:"flex",flexDirection:"column",padding:12,gap:8,overflow:"auto"}}><button style={btn} onClick={()=>setActivePhoto(null)}>{tr("Luk foto","Close photo")}</button><img src={photos[activePhoto]} alt={tr("Prøvesvar","Results")+" "+(activePhoto+1)} style={{width:"100%",objectFit:"contain"}}/></div>}
      <small>{tr("Kontrollér tallene. Ret eller slet usikre værdier.","Check the readings. Correct or clear uncertain values.")}</small>
      <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8}}>
        {keys.map(key=>{
          const items=review[key]!,raw=chosen(key),warn=needsReview(key);
          return <div key={key} style={{display:"grid",gap:3,minWidth:0}}>
            <label htmlFor={"scan-"+key} style={{fontSize:13,fontWeight:700}}>{labels[key]} <small style={{fontWeight:400,color:theme.colors.mutedText}}>{items[0].unit}</small></label>
            <input id={"scan-"+key} style={{...btn,fontWeight:500,fontSize:16,minWidth:0,width:"100%",boxSizing:"border-box",borderColor:warn?theme.colors.warn:theme.colors.border}} value={raw} placeholder="—" inputMode="text" disabled={busy||skipped.includes(key)} onChange={e=>setEdits(old=>({...old,[key]:e.target.value}))}/>
            {warn&&<small style={{color:theme.colors.warn}}>{conflict(key)?tr("Vælg eller ret aflæsning","Choose or correct reading"):tr("Kontrollér","Check")}</small>}
            <div style={{display:"flex",gap:4,flexWrap:"wrap"}}>
              {conflict(key)&&existing(key)&&<button disabled={busy} style={{...btn,padding:6,fontSize:12}} onClick={()=>{setEdits(old=>({...old,[key]:existing(key)}));setSkipped(old=>old.filter(k=>k!==key));}}>{tr("Behold ","Keep ")+existing(key)}</button>}
              {items.map((c,i)=><div key={i} style={{display:"flex",alignItems:"center",gap:2}}>
                {conflict(key)&&<button disabled={busy} style={{...btn,padding:6,fontSize:12}} onClick={()=>{setEdits(old=>({...old,[key]:c.raw}));setSkipped(old=>old.filter(k=>k!==key));}}>{c.raw}</button>}
                {c.photo!==undefined&&<button style={{...btn,padding:5,fontSize:11}} onClick={()=>setActivePhoto(c.photo!-1)}>{tr("Foto","Photo")} {c.photo}</button>}
              </div>)}
              <button disabled={busy} style={{...btn,padding:6,fontSize:11}} aria-pressed={skipped.includes(key)} onClick={()=>setSkipped(old=>old.includes(key)?old.filter(k=>k!==key):[...old,key])}>{skipped.includes(key)?tr("Medtag","Include"):tr("Spring over","Skip")}</button>
            </div>
          </div>;
        })}
      </div>
      <small>{tr("Bekræft kun værdier, som du har kontrolleret mod originalen. Tidligere bekræftede værdier bevares, medmindre du vælger en erstatning.","Confirm only readings checked against the original. Previously confirmed readings are retained unless you choose a replacement.")}</small>
      <button style={{...btn,background:theme.colors.headingAccent,color:theme.colors.onAccent}} disabled={busy||!accepted.length||unresolved} onClick={()=>{const values:Partial<BloodGasFormValues>={};accepted.forEach(k=>{values[k]=chosen(k);});onConfirm(values);reset();}}>{tr("Bekræft værdier","Confirm readings")} ({accepted.length})</button>
      <button style={btn} disabled={busy} onClick={reset}>{tr("Kassér testaflæsning", "Discard test scan")}</button>
    </>}
  </section>;
}
