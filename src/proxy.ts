import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const PROTECTED_PREFIXES = [
  "/workspace",
  "/my-work",
  "/intake",
  "/projects",
  "/sprints",
  "/goals",
  "/time",
  "/calendar",
  "/workload",
  "/team",
  "/messages",
  "/documents",
  "/files",
  "/approvals",
  "/automations",
  "/reports",
  "/admin",
  "/settings",
];

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export async function proxy(request: NextRequest) {
  const requestId = request.headers.get("x-request-id") ?? crypto.randomUUID();
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-request-id", requestId);

  let response = NextResponse.next({ request: { headers: requestHeaders } });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const pathname = request.nextUrl.pathname;
  const isRoot = pathname === "/";

  if (supabaseUrl && supabaseAnonKey && (isRoot || isProtectedPath(pathname))) {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request: { headers: requestHeaders } });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, {
              ...options,
              sameSite: options?.sameSite ?? "lax",
              secure: process.env.NODE_ENV === "production" ? true : options?.secure,
            });
          }
        },
      },
    });
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (isRoot) {
      const targetUrl = request.nextUrl.clone();
      targetUrl.pathname = user ? "/workspace" : "/login";
      targetUrl.search = "";
      const redirectResponse = NextResponse.redirect(targetUrl);
      redirectResponse.headers.set("X-Request-Id", requestId);
      return redirectResponse;
    }

    if (!user) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.search = `?next=${encodeURIComponent(pathname + request.nextUrl.search)}`;
      const redirectResponse = NextResponse.redirect(loginUrl);
      redirectResponse.headers.set("X-Request-Id", requestId);
      return redirectResponse;
    }
  }

  response.headers.set("X-Request-Id", requestId);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
