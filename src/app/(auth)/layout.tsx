import type { ReactNode } from "react";
import { CampaignEmblem } from "@/components/folio";
import { APP_NAME } from "@/lib/sections";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <CampaignEmblem className="size-28 text-accent" />
          <h1 className="max-w-xs font-serif text-4xl font-semibold leading-tight text-ink">{APP_NAME}</h1>
        </div>
        {children}
      </div>
    </main>
  );
}
