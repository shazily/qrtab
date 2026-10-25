import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { BrowseCategory } from "@/lib/menu-browsing";

type Props = {
  categories: BrowseCategory[];
  active: string;
  onCategory: (id: string) => void;
  search: string;
  onSearch: (value: string) => void;
  count: number;
};

export function MenuNavigator({ categories, active, onCategory, search, onSearch, count }: Props) {
  return (
    <nav aria-label="Menu navigation" className="sticky top-0 z-20 border-b border-border bg-background/95 py-2 backdrop-blur">
      <div className="flex items-center gap-2">
        <Select value={active} onValueChange={onCategory}>
          <SelectTrigger aria-label="Menu category" className="h-11 w-[46%] min-w-0 bg-card"><SelectValue placeholder="Menu category" /></SelectTrigger>
          <SelectContent><SelectItem value="all" className="min-h-11">Full menu</SelectItem>{categories.map((c) => <SelectItem key={c.id} value={c.id} className="min-h-11">{c.name}</SelectItem>)}</SelectContent>
        </Select>
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3 top-3.5 size-4 text-muted-foreground" aria-hidden="true" />
          <input type="search" aria-label="Search dishes" placeholder="Find a dish" value={search} onChange={(e) => onSearch(e.target.value)} className="h-11 w-full rounded-md border border-input bg-card pl-9 pr-9 text-sm text-foreground outline-none focus:ring-1 focus:ring-ring" />
          {search && <Button variant="ghost" size="icon" aria-label="Clear dish search" onClick={() => onSearch("")} className="absolute right-0 top-1 h-9 w-9"><X /></Button>}
        </div>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{count} dishes{search ? ` matching “${search}”` : ""}</p>
    </nav>
  );
}