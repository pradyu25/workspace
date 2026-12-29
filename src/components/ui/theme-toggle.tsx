"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/providers";

interface ThemeToggleProps {
  compact?: boolean;
  className?: string;
}

export function ThemeToggle({ compact = false, className = "" }: ThemeToggleProps) {
  const { resolvedTheme, paletteName, setTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const nextMode = isDark ? "light" : "dark";
  const nextLabel = isDark ? "Graphite Sunshine" : "Obsidian Crimson";

  return (
    <button
      type="button"
      onClick={() => setTheme(nextMode)}
      aria-label={`Switch theme to ${nextLabel} (current: ${paletteName})`}
      title={`Switch to ${nextLabel}`}
      className={`inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-main)] transition-colors hover:border-[var(--border-chrome)] hover:bg-[var(--bg-subtle)] ${className}`}
    >
      {isDark ? (
        <Sun className="h-3.5 w-3.5 text-[var(--text-muted)]" />
      ) : (
        <Moon className="h-3.5 w-3.5 text-[var(--text-muted)]" />
      )}
      {!compact && <span className="hidden sm:inline">{paletteName}</span>}
    </button>
  );
}
