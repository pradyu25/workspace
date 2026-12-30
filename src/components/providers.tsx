"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { CheckCircle2, AlertTriangle, X, Info } from "lucide-react";

export type ThemeMode = "light" | "dark" | "system";

export interface ThemeOrigin {
  x: number;
  y: number;
}

interface ThemeContextValue {
  theme: ThemeMode;
  resolvedTheme: "light" | "dark";
  paletteName: "Dark" | "Light";
  setTheme: (mode: ThemeMode, origin?: ThemeOrigin) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "dark",
  resolvedTheme: "dark",
  paletteName: "Dark",
  setTheme: () => {},
});

export function useTheme() {
  return useContext(ThemeContext);
}

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: "success" | "error" | "info";
  action?: { label: string; onClick: () => void };
}

interface ToastContextValue {
  notify: (
    title: string,
    description?: string,
    tone?: ToastItem["tone"],
    action?: ToastItem["action"]
  ) => void;
}

const ToastContext = createContext<ToastContextValue>({ notify: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

interface ViewTransitionLike {
  ready: Promise<void>;
  finished: Promise<void>;
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  const [theme, setThemeState] = useState<ThemeMode>("dark");
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">("dark");
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const saved = window.localStorage.getItem("peerup-theme") as ThemeMode | null;
    const mode: ThemeMode = saved === "light" || saved === "dark" || saved === "system" ? saved : "dark";
    if (mode !== "dark") {
      const id = window.requestAnimationFrame(() => setThemeState(mode));
      return () => window.cancelAnimationFrame(id);
    }
  }, []);

  const applyThemeDom = useCallback((mode: ThemeMode) => {
    const root = document.documentElement;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const dark = mode === "dark" || (mode === "system" && media.matches);
    root.classList.toggle("dark", dark);
    root.setAttribute("data-theme", dark ? "obsidian" : "graphite");
    setResolvedTheme(dark ? "dark" : "light");
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handle = () => applyThemeDom(theme);
    handle();
    media.addEventListener("change", handle);
    return () => media.removeEventListener("change", handle);
  }, [theme, applyThemeDom]);

  const setTheme = useCallback(
    (mode: ThemeMode, origin?: ThemeOrigin) => {
      try {
        window.localStorage.setItem("peerup-theme", mode);
      } catch {
        // Ignore storage errors
      }

      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => ViewTransitionLike;
      };

      const x = origin?.x ?? window.innerWidth / 2;
      const y = origin?.y ?? window.innerHeight / 2;
      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      if (!doc.startViewTransition || prefersReduced) {
        setThemeState(mode);
        applyThemeDom(mode);
        return;
      }

      // Subtle expanding ink wave ring leading the View Transition wipe
      const wave = document.createElement("div");
      wave.className = "ink-drop-wave";
      const diameter = endRadius * 2;
      wave.style.left = `${x}px`;
      wave.style.top = `${y}px`;
      wave.style.width = `${diameter}px`;
      wave.style.height = `${diameter}px`;
      document.body.appendChild(wave);
      window.setTimeout(() => wave.remove(), 760);

      const transition = doc.startViewTransition(() => {
        flushSync(() => {
          setThemeState(mode);
          applyThemeDom(mode);
        });
      });

      transition.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${endRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 680,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              pseudoElement: "::view-transition-new(root)",
            }
          );
        })
        .catch(() => {
          // Graceful fallback if interrupted
        });
    },
    [applyThemeDom]
  );

  const notify = useCallback(
    (
      title: string,
      description?: string,
      tone: ToastItem["tone"] = "info",
      action?: ToastItem["action"]
    ) => {
      const id = crypto.randomUUID();
      setToasts((prev) => [...prev.slice(-3), { id, title, description, tone, action }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, action ? 6500 : 4500);
    },
    []
  );

  const themeValue = useMemo<ThemeContextValue>(
    () => ({
      theme,
      resolvedTheme,
      paletteName: resolvedTheme === "dark" ? "Dark" : "Light",
      setTheme,
    }),
    [theme, resolvedTheme, setTheme]
  );

  const toastValue = useMemo<ToastContextValue>(() => ({ notify }), [notify]);

  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <ThemeContext.Provider value={themeValue}>
          <ToastContext.Provider value={toastValue}>
            {children}
            {/* 6) Toast Stack — layered depth cards with spring entry & undo action support */}
            <div
              aria-live="polite"
              aria-label="Notifications"
              className="pointer-events-none fixed bottom-4 right-4 z-[80] flex w-full max-w-sm flex-col items-end gap-2 px-4 sm:px-0"
            >
              <AnimatePresence initial={false}>
                {toasts.map((toast, idx) => {
                  const depth = toasts.length - 1 - idx;
                  const scale = Math.max(0.92, 1 - depth * 0.03);
                  const opacity = Math.max(0.72, 1 - depth * 0.12);
                  return (
                    <motion.div
                      key={toast.id}
                      layout
                      initial={{ opacity: 0, y: 20, scale: 0.94 }}
                      animate={{ opacity, y: 0, scale }}
                      exit={{ opacity: 0, x: 40, scale: 0.94 }}
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      style={{ transformOrigin: "bottom right" }}
                      className="pointer-events-auto flex w-full items-start gap-3 rounded-xl border border-[var(--border-chrome)] bg-[var(--bg-elevated)]/95 p-3.5 shadow-[var(--shadow-lg)] backdrop-blur-md"
                    >
                      <span className="mt-0.5 shrink-0">
                        {toast.tone === "success" ? (
                          <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
                        ) : toast.tone === "error" ? (
                          <AlertTriangle className="h-4 w-4 text-[var(--danger)]" />
                        ) : (
                          <Info className="h-4 w-4 text-[var(--primary-ink)]" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[var(--text-main)]">{toast.title}</p>
                        {toast.description && (
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">{toast.description}</p>
                        )}
                        {toast.action && (
                          <button
                            type="button"
                            onClick={() => {
                              toast.action?.onClick();
                              setToasts((prev) => prev.filter((item) => item.id !== toast.id));
                            }}
                            className="mt-1.5 text-xs font-semibold text-[var(--primary-ink)] hover:underline"
                          >
                            {toast.action.label}
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setToasts((prev) => prev.filter((item) => item.id !== toast.id))}
                        aria-label="Dismiss notification"
                        className="rounded p-0.5 text-[var(--text-subtle)] hover:text-[var(--text-main)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          </ToastContext.Provider>
        </ThemeContext.Provider>
      </QueryClientProvider>
    </MotionConfig>
  );
}
