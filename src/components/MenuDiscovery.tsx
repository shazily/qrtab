import { Link } from "@tanstack/react-router";
import { Check, ChevronDown, Copy, ExternalLink, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/StaffShell";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { buildMenuJsonLd, restaurantPageUrl } from "@/lib/menu-json-ld";
import { menuDiscoverySummary, type MenuDiscoveryInput } from "@/lib/menu-discovery";

export function MenuDiscovery({ input }: { input: MenuDiscoveryInput }) {
  const summary = menuDiscoverySummary(input);
  const url = restaurantPageUrl(input.restaurant.slug);
  const listing = JSON.stringify(buildMenuJsonLd({ ...input, items: summary.items }), null, 2);

  async function copy(value: string, message: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(message);
    } catch {
      toast.error("Couldn't copy. Please select the text and copy it.");
    }
  }

  return (
    <section aria-labelledby="menu-discovery-title" className="min-w-0 space-y-4">
      <Card>
        <div className="flex items-center gap-2">
          <Search className="size-5 text-primary" aria-hidden="true" />
          <h2 id="menu-discovery-title" className="text-lg font-semibold">Get found on Google & AI</h2>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">Help diners discover your restaurant and your menu.</p>
        {input.restaurant.is_demo && <p className="mt-3 text-sm text-muted-foreground">Demo menus are excluded from search engines.</p>}
        <h3 className="mt-5 text-sm font-semibold">Your public menu link</h3>
        <p className="mt-2 break-all rounded-lg border border-border bg-muted/40 p-3 text-sm select-all">{url}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="outline" className="min-h-11" onClick={() => void copy(url, "Menu link copied")}><Copy className="size-4" />Copy link</Button>
          <Button asChild className="min-h-11"><Link to="/r/$slug" params={{ slug: input.restaurant.slug }} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" />Open menu</Link></Button>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">Add this link to Google Maps, your bio, and WhatsApp. Keep your table QR stickers just for tables.</p>
      </Card>

      <div className="grid min-w-0 gap-3 sm:grid-cols-3">
        {[
          ["Search & AI ready", summary.ready ? "Active" : "Needs dishes"],
          ["Available today", `${summary.available} available · ${summary.soldOut} sold out`],
          ["Automatic updates", "Changes sync instantly"],
        ].map(([label, value]) => (
          <Card key={label}><h3 className="text-sm text-muted-foreground">{label}</h3><p className="mt-2 font-semibold">{value}</p></Card>
        ))}
      </div>

      <Card>
        <h3 className="font-semibold">Simple tips to show up more clearly</h3>
        {summary.tips.length ? <ul className="mt-3 space-y-3 text-sm text-muted-foreground">{summary.tips.map((tip) => <li key={tip} className="flex gap-2"><span aria-hidden="true" className="text-primary">•</span><span>{tip}</span></li>)}</ul> : <p className="mt-3 flex items-center gap-2 text-sm"><Check className="size-4 text-primary" aria-hidden="true" />Your menu looks complete.</p>}
      </Card>

      <Collapsible className="min-w-0 rounded-xl border border-border bg-card">
        <CollapsibleTrigger className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-medium [&[data-state=open]>svg]:rotate-180">
          For web developers & agencies<ChevronDown className="size-4 shrink-0 transition-transform" aria-hidden="true" />
        </CollapsibleTrigger>
        <CollapsibleContent className="min-w-0 space-y-3 border-t border-border p-4">
          <div className="flex items-center justify-between gap-3"><p className="text-sm text-muted-foreground">Read-only JSON listing</p><Button variant="outline" size="sm" onClick={() => void copy(listing, "Listing copied")}><Copy className="size-4" />Copy</Button></div>
          <pre aria-label="Read-only JSON listing" className="max-h-96 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-muted p-3 text-xs">{listing}</pre>
        </CollapsibleContent>
      </Collapsible>
    </section>
  );
}