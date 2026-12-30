import {createGeocodeQuota,verifiedGeocodeSubject} from "./geocodeAccess";
test("no application grant is derivable from origin or a client claim",async()=>{
  expect(await verifiedGeocodeSubject({origin:"https://example.test","x-user":"claimed",cookie:"offline=true"})).toBeNull();
});
test("quota is per verified subject, bounded, and denies clock rollback",()=>{
  const take=createGeocodeQuota();
  for(let n=0;n<10;n++)expect(take("one",100)).toBe(true);
  expect(take("one",101)).toBe(false);
  expect(take("two",101)).toBe(true);
  expect(take("two",90)).toBe(false);
  expect(take("one",60100)).toBe(true);
});
