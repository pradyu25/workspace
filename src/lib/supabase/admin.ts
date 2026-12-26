import { createClient } from "@supabase/supabase-js";
import { getServerEnv, publicEnv } from "@/lib/env";

/**
 * SERVER-ONLY narrowly scoped Supabase admin client.
 * Never import this module into Client Components.
 * Do not use this as a substitute for user-context authorisation.
 */
export function createSupabaseAdminClient() {
  const { serviceRoleKey } = getServerEnv();
  if (!publicEnv.supabaseUrl || !serviceRoleKey) return null;

  return createClient(publicEnv.supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
