"use client";
import {useFormStatus} from "react-dom";
import {LoaderCircle} from "lucide-react";
import type {ButtonHTMLAttributes} from "react";
export function PendingButton({children,disabled,pendingLabel="Выполняем…",...props}:ButtonHTMLAttributes<HTMLButtonElement>&{pendingLabel?:string}){
 const {pending}=useFormStatus();
 return <button type="submit" {...props} disabled={disabled||pending} aria-busy={pending}>
   {pending?<span className="inline-flex items-center gap-1"><LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin"/>{props["aria-label"]?<span className="sr-only">{pendingLabel}</span>:pendingLabel}</span>:children}
 </button>;
}
