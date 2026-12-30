"use client";

import { useRef, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Magic UI-style 3D perspective tilt card with cursor-tracked spotlight glow
 * and diagonal chrome specular sheen. Uses CSS variables for zero React re-renders.
 */
interface TiltCard3DProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  maxTilt?: number;
  glare?: boolean;
  className?: string;
}

export function TiltCard3D({
  children,
  maxTilt = 6,
  glare = true,
  className,
  onMouseMove,
  onMouseLeave,
  ...props
}: TiltCard3DProps) {
  const ref = useRef<HTMLDivElement>(null);

  function handleMove(e: React.MouseEvent<HTMLDivElement>) {
    const el = ref.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      const px = (e.clientX - rect.left) / Math.max(1, rect.width);
      const py = (e.clientY - rect.top) / Math.max(1, rect.height);
      const rx = (0.5 - py) * maxTilt * 2;
      const ry = (px - 0.5) * maxTilt * 2;
      el.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
      el.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
      el.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
      el.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
      el.style.setProperty("--spot-opacity", "1");
    }
    onMouseMove?.(e);
  }

  function handleLeave(e: React.MouseEvent<HTMLDivElement>) {
    const el = ref.current;
    if (el) {
      el.style.setProperty("--rx", "0deg");
      el.style.setProperty("--ry", "0deg");
      el.style.setProperty("--spot-opacity", "0");
    }
    onMouseLeave?.(e);
  }

  return (
    <div className="perspective-stage h-full">
      <div
        ref={ref}
        onMouseMove={handleMove}
        onMouseLeave={handleLeave}
        className={cn("tilt-card-3d relative h-full", className)}
        {...props}
      >
        {children}
        {glare && (
          <div
            aria-hidden="true"
            className="tilt-spotlight pointer-events-none absolute inset-0 rounded-[inherit]"
          />
        )}
      </div>
    </div>
  );
}

/**
 * Magic UI-style animated rotating light beam hugging any card border.
 * Place as a direct child inside a `relative overflow-hidden rounded-*` container.
 */
export function BorderBeam({
  duration = 7,
  className,
}: {
  duration?: number;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn("border-beam pointer-events-none absolute inset-0 rounded-[inherit]", className)}
      style={{ ["--beam-duration" as string]: `${duration}s` }}
    />
  );
}

/**
 * True frosted glassmorphism panel with subtle inner top specular highlight
 * and theme-adaptive hairline border.
 */
export function GlassPanel({
  children,
  elevated = false,
  className,
}: {
  children: ReactNode;
  elevated?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        elevated ? "glass-elevated" : "glass-card",
        "relative overflow-hidden rounded-2xl",
        className
      )}
    >
      {children}
    </div>
  );
}

/**
 * Drifting ambient aurora/mesh orbs layered beneath pages so glass surfaces
 * refract subtle atmospheric depth in both dark and light modes.
 */
export function AmbientMeshBackdrop({
  intensity = "subtle",
  className,
}: {
  intensity?: "subtle" | "hero";
  className?: string;
}) {
  const op = intensity === "hero" ? "opacity-90" : "opacity-55";
  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none fixed inset-0 -z-10 overflow-hidden", op, className)}
    >
      <div className="ambient-orb ambient-orb-1" />
      <div className="ambient-orb ambient-orb-2" />
      <div className="ambient-orb ambient-orb-3" />
      <div className="ambient-grid-overlay" />
    </div>
  );
}

/**
 * Shimmering badge pill for flagship highlights (e.g. Workspace Invitation, Live Command Center).
 */
export function MagicShimmerPill({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "magic-shimmer-pill relative inline-flex items-center gap-1.5 overflow-hidden rounded-full border border-[var(--border-chrome)] bg-[var(--primary-soft)] px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--primary-ink)]",
        className
      )}
    >
      <span className="live-dot h-1.5 w-1.5" />
      <span className="relative z-10">{children}</span>
    </span>
  );
}

/**
 * Hairline horizontal divider with a traveling pulse of light.
 */
export function AnimatedBeamDivider({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("animated-beam-divider relative h-px w-full overflow-hidden bg-[var(--border-default)]", className)}
    />
  );
}
