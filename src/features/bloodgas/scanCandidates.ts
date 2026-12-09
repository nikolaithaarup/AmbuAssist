import { VGAS_FIELDS } from "./fieldConfig";
import { validateBloodGasField } from "./helpers";
import type { BloodGasFieldKey, BloodGasFormValues } from "./types";

export type OcrWord = { text: string; confidence: number; bbox: { x0: number; y0: number; x1: number; y1: number } };
export type ScanCandidate = { field: BloodGasFieldKey; raw: string; unit: string; confidence: number; photo?: number; };
export type ScanReview = Partial<Record<BloodGasFieldKey, ScanCandidate[]>>;

const aliases: Record<string, BloodGasFieldKey> = {
  ph:"ph", pco2:"pco2", po2:"po2", chco3:"hco3", hco3:"hco3", beb:"be", be:"be",
  cso2:"so2", so2:"so2", na:"na", k:"k", ca:"ca", cl:"cl", glu:"glucose", glucose:"glucose",
  lac:"lactate", lactate:"lactate", urea:"urea", crea:"creatinine", creatinine:"creatinine",
  hct:"hct", chgb:"hgb", hgb:"hgb", crp:"crp"
};
const label = (s:string) => s.toLowerCase().replace(/₂/g,"2").replace(/₃/g,"3").replace(/[^a-z0-9]/g,"");
const clean = (s:string) => s.trim().replace(/−/g,"-").replace(/,/g,".");
const unit = (s:string) => s.toLowerCase().replace(/[µμ]/g,"u").replace(/\s/g,"");
const number = /^[<>]?[+-]?\d+(?:\.\d+)?$/;
const cy = (w:OcrWord) => (w.bbox.y0+w.bbox.y1)/2;
const height = (w:OcrWord) => Math.max(1,w.bbox.y1-w.bbox.y0);

/** Conservative tile mapping for analyser displays. Never reads free-text report tables. */
export function extractTileCandidates(words: OcrWord[]): ScanCandidate[] {
  const anchors = words.filter(w => Object.prototype.hasOwnProperty.call(aliases,label(w.text)));
  const out: ScanCandidate[] = [];
  for (const a of anchors) {
    const field = aliases[label(a.text)];
    const h = height(a);
    const row = anchors.filter(b => Math.abs(cy(b)-cy(a)) <= h).sort((x,y)=>x.bbox.x0-y.bbox.x0);
    const index = row.indexOf(a);
    // A close-up of a single labelled tile is reviewable only with a matching explicit unit.
    const next = row[index+1], prev = row[index-1];
    const singleton = !next && !prev;
    if (singleton && (anchors.length !== 1 || !VGAS_FIELDS[field].unit)) continue;
    const left = a.bbox.x0 - h*0.6;
    const right = next ? next.bbox.x0-h*0.5 : prev ? a.bbox.x0+(a.bbox.x0-prev.bbox.x0)-h*0.5 : a.bbox.x1+5*h;
    const below = anchors.filter(b=>cy(b)>cy(a)+h && b.bbox.x0>=left && b.bbox.x0<right);
    const bottom = Math.min(a.bbox.y1+8*h,...below.map(b=>b.bbox.y0));
    const tile = words.filter(w=>w.bbox.x0>=left && w.bbox.x1<=right+h*0.3 && w.bbox.y0>=a.bbox.y1-h*0.15 && w.bbox.y1<=bottom);
    const numbers = tile.filter(w=>number.test(clean(w.text)));
    if (numbers.length!==1) continue;
    const n = numbers[0];
    const expected = VGAS_FIELDS[field].unit;
    const matchingUnit = tile.find(w=>w.bbox.y0>=n.bbox.y1-h*0.3 && unit(w.text)===unit(expected));
    if (expected && !matchingUnit) continue;
    // Preserve a detached comparator or minus sign instead of silently importing an exact value.
    const sign = tile.find(w=>/^[<>+\-−]$/.test(w.text.trim()) && Math.abs(cy(w)-cy(n))<h && w.bbox.x1<=n.bbox.x0 && n.bbox.x0-w.bbox.x1<h*1.2);
    const raw = clean((sign?.text??"")+n.text);
    if (!number.test(raw)) continue;
    out.push({field,raw,unit:expected,confidence:Math.min(a.confidence,n.confidence,matchingUnit?.confidence??100,sign?.confidence??100,singleton?79:100)});
  }
  return out;
}

/** Compare exact readings without discarding measurement-limit operators. */
export function sameReading(a: string, b: string): boolean {
  const pattern = /^([<>]?)([+-]?\d+(?:\.\d+)?)$/;
  const x = clean(a).match(pattern), y = clean(b).match(pattern);
  return x && y ? x[1] === y[1] && Number(x[2]) === Number(y[2]) : a.trim() === b.trim();
}

/** Keep conflicting readings; never replace an earlier reading automatically. */
export function mergeScan(previous: ScanReview, incoming: ScanCandidate[]): ScanReview {
  const next = {...previous};
  for (const candidate of incoming) {
    const existing = next[candidate.field] ?? [];
    if (!existing.some(c=>sameReading(c.raw,candidate.raw) && c.unit===candidate.unit)) next[candidate.field]=[...existing,candidate];
  }
  return next;
}

/** The old numeric clinical engine must never receive a censored measurement as an exact value. */
export function isExactImportable(field: BloodGasFieldKey, raw: string): boolean {
  return validateBloodGasField(field,raw)==="valid";
}

export function isReviewableScan(field: BloodGasFieldKey, raw: string): boolean {
  const status = validateBloodGasField(field, raw);
  return status === "valid" || status === "bounded";
}

export function applyConfirmedScan(form: BloodGasFormValues, confirmed: Partial<BloodGasFormValues>): BloodGasFormValues {
  const next = {...form};
  for (const key of Object.keys(confirmed) as BloodGasFieldKey[]) {
    const raw = confirmed[key];
    if (raw!==undefined && isReviewableScan(key,raw)) next[key]=raw;
  }
  return next;
}
