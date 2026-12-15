type TitleOption = { id: string; title: string };
export type WorldTextPart = { text: string; targetId?: string };

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Only pass visible titles. Ambiguous names and self references remain plain text. */
export function tokenizeWorldText(body: string, titles: TitleOption[], selfId: string): WorldTextPart[] {
  const byTitle = new Map<string, { title: string; targetId?: string }>();
  for (const item of titles) {
    const title = item.title.trim();
    if (title.length < 3) continue;
    const key = title.toLowerCase();
    const previous = byTitle.get(key);
    if (previous) previous.targetId = undefined;
    else byTitle.set(key, { title, targetId: item.id === selfId ? undefined : item.id });
  }
  const alternatives = [...byTitle.values()].sort((a, b) => b.title.length - a.title.length);
  if (!alternatives.length) return [{ text: body }];
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}\\p{M}_])(?:${alternatives.map((item) => escapeRegExp(item.title)).join("|")})(?![\\p{L}\\p{N}\\p{M}_])`, "giu");
  const parts: WorldTextPart[] = [];
  let last = 0;
  for (const match of body.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) parts.push({ text: body.slice(last, index) });
    parts.push({ text: match[0], targetId: byTitle.get(match[0].toLowerCase())?.targetId });
    last = index + match[0].length;
  }
  if (last < body.length) parts.push({ text: body.slice(last) });
  return parts;
}

/** Text contains only an opaque local reference, never a hidden article UUID. */
export function explicitWorldReferences(body:string){
 return [...body.matchAll(/\[\[([^\[\]|\r\n]{1,200})\|ref-([a-f0-9]{12})\]\]/g)].map(m=>({raw:m[0],label:m[1],key:m[2],index:m.index!}));
}
export function worldPlainText(body:string){
 return body.replace(/\[\[([^\[\]|\r\n]{1,200})\|ref-[a-f0-9]{12}\]\]/g,"$1");
}
export function tokenizeExplicitWorldText(body:string,titles:TitleOption[],selfId:string,links:Record<string,string>):WorldTextPart[]{
 const visible=new Set(titles.map(t=>t.id)),parts:WorldTextPart[]=[];
 let last=0;
 for(const ref of explicitWorldReferences(body)){
   if(ref.index>last)parts.push(...tokenizeWorldText(body.slice(last,ref.index),titles,selfId));
   const target=links[ref.key];
   parts.push({text:ref.label,targetId:target!==selfId&&visible.has(target)?target:undefined});
   last=ref.index+ref.raw.length;
 }
 if(last<body.length)parts.push(...tokenizeWorldText(body.slice(last),titles,selfId));
 return parts;
}
/** Only merge existing references by opaque key; validate every newly assigned target separately. */
export function prepareExplicitReferences(body:string,submitted:unknown,existing:Record<string,string>){
 const refs=explicitWorldReferences(body);
 if(refs.length>60)return null;
 if(submitted!==undefined&&(!submitted||typeof submitted!=="object"||Array.isArray(submitted)))return null;
 const supplied=(submitted??{}) as Record<string,unknown>,result:Record<string,string>={},newTargets:string[]=[];
 if(Object.keys(supplied).length>120)return null;
 for(const ref of refs){
   const requested=supplied[ref.key],old=existing[ref.key];
   if(requested===undefined){if(old)result[ref.key]=old;continue;}
   if(typeof requested!=="string"||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requested))return null;
   result[ref.key]=requested;
   if(requested!==old)newTargets.push(requested);
 }
 return {links:result,newTargets:[...new Set(newTargets)]};
}
