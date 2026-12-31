import { reviewMeasurements } from "./measurementReview";
import { makeEmptyBloodGasFormValues } from "./helpers";
import { VGAS_FIELDS } from "./fieldConfig";
test("no asserted local interval for venous pH or pCO2",()=>{
  expect(VGAS_FIELDS.ph.reference).toBeUndefined();
  expect(VGAS_FIELDS.pco2.reference).toBeUndefined();
});
test("isolated abnormalities, unsupported and bounded values cannot disappear",()=>{
  const values={...makeEmptyBloodGasFormValues(),ph:"7.39",pco2:"7,1",k:"7",glucose:"<2",na:"120",hgb:"3"};
  expect(reviewMeasurements(values).map(v=>[v.key,v.flag])).toEqual([
    ["ph","check"],["pco2","check"],["na","below"],["k","above"],["glucose","check"],["hgb","check"],
  ]);
});
