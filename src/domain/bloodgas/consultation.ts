// NICE NG250 (2025), boxes 1 and 2. Use only after clinical diagnosis of adult CAP.
// https://www.nice.org.uk/guidance/NG250/chapter/recommendations
export type PneumoniaContext = {
  adultCap: boolean;
  confusion: boolean | null;
  age: number | undefined;
  respiratoryRate: number | undefined;
  systolic: number | undefined;
  diastolic: number | undefined;
  urea: number | undefined;
};
const known = (n: number | undefined, min: number, max: number): n is number =>
  n !== undefined && Number.isFinite(n) && n >= min && n <= max;
export function pneumoniaScores(c: PneumoniaContext) {
  if (!c.adultCap || (c.age !== undefined && c.age < 18)) return null;
  const criteria = {
    confusion: c.confusion,
    age: known(c.age, 18, 130) ? c.age >= 65 : null,
    respiratoryRate: known(c.respiratoryRate, 0, 100) ? c.respiratoryRate >= 30 : null,
    bloodPressure: (known(c.systolic, 0, 300) && c.systolic < 90) ||
      (known(c.diastolic, 0, 200) && c.diastolic <= 60) ? true :
      known(c.systolic, 0, 300) && known(c.diastolic, 0, 200) && c.diastolic <= c.systolic ? false : null,
    urea: known(c.urea, 0, 80) ? c.urea > 7 : null,
  };
  const sum = (items: (boolean | null)[]) => items.some(i => i === null) ? null : items.filter(i => i === true).length;
  const crb = sum([criteria.confusion, criteria.age, criteria.respiratoryRate, criteria.bloodPressure]);
  const curb = sum(Object.values(criteria));
  return { criteria, crb, curb };
}
