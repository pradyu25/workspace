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
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { CheckCircle2, AlertTriangle, X, Info } from "lucide-react";

export type ThemeMode = "light" | "dark" | "system";

interface ThemeContextValue {
  theme: ThemeMode;
  resolvedTheme: "light" | "dark";
  paletteName: "Obsidian Crimson" | "Graphite Sunshine";
  setTheme: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "dark",
  resolvedTheme: "dark",
  paletteName: "Obsidian Crimson",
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
}

interface ToastContextValue {
  notify: (title: string, description?: string, tone?: ToastItem["tone"]) => void;
}

const ToastContext = createContext<ToastContextValue>({ notify: () => {} });

export function useToast() {
  return useContext(ToastContext);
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

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia("(prefers-color-scheme: dark)");

    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && media.matches);
      root.classList.toggle("dark", dark);
      root.setAttribute("data-theme", dark ? "obsidian" : "graphite");
      setResolvedTheme(dark ? "dark" : "light");
    };

    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
    try {
      window.localStorage.setItem("peerup-theme", mode);
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, []);

  const notify = useCallback(
    (title: string, description?: string, tone: ToastItem["tone"] = "info") => {
      const id = crypto.randomUUID();
      setToasts((prev) => [...prev.slice(-3), { id, title, description, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4500);
    },
    []
  );

  const themeValue = useMemo<ThemeContextValue>(
    () => ({
      theme,
      resolvedTheme,
      paletteName: resolvedTheme === "dark" ? "Obsidian Crimson" : "Graphite Sunshine",
      setTheme,
    }),
    [theme, resolvedTheme, setTheme]
  );

  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <ThemeContext.Provider value={themeValue}>
          <ToastContext.Provider value={{ notify }}>
            {children}
            <div
              aria-live="polite"
              aria-atomic="true"
              className="pointer-events-none fixed bottom-4 right-4 z-[90] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
            >
              <AnimatePresence initial={false}>
                {toasts.map((toast) => (
                  <motion.div
                    key={toast.id}
                    role="status"
                    initial={{ opacity: 0, y: 12, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.97 }}
                    transition={{ duration: 0.16, ease: "easeOut" }}
                    className="pointer-events-auto flex items-start gap-3 rounded-xl border border-[var(--border-chrome)] bg-[var(--bg-elevated)] p-3.5 shadow-[var(--shadow-lg)] backdrop-blur-md"
                  >
                    {toast.tone === "success" ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" />
                    ) : toast.tone === "error" ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--danger)]" />
                    ) : (
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary-ink)]" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[var(--text-main)]">{toast.title}</p>
                      {toast.description && (
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">{toast.description}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label="Dismiss notification"
                      onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
                      className="rounded-md p-1 text-[var(--text-subtle)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </ToastContext.Provider>
        </ThemeContext.Provider>
      </MotionConfig>
    </QueryClientProvider>
  );
}
