"use client";
import NextLink,{useLinkStatus} from "next/link";
import {useFormStatus} from "react-dom";
import {type ComponentProps} from "react";

export function ProgressLine({label="Загрузка…"}:{label?:string}) {
  return <span role="status" aria-live="polite" className="folio-progress"><span className="sr-only">{label}</span></span>;
}

function LinkStatus() {
  const {pending}=useLinkStatus();
  return pending?<ProgressLine/>:null;
}

// Do not prefetch every detailed article/item on a long list. The segment loading
// UI and progress indicator handle uncached navigation, including on mobile.
export default function Link({children,prefetch,...props}:ComponentProps<typeof NextLink>) {
  return <NextLink {...props} prefetch={prefetch===undefined?false:prefetch}>{children}<LinkStatus/></NextLink>;
}

export function ActionProgress() {
  const {pending}=useFormStatus();
  return pending?<ProgressLine label="Выполняем действие…"/>:null;
}
