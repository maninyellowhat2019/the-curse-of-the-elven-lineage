"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal, useFormStatus } from "react-dom";
import { CampaignEmblem } from "@/components/folio";

const questions = {
  publish: "Открыть заметку группе?",
  hero: "Удалить персонажа?",
  item: "Удалить предмет?",
  note: "Удалить заметку?",
  meeting: "Удалить встречу?",
  request: "Удалить запрос?",
  article: "Удалить статью?",
  tag: "Удалить тег?",
  counter: "Удалить счётчик?",
  attack: "Удалить атаку?",
  spell: "Удалить заклинание?",
  portrait: "Убрать портрет?",
  image: "Убрать изображение?",
} as const;

const consequences: Partial<Record<keyof typeof questions, string>> = {
  publish: "Весь текст заметки станет доступен всем участникам кампании.",
  hero: "Игровой лист и личные записи персонажа восстановить не получится.",
  tag: "Тег исчезнет из всех статей. Сами статьи сохранятся.",
  request: "Запрос и ответ на него будут удалены.",
  meeting: "Запись о встрече и её сюжет восстановить не получится.",
  counter: "Значение и настройки счётчика будут удалены.",
  attack: "Атака исчезнет из листа после сохранения изменений.",
  spell: "Заклинание исчезнет из листа после сохранения изменений.",
  portrait: "Портрет исчезнет из карточки после сохранения изменений.",
  image: "Изображение исчезнет после сохранения изменений.",
};

type Props = {
  kind: keyof typeof questions;
  objectName: string;
  children: ReactNode;
  title?: string;
  ariaLabel?: string;
  className?: string;
  disabled?: boolean;
  onConfirm?: () => void;
};

// Mount a single dialog on demand, outside the surrounding form or resource
// dialog. The trigger never submits. Only the explicit confirmation can do so.
export function ConfirmDeleteButton({
  kind, objectName, children, title, ariaLabel, className, disabled, onConfirm,
}: Props) {
  const {pending} = useFormStatus();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const remove = kind === "portrait" || kind === "image";
  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);

  function confirmAction() {
    if (!dialog.current?.open || pending || disabled || trigger.current?.matches(":disabled")) return;
    dialog.current.close();
    if (onConfirm) onConfirm();
    else trigger.current?.form?.requestSubmit();
  }

  return <>
    <button ref={trigger} type="button" disabled={pending || disabled} aria-busy={pending}
      aria-haspopup="dialog" title={title} aria-label={ariaLabel}
      onClick={() => setOpen(true)}
      className={className ?? "rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-300 transition hover:bg-red-500/20"}>
      {pending ? <span className="inline-flex items-center gap-1">
        <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin"/>
        <span className="sr-only">Сохраняем…</span>
      </span> : children}
    </button>
    {open && createPortal(
      <dialog ref={dialog} className="delete-dialog24" aria-labelledby={id} aria-describedby={id+"-description"}
        onCancel={event => {
          // A portal is still a child in React. Escape must not close the
          // resource editor underneath this confirmation.
          event.stopPropagation();
          event.preventDefault();
          event.currentTarget.close();
        }}
        onClose={event => {event.stopPropagation(); setOpen(false);}}
        onClick={event => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}>
        <div>
          <div className="delete-emblem24" aria-hidden="true"><CampaignEmblem compact className="size-11"/></div>
          <h2 id={id}>{questions[kind]}</h2>
          <div id={id+"-description"}>
            {objectName.trim() && <p className="delete-name24">{objectName}</p>}
            <p>{consequences[kind] ?? "После удаления восстановить запись не получится."}</p>
          </div>
          <div className="delete-actions24">
            <button type="button" className="btn24" onClick={() => dialog.current?.close()}>Отмена</button>
            <button type="button" className="btn24" disabled={pending || disabled} onClick={confirmAction}>
              {kind === "publish" ? "Опубликовать" : remove ? "Убрать" : "Удалить"}
            </button>
          </div>
        </div>
      </dialog>, document.body)}
  </>;
}
