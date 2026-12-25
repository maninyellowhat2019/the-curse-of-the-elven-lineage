"use client";
import { useActionState, useRef } from "react";
import { Eye, EyeOff } from "lucide-react";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { PendingButton } from "@/components/pending-button";
import { setNoteVisibilityAction } from "@/lib/actions/notes";

type Props = { id: string; revision: number; isPublic: boolean; title: string };

export function NoteVisibility({ id, revision, isPublic, title }: Props) {
  const confirmation = useRef<HTMLButtonElement>(null);
  const [state, action] = useActionState(setNoteVisibilityAction, {});
  const style = "inline-flex items-center gap-2 min-h-11 rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-ink hover:border-accent/40";
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="revision" value={revision} />
      <input type="hidden" name="visibility" value={isPublic ? "private" : "public"} />
      {isPublic ? (
        <PendingButton type="submit" className={style}>
          <EyeOff size={16}/> Сделать личной
        </PendingButton>
      ) : (
        <>
          <button type="submit" name="publish" value="yes" hidden ref={confirmation}/>
          <ConfirmDeleteButton kind="publish" objectName={title} className={style}
            onConfirm={() => confirmation.current?.click()}>
            <Eye size={16}/> Сделать публичной
          </ConfirmDeleteButton>
        </>
      )}
      {state.error && <p className="text-sm text-danger-ink" role="alert">{state.error}</p>}
    </form>
  );
}
