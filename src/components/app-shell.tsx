"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Swords } from "lucide-react";
import type { Role } from "@/db/schema";
import { logoutAction } from "@/lib/actions/auth";
import { APP_NAME, MOBILE_NAV, SECTIONS } from "@/lib/sections";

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
  const sections = SECTIONS.filter((section) => !section.dmOnly || role === "DM");

  return (
    <div className="min-h-dvh lg:flex">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-line bg-panel/60 lg:flex">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <span className="flex size-9 items-center justify-center rounded-xl border border-line bg-panel-2 text-accent">
            <Swords className="size-4.5" />
          </span>
          <span className="text-sm font-semibold tracking-tight">{APP_NAME}</span>
        </div>

        <nav className="flex-1 space-y-1 px-3">
          <Link
            href="/"
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
              isActivePath(pathname, "/")
                ? "bg-accent-soft text-accent"
                : "text-zinc-400 hover:bg-panel-2 hover:text-zinc-200"
            }`}
          >
            <Swords className="size-4" />
            Главная
          </Link>

          {sections.map((section) => (
            <Link
              key={section.href}
              href={section.href}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                isActivePath(pathname, section.href)
                  ? "bg-accent-soft text-accent"
                  : "text-zinc-400 hover:bg-panel-2 hover:text-zinc-200"
              }`}
            >
              <section.icon className="size-4" />
              {section.label}
            </Link>
          ))}
        </nav>

        <div className="border-t border-line p-3">
          <div className="mb-2 px-2">
            <p className="truncate text-sm font-medium">{user.displayName}</p>
            <p className="truncate text-xs text-zinc-500">
              {role === "DM" ? "Мастер игры" : "Игрок"}
            </p>
          </div>
          <form action={logoutAction}>
            <button
              type="submit"
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-zinc-400 transition hover:bg-panel-2 hover:text-zinc-200"
            >
              <LogOut className="size-4" />
              Выйти
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-h-dvh flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-surface/80 px-4 py-3 backdrop-blur lg:hidden">
          <span className="flex items-center gap-2 text-sm font-semibold">
            <Swords className="size-4 text-accent" />
            {APP_NAME}
          </span>
          <form action={logoutAction}>
            <button
              type="submit"
              aria-label="Выйти"
              className="flex size-9 items-center justify-center rounded-xl border border-line bg-panel text-zinc-400 transition hover:text-zinc-200"
            >
              <LogOut className="size-4" />
            </button>
          </form>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-28 pt-6 lg:px-8 lg:pb-12 lg:pt-10">
          {children}
        </main>

        <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-md items-stretch justify-between px-2">
            {MOBILE_NAV.map((item) => {
              const active = isActivePath(pathname, item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex flex-1 flex-col items-center gap-1 rounded-xl py-2.5 text-[11px] transition ${
                    active ? "text-accent" : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  <item.icon className="size-5" />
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
