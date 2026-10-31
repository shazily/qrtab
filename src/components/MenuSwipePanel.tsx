import { useRef, type ReactNode } from "react";
import type { BrowseCategory } from "@/lib/menu-browsing";

export function MenuSwipePanel({ categories, active, onCategory, search, children }: {
  categories: BrowseCategory[]; active: string; onCategory: (id: string) => void; search: string; children: ReactNode;
}) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return <div className="menu-swipe-panel min-w-0 touch-pan-y overflow-x-clip" onTouchStart={(e) => {
    const touch = e.touches[0];
    if (touch) start.current = { x: touch.clientX, y: touch.clientY };
  }} onTouchEnd={(e) => {
    const touch = e.changedTouches[0];
    const origin = start.current;
    start.current = null;
    if (!touch || !origin || search) return;
    const dx = touch.clientX - origin.x;
    const dy = touch.clientY - origin.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const index = categories.findIndex((c) => c.id === active);
    const next = categories[index + (dx < 0 ? 1 : -1)];
    if (next) onCategory(next.id);
  }}><div key={search ? "search" : active} className="menu-tab-enter">{children}</div></div>;
}