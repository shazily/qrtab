import { useState, type ReactNode } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
};

export function MenuNavigator({ categories, active, onCategory, search, onSearch, count, filters, filterCount = 0 }: Props) {
  const [searchOpen, setSearchOpen] = useState(false);
  return (
    <nav aria-label="Menu navigation" className="sticky top-0 z-20 border-b border-border bg-background/95 py-2 backdrop-blur">
      <div className="flex items-center gap-2">
        {!(searchOpen || search) && <Select value={active} onValueChange={onCategory}>
          <SelectTrigger aria-label="Menu category" className="h-11 min-w-0 flex-1 bg-card"><SelectValue placeholder="Menu category" /></SelectTrigger>
          <SelectContent><SelectItem value="all" className="min-h-11">Full menu</SelectItem>{categories.map((c) => <SelectItem key={c.id} value={c.id} className="min-h-11">{c.name}</SelectItem>)}</SelectContent>
        </Select>}
        {(searchOpen || search) && <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3 top-3.5 size-4 text-muted-foreground" aria-hidden="true" />
          <input type="search" aria-label="Search dishes" placeholder="Find a dish" value={search} onChange={(e) => onSearch(e.target.value)} className="h-11 w-full rounded-md border border-input bg-card pl-9 pr-9 text-sm text-foreground outline-none focus:ring-1 focus:ring-ring" />
          <Button variant="ghost" size="icon" aria-label="Clear dish search" onClick={() => { onSearch(""); setSearchOpen(false); }} className="absolute right-0 top-1 h-9 w-9"><X /></Button>
        </div>}
        {!(searchOpen || search) && <><span className="shrink-0 text-xs text-muted-foreground">{count} dishes</span><Button variant="outline" size="icon" className="size-11 shrink-0" aria-label="Search menu" title="Search menu" onClick={() => setSearchOpen(true)}><Search className="size-4" /></Button></>}
        {filters && <Popover><PopoverTrigger asChild><Button variant="outline" size="icon" className="relative size-11 shrink-0" aria-label={`Menu filters${filterCount ? `, ${filterCount} active` : ""}`} title="Menu filters"><SlidersHorizontal className="size-4" />{filterCount > 0 && <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-primary text-[10px] text-primary-foreground">{filterCount}</span>}</Button></PopoverTrigger><PopoverContent align="end" className="max-h-[var(--radix-popover-content-available-height)] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto">{filters}</PopoverContent></Popover>}
      </div>
      {search && <p className="mt-1 text-xs text-muted-foreground">{count} dishes matching “{search}”</p>}
    </nav>
  );
}