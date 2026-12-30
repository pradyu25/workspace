import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { isSupabasePublicConfigured, publicEnv } from "@/lib/env";

export async function createServerSupabaseClient() {
  if (!isSupabasePublicConfigured()) return null;
  const cookieStore = await cookies();

  return createServerClient(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, {
              ...options,
              sameSite: options?.sameSite ?? "lax",
              secure: process.env.NODE_ENV === "production" ? true : options?.secure,
            });
          }
        } catch {
          // Called from a Server Component where setting cookies is disallowed; proxy refreshes sessions.
        }
      },
    },
  });
}
