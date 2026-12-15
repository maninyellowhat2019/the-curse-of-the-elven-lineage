"use client";
import {useFormStatus} from "react-dom";
import type {ButtonHTMLAttributes} from "react";
export function PendingButton({children,disabled,...props}:ButtonHTMLAttributes<HTMLButtonElement>){
 const {pending}=useFormStatus();
 return <button type="submit" {...props} disabled={disabled||pending} aria-busy={pending}>{pending?"Сохраняем…":children}</button>;
}
