"use client";
import {useEffect,useState} from "react";
import {markRequestReadAction} from "@/lib/actions/requests";
export function MarkRead({id,revision}:{id:string;revision:number}){
 const [failed,setFailed]=useState(false);
 useEffect(()=>{let mounted=true;markRequestReadAction(id,revision).catch(()=>{if(mounted)setFailed(true)});return ()=>{mounted=false};},[id,revision]);
 return failed?<button className="text-sm text-accent underline" onClick={()=>markRequestReadAction(id,revision).then(()=>setFailed(false)).catch(()=>setFailed(true))}>Отметить просмотренным</button>:null;
}
