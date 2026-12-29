import { getRequestHeader } from "@tanstack/react-start/server";
import { DEMO_READ_ONLY } from "./demo-guard";

/** Same rule as the assertNotDemo middleware, for a branch inside a handler. */
export async function assertUserNotDemo(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("is_demo_account", { _uid: userId });
  if (error || data !== false) throw new Error(DEMO_READ_ONLY);
}

/** For public functions: signed-out callers pass, a signed-in demo account does not. */
export async function assertCallerNotDemo() {
  const token = getRequestHeader("authorization")?.replace(/^Bearer /, "");
  if (!token || token.split(".").length !== 3) return;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.auth.getClaims(token);
  const userId = data?.claims?.sub;
  if (userId) await assertUserNotDemo(userId);
}
