"use client";
import {PendingButton} from "@/components/pending-button";

import {ActionProgress} from "@/components/navigation-progress";


import type { ReactNode } from "react";
import Link from "@/components/navigation-progress";
import { usePathname } from "next/navigation";
import { Home, LogOut } from "lucide-react";
import type { Role } from "@/db/schema";
import { logoutAction } from "@/lib/actions/auth";
import { APP_NAME, MOBILE_NAV, SECTIONS } from "@/lib/sections";
import { CampaignEmblem, FolioMark } from "@/components/folio";

type AppShellProps = {
  children: ReactNode;
  user: { displayName: string; email: string };
  role: Role;
};

function isActivePath(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function AppShell({ children, user, role }: AppShellProps) {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const sections = SECTIONS.filter((section) => !section.dmOnly || role === "DM");

  return (
    <div className="min-h-dvh lg:flex">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-line bg-chrome lg:flex">
        <Link href="/" aria-label={APP_NAME} className="flex min-h-24 items-center justify-center gap-3 border-b border-line px-5 py-5 text-accent">
          <CampaignEmblem compact className="size-14" />
          {!isHome ? <span className="min-w-0 font-serif text-xl font-semibold leading-tight text-ink">{APP_NAME}</span> : null}
        </Link>

        <nav className="flex-1 space-y-1 px-3 py-4">
          <Link
            href="/"
            aria-current={isActivePath(pathname, "/") ? "page" : undefined}
            className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition ${
              isActivePath(pathname, "/")
                ? "folio-nav-active border-accent/30 bg-accent-soft text-accent"
                : "border-transparent text-muted hover:bg-chrome-2 hover:text-ink"
            }`}
          >
            <Home className="size-4" />
            Главная
          </Link>

          {sections.map((section) => (
            <Link
              key={section.href}
              href={section.href} prefetch={null}
              aria-current={isActivePath(pathname, section.href) ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition ${
                isActivePath(pathname, section.href)
                  ? "folio-nav-active border-accent/30 bg-accent-soft text-accent"
                  : "border-transparent text-muted hover:bg-chrome-2 hover:text-ink"
              }`}
            >
              <FolioMark kind={section.ornament} className="size-5" />
              {section.label}
            </Link>
          ))}
        </nav>

        <div className="border-t border-line p-3">
          <div className="mb-2 px-2">
            <p className="truncate text-sm font-medium">{user.displayName}</p>
            <p className="truncate text-xs text-muted">
              {role === "DM" ? "Мастер игры" : "Игрок"}
            </p>
          </div>
          <form action={logoutAction}><ActionProgress/>
            <PendingButton
              type="submit"
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-muted transition hover:bg-chrome-2 hover:text-ink"
            >
              <LogOut className="size-4" />
              Выйти
            </PendingButton>
          </form>
        </div>
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-surface/95 px-4 py-3 backdrop-blur lg:hidden">
          <Link href="/" aria-label={APP_NAME} className="mr-3 flex min-w-0 items-center gap-2 text-accent">
            <CampaignEmblem compact className="size-9" />
            {!isHome ? <span className="min-w-0 font-serif text-lg font-semibold leading-tight text-ink">{APP_NAME}</span> : null}
          </Link>
          <form action={logoutAction}><ActionProgress/>
            <PendingButton
              type="submit"
              aria-label="Выйти"
              className="flex size-9 items-center justify-center rounded-xl border border-line bg-chrome text-muted transition hover:text-ink"
            >
              <LogOut className="size-4" />
            </PendingButton>
          </form>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-28 pt-6 lg:px-8 lg:pb-12 lg:pt-10">
          {children}
        </main>

        <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-chrome/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-md items-stretch justify-between px-1 sm:px-2">
            {MOBILE_NAV.map((item) => {
              const active = isActivePath(pathname, item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href} prefetch={null}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 border-t-2 py-2.5 text-center text-[10px] leading-tight transition min-[380px]:text-[11px] ${
                    active ? "border-accent text-accent" : "border-transparent text-muted hover:text-ink"
                  }`}
                >
                  {item.ornament ? <FolioMark kind={item.ornament} className="size-5" /> : <item.icon className="size-5" />}
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
