import {requestCounts} from "@/lib/calendar";
import "../folio24.css";
import { Suspense, type ReactNode } from "react";
import Link from "@/components/navigation-progress";
import { Mail } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { requireSession } from "@/lib/auth";

function RequestsLink({ unread }: { unread?: number }) {
  return (
    <Link className="mail24" href="/calendar/requests"
      aria-label={unread === undefined ? "Запросы" : "Запросы · непрочитанных " + unread}>
      <Mail size={20}/><span className="hidden lg:inline">Запросы</span>
      {!!unread && <b>{unread}</b>}
    </Link>
  );
}

async function Notifications({ campaignId, userId }: { campaignId: string; userId: string }) {
  const { unread } = await requestCounts(campaignId, userId);
  return <RequestsLink unread={unread}/>;
}

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireSession();

  return (
    <AppShell
      user={{ displayName: session.user.displayName, email: session.user.email }}
      role={session.role}
      mail={session.campaign ? (
        <Suspense fallback={<RequestsLink/>}>
          <Notifications campaignId={session.campaign.id} userId={session.user.id}/>
        </Suspense>
      ) : <RequestsLink unread={0}/>}
    >
      {children}
    </AppShell>
  );
}
