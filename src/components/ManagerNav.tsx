import { Link } from "@tanstack/react-router";
import { createContext, useContext } from "react";
import { Sparkles, BarChart3, CalendarDays, ChefHat, History, LayoutGrid, MonitorPlay, Settings2, Users } from "lucide-react";

export const ManagerNavContext = createContext<string | null>(null);
export const useManagerRestaurant = () => useContext(ManagerNavContext);

const linkCls =
  "flex min-h-12 touch-manipulation items-center gap-3 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";
const activeCls = "bg-primary/10 text-foreground font-semibold";

export function ManagerNav({ restaurantId, onNavigate }: { restaurantId: string; onNavigate?: () => void }) {
  const p = { restaurantId };
  const items = [
    { to: "/admin/$restaurantId/live", label: "Live orders", icon: MonitorPlay },
    { to: "/admin/$restaurantId/tables", label: "Tables", icon: LayoutGrid },
    { to: "/admin/$restaurantId/bookings", label: "Bookings & parties", icon: Users },
    { to: "/admin/$restaurantId/events", label: "Events & catering", icon: CalendarDays },
    { to: "/analytics/$restaurantId", label: "Sales & analytics", icon: BarChart3 },
    { to: "/admin/$restaurantId/insights", label: "AI insights", icon: Sparkles },
    { to: "/admin/$restaurantId/history", label: "Order history", icon: History },
    { to: "/admin/$restaurantId/floor", label: "Manager floor", icon: ChefHat },
    { to: "/admin/$restaurantId/setup", label: "Setup & admin", icon: Settings2 },
  ] as const;
  return (
    <nav aria-label="Manager menu" className="flex flex-col gap-1">
      {items.map((item) => (
        <Link
          key={item.to}
          to={item.to}
          params={p}
          onClick={onNavigate}
          activeOptions={{ exact: "exact" in item }}
          className={linkCls}
          activeProps={{ className: activeCls }}
        >
          <item.icon className="size-5 shrink-0" />
          <span>{item.label}</span>
        </Link>
      ))}
    </nav>
  );
}
