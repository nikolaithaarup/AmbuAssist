import { applyConfirmedScan, extractTileCandidates, isExactImportable, mergeScan, sameReading, type OcrWord } from "./scanCandidates";
import { makeEmptyBloodGasFormValues, parseBloodGasFormValues, validateBloodGasField } from "./helpers";

function word(text:string,x:number,y:number,w=35,h=12):OcrWord {
  return {text,confidence:95,bbox:{x0:x,y0:y,x1:x+w,y1:y+h}};
}
describe("VGAS analyser scan review",()=>{
  test("maps neighbouring result tiles by coordinates, not OCR order",()=>{
    const words=[word("7.130",10,35),word("kPa",110,55),word("pCO₂",110,10),word("pH",10,10),word("2.98",110,35)];
    expect(extractTileCandidates(words)).toEqual([
      expect.objectContaining({field:"pco2",raw:"2.98",unit:"kPa"}),
      expect.objectContaining({field:"ph",raw:"7.130",unit:""})
    ]);
  });
  test("preserves a detached greater-than sign, rejects incorrect unit",()=>{
    const words=[word("Glu",10,10),word("Lac",110,10),word(">",10,35,5),word("38.5",16,35),word("mmol/L",10,55,55),word("0.92",110,35),word("mg/L",110,55)];
    expect(extractTileCandidates(words)).toEqual([expect.objectContaining({field:"glucose",raw:">38.5"})]);
  });
  test("does not guess ambiguous multiple numbers",()=>{
    expect(extractTileCandidates([word("pH",10,10),word("BE",110,10),word("7.1",10,35),word("7.2",10,55)])).toEqual([]);
  });
  test("keeps conflicting duplicates rather than overwriting them",()=>{
    const a={field:"ph" as const,raw:"7.130",unit:"",confidence:95};
    const b={...a,raw:"7.310"};
    expect(mergeScan(mergeScan({},[a]),[a,b]).ph).toEqual([a,b]);
  });
  test("confirmed measurement limits survive import but not numeric interpretation",()=>{
    const original=makeEmptyBloodGasFormValues();
    const next=applyConfirmedScan(original,{glucose:">38.5",ph:"7.130",na:"not a number"});
    expect(original.glucose).toBe("");
    expect(next.glucose).toBe(">38.5");
    expect(next.na).toBe("");
    expect(validateBloodGasField("glucose",next.glucose)).toBe("bounded");
    expect(isExactImportable("glucose",next.glucose)).toBe(false);
    expect(parseBloodGasFormValues(next)).toMatchObject({ph:7.13,glucose:undefined});
  });
  test("does not silently substitute out-of-range readings",()=>{
    expect(applyConfirmedScan(makeEmptyBloodGasFormValues(),{ph:"71.30"}).ph).toBe("");
  });
});

describe("same-sample follow-up photos",()=>{
  test("subsequent confirmed partial scans preserve prior readings and bounds",()=>{
    const first=applyConfirmedScan(makeEmptyBloodGasFormValues(),{ph:"7.130",glucose:">38.5"});
    const second=applyConfirmedScan(first,{na:"125",k:"4.5"});
    expect(second).toMatchObject({ph:"7.130",glucose:">38.5",na:"125",k:"4.5"});
    expect(first.na).toBe("");
  });
  test("equivalent formatting is not a conflict but a measurement limit is",()=>{
    expect(sameReading("7.130","7,13")).toBe(true);
    expect(sameReading(">38.5","38.5")).toBe(false);
    expect(sameReading("-19.9","19.9")).toBe(false);
  });
  test("isolated close-up with matching unit is only a low-confidence candidate",()=>{
    expect(extractTileCandidates([word("Lac",10,10),word("0.92",10,35),word("mmol/L",10,55,55)])).toEqual([expect.objectContaining({field:"lactate",raw:"0.92",confidence:79})]);
    expect(extractTileCandidates([word("Lac",10,10),word("0.92",10,35),word("mg/L",10,55,55)])).toEqual([]);
    expect(extractTileCandidates([word("pH",10,10),word("7.13",10,35)])).toEqual([]);
  });
});
