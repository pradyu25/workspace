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
import { MotionConfig } from "motion/react";
import { CheckCircle2, AlertTriangle, X, Info } from "lucide-react";

type ThemeMode = "light" | "dark" | "system";

interface ThemeContextValue {
  theme: ThemeMode;
  resolvedTheme: "light" | "dark";
  setTheme: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "system",
  resolvedTheme: "light",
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

  const [theme, setThemeState] = useState<ThemeMode>("light");
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">("light");
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const saved = (window.localStorage.getItem("peerup-theme") ??
      window.localStorage.getItem("orbit-theme")) as ThemeMode | null;
    const mode = saved === "light" || saved === "dark" || saved === "system" ? saved : "light";
    if (mode !== "light") {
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

  const themeValue = useMemo(
    () => ({ theme, resolvedTheme, setTheme }),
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
              {toasts.map((toast) => (
                <div
                  key={toast.id}
                  role="status"
                  className="pointer-events-auto flex items-start gap-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-lg)]"
                >
                  {toast.tone === "success" ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--success)]" />
                  ) : toast.tone === "error" ? (
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--danger)]" />
                  ) : (
                    <Info className="mt-0.5 h-5 w-5 shrink-0 text-[var(--primary)]" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[var(--text-main)]">{toast.title}</p>
                    {toast.description && (
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">{toast.description}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label="Dismiss notification"
                    onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
                    className="rounded-md p-1 text-[var(--text-subtle)] hover:bg-[var(--bg-subtle)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </ToastContext.Provider>
        </ThemeContext.Provider>
      </MotionConfig>
    </QueryClientProvider>
  );
}
