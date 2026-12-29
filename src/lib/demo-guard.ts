import { createMiddleware } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const DEMO_READ_ONLY = "The demo is read-only. Create your own restaurant to make changes.";

/**
 * Rejects demo accounts before a server function writes, sends email or calls AI or Google.
 * Demo accounts are the user IDs in the server-only demo_accounts table, never an email pattern.
 * Fails closed: if the check itself cannot be answered, the call is refused.
 */
export const assertNotDemo = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ next, context }) => {
    const { data, error } = await context.supabase.rpc("is_demo_account", { _uid: context.userId });
    if (error || data !== false) throw new Error(DEMO_READ_ONLY);
    return next();
  });
