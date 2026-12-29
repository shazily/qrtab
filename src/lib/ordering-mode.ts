export type OrderingRestaurant = { ordering_enabled: boolean; is_demo: boolean };
export type HasFeature = (at?: string) => Promise<boolean>;

/** Demo choice only narrows the restaurant capability; it cannot upgrade a tenant. */
export async function effectiveOrdering(
  restaurant: OrderingRestaurant,
  demoOrderingOn = false,
  hasFeature?: HasFeature,
  sessionCreatedAt?: string | null,
) {
  if (restaurant.is_demo === true && demoOrderingOn !== true) return false;
  if (!hasFeature) return false;
  if (await hasFeature()) return true;
  if (!sessionCreatedAt) return false;

  const startedAt = new Date(sessionCreatedAt);
  if (Number.isNaN(startedAt.getTime())) return false;
  const fourHoursAgo = new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString();
  return (await hasFeature(startedAt.toISOString())) && (await hasFeature(fourHoursAgo));
}

export async function requireOrdering(
  restaurant: OrderingRestaurant,
  demoOrderingOn = false,
  hasFeature?: HasFeature,
  sessionCreatedAt?: string | null,
) {
  if (!(await effectiveOrdering(restaurant, demoOrderingOn, hasFeature, sessionCreatedAt))) {
    throw Object.assign(new Error("ORDERING_DISABLED"), { statusCode: 403 });
  }
}

/** The owner's request card: real restaurants still on the Digital Menu only, never demo accounts. */
export function showOrderingRequest(restaurant: OrderingRestaurant) {
  return restaurant.ordering_enabled !== true && restaurant.is_demo !== true;
}
