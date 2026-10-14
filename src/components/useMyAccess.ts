import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMyAccess } from "@/lib/roles.functions";

/** The signed-in person's roles at a restaurant. UI hint only — the server enforces every permission. */
export function useMyAccess(restaurantId: string) {
  const load = useServerFn(getMyAccess);
  const q = useQuery({ queryKey: ["my-access", restaurantId], queryFn: () => load({ data: { restaurantId } }), staleTime: 60000 });
  return { ...q.data, loaded: q.isSuccess, isError: q.isError, isManager: q.data?.isManager === true, isOwner: q.data?.isOwner === true };
}
