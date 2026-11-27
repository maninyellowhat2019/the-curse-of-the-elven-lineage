import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { requireSession } from "@/lib/auth";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireSession();

  return (
    <AppShell
      user={{ displayName: session.user.displayName, email: session.user.email }}
      role={session.role}
    >
      {children}
    </AppShell>
  );
}
