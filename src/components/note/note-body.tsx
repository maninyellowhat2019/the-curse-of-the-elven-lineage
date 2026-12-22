"use client";
import {ActionProgress} from "@/components/navigation-progress";

import {useActionState} from "react";
import {noteLines,noteInline} from "@/lib/note-text";
import {toggleNoteTaskAction} from "@/lib/actions/notes";
function Inline({text}:{text:string}) {return <>{noteInline(text).map((p,i)=>p.kind==="bold"?<strong key={i}>{p.text}</strong>:p.kind==="italic"?<em key={i}>{p.text}</em>:<span key={i}>{p.text}</span>)}</>}
export function NoteBody({body,id,editable,version}:{body:string;id:string;editable:boolean;version:string}){
 const [state,action,pending]=useActionState(toggleNoteTaskAction,{});
 return <div className="folio-journal-prose space-y-1 break-words text-base text-ink">
 {state.error&&<p role="alert" className="text-sm text-danger-ink">{state.error}</p>}
 {noteLines(body).map(l=>l.kind==="task"?<form key={l.index} action={action} className="flex items-start gap-2"><ActionProgress/><input type="hidden" name="id" value={id}/><input type="hidden" name="version" value={version}/><input type="hidden" name="index" value={l.index}/><button type="submit" disabled={!editable||pending} role="checkbox" aria-checked={l.checked} aria-label={l.text} className="flex size-8 shrink-0 items-center justify-center rounded-md border border-line bg-panel-2 text-accent disabled:opacity-70">{l.checked?"✓":""}</button><span className={l.checked?"pt-1 line-through text-muted":"pt-1"}><Inline text={l.text}/></span></form>:l.kind==="heading"?<h2 key={l.index} className="mt-4 font-serif text-xl font-semibold"><Inline text={l.text}/></h2>:<p key={l.index} className="whitespace-pre-wrap">{l.kind==="bullet"?"• ":""}{l.text?<Inline text={l.text}/>: "\u00a0"}</p>)}
 </div>;
}
