import { handleApiError, ok } from "@/lib/api/response";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function POST() {
  try {
    const supabase = await createServerSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut({ scope: "local" });
    }
    return ok({ signedOut: true });
  } catch (error) {
    return handleApiError(error);
  }
}
