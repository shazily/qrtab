export type OrderingRestaurant = { ordering_enabled: boolean; is_demo: boolean };

/** Demo choice only narrows the restaurant capability; it cannot upgrade a tenant. */
export function effectiveOrdering(restaurant: OrderingRestaurant, demoOrderingOn = false) {
  return restaurant.ordering_enabled === true && (restaurant.is_demo !== true || demoOrderingOn === true);
}

export function requireOrdering(restaurant: OrderingRestaurant, demoOrderingOn = false) {
  if (!effectiveOrdering(restaurant, demoOrderingOn)) {
    throw Object.assign(new Error("ORDERING_DISABLED"), { statusCode: 403 });
  }
}