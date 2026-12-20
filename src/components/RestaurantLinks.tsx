import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Search, ExternalLink } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { SOCIAL_PLATFORMS } from "@/lib/customer-feedback";
import { searchGoogleListings } from "@/lib/feedback.functions";

export function RestaurantLinks({ restaurantId, links, onLinks, placeId, onPlaceId }: { restaurantId: string; links: Record<string, string>; onLinks: (v: Record<string, string>) => void; placeId: string; onPlaceId: (id: string) => void }) {
  const search = useServerFn(searchGoogleListings);
  const [query, setQuery] = useState("");
  const [changing, setChanging] = useState(false);
  const saved = useQuery({ queryKey: ["google-listing", restaurantId, placeId], queryFn: () => search({ data: { restaurantId, query: placeId } }), enabled: Boolean(placeId), staleTime: 24 * 60 * 60 * 1000, retry: false });
  const m = useMutation({ mutationFn: () => search({ data: { restaurantId, query } }) });
  return <section className="min-w-0 space-y-4 border-t border-border pt-4">
    <h2 className="font-semibold">Socials & Google listing</h2>
    <div className="grid min-w-0 gap-3 sm:grid-cols-2">
      {SOCIAL_PLATFORMS.map((platform) => <label key={platform} className="min-w-0 text-sm">{platform}<Input type="url" value={links[platform] ?? ""} placeholder="https://" className="mt-1" onChange={(e) => onLinks({ ...links, [platform]: e.target.value })} /></label>)}
    </div>
    {placeId && !changing ? <div className="space-y-2 rounded-lg border border-border p-3">
      <p className="text-sm font-semibold">Google listing linked</p>
      {saved.data?.[0] ? <><p className="font-medium">{saved.data[0].name}</p><p className="text-sm text-muted-foreground">{saved.data[0].address}</p></> : <p className="text-sm text-muted-foreground">{saved.isPending ? "Loading restaurant details…" : "Your listing is still linked. Details are temporarily unavailable."}</p>}
      <div className="flex flex-wrap gap-2"><Button asChild variant="outline"><a href={saved.data?.[0]?.url ?? `https://www.google.com/maps/search/?api=1&query=Restaurant&query_place_id=${encodeURIComponent(placeId)}`} target="_blank" rel="noopener noreferrer">View on Google Maps</a></Button><Button type="button" variant="outline" onClick={() => { setChanging(true); m.reset(); }}>Change</Button></div>
    </div> : <>
      <label htmlFor="google-listing-search" className="block text-sm font-medium">Find your Google listing</label>
      <div className="flex min-w-0 gap-2"><Input id="google-listing-search" aria-label="Find your Google listing" placeholder="Paste Maps link or enter restaurant name and city" value={query} onChange={(e) => { setQuery(e.target.value); m.reset(); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (query.trim().length >= 3 && !m.isPending) m.mutate(); } }} /><Button type="button" variant="outline" size="icon" title="Search Google listings" aria-label="Search Google listings" disabled={query.trim().length < 3 || m.isPending} onClick={() => m.mutate()}><Search /></Button></div>
      <p className="text-xs text-muted-foreground">Choose the matching name and address, then save your settings.</p>
      {m.isPending && <p role="status" className="text-sm">Finding your restaurant…</p>}
      {m.isError && <p role="alert" className="text-sm text-destructive">{m.error.message}</p>}
      {m.isSuccess && m.data.length === 0 && <p role="status" className="text-sm">No matching restaurants. Try your restaurant name and city.</p>}
      <div className="space-y-2">{m.data?.map((p: { id: string; name: string; address: string; url: string }) => <Button type="button" key={p.id} variant="outline" className="h-auto w-full justify-start whitespace-normal py-3 text-left" onClick={() => { onPlaceId(p.id); setChanging(false); setQuery(""); }}><ExternalLink className="shrink-0" /><span className="min-w-0"><span className="block">{p.name}</span><span className="block text-xs font-normal">{p.address}</span></span></Button>)}</div>
      {placeId && <Button type="button" variant="ghost" onClick={() => setChanging(false)}>Keep current listing</Button>}
    </>}

  </section>;
}