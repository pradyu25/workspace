"use client";

import { useEffect, useState } from "react";
import { Pause, Play, RotateCcw, Save } from "lucide-react";
import { Button, Card } from "@/components/ui/primitives";
import { useToast } from "@/components/providers";
import { playUiSound } from "@/lib/ui/sound";

const PRESETS = [
  { label: "25m", seconds: 25 * 60 },
  { label: "50m", seconds: 50 * 60 },
];

export function FocusTimerWidget() {
  const { notify } = useToast();
  const [presetSeconds, setPresetSeconds] = useState(25 * 60);
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setElapsed((prev) => {
        const next = prev + 1;
        if (next === presetSeconds) {
          playUiSound("chime");
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, presetSeconds]);

  const remaining = Math.max(0, presetSeconds - elapsed);
  const pct = Math.min(100, (elapsed / Math.max(1, presetSeconds)) * 100);
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct / 100);

  const mins = String(Math.floor(remaining / 60)).padStart(2, "0");
  const secs = String(remaining % 60).padStart(2, "0");

  async function logSession() {
    if (elapsed < 60) {
      notify("Keep going", "Log at least 1 minute of focus time first.", "info");
      return;
    }
    setSaving(true);
    try {
      const minutes = Math.max(1, Math.round(elapsed / 60));
      const res = await fetch("/api/time-entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          minutes,
          notes: "Focus timer session from Command Center",
          billable: false,
        }),
      });
      if (!res.ok) throw new Error("Unable to log time entry");
      playUiSound("success");
      notify("Focus session logged", `Saved ${minutes} min to Time Tracking.`, "success");
      setRunning(false);
      setElapsed(0);
    } catch {
      notify("Save failed", "Could not save focus session right now.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[var(--text-main)]">Focus timer</h2>
        <div className="flex gap-1">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setRunning(false);
                setPresetSeconds(p.seconds);
                setElapsed(0);
              }}
              className={`rounded px-2 py-0.5 font-mono text-[10px] font-medium transition-colors ${
                presetSeconds === p.seconds
                  ? "bg-[var(--primary-soft)] text-[var(--primary-ink)]"
                  : "text-[var(--text-subtle)] hover:bg-[var(--bg-subtle)]"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-4">
        <div className="relative grid h-[76px] w-[76px] shrink-0 place-items-center">
          <svg className="h-full w-full -rotate-90" viewBox="0 0 76 76">
            <circle
              cx="38"
              cy="38"
              r={radius}
              stroke="var(--bg-subtle)"
              strokeWidth="5"
              fill="none"
            />
            <circle
              cx="38"
              cy="38"
              r={radius}
              stroke="var(--accent-bar)"
              strokeWidth="5"
              strokeLinecap="round"
              fill="none"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-[stroke-dashoffset] duration-700 ease-out"
            />
          </svg>
          <span className="absolute font-mono text-sm font-semibold tabular-nums text-[var(--text-main)]">
            {mins}:{secs}
          </span>
        </div>

        <div className="flex flex-1 flex-col gap-2">
          <div className="flex gap-2">
            <Button
              size="sm"
              className="flex-1"
              onClick={() => {
                playUiSound("toggle");
                setRunning((r) => !r);
              }}
            >
              {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {running ? "Pause" : "Start"}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              aria-label="Reset timer"
              onClick={() => {
                setRunning(false);
                setElapsed(0);
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          </div>
          <Button
            size="sm"
            variant="ghost"
            disabled={elapsed < 60 || saving}
            onClick={() => void logSession()}
            className="h-7 text-[11px]"
          >
            <Save className="h-3 w-3" />
            {saving ? "Logging..." : `Log ${Math.floor(elapsed / 60)}m to Time`}
          </Button>
        </div>
      </div>
    </Card>
  );
}
