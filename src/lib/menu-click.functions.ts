import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { SOCIAL_PLATFORMS } from "./customer-feedback";
import { hasSocialLink, SOCIAL_REFS } from "./menu-click";
/** Public homepage counters are anonymous taps, not verified guests or completed reviews. */
export const recordPublicSocialClick = createServerFn({ method: "POST" })
  .inputValidator((v) => z.object({ slug: z.string().min(1).max(160), platform: z.enum(SOCIAL_PLATFORMS) }).parse(v))
  .handler(async ({ data }) => {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: restaurant, error } = await db.from("restaurants").select("id,social_links").eq("slug", data.slug).maybeSingle();
    if (error || !restaurant || !hasSocialLink(restaurant.social_links, data.platform)) return { ok: false };
    const { error: countError } = await db.rpc("bump_menu_stat", { _restaurant_id: restaurant.id, _kind: "link_click", _ref: SOCIAL_REFS[data.platform] });
    return { ok: !countError };
  });
