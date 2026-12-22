"use client";
import {useEffect,useState,useTransition} from "react";
import {markRequestReadAction} from "@/lib/actions/requests";
export function MarkRead({id,revision}:{id:string;revision:number}){
 const [failed,setFailed]=useState(false);
 const [pending,startTransition]=useTransition();
 useEffect(()=>{let mounted=true;markRequestReadAction(id,revision).catch(()=>{if(mounted)setFailed(true)});return ()=>{mounted=false};},[id,revision]);
 return failed?<button className="text-sm text-accent underline" disabled={pending} aria-busy={pending} onClick={()=>startTransition(async()=>{try{await markRequestReadAction(id,revision);setFailed(false)}catch{setFailed(true)}})}>{pending?"Отмечаем…":"Отметить просмотренным"}</button>:null;
}
