"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  Calendar,
  CheckCheck,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Command,
  FileText,
  FolderKanban,
  HardDrive,
  Home,
  Inbox,
  Keyboard,
  LogOut,
  Menu,
  MessageSquare,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Sun,
  Target,
  Users,
  Volume2,
  VolumeX,
  Workflow,
  X,
  Zap,
} from "lucide-react";
import { BrandMark, Button, Input, Modal } from "@/components/ui/primitives";
import { AmbientMeshBackdrop } from "@/components/ui/magic-ui";
import { ThreeScene } from "@/components/ui/three-scene";
import { LivePresence } from "@/components/layout/live-presence";
import { WorkspaceTabs } from "@/components/layout/workspace-tabs";
import { QuickCaptureModal } from "@/components/layout/quick-capture";
import { WelcomeTourModal } from "@/components/layout/welcome-tour";
import { useTheme } from "@/components/providers";
import { isSoundEnabled, playUiSound, setSoundEnabled } from "@/lib/ui/sound";
import { cn, getInitials } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";

interface NavItem {
  href: string;
  label: string;
  icon: typeof Home;
  adminOnly?: boolean;
}

const NAV_GROUPS: Array<{ label: string; items: NavItem[] }> = [
  {
    label: "Focus",
    items: [
      { href: "/workspace", label: "Command Center", icon: Home },
      { href: "/my-work", label: "My Work", icon: CheckSquare },
      { href: "/intake", label: "Intake", icon: Inbox },
      { href: "/calendar", label: "Calendar", icon: Calendar },
    ],
  },
  {
    label: "Execution",
    items: [
      { href: "/projects", label: "Projects", icon: FolderKanban },
      { href: "/sprints", label: "Sprints", icon: Zap },
      { href: "/goals", label: "Goals & OKRs", icon: Target },
      { href: "/time", label: "Time Tracking", icon: Clock },
      { href: "/workload", label: "Workload", icon: Activity },
      { href: "/approvals", label: "Approvals", icon: ShieldCheck },
      { href: "/automations", label: "Automations", icon: Workflow },
    ],
  },
  {
    label: "Knowledge",
    items: [
      { href: "/messages", label: "Messages", icon: MessageSquare },
      { href: "/documents", label: "Documents", icon: FileText },
      { href: "/files", label: "Files", icon: HardDrive },
      { href: "/reports", label: "Reports", icon: BarChart3 },
    ],
  },
  {
    label: "Organisation",
    items: [
      { href: "/team", label: "Team", icon: Users },
      { href: "/admin", label: "Administration", icon: Shield, adminOnly: true },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

const ALL_NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

interface MePayload {
  user?: { id: string; email: string | null; displayName: string | null };
  activeOrganisationId?: string | null;
  activeRole?: string | null;
  permissions?: string[];
  organisations?: Array<{ id: string; name: string; role: string }>;
}

interface SearchResults {
  projects: Array<{ id: string; name: string; status: string }>;
  tasks: Array<{ id: string; project_id: string | null; title: string; status: string }>;
  documents: Array<{ id: string; title: string; category: string }>;
  files: Array<{ id: string; name: string }>;
}

interface NotificationItem {
  id: string;
  title: string;
  body: string | null;
  read_at: string | null;
  created_at: string;
  link_url: string | null;
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { theme, paletteName, setTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
  const [searching, setSearching] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [me, setMe] = useState<MePayload | null>(null);

  const quickCreateRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("peerup-sidebar-collapsed");
      if (saved === "true") {
        window.requestAnimationFrame(() => setCollapsed(true));
      }
      if (isSoundEnabled()) {
        window.requestAnimationFrame(() => setSoundOn(true));
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    let active = true;
    const loadMe = () => {
      fetch("/api/auth/me")
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => {
          if (active && json?.data) setMe(json.data);
        })
        .catch(() => {});
    };
    loadMe();
    window.addEventListener("peerup-me-updated", loadMe);
    return () => {
      active = false;
      window.removeEventListener("peerup-me-updated", loadMe);
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/notifications")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json?.data) {
          setNotifications(json.data.notifications ?? json.data.items ?? []);
          setUnreadCount(Number(json.data.unreadCount ?? 0));
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [pathname]);

  useEffect(() => {
    function onClickOutside(event: MouseEvent) {
      if (quickCreateRef.current && !quickCreateRef.current.contains(event.target as Node)) {
        setQuickCreateOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const isEditable =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable) ||
        Boolean(target?.closest?.(".ProseMirror"));

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((open) => !open);
      } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "j") {
        event.preventDefault();
        setQuickCaptureOpen((open) => !open);
      } else if (event.key === "?" && !isEditable) {
        event.preventDefault();
        setShortcutsOpen((open) => !open);
      } else if (event.key === "Escape") {
        setCommandOpen(false);
        setQuickCaptureOpen(false);
        setShortcutsOpen(false);
        setQuickCreateOpen(false);
        setNotifOpen(false);
        setMobileOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!commandOpen) return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
        const json = res.ok ? await res.json() : null;
        if (!cancelled) setSearchResults(json?.data ?? null);
      } catch {
        if (!cancelled) setSearchResults(null);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, commandOpen]);

  function toggleSidebar() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("peerup-sidebar-collapsed", String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }

  async function handleSignOut() {
    try {
      await fetch("/api/auth/signout", { method: "POST" });
      if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
        await createClient().auth.signOut();
      }
    } catch {
      // Proceed to clear local cache and redirect
    }
    queryClient.clear();
    router.push("/login");
    router.refresh();
  }

  async function markAllNotificationsRead() {
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() })));
        setUnreadCount(0);
      }
    } catch {
      // Keep previous unread state
    }
  }

  const isAdmin =
    !me ||
    me.permissions?.includes("admin.access") ||
    me.activeRole === "owner" ||
    me.activeRole === "super_admin";

  const activeOrg =
    me?.organisations?.find((o) => o.id === me.activeOrganisationId) ?? me?.organisations?.[0] ?? null;

  const activeNav = ALL_NAV_ITEMS.find((item) =>
    item.href === "/workspace" ? pathname === "/workspace" : pathname.startsWith(item.href)
  );

  const filteredNavCommands = ALL_NAV_ITEMS.filter((item) => {
    if ("adminOnly" in item && item.adminOnly && !isAdmin) return false;
    return item.label.toLowerCase().includes(searchQuery.toLowerCase());
  });

  const commandActions: Array<{ id: string; label: string; meta: string; href?: string; run?: () => void }> = [
    ...filteredNavCommands.map((item) => ({
      id: `nav-${item.href}`,
      label: item.label,
      meta: "Go to page",
      href: item.href,
    })),
    ...(searchResults?.projects ?? []).map((p) => ({
      id: `proj-${p.id}`,
      label: p.name,
      meta: "Project",
      href: `/projects/${p.id}`,
    })),
    ...(searchResults?.tasks ?? []).map((t) => ({
      id: `task-${t.id}`,
      label: t.title,
      meta: "Task",
      href: t.project_id ? `/projects/${t.project_id}` : "/my-work",
    })),
    ...(searchResults?.documents ?? []).map((d) => ({
      id: `doc-${d.id}`,
      label: d.title,
      meta: "Document",
      href: `/documents`,
    })),
    ...(searchResults?.files ?? []).map((f) => ({
      id: `file-${f.id}`,
      label: f.name,
      meta: "File",
      href: `/files`,
    })),
    ...(!searchQuery.trim()
      ? [
          {
            id: "theme-dark",
            label: "Switch to dark mode",
            meta: "Theme",
            run: () => setTheme("dark"),
          },
          {
            id: "theme-light",
            label: "Switch to light mode",
            meta: "Theme",
            run: () => setTheme("light"),
          },
        ]
      : []),
  ];

  function executeCommand(action: (typeof commandActions)[number]) {
    if (action.run) action.run();
    else if (action.href) router.push(action.href);
    setCommandOpen(false);
    setSearchQuery("");
    setSelectedIndex(0);
  }

  const sidebarContent = (isMobile = false) => (
    <aside
      aria-label="Workspace navigation"
      className={cn(
        "flex h-full flex-col border-r border-[var(--sidebar-border)] bg-[var(--bg-sidebar)] text-[var(--text-sidebar)] transition-[width] duration-200",
        isMobile ? "w-64" : collapsed ? "w-[68px]" : "w-[236px]"
      )}
    >
      <div
        className={cn(
          "flex border-b border-[var(--sidebar-border)]",
          collapsed && !isMobile
            ? "flex-col items-center gap-2 py-2.5 px-2"
            : "h-14 items-center justify-between px-3.5"
        )}
      >
        <Link href="/workspace" className="flex min-w-0 items-center gap-2.5" title="Peerup Collective">
          <BrandMark size={30} />
          {(!collapsed || isMobile) && (
            <span className="min-w-0">
              <span className="flex items-center gap-1.5 truncate text-[13px] font-semibold tracking-[-0.015em] text-white">
                Peerup
                <span className="rounded border border-white/15 bg-white/5 px-1 py-px font-mono text-[9px] font-medium uppercase text-[var(--text-sidebar-muted)]">
                  OS
                </span>
              </span>
              <span className="block truncate text-[11px] text-[var(--text-sidebar-muted)]">
                {activeOrg?.name ?? "Collective Workspace"}
              </span>
            </span>
          )}
        </Link>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-[var(--text-sidebar-muted)] hover:bg-[var(--bg-sidebar-hover)] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/10 text-[var(--text-sidebar-muted)] transition-colors hover:border-white/25 hover:bg-[var(--bg-sidebar-hover)] hover:text-white"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      {(!collapsed || isMobile) && activeOrg && (
        <div className="border-b border-[var(--sidebar-border)] px-3 py-2">
          <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs">
            <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--text-sidebar-muted)]" />
            <span className="truncate font-medium text-white">{activeOrg.name}</span>
          </div>
        </div>
      )}

      <nav className="flex-1 space-y-4 overflow-y-auto px-2 py-3">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter(
            (item) => !("adminOnly" in item && item.adminOnly && !isAdmin)
          );
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.label}>
              {(!collapsed || isMobile) && (
                <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-sidebar-muted)]/75">
                  {group.label}
                </p>
              )}
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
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
                        "group relative flex h-8.5 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors",
                        active
                          ? "bg-[var(--bg-sidebar-active)] text-white"
                          : "text-[var(--text-sidebar-muted)] hover:bg-[var(--bg-sidebar-hover)] hover:text-white"
                      )}
                    >
                      {active && (
                        <span
                          className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-full"
                          style={{ background: "var(--accent-bar)" }}
                        />
                      )}
                      <Icon
                        className={cn(
                          "h-[16px] w-[16px] shrink-0 transition-colors",
                          active ? "text-[var(--accent-bar)]" : "text-[var(--text-sidebar-muted)] group-hover:text-white"
                        )}
                      />
                      {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="space-y-1 border-t border-[var(--sidebar-border)] p-2">
        {me?.user && (!collapsed || isMobile) && (
          <div className="mb-1.5 flex items-center gap-2.5 rounded-lg bg-white/[0.03] px-2.5 py-2">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-white/15 bg-white/10 text-[11px] font-semibold text-white">
              {getInitials(me.user.displayName ?? me.user.email ?? "U")}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-white">
                {me.user.displayName ?? me.user.email}
              </p>
              <p className="truncate text-[10px] capitalize text-[var(--text-sidebar-muted)]">
                {(me.activeRole ?? "Member").replace(/_/g, " ")}
              </p>
            </div>
          </div>
        )}
        <Link
          href="/privacy-center"
          className="flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-xs text-[var(--text-sidebar-muted)] hover:bg-[var(--bg-sidebar-hover)] hover:text-white"
        >
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          {(!collapsed || isMobile) && <span>Privacy Center</span>}
        </Link>
        <button
          type="button"
          onClick={handleSignOut}
          className="flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-xs text-[var(--text-sidebar-muted)] hover:bg-[var(--bg-sidebar-hover)] hover:text-white"
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" />
          {(!collapsed || isMobile) && <span>Sign out</span>}
        </button>
      </div>
    </aside>
  );

  return (
    <div className="relative flex h-screen overflow-hidden bg-[var(--bg-app)]">
      <AmbientMeshBackdrop intensity="subtle" />
      <ThreeScene variant="ambient" className="fixed inset-0 z-0 opacity-75" />

      <div className="relative z-10 hidden lg:block">{sidebarContent(false)}</div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Close overlay"
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 h-full">{sidebarContent(true)}</div>
        </div>
      )}

      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-[var(--border-default)] bg-[var(--bg-glass)] px-4 backdrop-blur-xl sm:px-6">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="grid h-8.5 w-8.5 place-items-center rounded-lg border border-[var(--border-default)] text-[var(--text-main)] lg:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden h-8.5 w-8.5 shrink-0 place-items-center rounded-lg border border-[var(--border-default)] text-[var(--text-muted)] transition-colors hover:border-[var(--border-chrome)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)] lg:grid"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>

          <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-2 text-xs text-[var(--text-subtle)] sm:flex">
            <Link href="/workspace" className="hover:text-[var(--text-main)]">
              Workspace
            </Link>
            <span className="opacity-50">/</span>
            <span className="truncate font-medium text-[var(--text-main)]">
              {activeNav?.label ?? "Overview"}
            </span>
          </nav>

          <button
            type="button"
            onClick={() => {
              setCommandOpen(true);
              setSelectedIndex(0);
            }}
            aria-label="Open search and command palette"
            className="ml-auto flex h-8.5 w-full max-w-xs items-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-subtle)] transition-colors hover:border-[var(--border-chrome)]"
          >
            <Search className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Search or jump to...</span>
            <kbd className="ml-auto hidden items-center gap-0.5 rounded border border-[var(--border-default)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-medium sm:inline-flex">
              <Command className="h-2.5 w-2.5" />K
            </kbd>
          </button>

          <div ref={quickCreateRef} className="relative">
            <Button size="sm" onClick={() => setQuickCreateOpen((v) => !v)}>
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New</span>
            </Button>
            {quickCreateOpen && (
              <div className="absolute right-0 z-40 mt-2 w-52 rounded-xl border border-[var(--border-chrome)] bg-[var(--bg-elevated)] p-1.5 shadow-[var(--shadow-lg)]">
                {[
                  { label: "New daily task", href: "/my-work" },
                  { label: "New project", href: "/projects" },
                  { label: "New sprint / cycle", href: "/sprints" },
                  { label: "Start time tracker", href: "/time" },
                  { label: "Submit intake item", href: "/intake" },
                  { label: "New goal / OKR", href: "/goals" },
                  { label: "Upload file", href: "/files" },
                  { label: "New document", href: "/documents" },
                  { label: "Request approval", href: "/approvals" },
                  { label: "Schedule meeting", href: "/calendar" },
                  { label: "New team", href: "/team" },
                  { label: "New automation", href: "/automations" },
                ].map((action) => (
                  <Link
                    key={action.label}
                    href={action.href}
                    onClick={() => setQuickCreateOpen(false)}
                    className="block rounded-lg px-3 py-1.5 text-xs font-medium text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
                  >
                    {action.label}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <LivePresence orgId={me?.activeOrganisationId} user={me?.user} pathname={pathname} />

          <button
            type="button"
            onClick={() => setQuickCaptureOpen(true)}
            aria-label="Quick capture (Ctrl/Cmd + J)"
            title="Quick capture (Ctrl/Cmd + J)"
            className="hidden h-8.5 w-8.5 place-items-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)] sm:grid"
          >
            <Zap className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !soundOn;
              setSoundOn(next);
              setSoundEnabled(next);
              if (next) playUiSound("toggle");
            }}
            aria-label={soundOn ? "Mute UI sound cues" : "Enable UI sound cues"}
            title={soundOn ? "UI sounds: On" : "UI sounds: Off"}
            className="hidden h-8.5 w-8.5 place-items-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)] md:grid"
          >
            {soundOn ? <Volume2 className="h-4 w-4 text-[var(--primary-ink)]" /> : <VolumeX className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            aria-label="Keyboard shortcuts"
            className="hidden h-8.5 w-8.5 place-items-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)] md:grid"
          >
            <Keyboard className="h-4 w-4" />
          </button>

          <button
            type="button"
            aria-label={`Toggle theme (current: ${paletteName})`}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const next = theme === "dark" ? "light" : theme === "light" ? "system" : "dark";
              setTheme(next, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
            }}
            className="grid h-8.5 w-8.5 place-items-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
            title={`Theme: ${theme}`}
          >
            {theme === "dark" ? (
              <Moon className="h-4 w-4" />
            ) : theme === "light" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Monitor className="h-4 w-4" />
            )}
          </button>

          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="Notifications"
              className="relative grid h-8.5 w-8.5 place-items-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="live-dot absolute right-1.5 top-1.5" />
              )}
            </button>
            {notifOpen && (
              <div className="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-xl border border-[var(--border-chrome)] bg-[var(--bg-elevated)] shadow-[var(--shadow-lg)]">
                <div className="flex items-center justify-between border-b border-[var(--border-default)] px-4 py-2.5">
                  <span className="text-xs font-semibold text-[var(--text-main)]">
                    Inbox {unreadCount > 0 ? `(${unreadCount})` : ""}
                  </span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--primary-ink)] hover:underline"
                    >
                      <CheckCheck className="h-3 w-3" />
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-default)]">
                  {notifications.length === 0 ? (
                    <p className="px-4 py-8 text-center text-xs text-[var(--text-subtle)]">
                      You&apos;re all caught up.
                    </p>
                  ) : (
                    notifications.slice(0, 8).map((n) => (
                      <Link
                        key={n.id}
                        href={n.link_url || "/my-work"}
                        onClick={() => setNotifOpen(false)}
                        className="block px-4 py-3 hover:bg-[var(--bg-subtle)]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-medium text-[var(--text-main)]">{n.title}</p>
                          {!n.read_at && <span className="live-dot mt-1 shrink-0" />}
                        </div>
                        {n.body && <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--text-muted)]">{n.body}</p>}
                      </Link>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        <WorkspaceTabs />

        <main id="main-content" className="min-w-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[1440px]">{children}</div>
        </main>
      </div>

      <Modal
        open={commandOpen}
        onClose={() => {
          setCommandOpen(false);
          setSearchQuery("");
        }}
        title="Command Palette"
        description="Search projects, tasks, documents, files, or jump anywhere instantly."
      >
        <Input
          autoFocus
          value={searchQuery}
          onChange={(e) => {
            const val = e.target.value;
            setSearchQuery(val);
            setSelectedIndex(0);
            if (val.trim().length < 2) {
              setSearchResults(null);
              setSearching(false);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setSelectedIndex((i) => Math.min(i + 1, Math.max(commandActions.length - 1, 0)));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setSelectedIndex((i) => Math.max(i - 1, 0));
            } else if (e.key === "Enter" && commandActions[selectedIndex]) {
              e.preventDefault();
              executeCommand(commandActions[selectedIndex]);
            }
          }}
          placeholder="Type a command or search query..."
          aria-label="Search workspace and commands"
        />
        <div className="mt-3 max-h-72 space-y-0.5 overflow-y-auto">
          {searching && (
            <p className="px-3 py-2 text-xs text-[var(--text-subtle)]">Searching workspace...</p>
          )}
          {!searching && commandActions.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-[var(--text-subtle)]">
              No matching pages or records found for &ldquo;{searchQuery}&rdquo;.
            </p>
          ) : (
            commandActions.map((action, idx) => (
              <button
                key={action.id}
                type="button"
                onMouseEnter={() => setSelectedIndex(idx)}
                onClick={() => executeCommand(action)}
                className={cn(
                  "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors",
                  idx === selectedIndex
                    ? "bg-[var(--bg-subtle)] text-[var(--text-main)]"
                    : "text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
                )}
              >
                <span className="truncate font-medium">{action.label}</span>
                <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-[var(--text-subtle)]">
                  {action.meta}
                </span>
              </button>
            ))
          )}
        </div>
      </Modal>

      <Modal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        title="Keyboard Shortcuts"
        description="Navigate Peerup Collective without leaving the keyboard."
        maxWidth="max-w-md"
      >
        <dl className="space-y-2.5 text-sm">
          {[
            ["Ctrl / Cmd + K", "Open live search & command palette"],
            ["Ctrl / Cmd + J", "Open Quick Capture (task or note)"],
            ["↑ / ↓ / Enter", "Navigate & run palette actions"],
            ["?", "Toggle keyboard shortcuts guide"],
            ["Esc", "Close active modal, drawer, or menu"],
          ].map(([key, label]) => (
            <div key={key} className="flex items-center justify-between border-b border-[var(--border-default)] pb-2 last:border-0">
              <dt className="text-[var(--text-muted)]">{label}</dt>
              <dd className="rounded border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-main)]">
                {key}
              </dd>
            </div>
          ))}
        </dl>
      </Modal>

      <QuickCaptureModal open={quickCaptureOpen} onClose={() => setQuickCaptureOpen(false)} />
      <WelcomeTourModal userId={me?.user?.id} displayName={me?.user?.displayName} />
    </div>
  );
}
