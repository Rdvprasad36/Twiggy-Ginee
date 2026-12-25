"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, MapPin, MessageSquare, ReceiptText, User } from "lucide-react";
import { api } from "@/lib/api";

export function NavHeader({ userEmail, userCity }: { userEmail?: string | null; userCity?: string }) {
  const pathname = usePathname();
  const router = useRouter();

  const links = [
    { href: "/chat", label: "Genie", icon: MessageSquare },
    { href: "/orders", label: "Orders", icon: ReceiptText },
    { href: "/profile", label: "Profile", icon: User },
  ];

  async function handleLogout() {
    await api.logout().catch(() => undefined);
    router.push("/login");
  }

  return (
    <header
      className="sticky top-0 z-30 border-b px-4 py-2.5 shadow-[0_1px_12px_rgba(252,128,25,0.08)] backdrop-blur"
      style={{
        backgroundColor: "var(--surface-elevated)",
        borderColor: "var(--border)",
      }}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
        <Link href="/chat" className="flex items-center gap-2.5 font-bold tracking-tight">
          <img
            src="/images/logo.svg"
            alt="Twiggy Genie logo"
            className="h-9 w-9 rounded-xl object-cover shadow-sm"
          />
          <div className="flex flex-col leading-none">
            <span
              className="text-lg font-bold"
              style={{ fontFamily: "var(--font-display)", color: "var(--ink)" }}
            >
              Twiggy <span style={{ color: "var(--brand)" }}>Genie</span>
            </span>
            {userCity && (
              <span
                className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium"
                style={{ color: "var(--ink-muted)" }}
              >
                <MapPin className="h-3 w-3" style={{ color: "var(--brand)" }} aria-hidden="true" />
                {userCity}
              </span>
            )}
          </div>
        </Link>

        <nav className="flex items-center gap-1" aria-label="Main navigation">
          {links.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors"
                style={{
                  backgroundColor: active ? "var(--brand-soft)" : "transparent",
                  color: active ? "var(--brand)" : "var(--ink-muted)",
                }}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">{label}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={handleLogout}
            title={userEmail ? `Log out (${userEmail})` : "Log out"}
            className="ml-1 flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm transition-colors hover:opacity-75"
            style={{ color: "var(--ink-muted)" }}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span className="sr-only">Log out</span>
          </button>
        </nav>
      </div>
    </header>
  );
}
