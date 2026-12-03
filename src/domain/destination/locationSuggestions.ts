import { normalizeStreetName, parseStreetName } from "./address";
/** Suggestions only: never use this permissive key to resolve a clinical route. */
const loose = (value: string) => normalizeStreetName(value).replace(/æ/g,"ae").replace(/ø/g,"oe").replace(/å/g,"aa").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]/g,"");
function oneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length-b.length)>1) return false;
  let i=0,j=0,edits=0;
  while(i<a.length&&j<b.length){
    if(a[i]===b[j]){i++;j++;continue;}
    if(++edits>1)return false;
    if(a.length>=b.length)i++;
    if(b.length>=a.length)j++;
  }
  return edits+(a.length-i)+(b.length-j)<=1;
}
export function rankLocationSuggestions<T extends string>(options: readonly T[], query: string): T[] {
  const strict = normalizeStreetName(query);
  if (!strict) return [...options];
  const street = parseStreetName(undefined, query) ?? query;
  const key = loose(street);
  if (!key) return [];
  const matches = options.map(value => {
    const n = normalizeStreetName(value), l = loose(value);
    const score = n === strict ? 0 : n.startsWith(strict) ? 1 : n.includes(strict) ? 2 : l === key ? 3 : l.startsWith(key) ? 4 : l.includes(key) ? 5 : key.length>=5&&oneEdit(l,key) ? 6 : Infinity;
    return { value, score };
  }).filter(item => Number.isFinite(item.score));
  return matches.sort((a,b)=>a.score-b.score||a.value.localeCompare(b.value,"da")).map(item=>item.value);
}
