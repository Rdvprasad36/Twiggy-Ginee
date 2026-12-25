"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, MessageSquare, ReceiptText, User } from "lucide-react";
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
      className="sticky top-0 z-30 border-b px-4 py-2.5"
      style={{
        backgroundColor: "var(--surface-elevated)",
        borderColor: "var(--border)",
      }}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
        <Link href="/chat" className="flex items-center gap-2 font-bold tracking-tight">
          <span
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold text-white"
            style={{ backgroundColor: "var(--leaf)" }}
          >
            TG
          </span>
          <span className="text-lg" style={{ fontFamily: "var(--font-display)" }}>
            Twiggy Genie
          </span>
          {userCity && (
            <span
              className="hidden rounded-full px-2 py-0.5 text-xs font-medium sm:inline-block"
              style={{ backgroundColor: "var(--surface-muted)", color: "var(--ink-muted)" }}
            >
              {userCity}
            </span>
          )}
        </Link>

        <nav className="flex items-center gap-1" aria-label="Main navigation">
          {links.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors"
                style={{
                  backgroundColor: active ? "var(--surface-muted)" : "transparent",
                  color: active ? "var(--leaf)" : "var(--ink-muted)",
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
            className="ml-1 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm transition-colors hover:opacity-80"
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
