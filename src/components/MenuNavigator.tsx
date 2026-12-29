import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { BrowseCategory } from "@/lib/menu-browsing";

type Props = {
  categories: BrowseCategory[];
  active: string;
  onCategory: (id: string) => void;
  search: string;
  onSearch: (value: string) => void;
  count: number;
  filters?: ReactNode;
  filterCount?: number;
  visual?: boolean;
};

export function MenuNavigator({ categories, active, onCategory, search, onSearch, count, filters, filterCount = 0, visual = false }: Props) {
  const [searchOpen, setSearchOpen] = useState(false);
  const rail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    rail.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, [active]);
  const index = categories.findIndex((c) => c.id === active);
  if (visual) return (
    <nav aria-label="Menu navigation" className="sticky top-0 z-20 border-b border-border bg-background/95 py-3 backdrop-blur">
      <div className="relative mb-2">
        <Search className="absolute left-3 top-3.5 size-4 text-muted-foreground" aria-hidden="true" />
        <input type="search" aria-label="Search dishes" placeholder="Find a dish" value={search} onChange={(e) => onSearch(e.target.value)} className="h-11 w-full appearance-none rounded-xl border border-input bg-card pl-9 pr-11 text-sm text-foreground focus:outline-hidden focus:ring-2 focus:ring-ring [&::-webkit-search-cancel-button]:hidden" />
        {search && <Button variant="ghost" size="icon" aria-label="Clear dish search" onClick={() => onSearch("")} className="absolute right-1 top-1 size-9"><X /></Button>}
      </div>
      <div ref={rail} role="tablist" aria-label="Menu categories" className="flex min-w-0 gap-2 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { const next = categories[index + (e.key === "ArrowRight" ? 1 : -1)]; if (next) { e.preventDefault(); onCategory(next.id); } } }}>
        {categories.map((c) => <Button key={c.id} role="tab" aria-selected={active === c.id} variant="ghost" onClick={() => onCategory(c.id)} className={`h-12 shrink-0 gap-2 rounded-full border px-3 text-sm ${active === c.id ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground"}`}>
          {c.image_urls?.[0] && <img src={c.image_urls[0]} alt="" width={36} height={36} className="size-9 rounded-full object-cover" loading="lazy" />}{c.name}
        </Button>)}
      </div>
      {search && <p className="mt-1 text-xs text-muted-foreground">{count} dishes matching “{search}”</p>}
    </nav>
  );
  return (
    <nav aria-label="Menu navigation" className="sticky top-0 z-20 border-b border-border bg-background/95 py-2 backdrop-blur">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        {!(searchOpen || search) && <div ref={rail} role="tablist" aria-label="Menu categories" className="flex min-w-0 gap-5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { const next = categories[index + (e.key === "ArrowRight" ? 1 : -1)]; if (next) { e.preventDefault(); onCategory(next.id); } } }}>
          {categories.map((c) => <Button key={c.id} role="tab" aria-selected={active === c.id} variant="ghost" onClick={() => onCategory(c.id)} className={`h-12 shrink-0 rounded-none border-b-2 px-0 text-sm hover:bg-transparent ${active === c.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground"}`}>{c.name}</Button>)}
        </div>}
        {(searchOpen || search) && <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3 top-3.5 size-4 text-muted-foreground" aria-hidden="true" />
          <input type="search" aria-label="Search dishes" placeholder="Find a dish" value={search} onChange={(e) => onSearch(e.target.value)} className="h-11 w-full appearance-none rounded-md border border-input bg-card pl-9 pr-9 text-sm text-foreground outline-none focus:ring-1 focus:ring-ring [&::-webkit-search-cancel-button]:hidden" />
          <Button variant="ghost" size="icon" aria-label="Clear dish search" onClick={() => { onSearch(""); setSearchOpen(false); }} className="absolute right-0 top-1 h-9 w-9"><X /></Button>
        </div>}
        <div className="flex shrink-0 gap-1">
        {!(searchOpen || search) && <><Button variant="ghost" size="icon" className="hidden size-9 md:inline-flex" aria-label="Previous category" disabled={index <= 0} onClick={() => { const c = categories[index - 1]; if (c) onCategory(c.id); }}><ChevronLeft /></Button><Button variant="ghost" size="icon" className="hidden size-9 md:inline-flex" aria-label="Next category" disabled={index >= categories.length - 1} onClick={() => { const c = categories[index + 1]; if (c) onCategory(c.id); }}><ChevronRight /></Button><Button variant="ghost" size="icon" className="size-11 shrink-0" aria-label="Search menu" title="Search menu" onClick={() => setSearchOpen(true)}><Search className="size-4" /></Button></>}
        {filters && <Popover><PopoverTrigger asChild><Button variant="outline" size="icon" className="relative size-11 shrink-0" aria-label={`Menu filters${filterCount ? `, ${filterCount} active` : ""}`} title="Menu filters"><SlidersHorizontal className="size-4" />{filterCount > 0 && <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-primary text-[10px] text-primary-foreground">{filterCount}</span>}</Button></PopoverTrigger><PopoverContent align="end" className="max-h-[var(--radix-popover-content-available-height)] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto">{filters}</PopoverContent></Popover>}
        </div>
      </div>
      {search && <p className="mt-1 text-xs text-muted-foreground">{count} dishes matching “{search}”</p>}
    </nav>
  );
}