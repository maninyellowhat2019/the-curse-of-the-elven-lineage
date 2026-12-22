import {LoaderCircle} from "lucide-react";
export function SectionLoading({title}:{title:string}){
 return <section role="status" aria-live="polite" className="space-y-5">
  <span className="folio-progress" aria-hidden="true"/>
  <h1 className="flex items-center gap-2 font-serif text-3xl font-semibold text-ink"><LoaderCircle className="size-6 text-accent motion-safe:animate-spin" aria-hidden="true"/>{title}</h1>
  <div className="h-14 rounded-xl border border-line bg-panel motion-safe:animate-pulse" aria-hidden="true"/>
  <div className="space-y-3" aria-hidden="true">{Array.from({length:3},(_,i)=><div key={i} className="folio-frame flex gap-4 rounded-2xl border border-line bg-panel p-4 motion-safe:animate-pulse"><div className="size-14 shrink-0 rounded-xl bg-panel-2"/><div className="flex-1 space-y-3"><div className="h-4 w-2/3 rounded bg-panel-2"/><div className="h-3 w-1/2 rounded bg-panel-2"/></div></div>)}</div>
 </section>;
}
