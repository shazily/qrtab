import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { useMyAccess } from "@/components/useMyAccess";
import { supabase } from "@/integrations/supabase/client";

/** Shown to a platform admin inside a restaurant they are not staff of. */
export function SupportBanner({ fallbackId }: { fallbackId?: string | undefined }) {
  const params = useParams({ strict: false }) as { restaurantId?: string };
  const restaurantId = params.restaurantId ?? fallbackId;
  return restaurantId ? <Banner restaurantId={restaurantId} /> : null;
}

function Banner({ restaurantId }: { restaurantId: string }) {
  const access = useMyAccess(restaurantId);
  const show = access.isPlatform === true && (access.roles?.length ?? 0) === 0;
  const restaurant = useQuery({
    queryKey: ["support-restaurant", restaurantId],
    enabled: show,
    queryFn: async () => {
      const { data } = await supabase
        .from("restaurants")
        .select("name")
        .eq("id", restaurantId)
        .maybeSingle();
      return data?.name ?? null;
    },
  });
  if (!show) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-100 px-4 py-2 text-sm text-amber-950">
      <span>
        Support view: <strong>{restaurant.data ?? "restaurant"}</strong>. Changes you make are live.
      </span>
      <Link
        to="/platform-admin"
        className="rounded-md border border-amber-900/40 px-3 py-1.5 font-medium"
      >
        Back to platform admin
      </Link>
    </div>
  );
}
