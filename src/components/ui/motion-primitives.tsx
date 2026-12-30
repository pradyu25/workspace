"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { cn, getInitials } from "@/lib/utils";

/**
 * 2) Number Odometer — smooth spring-interpolated counter for KPIs, progress, and counts.
 */
export function NumberOdometer({
  value,
  suffix = "",
  prefix = "",
  decimals = 0,
  className,
}: {
  value: number;
  suffix?: string;
  prefix?: string;
  decimals?: number;
  className?: string;
}) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const start = prevRef.current;
    const end = value;
    prevRef.current = value;
    if (start === end) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const id = requestAnimationFrame(() => setDisplay(end));
      return () => cancelAnimationFrame(id);
    }

    const duration = 520;
    const startTime = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      // easeOutExpo
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      setDisplay(start + (end - start) * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  const formatted = decimals > 0 ? display.toFixed(decimals) : Math.round(display).toLocaleString();
  return (
    <span className={cn("tabular-nums inline-block", className)}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

/**
 * 3) Text Decode — crisp short monospace decode reveal for labels, codes, and headings.
 */
const DECODE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/_-";

export function TextDecode({
  text,
  className,
  durationMs = 420,
}: {
  text: string;
  className?: string;
  durationMs?: number;
}) {
  const [output, setOutput] = useState(text);

  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const id = requestAnimationFrame(() => setOutput(text));
      return () => cancelAnimationFrame(id);
    }
    let frame = 0;
    const steps = Math.max(8, Math.floor(durationMs / 32));
    const interval = window.setInterval(() => {
      frame += 1;
      const progress = frame / steps;
      const next = text
        .split("")
        .map((ch, i) => {
          if (ch === " " || ch === "·" || ch === "-") return ch;
          if (i / Math.max(1, text.length) < progress) return ch;
          return DECODE_CHARS[(i * 7 + frame * 13) % DECODE_CHARS.length];
        })
        .join("");
      setOutput(next);
      if (frame >= steps) {
        window.clearInterval(interval);
        setOutput(text);
      }
    }, 32);
    return () => window.clearInterval(interval);
  }, [text, durationMs]);

  return <span className={className}>{output}</span>;
}

/**
 * 5) Avatar Fan-Out — overlapping member stack that smoothly fans apart on hover.
 */
export interface FanAvatar {
  id: string;
  name: string;
  subtitle?: string;
}

export function AvatarFanOut({
  members,
  max = 5,
  size = "sm",
}: {
  members: FanAvatar[];
  max?: number;
  size?: "sm" | "md";
}) {
  const [hovered, setHovered] = useState(false);
  const shown = members.slice(0, max);
  const overflow = members.length - shown.length;
  const dim = size === "md" ? "h-8 w-8 text-[11px]" : "h-7 w-7 text-[10px]";

  if (members.length === 0) {
    return <span className="text-xs text-[var(--text-subtle)]">No members yet</span>;
  }

  return (
    <div
      className="inline-flex items-center"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {shown.map((m, idx) => (
        <motion.div
          key={m.id}
          title={m.subtitle ? `${m.name} (${m.subtitle})` : m.name}
          animate={{
            marginLeft: idx === 0 ? 0 : hovered ? 6 : -10,
            y: hovered ? -1 : 0,
            scale: hovered ? 1.04 : 1,
          }}
          transition={{ type: "spring", stiffness: 420, damping: 28, delay: idx * 0.02 }}
          className={cn(
            dim,
            "relative grid shrink-0 place-items-center rounded-full border-2 border-[var(--bg-surface)] bg-[var(--bg-subtle)] font-semibold text-[var(--text-main)] shadow-[var(--shadow-sm)]"
          )}
          style={{ zIndex: shown.length - idx }}
        >
          {getInitials(m.name)}
        </motion.div>
      ))}
      {overflow > 0 && (
        <motion.div
          animate={{ marginLeft: hovered ? 6 : -10 }}
          transition={{ type: "spring", stiffness: 420, damping: 28 }}
          className={cn(
            dim,
            "relative grid shrink-0 place-items-center rounded-full border-2 border-[var(--bg-surface)] bg-[var(--primary)] font-semibold text-[var(--primary-text)]"
          )}
        >
          +{overflow}
        </motion.div>
      )}
    </div>
  );
}

/**
 * 8) Checkmark Draw — animated SVG stroke-draw checkmark for task & approval completion.
 */
export function CheckmarkDraw({
  checked,
  className,
}: {
  checked: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className={cn("h-3.5 w-3.5", className)}
    >
      <AnimatePresence>
        {checked && (
          <motion.path
            key="check"
            d="M3.2 8.4L6.4 11.6L12.8 4.8"
            stroke="currentColor"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            exit={{ pathLength: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: "easeOut" }}
          />
        )}
      </AnimatePresence>
    </svg>
  );
}

/**
 * 10) Delete Collapse — smooth height, opacity, and subtle blur collapse when items are removed.
 */
export function CollapseListItem({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      exit={{ opacity: 0, height: 0, marginTop: 0, marginBottom: 0, filter: "blur(4px)" }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className={cn("overflow-hidden", className)}
    >
      {children}
    </motion.div>
  );
}
