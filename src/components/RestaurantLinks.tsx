import { useState } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { SOCIAL_PLATFORMS } from "@/lib/customer-feedback";
import { googleListingDestination, normalizeGoogleListing } from "@/lib/google-listing";

export function RestaurantLinks({ links, onLinks, listingInput, onListingInput, placeId, listingUrl }: { links: Record<string, string>; onLinks: (v: Record<string, string>) => void; listingInput: string; onListingInput: (v: string) => void; placeId: string; listingUrl: string }) {
  const [changing, setChanging] = useState(false);
  const parsed = normalizeGoogleListing(listingInput);
  const unchanged = listingInput === (listingUrl || placeId);
  const destination = unchanged ? googleListingDestination(placeId, listingUrl) : parsed ? googleListingDestination(parsed.placeId, parsed.url) : googleListingDestination(placeId, listingUrl);
  return <section className="min-w-0 space-y-4 border-t border-border pt-4">
    <h2 className="font-semibold">Socials & Google listing</h2>
    <div className="grid min-w-0 gap-3 sm:grid-cols-2">
      {SOCIAL_PLATFORMS.map((platform) => <label key={platform} className="min-w-0 text-sm">{platform}<Input type="url" value={links[platform] ?? ""} placeholder="https://" className="mt-1" onChange={(e) => onLinks({ ...links, [platform]: e.target.value })} /></label>)}
    </div>
    <label htmlFor="google-listing-input" className="block text-sm font-medium">Google listing link or Place ID</label>
    <p id="google-listing-help" className="text-xs text-muted-foreground">Paste any link from Google Maps, Google Search, or your review link — or a Place ID.</p>
    {destination && !changing ? <div className="space-y-2 rounded-lg border border-border p-3">
      <p role="status" className="text-sm font-semibold">{unchanged ? "Connected" : "Ready to save"}</p>
      <div className="flex flex-wrap gap-2"><Button asChild variant="outline"><a href={destination} target="_blank" rel="noopener noreferrer">Open link</a></Button><Button type="button" variant="outline" onClick={() => setChanging(true)}>Change</Button></div>
    </div> : <>
      <Input id="google-listing-input" aria-describedby="google-listing-help" placeholder="Paste your Google link or Place ID" value={listingInput} onChange={e => onListingInput(e.target.value)} />
      {!parsed && <p className="text-xs text-muted-foreground">Paste your Google Maps link, share link, or Place ID.</p>}
      {parsed && destination && <Button type="button" variant="outline" onClick={() => setChanging(false)}>Use this link</Button>}
    </>}
  </section>;
}
