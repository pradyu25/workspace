"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { playUiSound } from "@/lib/ui/sound";

interface WorkspaceTab {
  href: string;
  label: string;
}

const MAX_TABS = 7;
const STORAGE_KEY = "peerup-open-tabs";

const ROUTE_LABELS: Record<string, string> = {
  "/workspace": "Command Center",
  "/my-work": "My Work",
  "/intake": "Intake",
  "/calendar": "Calendar",
  "/projects": "Projects",
  "/sprints": "Sprints",
  "/goals": "Goals & OKRs",
  "/time": "Time Tracking",
  "/workload": "Workload",
  "/approvals": "Approvals",
  "/automations": "Automations",
  "/messages": "Messages",
  "/documents": "Documents",
  "/files": "Files",
  "/reports": "Reports",
  "/team": "Team",
  "/admin": "Admin",
  "/settings": "Settings",
};

function labelForPath(pathname: string): string {
  if (ROUTE_LABELS[pathname]) return ROUTE_LABELS[pathname];
  if (pathname.startsWith("/projects/")) return "Project";
  const seg = pathname.split("/").filter(Boolean).pop() ?? "Tab";
  return seg.charAt(0).toUpperCase() + seg.slice(1).replace(/-/g, " ");
}

export function WorkspaceTabs() {
  const pathname = usePathname();
  const router = useRouter();
  const [tabs, setTabs] = useState<WorkspaceTab[]>([]);

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as WorkspaceTab[];
        if (Array.isArray(parsed)) {
          window.requestAnimationFrame(() => setTabs(parsed.slice(0, MAX_TABS)));
        }
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!pathname) return;
    const label = labelForPath(pathname);
    window.requestAnimationFrame(() => {
      setTabs((prev) => {
        if (prev.some((t) => t.href === pathname)) return prev;
        const next = [...prev, { href: pathname, label }].slice(-MAX_TABS);
        try {
          window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    });
  }, [pathname]);

  function closeTab(href: string) {
    playUiSound("tick");
    setTabs((prev) => {
      const next = prev.filter((t) => t.href !== href);
      try {
        window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      if (href === pathname && next.length > 0) {
        router.push(next[next.length - 1].href);
      }
      return next;
    });
  }

  if (tabs.length <= 1) return null;

  return (
    <div
      role="tablist"
      aria-label="Open workspace tabs"
      className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-[var(--border-default)] bg-[var(--bg-glass)] px-4 py-1.5 backdrop-blur-md sm:px-6"
    >
      {tabs.map((tab) => {
        const active = tab.href === pathname;
        return (
          <div
            key={tab.href}
            role="tab"
            aria-selected={active}
            className={cn(
              "group flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-all",
              active
                ? "border-[var(--border-chrome)] bg-[var(--bg-surface)] text-[var(--text-main)] shadow-[var(--shadow-sm)]"
                : "border-transparent text-[var(--text-subtle)] hover:border-[var(--border-default)] hover:bg-[var(--bg-subtle)]/70 hover:text-[var(--text-main)]"
            )}
          >
            <Link href={tab.href} onClick={() => playUiSound("tick")} className="whitespace-nowrap">
              {tab.label}
            </Link>
            {tabs.length > 1 && (
              <button
                type="button"
                aria-label={`Close ${tab.label} tab`}
                onClick={() => closeTab(tab.href)}
                className="rounded p-0.5 opacity-60 transition-opacity hover:bg-[var(--bg-subtle)] hover:opacity-100"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
