"use client";

import Link from "next/link";
import { useTheme } from "@/components/providers";
import { Button, Card, PageHeader } from "@/components/ui/primitives";

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();

  return (
    <div>
      <PageHeader
        eyebrow="Preferences"
        title="Settings"
        description="Personal theme, timezone, privacy controls, and session management."
      />
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card className="p-6">
          <h2 className="text-sm font-semibold text-[var(--text-main)]">Appearance</h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">Select light, dark, or match your system preference.</p>
          <div className="mt-4 flex gap-2">
            {(["light", "dark", "system"] as const).map((mode) => (
              <Button
                key={mode}
                variant={theme === mode ? "primary" : "secondary"}
                size="sm"
                onClick={() => setTheme(mode)}
                className="capitalize"
              >
                {mode}
              </Button>
            ))}
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="text-sm font-semibold text-[var(--text-main)]">Privacy & Consent</h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Manage optional analytics consent (disabled by default) or submit data subject requests.
          </p>
          <div className="mt-4">
            <Link href="/privacy-center">
              <Button variant="secondary" size="sm">Open Privacy Center</Button>
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
