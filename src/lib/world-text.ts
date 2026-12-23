type TitleOption = { id: string; title: string };
export type WorldTextPart = { text: string; targetId?: string };

type Branch = { children?: Map<string, Branch>; end?: { targetId?: string } };
const word = /[\p{L}\p{N}\p{M}_]/u;

// Single-code-point Unicode folding, without expanding ligatures or ß to "ss".
function fold(char: string) {
  if (char === "ı" || char === "İ") return char;
  const upper = char.toUpperCase();
  return [...upper].length === 1 ? upper.toLowerCase() : char.toLowerCase();
}

/** Build the dictionary once, even when explicit links split the text. */
function indexTitles(titles: TitleOption[], selfId: string): Branch {
  const root: Branch = {};
  for (const { id, title: raw } of titles) {
    const title = raw.trim();
    if (title.length < 3) continue;
    let node = root;
    for (const char of title) {
      const key = fold(char);
      node.children ??= new Map();
      let next = node.children.get(key);
      if (!next) node.children.set(key, next = {});
      node = next;
    }
    // A longer ambiguous title still suppresses a shorter nested match.
    if (node.end) node.end.targetId = undefined;
    else node.end = { targetId: id === selfId ? undefined : id };
  }
  return root;
}

function appendText(text: string, root: Branch, parts: WorldTextPart[]) {
  if (!root.children) { parts.push({ text }); return; }
  const chars = Array.from(text);
  const keys = chars.map(fold);
  let last = 0;
  for (let i = 0; i < chars.length; i++) {
    if (i && word.test(chars[i - 1])) continue;
    let node: Branch | undefined = root;
    let end = i, targetId: string | undefined;
    for (let j = i; j < chars.length; j++) {
      node = node.children?.get(keys[j]);
      if (!node) break;
      if (node.end && (j + 1 === chars.length || !word.test(chars[j + 1]))) {
        end = j + 1;
        targetId = node.end.targetId;
      }
    }
    if (end === i) continue;
    if (last < i) parts.push({ text: chars.slice(last, i).join("") });
    const label = chars.slice(i, end).join("");
    parts.push({ text: label, targetId });
    last = end;
    i = end - 1;
  }
  if (last < chars.length) parts.push({ text: chars.slice(last).join("") });
}

export function tokenizeWorldText(body: string, titles: TitleOption[], selfId: string): WorldTextPart[] {
  const parts: WorldTextPart[] = [];
  appendText(body, indexTitles(titles, selfId), parts);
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
 const dictionary=indexTitles(titles,selfId);
 const visible=new Set(titles.map(t=>t.id)),parts:WorldTextPart[]=[];
 let last=0;
 for(const ref of explicitWorldReferences(body)){
   if(ref.index>last)appendText(body.slice(last,ref.index),dictionary,parts);
   const target=links[ref.key];
   parts.push({text:ref.label,targetId:target!==selfId&&visible.has(target)?target:undefined});
   last=ref.index+ref.raw.length;
 }
 if(last<body.length)appendText(body.slice(last),dictionary,parts);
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
