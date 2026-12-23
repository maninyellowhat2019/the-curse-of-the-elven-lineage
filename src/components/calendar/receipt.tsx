"use client";

import {useEffect} from "react";
import Link from "@/components/navigation-progress";
import {isWorldId} from "@/lib/world-meta";

// Store only a scroll position, never a request, answer or identifier in local storage.
export function Receipt({id,filtered}:{id?:string;filtered:boolean}){
  useEffect(()=>{
    function remember(event:MouseEvent){
      const link=event.target instanceof Element?event.target.closest("a"):null;
      if(!link||!link.pathname.startsWith("/calendar/requests/"))return;
      try{sessionStorage.setItem("folio.request.y",String(window.scrollY))}catch{}
    }
    document.addEventListener("click",remember);
    const frame=requestAnimationFrame(()=>{
      if(!isWorldId(id))return;
      try{
        const y=sessionStorage.getItem("folio.request.y");
        sessionStorage.removeItem("folio.request.y");
        if(y!==null&&Number.isFinite(Number(y)))window.scrollTo(0,Number(y));
      }catch{}
    });
    return ()=>{document.removeEventListener("click",remember);cancelAnimationFrame(frame)};
  },[id]);
  if(!isWorldId(id))return null;
  return <div id="result" className="paper24 pad24" role="status">Изменения сохранены. {filtered&&"Запрос может исчезнуть из этой подборки. "}
    <Link href={"/calendar/requests/"+id} className="underline">Открыть запрос</Link>
  </div>;
}
