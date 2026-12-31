"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { Building2, Check, Monitor, Moon, Save, ShieldCheck, Sun, User } from "lucide-react";
import { useTheme, useToast, type ThemeMode } from "@/components/providers";
import { Badge, Button, Card, Input, PageHeader } from "@/components/ui/primitives";
import { playUiSound } from "@/lib/ui/sound";
import { cn } from "@/lib/utils";

const PALETTES: Array<{
  mode: ThemeMode;
  title: string;
  subtitle: string;
  icon: typeof Moon;
  swatches: string[];
}> = [
  {
    mode: "dark",
    title: "Dark",
    subtitle: "Low-glare dark workspace with crisp contrast.",
    icon: Moon,
    swatches: ["#070709", "#111216", "#a1a7b3", "#e11d48"],
  },
  {
    mode: "light",
    title: "Light",
    subtitle: "Clean light workspace for bright environments.",
    icon: Sun,
    swatches: ["#16181d", "#f6f7f9", "#ffffff", "#facc15"],
  },
  {
    mode: "system",
    title: "System",
    subtitle: "Automatically follows your operating system appearance.",
    icon: Monitor,
    swatches: ["#070709", "#f6f7f9", "#e11d48", "#facc15"],
  },
];

export default function SettingsPage() {
  const { theme, paletteName, setTheme } = useTheme();
  const { notify } = useToast();

  // Own profile state
  const [displayName, setDisplayName] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [email, setEmail] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Organisation rename state (visible to admins with org.manage)
  const [orgId, setOrgId] = useState<string | null>(null);
  const [orgName, setOrgName] = useState("");
  const [canManageOrg, setCanManageOrg] = useState(false);
  const [savingOrg, setSavingOrg] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json?.data) return;
        const d = json.data;
        setDisplayName(d.user?.displayName ?? "");
        setJobTitle(d.user?.jobTitle ?? "");
        setEmail(d.user?.email ?? "");
        const activeId = d.activeOrganisationId as string | null;
        setOrgId(activeId);
        const perms = (d.permissions ?? []) as string[];
        setCanManageOrg(perms.includes("org.manage") || d.activeRole === "owner" || d.activeRole === "org_admin");
        const activeOrg = (d.organisations ?? []).find((o: { id: string; name: string }) => o.id === activeId);
        setOrgName(activeOrg?.name ?? "");
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    if (displayName.trim().length < 2) {
      notify("Invalid name", "Display name must be at least 2 characters.", "error");
      return;
    }
    setSavingProfile(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: displayName.trim(),
          jobTitle: jobTitle.trim() || null,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Unable to update profile");
      playUiSound("success");
      notify("Profile updated", "Your display name has been saved across the workspace.", "success");
      window.dispatchEvent(new Event("peerup-me-updated"));
    } catch (err) {
      notify("Update failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setSavingProfile(false);
    }
  }

  async function saveOrgName(e: FormEvent) {
    e.preventDefault();
    if (!orgId || orgName.trim().length < 2) {
      notify("Invalid name", "Organisation name must be at least 2 characters.", "error");
      return;
    }
    setSavingOrg(true);
    try {
      const res = await fetch(`/api/organisations/${orgId}/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: orgName.trim() }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Unable to rename organisation");
      playUiSound("success");
      notify("Organisation renamed", `Workspace is now named "${orgName.trim()}".`, "success");
      window.dispatchEvent(new Event("peerup-me-updated"));
    } catch (err) {
      notify("Rename failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setSavingOrg(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Preferences"
        title="Settings"
        description="Manage your profile name, workspace name, appearance, privacy controls, and account security."
      />

      {/* Self-service Profile & Name */}
      <Card className="p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--bg-subtle)] text-[var(--primary-ink)]">
            <User className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-main)]">Your profile &amp; name</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Change how your name appears in projects, messages, approvals, and live presence.
            </p>
          </div>
        </div>
        <form onSubmit={saveProfile} className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="self-display-name" className="block text-xs font-medium text-[var(--text-main)]">
              Display name
            </label>
            <Input
              id="self-display-name"
              required
              minLength={2}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your full name"
              className="mt-1.5"
            />
          </div>
          <div>
            <label htmlFor="self-job-title" className="block text-xs font-medium text-[var(--text-main)]">
              Job title (optional)
            </label>
            <Input
              id="self-job-title"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder="e.g. Product Lead"
              className="mt-1.5"
            />
          </div>
          <div>
            <label htmlFor="self-email" className="block text-xs font-medium text-[var(--text-main)]">
              Email (read-only)
            </label>
            <Input id="self-email" value={email} disabled className="mt-1.5 opacity-70" />
          </div>
          <div className="flex justify-end sm:col-span-3">
            <Button type="submit" size="sm" disabled={savingProfile}>
              <Save className="h-3.5 w-3.5" />
              {savingProfile ? "Saving..." : "Save profile"}
            </Button>
          </div>
        </form>
      </Card>

      {/* Admin Organisation Rename */}
      {canManageOrg && orgId && (
        <Card className="p-6">
          <div className="mb-4 flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--bg-subtle)] text-[var(--primary-ink)]">
              <Building2 className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-main)]">Organisation name</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Rename your workspace across navigation, invitations, and shared snapshots.
              </p>
            </div>
          </div>
          <form onSubmit={saveOrgName} className="flex flex-wrap items-end gap-3">
            <div className="min-w-[240px] flex-1">
              <label htmlFor="org-name-input" className="block text-xs font-medium text-[var(--text-main)]">
                Workspace / organisation name
              </label>
              <Input
                id="org-name-input"
                required
                minLength={2}
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="mt-1.5"
              />
            </div>
            <Button type="submit" size="sm" disabled={savingOrg}>
              <Save className="h-3.5 w-3.5" />
              {savingOrg ? "Saving..." : "Rename workspace"}
            </Button>
          </form>
        </Card>
      )}

      <Card className="p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-main)]">Appearance</h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Current mode: <span className="font-medium text-[var(--text-main)]">{paletteName}</span>
            </p>
          </div>
          <Badge tone="primary">{theme === "system" ? "System" : paletteName}</Badge>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {PALETTES.map(({ mode, title, subtitle, icon: Icon, swatches }) => {
            const active = theme === mode;
            return (
              <button
                key={mode}
                type="button"
                aria-pressed={active}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  setTheme(mode, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
                }}
                className={cn(
                  "flex flex-col rounded-xl border p-4 text-left transition-all",
                  active
                    ? "border-[var(--accent-bar)] bg-[var(--bg-subtle)] ring-1 ring-[var(--accent-bar)]/30"
                    : "border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--border-chrome)]"
                )}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-main)]">
                    <Icon className="h-4 w-4 text-[var(--primary-ink)]" />
                    {title}
                  </span>
                  {active && (
                    <span className="grid h-5 w-5 place-items-center rounded-full bg-[var(--primary)] text-[var(--primary-text)]">
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs leading-5 text-[var(--text-muted)]">{subtitle}</p>
                <div className="mt-4 flex gap-1.5">
                  {swatches.map((hex, idx) => (
                    <span
                      key={`${mode}-${idx}`}
                      style={{ background: hex }}
                      className="h-5 flex-1 rounded-md border border-black/15"
                      title={hex}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="p-6">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[var(--bg-subtle)] text-[var(--primary-ink)]">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-main)]">Privacy &amp; Consent Center</h2>
              <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
                Control optional first-party analytics, review active policies, or submit data requests.
              </p>
              <Link
                href="/privacy-center"
                className="mt-3 inline-flex text-xs font-semibold text-[var(--primary-ink)] hover:underline"
              >
                Open Privacy Center →
              </Link>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="text-sm font-semibold text-[var(--text-main)]">Password &amp; Recovery</h2>
          <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
            Update your account password securely at any time using a verified recovery session.
          </p>
          <Link
            href="/reset-password"
            className="mt-3 inline-flex text-xs font-semibold text-[var(--primary-ink)] hover:underline"
          >
            Update password →
          </Link>
        </Card>
      </div>
    </div>
  );
}
