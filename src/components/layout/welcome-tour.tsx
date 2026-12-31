"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, Moon, Sparkles, Sun, Volume2, VolumeX } from "lucide-react";
import { Button, Modal } from "@/components/ui/primitives";
import { useTheme } from "@/components/providers";
import { isSoundEnabled, playUiSound, setSoundEnabled } from "@/lib/ui/sound";

interface WelcomeTourProps {
  userId?: string | null;
  displayName?: string | null;
}

export function WelcomeTourModal({ userId, displayName }: WelcomeTourProps) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [sound, setSound] = useState(false);

  useEffect(() => {
    if (!userId) return;
    const key = `peerup-welcome-done-${userId}`;
    try {
      if (window.localStorage.getItem(key) !== "true") {
        window.requestAnimationFrame(() => {
          setSound(isSoundEnabled());
          setOpen(true);
        });
      }
    } catch {
      // ignore
    }
  }, [userId]);

  function finish(target?: string) {
    if (userId) {
      try {
        window.localStorage.setItem(`peerup-welcome-done-${userId}`, "true");
      } catch {
        // ignore
      }
    }
    playUiSound("success");
    setOpen(false);
    if (target) router.push(target);
  }

  return (
    <Modal
      open={open}
      onClose={() => finish()}
      title={step === 0 ? `Welcome${displayName ? `, ${displayName.split(" ")[0]}` : ""}` : step === 1 ? "Personalize your workspace" : "You're ready to roll"}
      description={
        step === 0
          ? "A quick 20-second setup for your Peerup Collective command center."
          : step === 1
          ? "Choose your visual appearance and optional micro-sound cues."
          : "Jump straight into your work or explore the 3D project map."
      }
      maxWidth="max-w-md"
    >
      <div className="space-y-5">
        {step === 0 && (
          <div className="space-y-2.5 text-xs text-[var(--text-muted)]">
            <div className="flex items-start gap-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/50 p-3">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary-ink)]" />
              <p>
                <strong className="text-[var(--text-main)]">Command Palette (Ctrl/Cmd + K)</strong> lets you search projects, tasks, files, and docs instantly.
              </p>
            </div>
            <div className="flex items-start gap-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/50 p-3">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" />
              <p>
                <strong className="text-[var(--text-main)]">Quick Capture (Ctrl/Cmd + J)</strong> lets you drop a task or note from anywhere without leaving your page.
              </p>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-xs font-medium text-[var(--text-main)]">Theme appearance</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    setTheme("dark", { x: r.left + r.width / 2, y: r.top + r.height / 2 });
                  }}
                  className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-xs font-semibold transition-colors ${
                    theme === "dark"
                      ? "border-[var(--accent-bar)] bg-[var(--primary-soft)] text-[var(--primary-ink)]"
                      : "border-[var(--border-default)] text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  <Moon className="h-4 w-4" /> Dark
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    setTheme("light", { x: r.left + r.width / 2, y: r.top + r.height / 2 });
                  }}
                  className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-xs font-semibold transition-colors ${
                    theme === "light"
                      ? "border-[var(--accent-bar)] bg-[var(--primary-soft)] text-[var(--primary-ink)]"
                      : "border-[var(--border-default)] text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  <Sun className="h-4 w-4" /> Light
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const next = !sound;
                setSound(next);
                setSoundEnabled(next);
                if (next) playUiSound("toggle");
              }}
              className="flex w-full items-center justify-between rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/40 px-4 py-3 text-xs"
            >
              <span className="flex items-center gap-2 font-medium text-[var(--text-main)]">
                {sound ? <Volume2 className="h-4 w-4 text-[var(--primary-ink)]" /> : <VolumeX className="h-4 w-4 text-[var(--text-subtle)]" />}
                Subtle UI sound cues
              </span>
              <span className="font-mono text-[10px] uppercase text-[var(--text-subtle)]">
                {sound ? "On" : "Off"}
              </span>
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => finish("/my-work")}>
              Open My Work
            </Button>
            <Button onClick={() => finish("/projects")}>
              Explore Projects
            </Button>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-[var(--border-default)] pt-3">
          <div className="flex gap-1.5">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-all ${
                  i === step ? "w-5 bg-[var(--accent-bar)]" : "w-1.5 bg-[var(--border-strong)]"
                }`}
              />
            ))}
          </div>
          {step < 2 ? (
            <Button size="sm" onClick={() => setStep((s) => s + 1)}>
              Next <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => finish()}>
              Skip to Dashboard
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
