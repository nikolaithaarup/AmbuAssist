import { pneumoniaScores, type PneumoniaContext } from "./consultation";
const baseline: PneumoniaContext = {adultCap:true, confusion:false, age:64, respiratoryRate:29, systolic:90, diastolic:61, urea:7};
describe("pneumonia consultation scores",()=>{
  test("requires explicitly confirmed adult CAP",()=>{
    expect(pneumoniaScores({...baseline,adultCap:false})).toBeNull();
    expect(pneumoniaScores({...baseline,age:17})).toBeNull();
  });
  test("NICE thresholds and their exact boundaries",()=>{
    expect(pneumoniaScores(baseline)).toMatchObject({crb:0,curb:0});
    expect(pneumoniaScores({...baseline,confusion:true,age:65,respiratoryRate:30,systolic:89,diastolic:60,urea:7.1})).toMatchObject({crb:4,curb:5});
    expect(pneumoniaScores({...baseline,diastolic:60})).toMatchObject({crb:1,curb:1});
  });
  test("unknown urea leaves CURB incomplete, not zero",()=>{
    expect(pneumoniaScores({...baseline,urea:undefined})).toMatchObject({crb:0,curb:null});
  });
  test.each([{confusion:null},{age:undefined},{respiratoryRate:undefined},{systolic:undefined},{diastolic:undefined},{diastolic:100}])("missing or inconsistent vital criteria: %p",patch=>{
    expect(pneumoniaScores({...baseline,...patch})).toMatchObject({crb:null,curb:null});
  });
});
