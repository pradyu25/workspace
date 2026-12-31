"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ContextMenuItem {
  id: string;
  label: string;
  icon?: LucideIcon;
  shortcut?: string;
  danger?: boolean;
  dividerBefore?: boolean;
  onSelect: () => void;
}

interface GlassContextMenuProps {
  open: boolean;
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
}

export function GlassContextMenu({ open, x, y, items, onClose }: GlassContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [open, onClose]);

  const clampedLeft =
    typeof window !== "undefined" ? Math.min(x, Math.max(8, window.innerWidth - 228)) : x;
  const clampedTop =
    typeof window !== "undefined" ? Math.min(y, Math.max(8, window.innerHeight - items.length * 36 - 24)) : y;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={ref}
          role="menu"
          initial={{ opacity: 0, scale: 0.94, y: -4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
          style={{ left: clampedLeft, top: clampedTop }}
          className="glass-elevated fixed z-50 w-52 overflow-hidden rounded-xl p-1.5"
        >
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.id}>
                {item.dividerBefore && <div className="my-1 h-px bg-[var(--border-default)]" />}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onClose();
                    item.onSelect();
                  }}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors",
                    item.danger
                      ? "text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                      : "text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
                  )}
                >
                  {Icon && <Icon className="h-3.5 w-3.5 shrink-0 opacity-80" />}
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.shortcut && (
                    <span className="font-mono text-[10px] text-[var(--text-subtle)]">{item.shortcut}</span>
                  )}
                </button>
              </div>
            );
          })}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
