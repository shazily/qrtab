import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PackageCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { getMenuBuilder, setItemAvailability } from "@/lib/menu.functions";

type StockItem = { id: string; name: string; is_available?: boolean | string | null };
type Row = Record<string, unknown>;

const inStock = (item: StockItem) => item.is_available !== false;

/** One-tap In stock / Sold out switch shared by the menu builder and the Live orders stock sheet. */
export function StockSwitch({ restaurantId, item }: { restaurantId: string; item: StockItem }) {
  const qc = useQueryClient();
  const save = useServerFn(setItemAvailability);
  const mutation = useMutation({
    mutationFn: (available: boolean) => save({ data: { restaurantId, id: item.id, available } }),
    onSuccess: (result) => {
      qc.setQueryData(["menu-builder", restaurantId], (old: { items?: Row[] } | undefined) =>
        old?.items ? { ...old, items: old.items.map((row) => (row["id"] === item.id ? { ...row, is_available: result.available } : row)) } : old,
      );
      void qc.invalidateQueries({ queryKey: ["menu-builder", restaurantId] });
      void qc.invalidateQueries({ queryKey: ["restaurant-home"] });
      void qc.invalidateQueries({ queryKey: ["order-ctx"] });
      toast.success(`${result.name} marked ${result.available ? "In stock" : "Sold out"} — live menus updated`);
    },
    onError: (error: Error) => toast.error(error.message || "Stock status could not be updated. Please try again."),
  });
  const checked = mutation.isPending ? mutation.variables === true : inStock(item);
  return (
    <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 text-xs font-semibold">
      <Switch
        checked={checked}
        disabled={mutation.isPending}
        onCheckedChange={(value) => mutation.mutate(value)}
        aria-label={`${item.name} in stock`}
        className="h-6 w-11 [&>span]:size-5 [&>span]:data-[state=checked]:translate-x-5"
      />
      <span className={`w-14 ${checked ? "text-success" : "text-destructive"}`}>{checked ? "In stock" : "Sold out"}</span>
    </label>
  );
}

/** Compact Live orders entry point: lists every active dish by category with the same switch. */
export function StockSheetButton({ restaurantId }: { restaurantId: string }) {
  const [open, setOpen] = useState(false);
  const load = useServerFn(getMenuBuilder);
  const menu = useQuery({
    queryKey: ["menu-builder", restaurantId],
    queryFn: () => load({ data: { restaurantId } }),
    enabled: open,
  });
  const categories = (menu.data?.categories ?? []) as Row[];
  const items = ((menu.data?.items ?? []) as Row[]).filter((item) => item["is_active"] !== false);
  const groups = [
    ...categories.map((category) => ({ id: String(category["id"]), name: String(category["name"]), items: items.filter((item) => item["category_id"] === category["id"]) })),
    { id: "none", name: "Other dishes", items: items.filter((item) => !categories.some((category) => category["id"] === item["category_id"])) },
  ].filter((group) => group.items.length > 0);
  const soldOut = items.filter((item) => item["is_available"] === false).length;

  return (
    <>
      <Button variant="outline" className="h-11 shrink-0" onClick={() => setOpen(true)}>
        <PackageCheck />
        Stock &amp; availability
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
          <SheetHeader className="border-b border-border p-4 text-left">
            <SheetTitle>Stock &amp; availability</SheetTitle>
            <SheetDescription>
              {menu.isLoading ? "Loading dishes…" : soldOut ? `${soldOut} sold out. Guests see changes on the live menu.` : "Everything is in stock. Switch a dish off when it runs out."}
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
            {menu.isError && <p className="py-4 text-sm text-destructive" role="alert">Dishes could not be loaded. Please try again.</p>}
            {!menu.isLoading && !menu.isError && groups.length === 0 && <p className="py-4 text-sm text-muted-foreground">No dishes on the menu yet.</p>}
            {groups.map((group) => (
              <section key={group.id} aria-label={group.name} className="pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{group.name}</h3>
                <ul className="mt-1 divide-y divide-border">
                  {group.items.map((item) => (
                    <li key={String(item["id"])} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-1">
                      <span className={`min-w-0 truncate text-sm font-medium ${item["is_available"] === false ? "text-muted-foreground" : ""}`}>{String(item["name"])}</span>
                      <StockSwitch restaurantId={restaurantId} item={{ id: String(item["id"]), name: String(item["name"]), is_available: item["is_available"] as boolean }} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
