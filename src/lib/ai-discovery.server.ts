import { getRequest } from "@tanstack/react-start/server";
import { classifyAiRequest, isPublicMenuPage } from "./ai-discovery";

/**
 * Counts one anonymous search or AI assistant visit to a public menu page.
 * The count finishes after the page is sent, and a failure here never affects the page.
 */
export async function trackMenuDiscovery(restaurantId: string) {
  try {
    const request = getRequest();
    if (!isPublicMenuPage(request)) return;
    const event = classifyAiRequest(request);
    if (!event) return;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const work = Promise.resolve(
      supabaseAdmin.rpc("increment_menu_discovery", { p_restaurant_id: restaurantId, p_platform: event.platform, p_event_type: event.event_type }),
    ).then(({ error }) => { if (error) console.error("menu discovery count failed", error.message); }).catch(() => undefined);
    try {
      const { waitUntil } = await import("cloudflare:workers");
      waitUntil(work);
    } catch {
      // Outside the hosted runtime the count simply continues in the background.
    }
  } catch {
    // Counting is best-effort.
  }
}
