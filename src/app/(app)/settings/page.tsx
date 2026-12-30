"use client";

import Link from "next/link";
import { Check, Monitor, Moon, ShieldCheck, Sun } from "lucide-react";
import { useTheme, type ThemeMode } from "@/components/providers";
import { Badge, Card, PageHeader } from "@/components/ui/primitives";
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

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Preferences"
        title="Settings"
        description="Manage appearance, privacy controls, and account preferences."
      />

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
              <h2 className="text-sm font-semibold text-[var(--text-main)]">Privacy & Consent Center</h2>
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
          <h2 className="text-sm font-semibold text-[var(--text-main)]">Password & Recovery</h2>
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
