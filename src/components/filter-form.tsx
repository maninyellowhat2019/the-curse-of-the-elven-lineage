"use client";
import {useRouter} from "next/navigation";
import {createContext,useContext,useTransition,type ComponentProps} from "react";
import {ProgressLine} from "./navigation-progress";

const FilterPending=createContext(false);
export function FilterForm({action,children,...props}:Omit<ComponentProps<"form">,"action">&{action:string}){
 const router=useRouter(),[pending,startTransition]=useTransition();
 return <FilterPending.Provider value={pending}><form {...props} action={action} method="get" aria-busy={pending} onSubmit={event=>{
  event.preventDefault();
  if(pending)return;
  const data=new FormData(event.currentTarget);
  const query=new URLSearchParams();
  for(const [key,value] of data)if(typeof value==="string"&&value!=="")query.append(key,value);
  startTransition(()=>router.push(action+(query.size?"?"+query.toString():"")));
 }}>{children}{pending&&<ProgressLine label="Применяем фильтры…"/>}</form></FilterPending.Provider>;
}
export function FilterButton({children,disabled,...props}:ComponentProps<"button">){
 const pending=useContext(FilterPending);
 return <button type="submit" {...props} disabled={disabled||pending} aria-busy={pending}>{pending?"Загрузка…":children}</button>;
}
