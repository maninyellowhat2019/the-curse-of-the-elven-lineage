"use client";
import {ActionProgress} from "@/components/navigation-progress";

import {useActionState,useState} from "react";
import Link from "@/components/navigation-progress";
import type {MeetingLinkGroups} from "@/lib/meeting-links";
import {changeMeetingLinkAction} from "@/lib/actions/meetings";
export function MeetingLinks({groups,id,revision}:{groups:MeetingLinkGroups;id:string;revision:number}){
 const [state,action,pending]=useActionState(changeMeetingLinkAction,{});
 const [editing,setEditing]=useState(false);
 const btn="min-h-10 rounded-lg border border-line bg-panel-2 px-3 py-2 text-sm disabled:opacity-50";
 return <section className="folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel p-4 sm:p-6 space-y-3">
 <div className="flex items-center justify-between gap-2"><h2 className="font-serif text-xl font-semibold">Связанные материалы</h2><button className={btn} type="button" onClick={()=>setEditing(v=>!v)}>{editing?"Готово":"Изменить связи"}</button></div>
 {state.error&&<p role="alert" className="text-danger-ink text-sm">{state.error}</p>}
 {pending&&<p role="status" className="text-sm text-muted">Сохраняем…</p>}
 {groups.map(g=><div key={g.kind} className="space-y-2 border-t border-line pt-3"><h3 className="font-medium">{g.title}</h3>
 {g.rows.length===0&&<p className="text-sm text-muted">Нет доступных связей.</p>}
 {g.rows.map(r=><div key={r.id} className="flex items-center justify-between gap-2"><Link className="break-words text-accent underline underline-offset-2" href={g.href+r.id}>{r.label}</Link>{editing&&<form action={action}><ActionProgress/><input type="hidden" name="id" value={id}/><input type="hidden" name="revision" value={revision}/><input type="hidden" name="kind" value={g.kind}/><input type="hidden" name="target" value={r.id}/><button name="op" value="remove" disabled={pending} className={btn}>Убрать</button></form>}</div>)}
 {editing&&<form action={action} className="flex flex-wrap gap-2"><ActionProgress/><input type="hidden" name="id" value={id}/><input type="hidden" name="revision" value={revision}/><input type="hidden" name="kind" value={g.kind}/><select name="target" aria-label={"Добавить: "+g.title} required className="min-w-0 flex-1 rounded-lg border border-line bg-panel-2 px-2 py-2" defaultValue=""><option value="" disabled>Выберите…</option>{g.options.filter(o=>!g.rows.some(r=>r.id===o.id)).map(o=><option key={o.id} value={o.id}>{o.label}</option>)}</select><button name="op" value="add" disabled={pending||!g.options.some(o=>!g.rows.some(r=>r.id===o.id))} className={btn}>Добавить</button></form>}
 </div>)}
 </section>;
}
