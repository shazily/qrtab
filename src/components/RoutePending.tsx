import { useRouterState } from "@tanstack/react-router";
import { StaffLoading, TransitionLoading } from "./TransitionLoading";

/** Guests (menu/order pages) get the hospitality loader; staff screens get a quiet workspace spinner. */
export function RoutePending() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const guest = path === "/" || path.startsWith("/order/") || path.startsWith("/r/");
  return guest ? <TransitionLoading detail="Opening the menu" /> : <StaffLoading />;
}
