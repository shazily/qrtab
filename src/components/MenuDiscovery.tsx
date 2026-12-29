import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, Check, ChevronDown, Copy, ExternalLink, FileSearch, Search, Star } from "lucide-react";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getDiscoveryActivity } from "@/lib/ai-discovery.functions";
import { saveDufoodieLink } from "@/lib/dufoodie.functions";
import { DUFOODIE_ORIGIN, buildAiVisibilityUrl, buildDufoodieReviewUrl } from "@/lib/dufoodie-utm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/StaffShell";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { buildMenuJsonLd, restaurantPageUrl } from "@/lib/menu-json-ld";
import { menuDiscoverySummary, type MenuDiscoveryInput } from "@/lib/menu-discovery";

export function MenuDiscovery({ input, restaurantId }: { input: MenuDiscoveryInput; restaurantId: string }) {
  const summary = menuDiscoverySummary(input);
  const loadActivity = useServerFn(getDiscoveryActivity);
  const activity = useQuery({ queryKey: ["discovery-activity", restaurantId], queryFn: () => loadActivity({ data: { restaurantId } }) });
  const seen = activity.data;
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
          <h2 id="menu-discovery-title" className="text-lg font-semibold">Get found on AI & Google</h2>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">Be recommended when people ask AI where to eat — and show up on Google.</p>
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

      <Card>
        <h3 className="font-semibold">AI discovery activity (last 30 days)</h3>
        {activity.isPending && <p className="mt-3 text-sm text-muted-foreground">Loading activity…</p>}
        {activity.isError && (
          <div className="mt-3"><p className="text-sm text-muted-foreground">We couldn't load your activity.</p><Button variant="outline" className="mt-3 min-h-11" onClick={() => void activity.refetch()}>Try again</Button></div>
        )}
        {seen && seen.empty && <p className="mt-3 text-sm text-muted-foreground">No AI activity recorded yet. As Google, ChatGPT, Claude, and Perplexity read your public menu link, activity will appear here automatically.</p>}
        {seen && !seen.empty && (
          <>
            <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
              <div className="min-w-0 rounded-lg border border-border p-3">
                <p className="text-sm text-muted-foreground">Menu reads by AI</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">{seen.reads}</p>
                <p className="mt-1 text-xs text-muted-foreground">{seen.liveLookups} live diner questions · {seen.searchIndexing} search indexing</p>
              </div>
              <div className="min-w-0 rounded-lg border border-border p-3">
                <p className="text-sm text-muted-foreground">Confirmed clicks from AI</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">{seen.clicks}</p>
                <p className="mt-1 text-xs text-muted-foreground">Some mobile AI apps hide where a click came from, so actual visits may be higher.</p>
              </div>
            </div>
            <ul className="mt-4 divide-y divide-border text-sm">
              {seen.platforms.map((p) => (
                <li key={p.platform} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2">
                  <span className="min-w-0 truncate font-medium">{p.label}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{p.reads} reads · {p.clicks} clicks</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <Card>
        <p className="flex items-center gap-2 text-xs font-semibold tracking-wide text-primary"><FileSearch className="size-4 shrink-0" aria-hidden="true" />AI VISIBILITY REPORT BY DUFOODIE</p>
        <h3 className="mt-2 text-lg font-semibold">Who does AI recommend in your area — you or your rivals?</h3>
        <p className="mt-1 text-sm text-muted-foreground">Find out where you rank, who gets recommended ahead of you, and what AI is getting wrong about your restaurant.</p>
        <Button asChild className="mt-4 min-h-11"><a href={buildAiVisibilityUrl("admin_discovery")} target="_blank" rel="noopener noreferrer">See Your AI Visibility Report<ArrowRight className="size-4" /></a></Button>
      </Card>

      <DufoodieCard restaurantId={restaurantId} slug={input.restaurant.dufoodie_slug ?? null} status={input.restaurant.dufoodie_link_status ?? null} />

      <Collapsible className="min-w-0 rounded-xl border border-border bg-card">
        <CollapsibleTrigger className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-medium [&[data-state=open]>svg]:rotate-180">
          For web developers & agencies<ChevronDown className="size-4 shrink-0 transition-transform" aria-hidden="true" />
        </CollapsibleTrigger>
        <CollapsibleContent className="min-w-0 space-y-3 border-t border-border p-4">
          <div className="flex items-center justify-between gap-3"><p className="text-sm text-muted-foreground">Read-only JSON listing</p><Button variant="outline" size="sm" onClick={() => void copy(listing, "Listing copied")}><Copy className="size-4" />Copy</Button></div>
          {seen && seen.trainingReads > 0 && <p className="text-sm text-muted-foreground">AI training reads (last 30 days): <span className="tabular-nums text-foreground">{seen.trainingReads}</span>. These are not included in the activity figures above.</p>}
          <pre aria-label="Read-only JSON listing" className="max-h-96 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-muted p-3 text-xs">{listing}</pre>
        </CollapsibleContent>
      </Collapsible>
    </section>
  );
}
function DufoodieCard({ restaurantId, slug, status }: { restaurantId: string; slug: string | null; status: string | null }) {
  const qc = useQueryClient();
  const save = useServerFn(saveDufoodieLink);
  const [link, setLink] = useState("");
  const [invalid, setInvalid] = useState(false);
  const linked = slug && status !== "removed" ? slug : null;
  const mutation = useMutation({
    mutationFn: (value: string | null) => save({ data: { restaurantId, link: value } }),
    onSuccess: async (result, value) => {
      if (!result.ok) { setInvalid(true); return; }
      setInvalid(false);
      setLink("");
      await qc.invalidateQueries({ queryKey: ["setup", restaurantId] });
      toast.success(value === null ? "Dufoodie page removed" : "Dufoodie page saved");
    },
    onError: () => toast.error("Couldn't save your Dufoodie page. Please try again."),
  });

  return (
    <Card>
      <div className="flex items-center gap-2">
        <Star className="size-5 text-primary" aria-hidden="true" />
        <h3 className="font-semibold">Get featured on Dufoodie</h3>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">Dufoodie is where UAE diners pick restaurants from reviews by the food bloggers they follow. Link your Dufoodie page and your menu shows a “Reviewed on Dufoodie” button.</p>
      {linked ? (
        <>
          <p className="mt-4 break-all rounded-lg border border-border bg-muted/40 p-3 text-sm">{DUFOODIE_ORIGIN.replace("https://", "")}/r/{linked}</p>
          <p role="status" className="mt-3 flex items-start gap-2 text-sm">
            {status === "verified"
              ? <><Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" /><span>Connected. Diners see “Reviewed on Dufoodie” at the top of your menu.</span></>
              : <span className="text-muted-foreground">Waiting for Dufoodie to confirm this page is yours. The button appears on your menu once it is confirmed.</span>}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button asChild variant="outline" className="min-h-11"><a href={buildDufoodieReviewUrl(linked)} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" />Open Dufoodie page</a></Button>
            <Button variant="ghost" className="min-h-11" disabled={mutation.isPending} onClick={() => mutation.mutate(null)}>Remove</Button>
          </div>
        </>
      ) : (
        <form className="mt-4" onSubmit={(e) => { e.preventDefault(); mutation.mutate(link); }}>
          <label htmlFor="dufoodie-link" className="text-sm font-medium">Your Dufoodie page link</label>
          <div className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
            <Input id="dufoodie-link" value={link} maxLength={300} placeholder="dufoodie.ae/r/your-restaurant" className="min-h-11" aria-describedby="dufoodie-link-help" onChange={(e) => { setLink(e.target.value); setInvalid(false); }} />
            <Button type="submit" className="min-h-11" disabled={mutation.isPending || !link.trim()}>Link my page</Button>
          </div>
          <p id="dufoodie-link-help" className="mt-2 text-sm text-muted-foreground">{invalid ? "That doesn't look like a Dufoodie page. Paste the link from your restaurant's page on dufoodie.ae." : "Paste the link to your restaurant's page on dufoodie.ae."}</p>
          <p className="mt-4 text-sm text-muted-foreground">Not on Dufoodie yet?</p>
          <Button asChild variant="outline" className="mt-2 min-h-11"><a href={`${DUFOODIE_ORIGIN}/?utm_source=qrtab&utm_medium=setup`} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" />Explore Dufoodie</a></Button>
        </form>
      )}
    </Card>
  );
}
