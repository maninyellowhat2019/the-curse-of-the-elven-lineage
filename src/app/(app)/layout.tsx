import {requestCounts} from "@/lib/calendar";
import "../folio24.css";
import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { requireSession } from "@/lib/auth";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireSession();

  return (
    <AppShell
      user={{ displayName: session.user.displayName, email: session.user.email }}
      role={session.role}
      unread={session.campaign?(await requestCounts(session.campaign.id,session.user.id)).unread:0}
    >
      {children}
    </AppShell>
  );
}
