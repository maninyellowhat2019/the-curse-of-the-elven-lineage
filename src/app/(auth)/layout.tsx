import type { ReactNode } from "react";
import { Swords } from "lucide-react";
import { APP_NAME, APP_TAGLINE } from "@/lib/sections";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl border border-line bg-panel-2 text-accent">
            <Swords className="size-6" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">{APP_NAME}</h1>
            <p className="mt-1 text-sm text-zinc-400">{APP_TAGLINE}</p>
          </div>
        </div>
        {children}
      </div>
    </main>
  );
}
