"use client";
import {useActionState,useState} from "react";
import {respondAction} from "@/lib/actions/requests";
import {REQUEST_ANSWER_LIMIT} from "@/lib/request-input";
import {ActionProgress} from "@/components/navigation-progress";
export function Reply({id,revision,answer,done,from,page}:{
  id:string;revision:number;answer:string;done:boolean;from:string;page:number
}){
  const [text,set]=useState(answer);
  const [editingVersion]=useState(revision);
  const [state,submit,pending]=useActionState(respondAction,{});
  return <form className="space-y-3 mt-4" action={submit}>
    <ActionProgress/>
    <input type="hidden" name="id" value={id}/>
    <input type="hidden" name="revision" value={editingVersion}/>
    <input type="hidden" name="from" value={from}/>
    <input type="hidden" name="page" value={page}/>
    {!done&&<label className="block">{answer?"Изменить ответ":"Написать ответ"}
      <textarea className="mt-2 block w-full bg-panel-2 rounded-xl p-3 border border-line" name="answer" rows={5}
        value={text} onChange={e=>set(e.target.value)} readOnly={pending} maxLength={REQUEST_ANSWER_LIMIT}/>
    </label>}
    {state.error&&<p className="err24" role="alert">{state.error}</p>}
    {pending&&<p role="status">Сохраняем…</p>}
    <fieldset disabled={pending} className="flex flex-wrap gap-2">
      {done?<button className="btn24 primary24" name="op" value="reopen">Вернуть в работу</button>:<>
        <button className="btn24 primary24" name="op" value="resolve">{answer&&text===answer?"Завершить":"Ответить и завершить"}</button>
        <button className="btn24" name="op" value="answer">Ответить и оставить открытым</button>
      </>}
    </fieldset>
  </form>
}
