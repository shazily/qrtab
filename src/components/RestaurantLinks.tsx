import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Search, ExternalLink } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { SOCIAL_PLATFORMS } from "@/lib/customer-feedback";
import { searchGoogleListings } from "@/lib/feedback.functions";

export function RestaurantLinks({ restaurantId, links, onLinks, placeId, onPlaceId }: { restaurantId: string; links: Record<string, string>; onLinks: (v: Record<string, string>) => void; placeId: string; onPlaceId: (id: string) => void }) {
  const search = useServerFn(searchGoogleListings);
  const [query, setQuery] = useState("");
  const m = useMutation({ mutationFn: () => search({ data: { restaurantId, query } }) });
  return <section className="min-w-0 space-y-4 border-t border-border pt-4">
    <h2 className="font-semibold">Socials & Google listing</h2>
    <div className="grid min-w-0 gap-3 sm:grid-cols-2">
      {SOCIAL_PLATFORMS.map((platform) => <label key={platform} className="min-w-0 text-sm">{platform}<Input type="url" value={links[platform] ?? ""} placeholder="https://" className="mt-1" onChange={(e) => onLinks({ ...links, [platform]: e.target.value })} /></label>)}
    </div>
    <label className="block text-sm">Google Place ID<Input value={placeId} onChange={(e) => onPlaceId(e.target.value)} className="mt-1" /></label>
    <div className="flex min-w-0 gap-2"><Input aria-label="Search Google restaurant listing" placeholder="Restaurant name and city" value={query} onChange={(e) => setQuery(e.target.value)} /><Button type="button" variant="outline" size="icon" title="Search Google listings" aria-label="Search Google listings" disabled={query.trim().length < 3 || m.isPending} onClick={() => m.mutate()}><Search /></Button></div>
    {m.isError && <p role="alert" className="text-sm text-destructive">{m.error.message}</p>}
    <div className="space-y-2">{m.data?.map((p: { id: string; name: string; address: string }) => <Button type="button" key={p.id} variant={placeId === p.id ? "default" : "outline"} className="h-auto w-full justify-start whitespace-normal py-3 text-left" onClick={() => onPlaceId(p.id)}><ExternalLink className="shrink-0" /><span className="min-w-0"><span className="block">{p.name}</span><span className="block text-xs font-normal">{p.address}</span></span></Button>)}</div>
  </section>;
}