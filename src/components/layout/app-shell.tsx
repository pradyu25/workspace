"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  Activity,
  BarChart3,
  Bell,
  Calendar,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Command,
  FileText,
  FolderKanban,
  HardDrive,
  Home,
  Keyboard,
  Menu,
  MessageSquare,
  Monitor,
  Moon,
  Plus,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Sun,
  Users,
  Workflow,
  X,
  LogOut,
} from "lucide-react";
import { BrandMark, Button, Input, Modal } from "@/components/ui/primitives";
import { useTheme } from "@/components/providers";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";

const NAV_ITEMS = [
  { href: "/workspace", label: "Home", icon: Home },
  { href: "/my-work", label: "My Work", icon: CheckSquare },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/calendar", label: "Calendar", icon: Calendar },
  { href: "/messages", label: "Messages", icon: MessageSquare },
  { href: "/files", label: "Files", icon: HardDrive },
  { href: "/documents", label: "Documents", icon: FileText },
  { href: "/approvals", label: "Approvals", icon: ShieldCheck },
  { href: "/workload", label: "Workload", icon: Activity },
  { href: "/reports", label: "Reports", icon: BarChart3 },
  { href: "/automations", label: "Automations", icon: Workflow },
  { href: "/team", label: "Team", icon: Users },
  { href: "/admin", label: "Administration", icon: Shield },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((open) => !open);
      } else if (event.key === "?" && !(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)) {
        event.preventDefault();
        setShortcutsOpen((open) => !open);
      } else if (event.key === "Escape") {
        setCommandOpen(false);
        setShortcutsOpen(false);
        setQuickCreateOpen(false);
        setMobileOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function handleSignOut() {
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      await createClient().auth.signOut();
    }
    router.push("/login");
  }

  const activeNav = NAV_ITEMS.find((item) =>
    item.href === "/workspace" ? pathname === "/workspace" : pathname.startsWith(item.href)
  );

  const filteredCommands = NAV_ITEMS.filter((item) =>
    item.label.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const sidebarContent = (isMobile = false) => (
    <aside
      aria-label="Workspace navigation"
      className={cn(
        "flex h-full flex-col bg-[var(--bg-sidebar)] text-[var(--text-sidebar)] transition-[width] duration-200",
        isMobile ? "w-64" : collapsed ? "w-[72px]" : "w-60"
      )}
    >
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
        <Link href="/workspace" className="flex min-w-0 items-center gap-2.5">
          <BrandMark size={32} />
          {(!collapsed || isMobile) && (
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-white">Peerup Collective</span>
              <span className="block truncate text-[11px] text-[var(--text-sidebar-muted)]">
                Enterprise Portal
              </span>
            </span>
          )}
        </Link>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-[var(--text-sidebar-muted)] hover:bg-[var(--bg-sidebar-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="rounded-lg p-1.5 text-[var(--text-sidebar-muted)] hover:bg-[var(--bg-sidebar-hover)]"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3">
        {NAV_ITEMS.map((item) => {
          const active =
            item.href === "/workspace" ? pathname === "/workspace" : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              title={collapsed && !isMobile ? item.label : undefined}
              className={cn(
                "flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm font-medium transition-colors",
                active
                  ? "bg-[var(--bg-sidebar-active)] text-white"
                  : "text-[var(--text-sidebar-muted)] hover:bg-[var(--bg-sidebar-hover)] hover:text-white"
              )}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" />
              {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-2.5 space-y-1">
        <Link
          href="/privacy-center"
          className="flex h-9 items-center gap-3 rounded-lg px-2.5 text-xs text-[var(--text-sidebar-muted)] hover:bg-[var(--bg-sidebar-hover)] hover:text-white"
        >
          <ShieldCheck className="h-4 w-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Privacy Center</span>}
        </Link>
        <button
          type="button"
          onClick={handleSignOut}
          className="flex h-9 w-full items-center gap-3 rounded-lg px-2.5 text-xs text-[var(--text-sidebar-muted)] hover:bg-[var(--bg-sidebar-hover)] hover:text-white"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Sign out</span>}
        </button>
      </div>
    </aside>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--bg-app)]">
      <div className="hidden lg:block">{sidebarContent(false)}</div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Close overlay"
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 h-full">{sidebarContent(true)}</div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center gap-3 border-b border-[var(--border-default)] bg-[var(--bg-surface)] px-4 sm:px-6">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="grid h-9 w-9 place-items-center rounded-lg border border-[var(--border-default)] text-[var(--text-main)] lg:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>

          <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-xs text-[var(--text-subtle)] sm:flex">
            <Link href="/workspace" className="hover:text-[var(--text-main)]">
              Peerup
            </Link>
            <span>/</span>
            <span className="truncate font-medium text-[var(--text-main)]">
              {activeNav?.label ?? "Workspace"}
            </span>
          </nav>

          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            aria-label="Open search and command palette"
            className="ml-auto flex h-9 w-full max-w-xs items-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-app)] px-3 text-xs text-[var(--text-subtle)] hover:border-[var(--border-strong)]"
          >
            <Search className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Search workspace...</span>
            <kbd className="ml-auto hidden rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-medium sm:inline-flex items-center gap-0.5">
              <Command className="h-2.5 w-2.5" />K
            </kbd>
          </button>

          <div className="relative">
            <Button size="sm" onClick={() => setQuickCreateOpen((v) => !v)}>
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Create</span>
            </Button>
            {quickCreateOpen && (
              <div className="absolute right-0 mt-2 w-48 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-1.5 shadow-[var(--shadow-lg)] z-40">
                {[
                  { label: "New daily task", href: "/my-work" },
                  { label: "New team", href: "/team" },
                  { label: "New project", href: "/projects" },
                  { label: "New document", href: "/documents" },
                  { label: "New approval", href: "/approvals" },
                  { label: "Schedule meeting", href: "/calendar" },
                  { label: "New automation", href: "/automations" },
                ].map((action) => (
                  <Link
                    key={action.label}
                    href={action.href}
                    onClick={() => setQuickCreateOpen(false)}
                    className="block rounded-lg px-3 py-2 text-xs font-medium text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
                  >
                    {action.label}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            aria-label="Keyboard shortcuts"
            className="hidden h-9 w-9 place-items-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] md:grid"
          >
            <Keyboard className="h-4 w-4" />
          </button>

          <button
            type="button"
            aria-label="Cycle color theme"
            onClick={() => setTheme(theme === "light" ? "dark" : theme === "dark" ? "system" : "light")}
            className="grid h-9 w-9 place-items-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
            title={`Theme: ${theme}`}
          >
            {theme === "dark" ? <Moon className="h-4 w-4" /> : theme === "light" ? <Sun className="h-4 w-4" /> : <Monitor className="h-4 w-4" />}
          </button>

          <Link
            href="/my-work"
            aria-label="Notifications and inbox"
            className="grid h-9 w-9 place-items-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
          >
            <Bell className="h-4 w-4" />
          </Link>
        </header>

        <main id="main-content" className="min-w-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[1400px]">{children}</div>
        </main>
      </div>

      <Modal
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        title="Command Palette"
        description="Navigate across Peerup Collective modules or run quick actions."
      >
        <Input
          autoFocus
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Jump to page..."
          aria-label="Filter navigation commands"
        />
        <div className="mt-3 max-h-72 space-y-1 overflow-y-auto">
          {filteredCommands.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.href}
                type="button"
                onClick={() => {
                  router.push(item.href);
                  setCommandOpen(false);
                  setSearchQuery("");
                }}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
              >
                <Icon className="h-4 w-4 text-[var(--text-subtle)]" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </Modal>

      <Modal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        title="Keyboard Shortcuts"
        description="Navigate Peerup Collective efficiently without a mouse."
        maxWidth="max-w-md"
      >
        <dl className="space-y-2.5 text-sm">
          {[
            ["Ctrl / Cmd + K", "Open command palette"],
            ["?", "Show keyboard shortcuts"],
            ["Esc", "Close active dialog or drawer"],
            ["Tab / Shift + Tab", "Move focus across controls"],
          ].map(([key, label]) => (
            <div key={key} className="flex items-center justify-between border-b border-[var(--border-default)] pb-2 last:border-0">
              <dt className="text-[var(--text-muted)]">{label}</dt>
              <dd className="rounded bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-xs text-[var(--text-main)]">{key}</dd>
            </div>
          ))}
        </dl>
      </Modal>
    </div>
  );
}
