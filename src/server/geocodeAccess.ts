/**
 * Portal's cookie is host-only. This origin currently receives no server-
 * verifiable geocode grant. Never trust a browser-supplied identity, cookie
 * from another host or the local offline marker. Do not send coordinates to
 * an identity service. Replace only after a scoped server contract is reviewed.
 */
export async function verifiedGeocodeSubject(_headers: Record<string,string|string[]|undefined>): Promise<string | null> {
  return null;
}

// Secondary per-instance circuit breaker. A distributed provider quota remains
// required before opening the gate. Retain neither location nor address.
export function createGeocodeQuota(){
  const windows=new Map<string,{start:number,count:number}>();
  return (subject:string,now=Date.now())=>{
    for(const [key,value] of windows) if(now-value.start>=60_000) windows.delete(key);
    const entry=windows.get(subject);
    if(!entry){
      if(windows.size>=500) return false;
      windows.set(subject,{start:now,count:1});
      return true;
    }
    if(now<entry.start || entry.count>=10) return false;
    entry.count++;
    return true;
  };
}
