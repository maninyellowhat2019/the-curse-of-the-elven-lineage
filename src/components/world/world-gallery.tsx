"use client";

import { Thumbnail } from "@/components/thumbnail";
import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";

/** A map or illustration can be viewed in its entirety, with native modal focus/ESC. */
export function WorldGallery({ images, originals, title }: { images: string[]; originals:string[]; title: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const [opened,setOpened]=useState(false);
  const current = Math.min(index, Math.max(0, images.length - 1));
  function open(next: number) {
    setIndex(next);
    setOpened(true);
    dialog.current?.showModal();
  }
  function move(delta: number) {
    setIndex((previous) => (previous + delta + images.length) % images.length);
  }
  if (!images.length) return null;
  return (
    <div className="mt-5 space-y-3">
      <button type="button" onClick={() => open(0)} className="group relative block w-full overflow-hidden rounded border border-line bg-panel-2" aria-label={`Увеличить обложку: ${title}`}>
        <img src={originals[0]} decoding="async" alt={title} className="mx-auto max-h-[34rem] w-full object-contain" />
        <span className="absolute bottom-2 right-2 inline-flex items-center gap-2 rounded bg-black/75 px-3 py-2 text-xs text-white"><Maximize2 className="size-4" /> Увеличить</span>
      </button>
      {images.length > 1 && <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {images.slice(1).map((source, i) => <button key={i} type="button" onClick={() => open(i + 1)} aria-label={`Увеличить изображение ${i + 2}`} className="overflow-hidden rounded border border-line bg-panel-2 p-1 hover:border-accent">
          <Thumbnail src={source} alt={`${title}: изображение ${i + 2}`} className="aspect-video w-full object-contain" />
        </button>)}
      </div>}
      <dialog ref={dialog} onClose={()=>setOpened(false)} aria-label={`Галерея: ${title}`} onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}
        onKeyDown={(event) => { if (event.key === "ArrowLeft") { event.preventDefault(); move(-1); } if (event.key === "ArrowRight") { event.preventDefault(); move(1); } }}
        className="fixed inset-0 m-auto max-h-[95dvh] w-[min(96vw,72rem)] max-w-none overflow-auto rounded border border-line bg-surface p-3 text-[#EDE4CE] backdrop:bg-black/80 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="min-w-0 break-words text-sm">{title} · {current + 1} / {images.length}</p>
          <button type="button" autoFocus aria-label="Закрыть галерею" onClick={() => dialog.current?.close()} className="rounded border border-[#687365] p-2"><X className="size-5" /></button>
        </div>
        {opened && <img src={originals[current]} alt={`${title}: изображение ${current + 1}`} className="mx-auto max-h-[72dvh] w-full object-contain" />}
        {images.length > 1 && <div className="mt-3 flex justify-between gap-2">
          <button type="button" onClick={() => move(-1)} className="inline-flex items-center gap-1 rounded border border-[#687365] px-3 py-2 text-sm"><ChevronLeft className="size-4" /> Назад</button>
          <button type="button" onClick={() => move(1)} className="inline-flex items-center gap-1 rounded border border-[#687365] px-3 py-2 text-sm">Вперёд <ChevronRight className="size-4" /></button>
        </div>}
      </dialog>
    </div>
  );
}
