import type { InputHTMLAttributes, ReactNode } from "react";

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string };

export function Field({ label, id, name, ...props }: FieldProps) {
  const inputId = id ?? name;

  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-xs font-medium uppercase tracking-wide text-zinc-400">
        {label}
      </label>
      <input
        id={inputId}
        name={name}
        className="w-full rounded-xl border border-line bg-panel-2 px-3.5 py-2.5 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-500 focus:border-accent/60 focus:ring-2 focus:ring-accent/15"
        {...props}
      />
    </div>
  );
}

export function Alert({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-300">
      {children}
    </p>
  );
}

export function SubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {children}
    </button>
  );
}
