import type { BloodGasFormValues, BloodGasFieldKey } from "./types";
import { parseNumber, validateBloodGasField } from "./helpers";

// Existing 1.0-local-draft comparisons only. No validated local venous
// pH/pCO2 interval or lab-specific critical values have been established.
export function reviewMeasurements(form: BloodGasFormValues) {
  return (Object.keys(form) as BloodGasFieldKey[]).flatMap(key=>{
    const status=validateBloodGasField(key,form[key]);
    if(status==="empty") return [];
    return [{key,status,flag: measurementFlag(key,status==="valid"?parseNumber(form[key]):undefined)}];
  });
}
function measurementFlag(key:BloodGasFieldKey,n?:number) {
  if(n===undefined) return "check";
  const draft:Partial<Record<BloodGasFieldKey,[number,number]>>={
    na:[137,145],k:[3.5,4.4],ca:[1.18,1.32],cl:[98,106],
  };
  const band=draft[key];
  if(!band) return "check";
  return n<band[0]?"below":n>band[1]?"above":"compare";
}
