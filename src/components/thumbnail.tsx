"use client";
import { useEffect, useRef, useState } from "react";
import { THUMB_BATCH } from "@/lib/media-url";

type Entry = {file:string; original:string; show:(value:string)=>void};
const pending = new Map<string,Set<Entry>>();
let scheduled = false;

// Only visible thumbnails from the same frame and resource type are grouped.
// No module-level cache of user data. Single files keep the native image path.
async function load(kind:string, entries:Entry[]) {
  if (entries.length === 1) return entries[0].show(entries[0].original);
  const files = [...new Set(entries.map(e=>e.file))].sort();
  const params = new URLSearchParams({kind});
  for (const file of files) params.append("file",file);
  const incomplete = new Set(entries);
  try {
    const response = await fetch("/api/media/thumbs?"+params);
    if (response.status === 404) return;
    if (!response.ok || !response.body) throw new Error();
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let partial = "";
    while (true) {
      const {value,done} = await reader.read();
      if (done) break;
      const lines = (partial+value).split("\n");
      partial = lines.pop()!;
      for (const line of lines) {
        const [file,bytes]:[string,string] = JSON.parse(line);
        for (const entry of incomplete) {
          if (entry.file !== file) continue;
          entry.show(bytes ? "data:image/webp;base64,"+bytes : entry.original);
          incomplete.delete(entry);
        }
      }
    }
    // A missing entry was not authorized. Do not request it again.
  } catch {
    // Older browsers or network interruptions: the single route also checks access.
    for (const entry of incomplete) entry.show(entry.original);
  }
}

function flush() {
  scheduled = false;
  for (const [kind,set] of pending) {
    const entries = Array.from(set);
    for (let i=0;i<entries.length;i+=THUMB_BATCH) void load(kind,entries.slice(i,i+THUMB_BATCH));
  }
  pending.clear();
}

type Props = {src:string;alt:string;className?:string};
export function Thumbnail({src,alt,className}:Props) {
  const ref=useRef<HTMLImageElement>(null);
  const [image,setImage]=useState<{src:string;data:string}>();
  const local=src.startsWith("data:");
  useEffect(()=>{
    const element=ref.current;
    if (!element || local) return;
    let active=true;
    const show=(data:string)=>{if(active)setImage({src,data})};
    const match=/^\/api\/media\/(characters|items|world)\/([^/]+)\/(cover|[0-5])\/thumb(?:\?|$)/.exec(src);
    if (!match || !window.IntersectionObserver || !window.TextDecoderStream) {show(src);return;}
    const [,kind,id,slot]=match;
    const entry={file:id+"."+slot,original:src,show};
    const observer=new IntersectionObserver(events=>{
      if (!active || !events.some(event=>event.isIntersecting)) return;
      observer.disconnect();
      if (!pending.has(kind)) pending.set(kind,new Set());
      pending.get(kind)!.add(entry);
      if (!scheduled) {scheduled=true;requestAnimationFrame(flush);}
    },{rootMargin:"320px"});
    observer.observe(element);
    return ()=>{active=false;observer.disconnect();pending.get(kind)?.delete(entry)};
  },[src,local]);
  const data=local ? src : image?.src===src ? image.data : undefined;
  return <img ref={ref} alt={alt} className={className} decoding="async" src={data}/>;
}
