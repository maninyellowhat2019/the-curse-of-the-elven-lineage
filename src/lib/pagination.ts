export const PAGE_SIZE=24;
export function pageNumber(raw:unknown) {
 return typeof raw==="string"&&/^\d+$/.test(raw)?Math.max(1,Math.min(10000,Number(raw))):1;
}
export function pageHref(path:string,filters:Record<string,string|null|undefined>,page:number) {
 const params=new URLSearchParams();
 for(const [key,value] of Object.entries(filters))if(value)params.set(key,value);
 if(page>1)params.set("page",String(page));
 return path+(params.size?"?"+params.toString():"");
}
