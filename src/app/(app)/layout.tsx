import {requestCounts} from "@/lib/calendar";
import "../folio24.css";
import "../folio25.css";
import { Suspense, type ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { requireSession } from "@/lib/auth";

async function Notifications({ campaignId, userId }: { campaignId: string; userId: string }) {
  const { unread } = await requestCounts(campaignId, userId);
  if (!unread) return null;
  return (
    <span className="request-unread24" title={`Непрочитанных запросов — ${unread}`}>
      <span className="sr-only">Непрочитанных запросов {unread}</span>
      <span aria-hidden="true">{unread > 99 ? "99+" : unread}</span>
    </span>
  );
}

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireSession();

  return (
    <AppShell
      user={{ displayName: session.user.displayName, email: session.user.email }}
      role={session.role}
      requestBadge={session.campaign ? (
        <Suspense fallback={null}>
          <Notifications campaignId={session.campaign.id} userId={session.user.id}/>
        </Suspense>
      ) : null}
    >
      {children}
    </AppShell>
  );
}
